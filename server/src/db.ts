import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { Pool } from 'pg'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SERVER_DIR = path.resolve(__dirname, '..')
const WORKSPACE_ROOT = path.resolve(SERVER_DIR, '..')

// Load .env reliably regardless of cwd (mirrors coingecko.ts)
for (const envPath of [
  path.join(WORKSPACE_ROOT, '.env'),
  path.join(WORKSPACE_ROOT, 'web', '.env'),
  path.join(SERVER_DIR, '.env'),
]) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath })
  }
}

const RAW_DB_URL = (process.env.DATABASE_URL || '').trim()

/**
 * Strips query parameters that older libpq/pg parsers can choke on (like channel_binding)
 * while preserving SSL enforcement for Neon / hosted Postgres URLs.
 */
function normalizeConnectionString(raw: string): string {
  try {
    const parsed = new URL(raw)
    parsed.searchParams.delete('channel_binding')
    if (parsed.searchParams.get('sslmode') === 'require') {
      parsed.searchParams.set('sslmode', 'verify-full')
    }
    return parsed.toString()
  } catch {
    return raw
  }
}

let pool: Pool | null = null
let dbReady = false
let initPromise: Promise<boolean> | null = null

export function isDbConfigured(): boolean {
  return Boolean(RAW_DB_URL)
}

export function isDbReady(): boolean {
  return dbReady && pool !== null
}

export function getDbPool(): Pool | null {
  if (!RAW_DB_URL) return null
  if (!pool) {
    const connectionString = normalizeConnectionString(RAW_DB_URL)
    const isLocal = /@(localhost|127\.0\.0\.1)(:|\/)/i.test(connectionString)
    pool = new Pool({
      connectionString,
      ssl: isLocal ? undefined : { rejectUnauthorized: true },
      max: 6,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    })
    pool.on('error', (err) => {
      console.error('[DB] Unexpected Postgres pool error:', err.message)
    })
  }
  return pool
}

/**
 * Connects to Neon Postgres (when DATABASE_URL is configured) and creates the
 * users + portfolios tables automatically on startup. Safe to call multiple times.
 */
export async function initDb(): Promise<boolean> {
  if (!RAW_DB_URL) {
    console.log('[DB] DATABASE_URL not set; using local filesystem persistence in server/data/')
    return false
  }
  if (dbReady) return true
  if (initPromise) return initPromise

  initPromise = (async () => {
    const p = getDbPool()
    if (!p) return false
    try {
      await p.query(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          username_lower TEXT NOT NULL UNIQUE,
          salt TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          avatar TEXT NOT NULL DEFAULT 'pilot-jade',
          recovery_salt TEXT,
          recovery_hash TEXT,
          token_version INTEGER NOT NULL DEFAULT 1,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `)
      await p.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT NOT NULL DEFAULT 'pilot-jade';
      `)
      await p.query(`
        ALTER TABLE users ALTER COLUMN avatar SET DEFAULT 'pilot-jade';
      `)
      await p.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_salt TEXT;
      `)
      await p.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_hash TEXT;
      `)
      await p.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;
      `)
      await p.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS banned BOOLEAN NOT NULL DEFAULT FALSE;
      `)
      await p.query(`
        CREATE TABLE IF NOT EXISTS portfolios (
          session_id TEXT PRIMARY KEY,
          state JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `)
      await p.query(`
        CREATE TABLE IF NOT EXISTS platform_settings (
          key TEXT PRIMARY KEY,
          value JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `)
      await p.query(`
        CREATE TABLE IF NOT EXISTS admin_audit_logs (
          id TEXT PRIMARY KEY,
          actor TEXT NOT NULL,
          action TEXT NOT NULL,
          target TEXT,
          details TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `)
      dbReady = true
      console.log('[DB] Connected to Postgres and verified users + portfolios tables')
      return true
    } catch (err) {
      dbReady = false
      console.error('[DB] Failed to initialize Postgres:', err instanceof Error ? err.message : err)
      return false
    } finally {
      initPromise = null
    }
  })()

  return initPromise
}
