import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { LivePool, RiskLevel } from './coingecko.js'
import { buildTradeAutopsy, type TradeAutopsy } from './autopsy.js'
import { getDbPool, initDb, isDbConfigured } from './db.js'
import {
  STARTING_FUNDED_SOL,
  TRADER_LEVELS,
  buildLevelSnapshot,
  type TraderLevelSnapshot,
} from './levels.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '..', 'data')
const SESSIONS_DIR = path.join(DATA_DIR, 'sessions')
const DEFAULT_STATE_FILE = path.join(DATA_DIR, 'portfolio.json')
const MAX_SESSIONS = 500

function normalizeSessionId(raw?: string): string {
  const clean = String(raw || '').trim()
  if (!clean || clean === 'default') return 'default'
  const safe = clean.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
  return safe.length >= 6 ? safe : 'default'
}

function stateFileFor(sessionId: string): string {
  return sessionId === 'default' ? DEFAULT_STATE_FILE : path.join(SESSIONS_DIR, `${sessionId}.json`)
}

export type PaperPosition = {
  symbol: string
  name?: string
  imageUrl?: string | null
  poolAddress: string
  baseTokenAddress: string
  tokens: number
  costSol: number
  entryPrice: number
  entryImpactPct?: number
  entryReserveUsd?: number
  entryRisk?: RiskLevel
  entryGtScore?: number | null
  locked: boolean
  openedAt: string
}

export type ClosedTrade = {
  id: string
  symbol: string
  name?: string
  imageUrl?: string | null
  poolAddress: string
  side: 'buy' | 'sell'
  sizeSol: number
  entryPrice: number
  exitPrice: number
  pnlSol: number
  pnlPct: number
  entryImpactPct?: number
  exitImpactPct?: number
  autopsy?: TradeAutopsy
  closedAt: string
}

export type TradeFillRecord = {
  id: string
  poolAddress: string
  symbol: string
  side: 'buy' | 'sell'
  sol: number
  price: number
  timestamp: number // Unix seconds
}

export type LevelClaimRecord = {
  id: string
  level: number
  title: string
  rewardSol: number
  claimedAt: string
}

export type DuelBotId = 'quant' | 'degen' | 'whale'

export const DUEL_DURATION_MS = 5 * 60_000
export const DUEL_MIN_TRADE_SOL = 0.5
export const DUEL_REWARD_COOLDOWN_MS = 24 * 60 * 60_000
export const DUEL_BOUNTIES: Record<DuelBotId, { name: string; rewardSol: number; difficulty: 'Easy' | 'Medium' | 'Hard' }> = {
  degen: { name: 'The Degen', rewardSol: 10, difficulty: 'Easy' },
  whale: { name: 'The Whale', rewardSol: 15, difficulty: 'Medium' },
  quant: { name: 'The Quant', rewardSol: 25, difficulty: 'Hard' },
}

export type StoredBotDuel = {
  id: string
  rivalId: DuelBotId
  startedAt: number
  endsAt: number
  userStartPnl: number
  rivalStartPnl: number
  qualifyingTrades: number
  rewardSol: number
  claimed: boolean
}

type PortfolioState = {
  balanceSol: number
  totalFundedSol: number
  totalVolumeSol: number
  claimedLevels: number[]
  levelClaims: LevelClaimRecord[]
  positions: PaperPosition[]
  history: ClosedTrade[]
  fills: TradeFillRecord[]
  activeDuel?: StoredBotDuel | null
  duelWins?: number
  duelCooldowns?: Partial<Record<DuelBotId, number>>
}

const DEFAULT_STATE: PortfolioState = {
  balanceSol: STARTING_FUNDED_SOL,
  totalFundedSol: STARTING_FUNDED_SOL,
  totalVolumeSol: 0,
  claimedLevels: [1],
  levelClaims: [],
  positions: [],
  history: [],
  fills: [],
  activeDuel: null,
  duelWins: 0,
  duelCooldowns: {},
}

function hydrateState(parsed: Partial<PortfolioState>): PortfolioState {
  if (typeof parsed.balanceSol === 'number' && Array.isArray(parsed.positions)) {
    const positions = parsed.positions
    const history = Array.isArray(parsed.history) ? parsed.history : []
    let fills: TradeFillRecord[] = Array.isArray(parsed.fills) ? parsed.fills : []
    // Backfill markers from existing open positions & closed trades if fills log was empty
    if (fills.length === 0 && (positions.length > 0 || history.length > 0)) {
      const seeded: TradeFillRecord[] = []
      for (const p of positions) {
        const ts = Math.floor((Date.parse(p.openedAt) || Date.now()) / 1000)
        seeded.push({
          id: `seed-buy-${p.poolAddress}-${ts}`,
          poolAddress: p.poolAddress,
          symbol: p.symbol,
          side: 'buy',
          sol: Number(p.costSol.toFixed(2)),
          price: p.entryPrice,
          timestamp: ts,
        })
      }
      for (const h of history) {
        const ts = Math.floor((Date.parse(h.closedAt) || Date.now()) / 1000)
        seeded.push({
          id: `seed-sell-${h.id}`,
          poolAddress: h.poolAddress,
          symbol: h.symbol,
          side: 'sell',
          sol: Number(h.sizeSol.toFixed(2)),
          price: h.exitPrice,
          timestamp: ts,
        })
      }
      fills = seeded.sort((a, b) => a.timestamp - b.timestamp)
    }
    // Backfill past Buy entries into history if existing state only recorded sells
    const hasBuyHistory = history.some((h) => h.side === 'buy')
    let mergedHistory = history
    if (!hasBuyHistory && fills.some((f) => f.side === 'buy')) {
      const buyEntries: ClosedTrade[] = fills
        .filter((f) => f.side === 'buy')
        .map((f) => ({
          id: `hist-${f.id}`,
          symbol: f.symbol,
          poolAddress: f.poolAddress,
          side: 'buy' as const,
          sizeSol: Number(f.sol.toFixed(3)),
          entryPrice: f.price,
          exitPrice: f.price,
          pnlSol: 0,
          pnlPct: 0,
          closedAt: new Date(f.timestamp * 1000).toISOString(),
        }))
      mergedHistory = [...history, ...buyEntries]
        .sort((a, b) => (Date.parse(b.closedAt) || 0) - (Date.parse(a.closedAt) || 0))
        .slice(0, 80)
    }
    const hasStoredVolume =
      typeof parsed.totalVolumeSol === 'number' &&
      Number.isFinite(parsed.totalVolumeSol) &&
      parsed.totalVolumeSol >= 0
    const totalVolumeSol = hasStoredVolume
      ? parsed.totalVolumeSol!
      : Number(
          mergedHistory
            .reduce((sum, h) => sum + (Number.isFinite(h.sizeSol) && h.sizeSol > 0 ? h.sizeSol : 0), 0)
            .toFixed(4),
        )
    const claimedLevels = Array.isArray(parsed.claimedLevels)
      ? Array.from(new Set([1, ...parsed.claimedLevels.filter((n): n is number => typeof n === 'number' && Number.isInteger(n))]))
      : [1]
    const existingClaims: LevelClaimRecord[] = Array.isArray(parsed.levelClaims)
      ? parsed.levelClaims.filter(
          (c): c is LevelClaimRecord =>
            Boolean(c && typeof c.id === 'string' && typeof c.level === 'number' && typeof c.rewardSol === 'number'),
        )
      : []
    const claimedSet = new Set(claimedLevels)
    const filteredClaims = existingClaims.filter((c) => c.level === 0 || claimedSet.has(c.level))
    const recordedLevels = new Set(filteredClaims.map((c) => c.level))
    const earliestTradeTs = mergedHistory.reduce((minTs, h) => {
      const ts = Date.parse(h.closedAt)
      return Number.isFinite(ts) && ts > 0 && ts < minTs ? ts : minTs
    }, Number.POSITIVE_INFINITY)
    const backfilledClaims: LevelClaimRecord[] = []
    for (const lvl of claimedLevels) {
      if (lvl <= 1 || recordedLevels.has(lvl)) continue
      const tier = TRADER_LEVELS.find((t) => t.level === lvl)
      if (!tier || tier.rewardSol <= 0) continue
      // Deterministic historical timestamp so backfilled legacy claims never jump ahead of recent trades on reload
      const legacyTs = Number.isFinite(earliestTradeTs)
        ? Math.max(0, earliestTradeTs - (10 - tier.level) * 1000)
        : tier.level * 1000
      backfilledClaims.push({
        id: `level-claim-${tier.level}`,
        level: tier.level,
        title: tier.title,
        rewardSol: tier.rewardSol,
        claimedAt: new Date(legacyTs).toISOString(),
      })
    }
    const levelClaims = [...backfilledClaims, ...filteredClaims].sort(
      (a, b) => (Date.parse(b.claimedAt) || 0) - (Date.parse(a.claimedAt) || 0),
    )
    const totalFundedSol =
      typeof parsed.totalFundedSol === 'number' && Number.isFinite(parsed.totalFundedSol) && parsed.totalFundedSol >= STARTING_FUNDED_SOL
        ? parsed.totalFundedSol
        : STARTING_FUNDED_SOL
    return {
      balanceSol: parsed.balanceSol,
      totalFundedSol,
      totalVolumeSol,
      claimedLevels,
      levelClaims,
      positions,
      history: mergedHistory,
      fills,
      activeDuel: parsed.activeDuel ?? null,
      duelWins: typeof parsed.duelWins === 'number' && Number.isFinite(parsed.duelWins) ? parsed.duelWins : 0,
      duelCooldowns: parsed.duelCooldowns && typeof parsed.duelCooldowns === 'object' ? parsed.duelCooldowns : {},
    }
  }
  return structuredClone(DEFAULT_STATE)
}

function loadState(sessionId: string): PortfolioState {
  const filePath = stateFileFor(sessionId)
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<PortfolioState>
      return hydrateState(parsed)
    }
  } catch {
    // Fallback to clean state
  }
  return structuredClone(DEFAULT_STATE)
}

function isUserAccountSession(sessionId: string): boolean {
  return sessionId.startsWith('user_')
}

const writeQueues = new Map<string, Promise<void>>()

async function persistSnapshotToDb(sessionId: string, snapshotJson: string): Promise<void> {
  if (!isDbConfigured() || !isUserAccountSession(sessionId)) return
  const ready = await initDb()
  const pool = getDbPool()
  if (!ready || !pool) {
    throw new Error('Database temporarily unavailable')
  }
  await pool.query(
    `INSERT INTO portfolios (session_id, state, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (session_id) DO UPDATE SET state = EXCLUDED.state, updated_at = NOW()`,
    [sessionId, snapshotJson],
  )
}

function enqueueDbSave(sessionId: string, state: PortfolioState): Promise<void> {
  const snapshotJson = JSON.stringify(state)
  const prev = writeQueues.get(sessionId) ?? Promise.resolve()
  const next = prev
    .catch(() => {})
    .then(() => persistSnapshotToDb(sessionId, snapshotJson))
    .catch((err) => {
      console.error('[Portfolio] Postgres save error:', err instanceof Error ? err.message : err)
      throw err
    })
  writeQueues.set(sessionId, next)
  next
    .catch(() => {})
    .finally(() => {
      if (writeQueues.get(sessionId) === next) {
        writeQueues.delete(sessionId)
      }
    })
  return next
}

/** Awaits any pending serialized Postgres write for the given session so state is durable before responding. */
export async function flushPortfolioWrite(rawSessionId?: string): Promise<void> {
  const sid = normalizeSessionId(rawSessionId)
  const pending = writeQueues.get(sid)
  if (pending) {
    try {
      await pending
    } catch (err) {
      // Discard unpersisted in-memory mutations for DB-backed accounts so retries reload true Postgres state
      if (isDbConfigured() && isUserAccountSession(sid)) {
        sessionStates.delete(sid)
        dbLoadedAt.delete(sid)
      }
      throw err
    }
    if (isDbConfigured() && isUserAccountSession(sid)) {
      dbLoadedAt.set(sid, Date.now())
    }
  }
}

function saveState(sessionId: string, state: PortfolioState) {
  if (isDbConfigured()) {
    // Only persist signed-in user accounts to Neon Postgres; guest sessions stay in memory for the active session
    if (isUserAccountSession(sessionId)) {
      enqueueDbSave(sessionId, state).catch(() => {})
    }
    return
  }
  if (!isUserAccountSession(sessionId)) return
  const filePath = stateFileFor(sessionId)
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2))
  } catch {
    // Non-fatal in read-only or ephemeral environments
  }
}

const DB_CACHE_TTL_MS = 3_000
const sessionStates = new Map<string, PortfolioState>()
const dbLoadedAt = new Map<string, number>()

function cacheSessionState(sid: string, state: PortfolioState) {
  if (sessionStates.has(sid)) {
    sessionStates.delete(sid)
  }
  sessionStates.set(sid, state)
  if (sessionStates.size > MAX_SESSIONS) {
    const oldestKey = sessionStates.keys().next().value
    if (oldestKey && oldestKey !== 'default') {
      sessionStates.delete(oldestKey)
      dbLoadedAt.delete(oldestKey)
    }
  }
}

function ensureSessionState(rawSessionId?: string): { sid: string; state: PortfolioState } {
  const sid = normalizeSessionId(rawSessionId)
  const existing = sessionStates.get(sid)
  if (existing) {
    cacheSessionState(sid, existing)
    return { sid, state: existing }
  }
  const loaded = isUserAccountSession(sid) ? loadState(sid) : structuredClone(DEFAULT_STATE)
  cacheSessionState(sid, loaded)
  return { sid, state: loaded }
}

/**
 * Loads a signed-in user's portfolio from Neon Postgres, refreshing whenever the
 * local cache is older than DB_CACHE_TTL_MS (or immediately when forceRefresh=true)
 * so multiple instances (e.g. Render + localhost) never serve or overwrite stale state.
 */
export async function ensurePortfolioLoaded(
  rawSessionId?: string,
  forceRefresh = false,
): Promise<PortfolioState> {
  const sid = normalizeSessionId(rawSessionId)
  if (isDbConfigured() && isUserAccountSession(sid)) {
    const lastLoaded = dbLoadedAt.get(sid) ?? 0
    const isStale = forceRefresh || !sessionStates.has(sid) || Date.now() - lastLoaded >= DB_CACHE_TTL_MS
    if (isStale) {
      // Wait for any in-flight write on this instance before reloading from Postgres
      const pending = writeQueues.get(sid)
      if (pending) {
        await pending.catch(() => {})
      }
      const ready = await initDb()
      const pool = getDbPool()
      if (!ready || !pool) {
        throw new Error('Portfolio database is temporarily unavailable. Please retry in a moment.')
      }
      try {
        const res = await pool.query<{ state: Partial<PortfolioState> }>(
          'SELECT state FROM portfolios WHERE session_id = $1 LIMIT 1',
          [sid],
        )
        dbLoadedAt.set(sid, Date.now())
        if (res.rows[0]?.state) {
          const hydrated = hydrateState(res.rows[0].state)
          cacheSessionState(sid, hydrated)
          return hydrated
        }
        const fresh = structuredClone(DEFAULT_STATE)
        cacheSessionState(sid, fresh)
        return fresh
      } catch (err) {
        console.error('[Portfolio] Postgres load error:', err instanceof Error ? err.message : err)
        throw new Error('Could not load your saved portfolio right now. Please retry.')
      }
    }
  }
  return ensureSessionState(sid).state
}

export function getPortfolio(sessionId?: string) {
  return ensureSessionState(sessionId).state
}

export function getLevelSnapshotForPortfolio(state: PortfolioState): TraderLevelSnapshot {
  return buildLevelSnapshot({
    totalVolumeSol: state.totalVolumeSol,
    claimedLevels: state.claimedLevels,
    totalFundedSol: state.totalFundedSol,
  })
}

export function claimLevelReward(rawLevel: number, sessionId?: string) {
  const level = Number(rawLevel)
  const tier = Number.isInteger(level) ? TRADER_LEVELS.find((t) => t.level === level) : undefined
  if (!tier || tier.rewardSol <= 0) {
    return { ok: false as const, status: 400, error: 'Invalid level reward.' }
  }
  const { sid, state } = ensureSessionState(sessionId)
  if (state.totalVolumeSol < tier.minVolumeSol) {
    const remaining = Number(Math.max(0.01, Math.ceil((tier.minVolumeSol - state.totalVolumeSol) * 100) / 100).toFixed(2))
    return {
      ok: false as const,
      status: 400,
      error: `Trade ${remaining} more SOL in volume to unlock Level ${tier.level}.`,
    }
  }
  if (state.claimedLevels.includes(tier.level)) {
    return { ok: false as const, status: 409, error: `Level ${tier.level} reward has already been claimed.` }
  }

  state.claimedLevels = Array.from(new Set([...state.claimedLevels, tier.level])).sort((a, b) => a - b)
  state.balanceSol = Number((state.balanceSol + tier.rewardSol).toFixed(4))
  state.totalFundedSol = Number((state.totalFundedSol + tier.rewardSol).toFixed(4))
  state.levelClaims = [
    {
      id: `level-claim-${tier.level}-${Date.now()}`,
      level: tier.level,
      title: tier.title,
      rewardSol: tier.rewardSol,
      claimedAt: new Date().toISOString(),
    },
    ...(state.levelClaims ?? []).filter((c) => c.level !== tier.level),
  ]
  saveState(sid, state)

  return {
    ok: true as const,
    level: tier.level,
    title: tier.title,
    rewardSol: tier.rewardSol,
    balanceSol: state.balanceSol,
    totalFundedSol: state.totalFundedSol,
    levelSnapshot: getLevelSnapshotForPortfolio(state),
  }
}

export function startBotDuel(params: {
  rivalId: DuelBotId
  userCurrentPnl: number
  rivalCurrentPnl: number
  sessionId?: string
}) {
  const { rivalId, userCurrentPnl, rivalCurrentPnl, sessionId } = params
  const meta = DUEL_BOUNTIES[rivalId]
  if (!meta) {
    return { ok: false as const, status: 400, error: 'Invalid bot opponent.' }
  }
  const { sid, state } = ensureSessionState(sessionId)
  const now = Date.now()
  if (state.activeDuel && !state.activeDuel.claimed && now < state.activeDuel.endsAt) {
    const activeName = DUEL_BOUNTIES[state.activeDuel.rivalId]?.name ?? state.activeDuel.rivalId
    return {
      ok: false as const,
      status: 409,
      error: `Finish or cancel your active duel vs ${activeName} first.`,
    }
  }
  const lastClaim = state.duelCooldowns?.[rivalId] ?? 0
  const onCooldown = lastClaim > 0 && now - lastClaim < DUEL_REWARD_COOLDOWN_MS

  const duel: StoredBotDuel = {
    id: `duel-${rivalId}-${now}`,
    rivalId,
    startedAt: now,
    endsAt: now + DUEL_DURATION_MS,
    userStartPnl: Number(userCurrentPnl.toFixed(4)),
    rivalStartPnl: Number(rivalCurrentPnl.toFixed(4)),
    qualifyingTrades: 0,
    rewardSol: onCooldown ? 0 : meta.rewardSol,
    claimed: false,
  }
  state.activeDuel = duel
  saveState(sid, state)
  return {
    ok: true as const,
    duel,
    duelWins: state.duelWins ?? 0,
    duelCooldowns: state.duelCooldowns ?? {},
  }
}

export function clearBotDuel(sessionId?: string) {
  const { sid, state } = ensureSessionState(sessionId)
  state.activeDuel = null
  saveState(sid, state)
  return { ok: true as const }
}

export function claimBotDuelReward(params: {
  userCurrentPnl: number
  rivalCurrentPnl: number
  sessionId?: string
}) {
  const { userCurrentPnl, rivalCurrentPnl, sessionId } = params
  const { sid, state } = ensureSessionState(sessionId)
  const duel = state.activeDuel
  if (!duel) {
    return { ok: false as const, status: 400, error: 'No active duel to claim.' }
  }
  if (duel.claimed) {
    return { ok: false as const, status: 409, error: 'Duel reward already claimed.' }
  }
  const now = Date.now()
  if (now < duel.endsAt) {
    return { ok: false as const, status: 400, error: 'Wait for the 5-minute duel timer to finish.' }
  }
  if (duel.qualifyingTrades < 1) {
    return {
      ok: false as const,
      status: 400,
      error: `Place at least 1 trade (>= ${DUEL_MIN_TRADE_SOL} SOL) during the duel to qualify.`,
    }
  }
  const userDelta = Number((userCurrentPnl - duel.userStartPnl).toFixed(4))
  const rivalDelta = Number((rivalCurrentPnl - duel.rivalStartPnl).toFixed(4))
  if (userDelta <= rivalDelta) {
    return {
      ok: false as const,
      status: 400,
      error: `You finished behind ${DUEL_BOUNTIES[duel.rivalId].name} (${userDelta >= 0 ? '+' : ''}${userDelta.toFixed(2)} vs ${rivalDelta >= 0 ? '+' : ''}${rivalDelta.toFixed(2)} SOL).`,
    }
  }

  const meta = DUEL_BOUNTIES[duel.rivalId]
  const lastClaim = state.duelCooldowns?.[duel.rivalId] ?? 0
  const onCooldown = lastClaim > 0 && now - lastClaim < DUEL_REWARD_COOLDOWN_MS
  const payout = onCooldown ? 0 : duel.rewardSol

  duel.claimed = true
  state.duelWins = (state.duelWins ?? 0) + 1
  if (payout > 0) {
    state.balanceSol = Number((state.balanceSol + payout).toFixed(4))
    state.totalFundedSol = Number((state.totalFundedSol + payout).toFixed(4))
    state.duelCooldowns = { ...(state.duelCooldowns ?? {}), [duel.rivalId]: now }
    state.levelClaims = [
      {
        id: `duel-win-${duel.rivalId}-${now}`,
        level: 0,
        title: `Beat ${meta.name}`,
        rewardSol: payout,
        claimedAt: new Date(now).toISOString(),
      },
      ...(state.levelClaims ?? []),
    ]
  }
  state.activeDuel = null
  saveState(sid, state)

  return {
    ok: true as const,
    rivalId: duel.rivalId,
    rivalName: meta.name,
    rewardSol: payout,
    balanceSol: state.balanceSol,
    duelWins: state.duelWins,
    userDelta,
    rivalDelta,
  }
}

/** Copies a non-empty guest portfolio into a newly registered user account session and clears the guest slot. */
export async function migratePortfolioSession(
  fromSessionId: string | undefined,
  toSessionId: string,
): Promise<void> {
  if (!fromSessionId) return
  const fromSid = normalizeSessionId(fromSessionId)
  const toSid = normalizeSessionId(toSessionId)
  if (fromSid === 'default' || fromSid === toSid || isUserAccountSession(fromSid)) return

  const source = await ensurePortfolioLoaded(fromSid)
  const hasActivity =
    Math.abs(source.balanceSol - 100) > 0.0001 ||
    source.positions.length > 0 ||
    source.history.length > 0 ||
    source.fills.length > 0
  if (!hasActivity) return

  const cloned = structuredClone(source)
  cacheSessionState(toSid, cloned)
  dbLoadedAt.set(toSid, Date.now())
  if (isDbConfigured()) {
    await enqueueDbSave(toSid, cloned)
  } else {
    saveState(toSid, cloned)
  }

  // Clear the consumed guest session so logging out or creating another account won't replay these trades
  sessionStates.delete(fromSid)
  dbLoadedAt.delete(fromSid)
}

export function executePaperTrade(params: {
  pool: LivePool
  side: 'buy' | 'sell'
  amountSol: number
  slippagePct: number
  solPriceUsd: number
  sessionId?: string
  forceExit?: boolean
  onChainTrap?: boolean
}) {
  const { pool, side, amountSol, slippagePct, solPriceUsd, sessionId, forceExit = false, onChainTrap = false } = params
  const { sid, state } = ensureSessionState(sessionId)
  if (!Number.isFinite(amountSol) || amountSol <= 0) {
    return { ok: false as const, error: 'Order amount must be greater than 0 SOL.' }
  }
  if (solPriceUsd <= 0 || pool.price <= 0) {
    return { ok: false as const, error: 'Live pricing unavailable for this pool.' }
  }

  const isDrainedPool = pool.reserveUsd < 500
  const hasActiveSells = pool.sellsH1 >= 3
  const isVerifiedHoneypot = !isDrainedPool && !hasActiveSells && (pool.risk === 'trap' || onChainTrap)
  // Constant-product reserve impact: ΔP / P = ΔSOL / (reserveSOL + ΔSOL)
  const reserveSol = pool.reserveUsd > 0 ? Math.max(0.05, pool.reserveUsd / 2 / solPriceUsd) : 0
  const impactPct = reserveSol > 0 ? (amountSol / (reserveSol + amountSol)) * 100 : 100
  const feeRate = 0.0025 // 0.25% standard Solana AMM fee

  if (side === 'buy') {
    if (isDrainedPool) {
      return {
        ok: false as const,
        error: `Pool liquidity is drained (${pool.liq}). Buying into a rugged or empty pool is disabled.`,
      }
    }
    if (impactPct > slippagePct) {
      return {
        ok: false as const,
        error: `Price impact (${impactPct.toFixed(2)}%) exceeds your ${slippagePct}% slippage limit.`,
      }
    }
    if (amountSol > state.balanceSol) {
      return {
        ok: false as const,
        error: `Insufficient virtual SOL. Available: ${state.balanceSol.toFixed(2)} SOL.`,
      }
    }
    const execPrice = pool.price * (1 + impactPct / 100)
    const tokensBought = ((amountSol * (1 - feeRate)) * solPriceUsd) / execPrice

    state.balanceSol = Number((state.balanceSol - amountSol).toFixed(4))

    const existing = state.positions.find((p) => p.poolAddress === pool.poolAddress)
    const isTrap = isVerifiedHoneypot
    if (existing) {
      const totalTokens = existing.tokens + tokensBought
      const totalCost = existing.costSol + amountSol
      existing.entryPrice = ((existing.entryPrice * existing.tokens) + (execPrice * tokensBought)) / totalTokens
      existing.tokens = totalTokens
      existing.costSol = Number(totalCost.toFixed(4))
      existing.entryImpactPct = Math.max(existing.entryImpactPct ?? 0, Number(impactPct.toFixed(2)))
      existing.entryReserveUsd = pool.reserveUsd
      existing.entryRisk = pool.risk
      existing.entryGtScore = pool.gtScore
      existing.name = pool.name || existing.name
      existing.imageUrl = pool.imageUrl ?? existing.imageUrl ?? null
      existing.locked = existing.locked || isTrap
    } else {
      state.positions.unshift({
        symbol: pool.symbol,
        name: pool.name,
        imageUrl: pool.imageUrl,
        poolAddress: pool.poolAddress,
        baseTokenAddress: pool.baseTokenAddress,
        tokens: tokensBought,
        costSol: Number(amountSol.toFixed(4)),
        entryPrice: execPrice,
        entryImpactPct: Number(impactPct.toFixed(2)),
        entryReserveUsd: pool.reserveUsd,
        entryRisk: pool.risk,
        entryGtScore: pool.gtScore,
        locked: isTrap,
        openedAt: new Date().toISOString(),
      })
    }

    state.history.unshift({
      id: `tx-buy-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      symbol: pool.symbol,
      name: pool.name,
      imageUrl: pool.imageUrl,
      poolAddress: pool.poolAddress,
      side: 'buy',
      sizeSol: Number(amountSol.toFixed(3)),
      entryPrice: execPrice,
      exitPrice: execPrice,
      pnlSol: 0,
      pnlPct: 0,
      entryImpactPct: Number(impactPct.toFixed(2)),
      closedAt: new Date().toISOString(),
    })
    state.history = state.history.slice(0, 80)

    state.fills.push({
      id: `fill-buy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      poolAddress: pool.poolAddress,
      symbol: pool.symbol,
      side: 'buy',
      sol: Number(amountSol.toFixed(2)),
      price: execPrice,
      timestamp: Math.floor(Date.now() / 1000),
    })
    state.fills = state.fills.slice(-200)

    state.totalVolumeSol = Number((state.totalVolumeSol + amountSol).toFixed(4))
    if (
      state.activeDuel &&
      !state.activeDuel.claimed &&
      Date.now() <= state.activeDuel.endsAt &&
      amountSol >= DUEL_MIN_TRADE_SOL
    ) {
      state.activeDuel.qualifyingTrades += 1
    }

    saveState(sid, state)
    return {
      ok: true as const,
      trapped: false,
      impactPct,
      execPrice,
      tokens: tokensBought,
      message: `Bought ${fmtQty(tokensBought)} ${pool.symbol} for ${amountSol} SOL (${impactPct.toFixed(2)}% impact).`,
      portfolio: state,
    }
  }

  // SELL
  const idx = state.positions.findIndex((p) => p.poolAddress === pool.poolAddress)
  if (idx === -1) {
    return { ok: false as const, error: `You have no open ${pool.symbol} position to sell.` }
  }
  const pos = state.positions[idx]

  // If real sells are actively clearing on-chain, clear any stale lock flag and allow selling.
  if (hasActiveSells && pos.locked) {
    pos.locked = false
  }

  // Honeypot trap physics runs BEFORE slippage rejection ONLY for verified honeypots
  // (never when real sells are clearing on-chain).
  const isContractHoneypot = !isDrainedPool && !hasActiveSells && (pos.locked || isVerifiedHoneypot)
  if (isContractHoneypot && !forceExit) {
    pos.locked = true
    saveState(sid, state)
    return {
      ok: false as const,
      trapped: true,
      lockedSol: pos.costSol,
      symbol: pool.symbol,
      gtScore: pool.gtScore,
      buysH1: pool.buysH1,
      sellsH1: pool.sellsH1,
      liq: pool.liq,
      error: `HONEYPOT TRIGGERED on ${pool.symbol}: contract restrictions locked your ${pos.costSol.toFixed(2)} SOL exit. You just saved real SOL by learning this here.`,
    }
  }

  if (!forceExit && impactPct > slippagePct) {
    return {
      ok: false as const,
      error: `Price impact (${impactPct.toFixed(2)}%) exceeds your ${slippagePct}% slippage limit.`,
    }
  }

  const currentValSol = (pos.tokens * pool.price) / solPriceUsd
  const sellRatio = forceExit && isDrainedPool ? 1 : Math.min(1, amountSol / Math.max(0.0001, currentValSol))
  const tokensToSell = pos.tokens * sellRatio
  const costSold = pos.costSol * sellRatio
  const execPrice = isDrainedPool ? 0 : pool.price * (1 - Math.min(0.995, impactPct / 100))
  const solOut = isDrainedPool ? 0 : ((tokensToSell * execPrice) / solPriceUsd) * (1 - feeRate)
  const pnlSol = solOut - costSold
  const pnlPct = costSold > 0 ? (pnlSol / costSold) * 100 : 0
  const holdSeconds = Math.max(1, Math.round((Date.now() - Date.parse(pos.openedAt || new Date().toISOString())) / 1000))

  const autopsy = buildTradeAutopsy({
    symbol: pool.symbol,
    sizeSol: costSold,
    pnlSol,
    pnlPct,
    entryImpactPct: pos.entryImpactPct ?? 0.5,
    exitImpactPct: Number(impactPct.toFixed(2)),
    entryReserveUsd: pos.entryReserveUsd ?? pool.reserveUsd,
    entryRisk: pos.entryRisk ?? pool.risk,
    entryGtScore: pos.entryGtScore ?? pool.gtScore,
    holdSeconds,
  })

  state.balanceSol = Number((state.balanceSol + solOut).toFixed(4))

  if (sellRatio >= 0.99) {
    state.positions.splice(idx, 1)
  } else {
    pos.tokens -= tokensToSell
    pos.costSol = Number((pos.costSol - costSold).toFixed(4))
  }

  const closedTrade: ClosedTrade = {
    id: `tx-${Date.now()}`,
    symbol: pool.symbol,
    name: pool.name || pos.name,
    imageUrl: pool.imageUrl ?? pos.imageUrl ?? null,
    poolAddress: pool.poolAddress,
    side: 'sell',
    sizeSol: Number(costSold.toFixed(3)),
    entryPrice: pos.entryPrice,
    exitPrice: execPrice,
    pnlSol: Number(pnlSol.toFixed(3)),
    pnlPct: Number(pnlPct.toFixed(1)),
    entryImpactPct: pos.entryImpactPct ?? 0.5,
    exitImpactPct: Number(impactPct.toFixed(2)),
    autopsy,
    closedAt: new Date().toISOString(),
  }

  state.history.unshift(closedTrade)
  state.history = state.history.slice(0, 80)

  state.fills.push({
    id: `fill-sell-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    poolAddress: pool.poolAddress,
    symbol: pool.symbol,
    side: 'sell',
    sol: Number(costSold.toFixed(2)),
    price: execPrice,
    timestamp: Math.floor(Date.now() / 1000),
  })
  state.fills = state.fills.slice(-200)

  state.totalVolumeSol = Number((state.totalVolumeSol + solOut).toFixed(4))
  if (
    state.activeDuel &&
    !state.activeDuel.claimed &&
    Date.now() <= state.activeDuel.endsAt &&
    costSold >= DUEL_MIN_TRADE_SOL
  ) {
    state.activeDuel.qualifyingTrades += 1
  }

  saveState(sid, state)
  return {
    ok: true as const,
    trapped: false,
    impactPct,
    execPrice,
    solOut,
    pnlSol,
    pnlPct: Number(pnlPct.toFixed(1)),
    autopsy,
    closedTrade,
    message: `Sold ${pool.symbol} for ${solOut.toFixed(3)} SOL (${pnlSol >= 0 ? '+' : ''}${pnlSol.toFixed(3)} SOL) · Grade ${autopsy.grade}.`,
    portfolio: state,
  }
}

function fmtQty(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return Math.round(n).toLocaleString('en-US')
  return n.toFixed(n >= 1 ? 2 : 4)
}
