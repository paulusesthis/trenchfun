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

export type PublicUser = {
  id: string
  username: string
  avatar: string
  createdAt: string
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
      'SELECT id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, created_at FROM users',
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
    if (payload.v !== cached.tokenVersion) return null
    return toPublicUser(cached)
  }
  if (isDbConfigured()) {
    return { id: payload.sub, username: payload.u, avatar: DEFAULT_AVATAR, createdAt: '' }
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
    if (payload.v !== cached.tokenVersion) return { status: 'unauthorized' }
    return { status: 'ok', user: toPublicUser(cached) }
  }

  if (!isDbConfigured()) return { status: 'unauthorized' }
  const ready = await initDb()
  const pool = getDbPool()
  if (!ready || !pool) return { status: 'unavailable' }

  try {
    const res = await pool.query<DbUserRow>(
      'SELECT id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, created_at FROM users WHERE id = $1 LIMIT 1',
      [payload.sub],
    )
    const row = res.rows[0]
    if (!row) return { status: 'unauthorized' }
    const hydrated = rowToStoredUser(row)
    cacheUser(hydrated)
    if (payload.v !== hydrated.tokenVersion) return { status: 'unauthorized' }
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
      'SELECT id, username, username_lower, salt, password_hash, avatar, recovery_salt, recovery_hash, token_version, created_at FROM users WHERE username_lower = $1 LIMIT 1',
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
