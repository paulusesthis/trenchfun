import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { getDbPool, initDb, isDbConfigured } from './db.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '..', 'data')
const USERS_FILE = path.join(DATA_DIR, 'users.json')
const SECRET_FILE = path.join(DATA_DIR, '.auth_secret')

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000 // 30 days
const USERNAME_RE = /^[a-zA-Z0-9_-]{3,24}$/
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const DUMMY_SALT = '00112233445566778899aabbccddeeff'
const DUMMY_HASH = '0'.repeat(128)

export const ALLOWED_AVATARS = [
  'pilot-jade',
  'pilot-sniper',
  'pilot-cyber',
  'pilot-gold',
  'pilot-phantom',
  'pilot-crimson',
  'pilot-astro',
  'pilot-acid',
  'pilot-rose',
  'pilot-frost',
  'pilot-ronin',
  'pilot-nova',
] as const

const ALLOWED_AVATAR_SET = new Set<string>(ALLOWED_AVATARS)
export const DEFAULT_AVATAR = 'pilot-jade'

export function normalizeAvatar(raw: unknown): string {
  const s = String(raw ?? '').trim()
  return ALLOWED_AVATAR_SET.has(s) ? s : DEFAULT_AVATAR
}

/** Generates a human-readable 60-bit recovery code like TF-4K9M-X2P7-8Q3R. */
function generateRecoveryCode(): string {
  const bytes = crypto.randomBytes(12)
  let chars = ''
  for (let i = 0; i < 12; i += 1) {
    chars += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length]
  }
  return `TF-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`
}

/** Normalizes user-entered recovery code (case-insensitive, ignores spaces/hyphens and optional TF prefix). */
function normalizeRecoveryInput(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  return cleaned.startsWith('TF') && cleaned.length === 14 ? cleaned.slice(2) : cleaned
}

const DEFAULT_ADMIN_USERNAMES = ['tunmitests', 'paulusesthis', 'ddking']

function buildAdminSet(): Set<string> {
  const set = new Set<string>(DEFAULT_ADMIN_USERNAMES.map((u) => u.toLowerCase()))
  const fromEnv = (process.env.ADMIN_USERNAMES || '').trim()
  if (fromEnv) {
    for (const part of fromEnv.split(',')) {
      const clean = part.trim().toLowerCase().replace(/^@/, '')
      if (clean) set.add(clean)
    }
  }
  return set
}

export function isAdminUsername(username?: string | null): boolean {
  if (!username) return false
  const clean = username.trim().toLowerCase().replace(/^@/, '')
  return buildAdminSet().has(clean)
}

export type PublicUser = {
  id: string
  username: string
  avatar: string
  createdAt: string
  isAdmin?: boolean
}

export type AdminUserRecord = {
  id: string
  username: string
  avatar: string
  createdAt: string
  banned: boolean
  isAdmin: boolean
}

type StoredUser = {
  id: string
  username: string
  usernameLower: string
  salt: string
  passwordHash: string
  avatar: string
  recoverySalt: string | null
  recoveryHash: string | null
  tokenVersion: number
  banned: boolean
  createdAt: string
}

type DbUserRow = {
  id: string
  username: string
  username_lower: string
  salt: string
  password_hash: string
  avatar: string | null
  recovery_salt: string | null
  recovery_hash: string | null
  token_version: number | null
  banned?: boolean | null
  created_at: Date | string
}

type TokenPayload = {
  sub: string
  u: string
  exp: number
  v: number
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
}

function loadOrCreateSecret(): string {
  const fromEnv = (process.env.AUTH_SECRET || '').trim()
  if (fromEnv.length >= 16) return fromEnv

  if (isDbConfigured()) {
    console.warn(
      '[Auth] WARNING: AUTH_SECRET env var is missing or under 16 chars while DATABASE_URL is set. ' +
        'Set AUTH_SECRET in production so login tokens remain valid across deploys.',
    )
  }

  ensureDataDir()
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const existing = fs.readFileSync(SECRET_FILE, 'utf8').trim()
      if (existing.length >= 32) return existing
    }
  } catch {
    // Fallback to generating a fresh secret
  }

  const generated = crypto.randomBytes(32).toString('hex')
  try {
    fs.writeFileSync(SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 })
  } catch {
    // Non-fatal in read-only environments
  }
  return generated
}

const AUTH_SECRET = loadOrCreateSecret()

const usersByLower = new Map<string, StoredUser>()
const usersById = new Map<string, StoredUser>()

function cacheUser(u: StoredUser) {
  usersByLower.set(u.usernameLower, u)
  usersById.set(u.id, u)
}

function rowToStoredUser(row: DbUserRow): StoredUser {
  return {
    id: row.id,
    username: row.username,
    usernameLower: row.username_lower,
    salt: row.salt,
    passwordHash: row.password_hash,
    avatar: normalizeAvatar(row.avatar),
    recoverySalt: row.recovery_salt ?? null,
    recoveryHash: row.recovery_hash ?? null,
    tokenVersion: typeof row.token_version === 'number' && row.token_version >= 1 ? row.token_version : 1,
    banned: row.banned === true,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  }
}

function loadUsersFromDisk() {
  if (isDbConfigured()) return
  try {
    if (!fs.existsSync(USERS_FILE)) return
    const parsed = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')) as { users?: Partial<StoredUser>[] }
    if (!Array.isArray(parsed?.users)) return
    for (const u of parsed.users) {
      if (u && typeof u.id === 'string' && typeof u.usernameLower === 'string' && typeof u.passwordHash === 'string') {
        cacheUser({
          id: u.id,
          username: typeof u.username === 'string' ? u.username : u.usernameLower,
          usernameLower: u.usernameLower,
          salt: typeof u.salt === 'string' ? u.salt : '',
          passwordHash: u.passwordHash,
          avatar: normalizeAvatar(u.avatar),
          recoverySalt: typeof u.recoverySalt === 'string' ? u.recoverySalt : null,
          recoveryHash: typeof u.recoveryHash === 'string' ? u.recoveryHash : null,
          tokenVersion: typeof u.tokenVersion === 'number' && u.tokenVersion >= 1 ? u.tokenVersion : 1,
          banned: u.banned === true,
          createdAt: typeof u.createdAt === 'string' ? u.createdAt : '',
        })
      }
    }
  } catch {
    // Start cleanly if file is missing or unreadable
  }
}

function persistUsersToDisk() {
  if (isDbConfigured()) return
  try {
    ensureDataDir()
    const payload = JSON.stringify({ users: Array.from(usersById.values()) }, null, 2)
    const tmp = `${USERS_FILE}.tmp`
    fs.writeFileSync(tmp, payload, 'utf8')
    fs.renameSync(tmp, USERS_FILE)
  } catch {
    // Keep serving from memory if disk write fails
  }
}

loadUsersFromDisk()

/** Preloads existing accounts from Neon Postgres into memory on boot. */
export async function initAuth(): Promise<void> {
  if (!isDbConfigured()) return
  const ready = await initDb()
  if (!ready) return
  const pool = getDbPool()
  if (!pool) return

  try {
    const res = await pool.query<DbUserRow>(
      'SELECT id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, banned, created_at FROM users',
    )
    for (const row of res.rows) {
      cacheUser(rowToStoredUser(row))
    }
    console.log(`[Auth] Hydrated ${res.rows.length} user account(s) from Postgres`)
  } catch (err) {
    console.error('[Auth] Failed to preload users from Postgres:', err instanceof Error ? err.message : err)
  }
}

function toPublicUser(u: StoredUser): PublicUser {
  return {
    id: u.id,
    username: u.username,
    avatar: normalizeAvatar(u.avatar),
    createdAt: u.createdAt,
    isAdmin: isAdminUsername(u.username),
  }
}

function scryptAsync(secret: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(secret, salt, 64, (err, derivedKey) => {
      if (err) reject(err)
      else resolve(derivedKey)
    })
  })
}

async function hashSecret(secret: string, salt: string): Promise<string> {
  const derived = await scryptAsync(secret, salt)
  return derived.toString('hex')
}

async function verifySecret(secret: string, salt: string, expectedHex: string): Promise<boolean> {
  try {
    const derived = await scryptAsync(secret, salt)
    const expected = Buffer.from(expectedHex, 'hex')
    if (derived.length !== expected.length) return false
    return crypto.timingSafeEqual(derived, expected)
  } catch {
    return false
  }
}

function signToken(user: StoredUser): string {
  const payload: TokenPayload = {
    sub: user.id,
    u: user.username,
    exp: Date.now() + TOKEN_TTL_MS,
    v: user.tokenVersion,
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url')
  return `${encoded}.${sig}`
}

function decodeSignedToken(token?: string | null): TokenPayload | null {
  if (!token) return null
  const trimmed = token.trim()
  const dotIdx = trimmed.indexOf('.')
  if (dotIdx <= 0) return null

  const encoded = trimmed.slice(0, dotIdx)
  const providedSig = trimmed.slice(dotIdx + 1)
  if (!encoded || !providedSig) return null

  const expectedSig = crypto.createHmac('sha256', AUTH_SECRET).update(encoded).digest('base64url')
  const providedBuf = Buffer.from(providedSig, 'utf8')
  const expectedBuf = Buffer.from(expectedSig, 'utf8')
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<TokenPayload>
    if (!payload.sub || !payload.u || typeof payload.exp !== 'number' || payload.exp <= Date.now()) {
      return null
    }
    const v = typeof payload.v === 'number' && payload.v >= 1 ? payload.v : 1
    return { sub: payload.sub, u: payload.u, exp: payload.exp, v }
  } catch {
    return null
  }
}

export function verifyAuthToken(token?: string | null): PublicUser | null {
  const payload = decodeSignedToken(token)
  if (!payload) return null
  const cached = usersById.get(payload.sub)
  if (cached) {
    if (cached.banned || payload.v !== cached.tokenVersion) return null
    return toPublicUser(cached)
  }
  if (isDbConfigured()) {
    return {
      id: payload.sub,
      username: payload.u,
      avatar: DEFAULT_AVATAR,
      createdAt: '',
      isAdmin: isAdminUsername(payload.u),
    }
  }
  return null
}

export type StrictAuthResult =
  | { status: 'ok'; user: PublicUser }
  | { status: 'unauthorized' }
  | { status: 'unavailable' }

/**
 * Verifies token signature and confirms the user row exists in Postgres and matches token_version.
 * Distinguishes transient DB outages ('unavailable' -> 503) from invalid tokens/missing users ('unauthorized' -> 401)
 * so a momentary Neon cold-start never logs a signed-in user out.
 */
export async function verifyAuthTokenStrict(token?: string | null): Promise<StrictAuthResult> {
  const payload = decodeSignedToken(token)
  if (!payload) return { status: 'unauthorized' }
  const cached = usersById.get(payload.sub)
  if (cached) {
    if (cached.banned || payload.v !== cached.tokenVersion) return { status: 'unauthorized' }
    return { status: 'ok', user: toPublicUser(cached) }
  }

  if (!isDbConfigured()) return { status: 'unauthorized' }
  const ready = await initDb()
  const pool = getDbPool()
  if (!ready || !pool) return { status: 'unavailable' }

  try {
    const res = await pool.query<DbUserRow>(
      'SELECT id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, banned, created_at FROM users WHERE id = $1 LIMIT 1',
      [payload.sub],
    )
    const row = res.rows[0]
    if (!row) return { status: 'unauthorized' }
    const hydrated = rowToStoredUser(row)
    cacheUser(hydrated)
    if (hydrated.banned || payload.v !== hydrated.tokenVersion) return { status: 'unauthorized' }
    return { status: 'ok', user: toPublicUser(hydrated) }
  } catch (err) {
    console.error('[Auth] Strict verify Postgres error:', err instanceof Error ? err.message : err)
    return { status: 'unavailable' }
  }
}

export function userSessionId(userId: string): string {
  return `user_${userId}`
}

async function findStoredUserByLower(lower: string): Promise<{ user: StoredUser | null; dbError: boolean }> {
  const cached = usersByLower.get(lower)
  if (cached) return { user: cached, dbError: false }
  if (!isDbConfigured()) return { user: null, dbError: false }

  const ready = await initDb()
  const pool = getDbPool()
  if (!ready || !pool) return { user: null, dbError: true }

  try {
    const res = await pool.query<DbUserRow>(
      'SELECT id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, banned, created_at FROM users WHERE username_lower = $1 LIMIT 1',
      [lower],
    )
    const row = res.rows[0]
    if (!row) return { user: null, dbError: false }
    const hydrated = rowToStoredUser(row)
    cacheUser(hydrated)
    return { user: hydrated, dbError: false }
  } catch (err) {
    console.error('[Auth] User lookup Postgres error:', err instanceof Error ? err.message : err)
    return { user: null, dbError: true }
  }
}

export async function signupUser(rawUsername: unknown, rawPassword: unknown, rawAvatar?: unknown): Promise<
  | { ok: true; user: PublicUser; token: string; recoveryCode: string }
  | { ok: false; status: number; error: string }
> {
  const username = String(rawUsername ?? '').trim()
  const password = String(rawPassword ?? '')
  const avatar = normalizeAvatar(rawAvatar)

  if (!USERNAME_RE.test(username)) {
    return {
      ok: false,
      status: 400,
      error: 'Username must be 3 to 24 characters (letters, numbers, underscores, or hyphens).',
    }
  }
  if (password.length < 6) {
    return {
      ok: false,
      status: 400,
      error: 'Password must be at least 6 characters.',
    }
  }
  if (password.length > 128) {
    return {
      ok: false,
      status: 400,
      error: 'Password must be 128 characters or fewer.',
    }
  }

  const lower = username.toLowerCase()
  const salt = crypto.randomBytes(16).toString('hex')
  const recoveryCode = generateRecoveryCode()
  const recoverySalt = crypto.randomBytes(16).toString('hex')
  const [passwordHash, recoveryHash] = await Promise.all([
    hashSecret(password, salt),
    hashSecret(normalizeRecoveryInput(recoveryCode), recoverySalt),
  ])

  const user: StoredUser = {
    id: crypto.randomBytes(9).toString('hex'),
    username,
    usernameLower: lower,
    salt,
    passwordHash,
    avatar,
    recoverySalt,
    recoveryHash,
    tokenVersion: 1,
    banned: false,
    createdAt: new Date().toISOString(),
  }

  if (isDbConfigured()) {
    const ready = await initDb()
    const pool = getDbPool()
    if (!ready || !pool) {
      return {
        ok: false,
        status: 503,
        error: 'Database is temporarily unavailable. Please try again in a moment.',
      }
    }
    try {
      const insert = await pool.query<{ id: string }>(
        `INSERT INTO users (id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (username_lower) DO NOTHING
         RETURNING id`,
        [
          user.id,
          user.username,
          user.usernameLower,
          user.salt,
          user.passwordHash,
          user.avatar,
          user.recoverySalt,
          user.recoveryHash,
          user.tokenVersion,
          user.createdAt,
        ],
      )
      if (insert.rowCount === 0) {
        return {
          ok: false,
          status: 409,
          error: 'That username is already taken.',
        }
      }
      cacheUser(user)
      return {
        ok: true,
        user: toPublicUser(user),
        token: signToken(user),
        recoveryCode,
      }
    } catch (err) {
      console.error('[Auth] Signup Postgres error:', err instanceof Error ? err.message : err)
      return {
        ok: false,
        status: 500,
        error: 'Could not create your account right now. Please try again.',
      }
    }
  }

  if (usersByLower.has(lower)) {
    return {
      ok: false,
      status: 409,
      error: 'That username is already taken.',
    }
  }

  cacheUser(user)
  persistUsersToDisk()

  return {
    ok: true,
    user: toPublicUser(user),
    token: signToken(user),
    recoveryCode,
  }
}

export async function loginUser(rawUsername: unknown, rawPassword: unknown): Promise<
  | { ok: true; user: PublicUser; token: string }
  | { ok: false; status: number; error: string }
> {
  const username = String(rawUsername ?? '').trim()
  const password = String(rawPassword ?? '')

  if (!username || !password) {
    return {
      ok: false,
      status: 400,
      error: 'Enter both your username and password.',
    }
  }

  const { user, dbError } = await findStoredUserByLower(username.toLowerCase())
  if (dbError) {
    return {
      ok: false,
      status: 503,
      error: 'Could not reach the account database. Please try again.',
    }
  }

  const valid = user
    ? await verifySecret(password, user.salt, user.passwordHash)
    : await verifySecret(password, DUMMY_SALT, DUMMY_HASH)

  if (!user || !valid) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid username or password.',
    }
  }
  if (user.banned) {
    return {
      ok: false,
      status: 403,
      error: 'This account has been suspended.',
    }
  }

  return {
    ok: true,
    user: toPublicUser(user),
    token: signToken(user),
  }
}

/**
 * Resets a user's password using their recovery code, automatically rotating the recovery code
 * to a brand-new single-use value and returning a fresh login token.
 */
export async function resetPasswordWithRecoveryCode(
  rawUsername: unknown,
  rawRecoveryCode: unknown,
  rawNewPassword: unknown,
): Promise<
  | { ok: true; user: PublicUser; token: string; recoveryCode: string }
  | { ok: false; status: number; error: string }
> {
  const username = String(rawUsername ?? '').trim()
  const normalizedCode = normalizeRecoveryInput(rawRecoveryCode)
  const newPassword = String(rawNewPassword ?? '')

  if (!username || normalizedCode.length < 8) {
    return {
      ok: false,
      status: 400,
      error: 'Enter your username and full recovery code.',
    }
  }
  if (newPassword.length < 6) {
    return {
      ok: false,
      status: 400,
      error: 'New password must be at least 6 characters.',
    }
  }
  if (newPassword.length > 128) {
    return {
      ok: false,
      status: 400,
      error: 'New password must be 128 characters or fewer.',
    }
  }

  const { user, dbError } = await findStoredUserByLower(username.toLowerCase())
  if (dbError) {
    return {
      ok: false,
      status: 503,
      error: 'Could not reach the account database. Please try again.',
    }
  }

  const hasRecovery = Boolean(user && user.recoverySalt && user.recoveryHash)
  const recoveryValid = hasRecovery
    ? await verifySecret(normalizedCode, user!.recoverySalt!, user!.recoveryHash!)
    : await verifySecret(normalizedCode, DUMMY_SALT, DUMMY_HASH)

  if (!user || !hasRecovery || !recoveryValid) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid username or recovery code.',
    }
  }
  if (user.banned) {
    return {
      ok: false,
      status: 403,
      error: 'This account has been suspended.',
    }
  }

  const newSalt = crypto.randomBytes(16).toString('hex')
  const nextRecoveryCode = generateRecoveryCode()
  const nextRecoverySalt = crypto.randomBytes(16).toString('hex')
  const [newPasswordHash, nextRecoveryHash] = await Promise.all([
    hashSecret(newPassword, newSalt),
    hashSecret(normalizeRecoveryInput(nextRecoveryCode), nextRecoverySalt),
  ])

  if (isDbConfigured()) {
    const ready = await initDb()
    const pool = getDbPool()
    if (!ready || !pool) {
      return { ok: false, status: 503, error: 'Database is temporarily unavailable.' }
    }
    try {
      const res = await pool.query<DbUserRow>(
        `UPDATE users
         SET salt = $1,
             password_hash = $2,
             recovery_salt = $3,
             recovery_hash = $4,
             token_version = COALESCE(token_version, 1) + 1
         WHERE id = $5
         RETURNING id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, created_at`,
        [newSalt, newPasswordHash, nextRecoverySalt, nextRecoveryHash, user.id],
      )
      const row = res.rows[0]
      if (!row) return { ok: false, status: 404, error: 'Account not found.' }
      const updated = rowToStoredUser(row)
      cacheUser(updated)
      return {
        ok: true,
        user: toPublicUser(updated),
        token: signToken(updated),
        recoveryCode: nextRecoveryCode,
      }
    } catch (err) {
      console.error('[Auth] Reset password Postgres error:', err instanceof Error ? err.message : err)
      return { ok: false, status: 500, error: 'Could not reset your password right now.' }
    }
  }

  const updated: StoredUser = {
    ...user,
    salt: newSalt,
    passwordHash: newPasswordHash,
    recoverySalt: nextRecoverySalt,
    recoveryHash: nextRecoveryHash,
    tokenVersion: user.tokenVersion + 1,
  }
  cacheUser(updated)
  persistUsersToDisk()
  return {
    ok: true,
    user: toPublicUser(updated),
    token: signToken(updated),
    recoveryCode: nextRecoveryCode,
  }
}

/** Generates and stores a brand-new recovery code for a signed-in user (replacing any previous code). */
export async function regenerateRecoveryCode(userId: string): Promise<
  | { ok: true; recoveryCode: string }
  | { ok: false; status: number; error: string }
> {
  const recoveryCode = generateRecoveryCode()
  const recoverySalt = crypto.randomBytes(16).toString('hex')
  const recoveryHash = await hashSecret(normalizeRecoveryInput(recoveryCode), recoverySalt)

  if (isDbConfigured()) {
    const ready = await initDb()
    const pool = getDbPool()
    if (!ready || !pool) {
      return { ok: false, status: 503, error: 'Database is temporarily unavailable.' }
    }
    try {
      const res = await pool.query<DbUserRow>(
        `UPDATE users
         SET recovery_salt = $1, recovery_hash = $2
         WHERE id = $3
         RETURNING id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, created_at`,
        [recoverySalt, recoveryHash, userId],
      )
      const row = res.rows[0]
      if (!row) return { ok: false, status: 404, error: 'Account not found.' }
      cacheUser(rowToStoredUser(row))
      return { ok: true, recoveryCode }
    } catch (err) {
      console.error('[Auth] Regenerate recovery code Postgres error:', err instanceof Error ? err.message : err)
      return { ok: false, status: 500, error: 'Could not generate a recovery code right now.' }
    }
  }

  const cached = usersById.get(userId)
  if (!cached) return { ok: false, status: 404, error: 'Account not found.' }
  cached.recoverySalt = recoverySalt
  cached.recoveryHash = recoveryHash
  cacheUser(cached)
  persistUsersToDisk()
  return { ok: true, recoveryCode }
}

export async function updateUserAvatar(userId: string, rawAvatar: unknown): Promise<
  | { ok: true; user: PublicUser }
  | { ok: false; status: number; error: string }
> {
  const avatar = String(rawAvatar ?? '').trim()
  if (!ALLOWED_AVATAR_SET.has(avatar)) {
    return { ok: false, status: 400, error: 'Invalid avatar selection.' }
  }

  if (isDbConfigured()) {
    const ready = await initDb()
    const pool = getDbPool()
    if (!ready || !pool) {
      return { ok: false, status: 503, error: 'Database is temporarily unavailable.' }
    }
    try {
      const res = await pool.query<DbUserRow>(
        `UPDATE users SET avatar = $1 WHERE id = $2
         RETURNING id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, created_at`,
        [avatar, userId],
      )
      const row = res.rows[0]
      if (!row) {
        return { ok: false, status: 404, error: 'Account not found.' }
      }
      const updated = rowToStoredUser(row)
      cacheUser(updated)
      return { ok: true, user: toPublicUser(updated) }
    } catch (err) {
      console.error('[Auth] Avatar update Postgres error:', err instanceof Error ? err.message : err)
      return { ok: false, status: 500, error: 'Could not update avatar right now.' }
    }
  }

  const cached = usersById.get(userId)
  if (!cached) {
    return { ok: false, status: 404, error: 'Account not found.' }
  }
  cached.avatar = avatar
  cacheUser(cached)
  persistUsersToDisk()
  return { ok: true, user: toPublicUser(cached) }
}

/** Returns all registered user accounts (refreshing from Postgres when configured) for the Admin Console. */
export async function listAllUsersForAdmin(): Promise<AdminUserRecord[]> {
  if (isDbConfigured()) {
    const ready = await initDb()
    const pool = getDbPool()
    if (ready && pool) {
      const res = await pool.query<DbUserRow>(
        'SELECT id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, banned, created_at FROM users ORDER BY created_at DESC',
      )
      const freshIds = new Set<string>()
      for (const row of res.rows) {
        const stored = rowToStoredUser(row)
        freshIds.add(stored.id)
        cacheUser(stored)
      }
      for (const [id, existing] of Array.from(usersById.entries())) {
        if (!freshIds.has(id)) {
          usersById.delete(id)
          usersByLower.delete(existing.usernameLower)
        }
      }
    }
  }

  return Array.from(usersById.values())
    .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0))
    .map((u) => ({
      id: u.id,
      username: u.username,
      avatar: normalizeAvatar(u.avatar),
      createdAt: u.createdAt,
      banned: u.banned === true,
      isAdmin: isAdminUsername(u.username),
    }))
}

/** Suspends or unsuspends an account and revokes active tokens immediately. */
export async function setUserBannedByAdmin(
  targetUserId: string,
  banned: boolean,
): Promise<{ ok: true; user: AdminUserRecord } | { ok: false; status: number; error: string }> {
  const target = usersById.get(targetUserId)
  if (target && isAdminUsername(target.username)) {
    return { ok: false, status: 400, error: 'Admin accounts cannot be suspended.' }
  }

  if (isDbConfigured()) {
    const ready = await initDb()
    const pool = getDbPool()
    if (!ready || !pool) return { ok: false, status: 503, error: 'Database is temporarily unavailable.' }
    try {
      const check = await pool.query<{ username: string }>('SELECT username FROM users WHERE id = $1 LIMIT 1', [
        targetUserId,
      ])
      if (!check.rows[0]) return { ok: false, status: 404, error: 'User not found.' }
      if (isAdminUsername(check.rows[0].username)) {
        return { ok: false, status: 400, error: 'Admin accounts cannot be suspended.' }
      }
      const res = await pool.query<DbUserRow>(
        `UPDATE users
         SET banned = $1,
             token_version = COALESCE(token_version, 1) + 1
         WHERE id = $2
         RETURNING id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, banned, created_at`,
        [banned, targetUserId],
      )
      const row = res.rows[0]
      if (!row) return { ok: false, status: 404, error: 'User not found.' }
      const updated = rowToStoredUser(row)
      cacheUser(updated)
      return {
        ok: true,
        user: {
          id: updated.id,
          username: updated.username,
          avatar: updated.avatar,
          createdAt: updated.createdAt,
          banned: updated.banned,
          isAdmin: isAdminUsername(updated.username),
        },
      }
    } catch (err) {
      console.error('[Auth] Admin ban Postgres error:', err instanceof Error ? err.message : err)
      return { ok: false, status: 500, error: 'Could not update account status.' }
    }
  }

  if (!target) return { ok: false, status: 404, error: 'User not found.' }
  target.banned = banned
  target.tokenVersion += 1
  cacheUser(target)
  persistUsersToDisk()
  return {
    ok: true,
    user: {
      id: target.id,
      username: target.username,
      avatar: target.avatar,
      createdAt: target.createdAt,
      banned: target.banned,
      isAdmin: isAdminUsername(target.username),
    },
  }
}

/** Permanently deletes a non-admin user account. */
export async function deleteUserByAdmin(
  targetUserId: string,
): Promise<{ ok: true; username: string } | { ok: false; status: number; error: string }> {
  const cached = usersById.get(targetUserId)
  if (cached && isAdminUsername(cached.username)) {
    return { ok: false, status: 400, error: 'Admin accounts cannot be deleted.' }
  }

  if (isDbConfigured()) {
    const ready = await initDb()
    const pool = getDbPool()
    if (!ready || !pool) return { ok: false, status: 503, error: 'Database is temporarily unavailable.' }
    try {
      const check = await pool.query<{ username: string; username_lower: string }>(
        'SELECT username, username_lower FROM users WHERE id = $1 LIMIT 1',
        [targetUserId],
      )
      const row = check.rows[0]
      if (!row) return { ok: false, status: 404, error: 'User not found.' }
      if (isAdminUsername(row.username)) {
        return { ok: false, status: 400, error: 'Admin accounts cannot be deleted.' }
      }
      await pool.query('DELETE FROM users WHERE id = $1', [targetUserId])
      usersById.delete(targetUserId)
      usersByLower.delete(row.username_lower)
      return { ok: true, username: row.username }
    } catch (err) {
      console.error('[Auth] Admin delete Postgres error:', err instanceof Error ? err.message : err)
      return { ok: false, status: 500, error: 'Could not delete user account.' }
    }
  }

  if (!cached) return { ok: false, status: 404, error: 'User not found.' }
  usersById.delete(targetUserId)
  usersByLower.delete(cached.usernameLower)
  persistUsersToDisk()
  return { ok: true, username: cached.username }
}

/**
 * Admin support recovery: generates a fresh recovery code for a locked-out user,
 * and optionally sets a new password while invalidating previous login sessions.
 */
export async function adminResetUserAccess(
  targetUserId: string,
  rawNewPassword?: unknown,
): Promise<
  | { ok: true; username: string; recoveryCode: string; passwordUpdated: boolean }
  | { ok: false; status: number; error: string }
> {
  const newPassword = typeof rawNewPassword === 'string' ? rawNewPassword : ''
  if (newPassword.length > 0 && newPassword.length < 6) {
    return { ok: false, status: 400, error: 'New password must be at least 6 characters (or leave blank).' }
  }
  if (newPassword.length > 128) {
    return { ok: false, status: 400, error: 'New password must be 128 characters or fewer.' }
  }

  const recoveryCode = generateRecoveryCode()
  const recoverySalt = crypto.randomBytes(16).toString('hex')
  const recoveryHash = await hashSecret(normalizeRecoveryInput(recoveryCode), recoverySalt)
  const passwordUpdated = newPassword.length >= 6
  const nextSalt = passwordUpdated ? crypto.randomBytes(16).toString('hex') : null
  const nextPasswordHash = passwordUpdated && nextSalt ? await hashSecret(newPassword, nextSalt) : null

  if (isDbConfigured()) {
    const ready = await initDb()
    const pool = getDbPool()
    if (!ready || !pool) return { ok: false, status: 503, error: 'Database is temporarily unavailable.' }
    try {
      const res =
        passwordUpdated && nextSalt && nextPasswordHash
          ? await pool.query<DbUserRow>(
              `UPDATE users
               SET salt = $1,
                   password_hash = $2,
                   recovery_salt = $3,
                   recovery_hash = $4,
                   token_version = COALESCE(token_version, 1) + 1
               WHERE id = $5
               RETURNING id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, banned, created_at`,
              [nextSalt, nextPasswordHash, recoverySalt, recoveryHash, targetUserId],
            )
          : await pool.query<DbUserRow>(
              `UPDATE users
               SET recovery_salt = $1,
                   recovery_hash = $2
               WHERE id = $3
               RETURNING id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, banned, created_at`,
              [recoverySalt, recoveryHash, targetUserId],
            )
      const row = res.rows[0]
      if (!row) return { ok: false, status: 404, error: 'User not found.' }
      const updated = rowToStoredUser(row)
      cacheUser(updated)
      return { ok: true, username: updated.username, recoveryCode, passwordUpdated }
    } catch (err) {
      console.error('[Auth] Admin reset access Postgres error:', err instanceof Error ? err.message : err)
      return { ok: false, status: 500, error: 'Could not reset user credentials.' }
    }
  }

  const cached = usersById.get(targetUserId)
  if (!cached) return { ok: false, status: 404, error: 'User not found.' }
  cached.recoverySalt = recoverySalt
  cached.recoveryHash = recoveryHash
  if (passwordUpdated && nextSalt && nextPasswordHash) {
    cached.salt = nextSalt
    cached.passwordHash = nextPasswordHash
    cached.tokenVersion += 1
  }
  cacheUser(cached)
  persistUsersToDisk()
  return { ok: true, username: cached.username, recoveryCode, passwordUpdated }
}
