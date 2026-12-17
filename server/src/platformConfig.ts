import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { getDbPool, initDb, isDbConfigured } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '..', 'data')
const SETTINGS_FILE = path.join(DATA_DIR, 'platform_settings.json')
const AUDIT_FILE = path.join(DATA_DIR, 'admin_audit.json')

export type AnnouncementTone = 'info' | 'success' | 'warn'

export type PlatformAnnouncement = {
  active: boolean
  text: string
  tone: AnnouncementTone
  linkText?: string
  linkUrl?: string
  updatedAt: string
  updatedBy: string
}

export type PlatformMaintenance = {
  enabled: boolean
  message: string
  updatedAt: string
  updatedBy: string
}

export type PlatformConfig = {
  announcement: PlatformAnnouncement | null
  maintenance: PlatformMaintenance
}

export type AdminAuditEntry = {
  id: string
  actor: string
  action: string
  target: string | null
  details: string | null
  createdAt: string
}

const DEFAULT_CONFIG: PlatformConfig = {
  announcement: null,
  maintenance: {
    enabled: false,
    message: 'Trading is temporarily paused for maintenance. Charts and portfolios remain live.',
    updatedAt: '',
    updatedBy: '',
  },
}

let cachedConfig: PlatformConfig = structuredClone(DEFAULT_CONFIG)
let cachedAuditLogs: AdminAuditEntry[] = []
let configHydratedAt = 0

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
}

function loadLocalPlatformData() {
  if (isDbConfigured()) return
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) as Partial<PlatformConfig>
      cachedConfig = {
        announcement: parsed.announcement ?? null,
        maintenance: {
          ...DEFAULT_CONFIG.maintenance,
          ...(parsed.maintenance ?? {}),
        },
      }
    }
  } catch {
    // Keep defaults
  }
  try {
    if (fs.existsSync(AUDIT_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AUDIT_FILE, 'utf8')) as { logs?: AdminAuditEntry[] }
      if (Array.isArray(parsed.logs)) {
        cachedAuditLogs = parsed.logs.slice(0, 200)
      }
    }
  } catch {
    // Keep empty
  }
}

function persistLocalSettings() {
  if (isDbConfigured()) return
  try {
    ensureDataDir()
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(cachedConfig, null, 2), 'utf8')
  } catch {
    // Non-fatal
  }
}

function persistLocalAudit() {
  if (isDbConfigured()) return
  try {
    ensureDataDir()
    fs.writeFileSync(AUDIT_FILE, JSON.stringify({ logs: cachedAuditLogs.slice(0, 200) }, null, 2), 'utf8')
  } catch {
    // Non-fatal
  }
}

loadLocalPlatformData()

export async function initPlatformConfig(): Promise<void> {
  if (!isDbConfigured()) return
  const ready = await initDb()
  const pool = getDbPool()
  if (!ready || !pool) return

  try {
    const res = await pool.query<{ key: string; value: unknown }>(
      `SELECT key, value FROM platform_settings WHERE key IN ('announcement', 'maintenance')`,
    )
    for (const row of res.rows) {
      if (row.key === 'announcement') {
        cachedConfig.announcement = (row.value as PlatformAnnouncement | null) ?? null
      } else if (row.key === 'maintenance' && row.value && typeof row.value === 'object') {
        cachedConfig.maintenance = {
          ...DEFAULT_CONFIG.maintenance,
          ...(row.value as Partial<PlatformMaintenance>),
        }
      }
    }
    configHydratedAt = Date.now()
  } catch (err) {
    console.error('[Platform] Failed to hydrate settings:', err instanceof Error ? err.message : err)
  }
}

export function getPlatformConfigSync(): PlatformConfig {
  return cachedConfig
}

export async function getPlatformConfig(forceRefresh = false): Promise<PlatformConfig> {
  if (isDbConfigured() && (forceRefresh || Date.now() - configHydratedAt > 15_000)) {
    await initPlatformConfig()
  }
  return cachedConfig
}

async function saveSettingKey(key: 'announcement' | 'maintenance', value: unknown): Promise<void> {
  if (isDbConfigured()) {
    const ready = await initDb()
    const pool = getDbPool()
    if (!ready || !pool) throw new Error('Database temporarily unavailable.')
    await pool.query(
      `INSERT INTO platform_settings (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, JSON.stringify(value)],
    )
    configHydratedAt = Date.now()
    return
  }
  persistLocalSettings()
}

export async function setAnnouncement(params: {
  active: boolean
  text: string
  tone?: AnnouncementTone
  linkText?: string
  linkUrl?: string
  actor: string
}): Promise<PlatformAnnouncement | null> {
  const cleanText = params.text.trim().slice(0, 220)
  const tone: AnnouncementTone =
    params.tone === 'success' || params.tone === 'warn' ? params.tone : 'info'
  const linkText = (params.linkText || '').trim().slice(0, 40) || undefined
  const rawUrl = (params.linkUrl || '').trim().slice(0, 200)
  const linkUrl =
    rawUrl && (rawUrl.startsWith('/') || rawUrl.startsWith('https://') || rawUrl.startsWith('http://'))
      ? rawUrl
      : undefined

  const next: PlatformAnnouncement | null =
    params.active && cleanText
      ? {
          active: true,
          text: cleanText,
          tone,
          linkText,
          linkUrl,
          updatedAt: new Date().toISOString(),
          updatedBy: params.actor,
        }
      : null

  cachedConfig = { ...cachedConfig, announcement: next }
  await saveSettingKey('announcement', next)
  return next
}

export async function setMaintenanceMode(params: {
  enabled: boolean
  message?: string
  actor: string
}): Promise<PlatformMaintenance> {
  const cleanMsg =
    (params.message || '').trim().slice(0, 220) || DEFAULT_CONFIG.maintenance.message
  const next: PlatformMaintenance = {
    enabled: Boolean(params.enabled),
    message: cleanMsg,
    updatedAt: new Date().toISOString(),
    updatedBy: params.actor,
  }
  cachedConfig = { ...cachedConfig, maintenance: next }
  await saveSettingKey('maintenance', next)
  return next
}

export async function recordAdminAudit(params: {
  actor: string
  action: string
  target?: string | null
  details?: string | null
}): Promise<AdminAuditEntry> {
  const entry: AdminAuditEntry = {
    id: `audit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    actor: params.actor,
    action: params.action,
    target: params.target ?? null,
    details: params.details ? params.details.slice(0, 240) : null,
    createdAt: new Date().toISOString(),
  }

  cachedAuditLogs = [entry, ...cachedAuditLogs].slice(0, 200)

  if (isDbConfigured()) {
    const ready = await initDb()
    const pool = getDbPool()
    if (ready && pool) {
      await pool
        .query(
          `INSERT INTO admin_audit_logs (id, actor, action, target, details, created_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [entry.id, entry.actor, entry.action, entry.target, entry.details, entry.createdAt],
        )
        .catch((err) => {
          console.error('[Audit] Failed to insert audit log:', err instanceof Error ? err.message : err)
        })
    }
  } else {
    persistLocalAudit()
  }

  return entry
}

export async function listAdminAuditLogs(limit = 100): Promise<AdminAuditEntry[]> {
  const safeLimit = Math.min(200, Math.max(1, limit))
  if (isDbConfigured()) {
    const ready = await initDb()
    const pool = getDbPool()
    if (ready && pool) {
      try {
        const res = await pool.query<{
          id: string
          actor: string
          action: string
          target: string | null
          details: string | null
          created_at: Date | string
        }>(
          `SELECT id, actor, action, target, details, created_at
           FROM admin_audit_logs
           ORDER BY created_at DESC
           LIMIT $1`,
          [safeLimit],
        )
        const logs = res.rows.map((r) => ({
          id: r.id,
          actor: r.actor,
          action: r.action,
          target: r.target ?? null,
          details: r.details ?? null,
          createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
        }))
        cachedAuditLogs = logs
        return logs
      } catch (err) {
        console.error('[Audit] Failed to load audit logs:', err instanceof Error ? err.message : err)
      }
    }
  }
  return cachedAuditLogs.slice(0, safeLimit)
}
