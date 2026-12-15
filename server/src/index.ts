import http from 'node:http'
import zlib from 'node:zlib'
import express from 'express'
import cors from 'cors'

import {
  getArenas,
  getPoolByAddress,
  getPoolOhlcv,
  getPoolTrades,
  getRugCheckSummary,
  getSolPrice,
  getTokenHealth,
  getTokenTopHolders,
  searchSolanaPools,
  type LivePool,
} from './coingecko.js'
import {
  DUEL_BOUNTIES,
  DUEL_MIN_TRADE_SOL,
  claimBotDuelReward,
  claimLevelReward,
  clearBotDuel,
  ensurePortfolioLoaded,
  executePaperTrade,
  flushPortfolioWrite,
  getLevelSnapshotForPortfolio,
  migratePortfolioSession,
  startBotDuel,
  type DuelBotId,
} from './portfolio.js'
import {
  initAuth,
  loginUser,
  regenerateRecoveryCode,
  resetPasswordWithRecoveryCode,
  signupUser,
  updateUserAvatar,
  userSessionId,
  verifyAuthToken,
  verifyAuthTokenStrict,
  type PublicUser,
} from './auth.js'
import { isDbConfigured, isDbReady } from './db.js'
import { buildSessionCoachSummary } from './autopsy.js'
import { SessionAgentsManager } from './agentsEngine.js'
import {
  askNvidiaCoach,
  enrichAutopsyWithNvidia,
  getNvidiaModel,
  isNvidiaConfigured,
  reactWithNvidiaCoach,
  streamNvidiaCoach,
  type ArenaAlternative,
  type CoachChatInput,
} from './nvidiaCoach.js'
import { CoinGeckoWsHub } from './wsHub.js'

const app = express()
const httpServer = http.createServer(app)
const PORT = Number(process.env.PORT || 4000)
const agentsEngine = new SessionAgentsManager()
const wsHub = new CoinGeckoWsHub(httpServer, 0, (poolAddress, trade) => {
  agentsEngine.onLiveTrade(poolAddress, trade)
})
agentsEngine.start()
void initAuth()

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

app.set('trust proxy', 1)

app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : true,
    allowedHeaders: ['Content-Type', 'X-Trench-Session', 'Authorization'],
  }),
)
app.use(express.json({ limit: '128kb' }))

// Native zero-dependency gzip compression for JSON payloads >= 1 KB
app.use((req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '')
  if (!acceptEncoding.includes('gzip')) {
    next()
    return
  }

  const originalJson = res.json.bind(res)
  res.json = ((body: unknown) => {
    const raw = JSON.stringify(body)
    if (raw.length < 1024) {
      return originalJson(body)
    }
    try {
      const zipped = zlib.gzipSync(Buffer.from(raw, 'utf8'))
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Content-Encoding', 'gzip')
      res.setHeader('Vary', 'Accept-Encoding')
      res.setHeader('Content-Length', String(zipped.length))
      return res.end(zipped)
    } catch {
      return originalJson(body)
    }
  }) as typeof res.json

  next()
})

// Lightweight per-client sliding-window rate limiter to protect NVIDIA NIM & trade routes
function createRateLimiter(opts: {
  windowMs: number
  maxRequests: number
  message: string
  keyBy?: 'ip_and_session' | 'ip'
}) {
  const buckets = new Map<string, number[]>()

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now()
    const cutoff = now - opts.windowMs
    const ip = req.ip || 'unknown'
    const key = opts.keyBy === 'ip' ? ip : `${ip}:${getSessionId(req) || 'anon'}`

    const timestamps = (buckets.get(key) ?? []).filter((ts) => ts > cutoff)
    if (timestamps.length >= opts.maxRequests) {
      const retrySec = Math.max(1, Math.ceil((timestamps[0] + opts.windowMs - now) / 1000))
      res.setHeader('Retry-After', String(retrySec))
      res.status(429).json({ ok: false, error: opts.message })
      return
    }

    timestamps.push(now)
    buckets.set(key, timestamps)

    // Periodically prune stale buckets to keep memory bounded
    if (buckets.size > 500) {
      for (const [k, list] of buckets) {
        const fresh = list.filter((ts) => ts > cutoff)
        if (fresh.length === 0) buckets.delete(k)
        else buckets.set(k, fresh)
      }
    }

    next()
  }
}

const coachRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
  message: 'Pip is catching its breath. Please wait a few seconds before sending another request.',
})

const tradeRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 40,
  message: 'Too many paper trades in a minute. Please pause briefly and try again.',
})

const authRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  message: 'Too many auth attempts. Please wait a moment and try again.',
  keyBy: 'ip',
})

function getAuthUser(req: express.Request): PublicUser | null {
  const auth = req.header('authorization')
  if (!auth || !auth.toLowerCase().startsWith('bearer ')) return null
  return verifyAuthToken(auth.slice(7).trim())
}

function getGuestSessionId(req: express.Request): string | undefined {
  const header = req.header('x-trench-session')
  return header ? header.trim() : undefined
}

function getSessionId(req: express.Request): string | undefined {
  const user = getAuthUser(req)
  if (user) return userSessionId(user.id)
  return getGuestSessionId(req)
}

async function findPool(poolAddressOrQuery: string): Promise<LivePool | undefined> {
  const q = poolAddressOrQuery.trim()
  if (!q) return undefined
  const qLower = q.toLowerCase()

  const arenas = await getArenas().catch(() => null)
  if (arenas) {
    const all = [...arenas.fresh, ...arenas.longtail, ...arenas.rwa]
    const arenaMatch =
      all.find((p) => p.poolAddress.toLowerCase() === qLower) ||
      all.find((p) => p.baseTokenAddress.toLowerCase() === qLower) ||
      all.find((p) => p.symbol.toLowerCase() === qLower)
    if (arenaMatch) return arenaMatch
  }

  // Resolve any arbitrary Solana token CA, pool address, or ticker live via CoinGecko
  const direct = await getPoolByAddress(q)
  if (direct) return direct

  const results = await searchSolanaPools(q)
  return results[0]
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    wsUpstreamConnected: wsHub.isUpstreamConnected(),
    nvidiaConfigured: isNvidiaConfigured(),
    nvidiaModel: getNvidiaModel(),
    dbConfigured: isDbConfigured(),
    dbConnected: isDbReady(),
    timestamp: Date.now(),
  })
})

app.post('/api/auth/signup', authRateLimit, async (req, res) => {
  try {
    const { username, password, avatar } = req.body ?? {}
    const result = await signupUser(username, password, avatar)
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error })
      return
    }
    try {
      await migratePortfolioSession(getGuestSessionId(req), userSessionId(result.user.id))
    } catch (migErr) {
      console.warn(
        '[Auth] Guest portfolio migration failed after signup:',
        migErr instanceof Error ? migErr.message : migErr,
      )
    }
    res.setHeader('Cache-Control', 'no-store')
    res.status(201).json({
      ok: true,
      user: result.user,
      token: result.token,
      recoveryCode: result.recoveryCode,
    })
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Signup failed' })
  }
})

app.post('/api/auth/login', authRateLimit, async (req, res) => {
  try {
    const { username, password } = req.body ?? {}
    const result = await loginUser(username, password)
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error })
      return
    }
    res.setHeader('Cache-Control', 'no-store')
    res.json({ ok: true, user: result.user, token: result.token })
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Login failed' })
  }
})

app.post('/api/auth/reset-password', authRateLimit, async (req, res) => {
  try {
    const { username, recoveryCode, newPassword } = req.body ?? {}
    const result = await resetPasswordWithRecoveryCode(username, recoveryCode, newPassword)
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error })
      return
    }
    res.setHeader('Cache-Control', 'no-store')
    res.json({
      ok: true,
      user: result.user,
      token: result.token,
      recoveryCode: result.recoveryCode,
    })
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Password reset failed' })
  }
})

app.post('/api/auth/recovery-code', authRateLimit, async (req, res) => {
  try {
    const auth = req.header('authorization')
    const token = auth && auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : null
    const verified = await verifyAuthTokenStrict(token)
    if (verified.status === 'unavailable') {
      res.status(503).json({ ok: false, error: 'Database temporarily unavailable. Please retry.' })
      return
    }
    if (verified.status === 'unauthorized') {
      res.status(401).json({ ok: false, error: 'Not authenticated' })
      return
    }
    const result = await regenerateRecoveryCode(verified.user.id)
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error })
      return
    }
    res.setHeader('Cache-Control', 'no-store')
    res.json({ ok: true, recoveryCode: result.recoveryCode })
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Could not generate recovery code' })
  }
})

app.get('/api/auth/me', async (req, res) => {
  const auth = req.header('authorization')
  const token = auth && auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : null
  const verified = await verifyAuthTokenStrict(token)
  if (verified.status === 'unavailable') {
    res.status(503).json({ ok: false, error: 'Database temporarily unavailable. Please retry.' })
    return
  }
  if (verified.status === 'unauthorized') {
    res.status(401).json({ ok: false, error: 'Not authenticated' })
    return
  }
  res.setHeader('Cache-Control', 'no-store')
  res.json({ ok: true, user: verified.user })
})

app.patch('/api/auth/profile', authRateLimit, async (req, res) => {
  try {
    const auth = req.header('authorization')
    const token = auth && auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : null
    const verified = await verifyAuthTokenStrict(token)
    if (verified.status === 'unavailable') {
      res.status(503).json({ ok: false, error: 'Database temporarily unavailable. Please retry.' })
      return
    }
    if (verified.status === 'unauthorized') {
      res.status(401).json({ ok: false, error: 'Not authenticated' })
      return
    }
    const { avatar } = req.body ?? {}
    const result = await updateUserAvatar(verified.user.id, avatar)
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error })
      return
    }
    res.setHeader('Cache-Control', 'no-store')
    res.json({ ok: true, user: result.user })
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Profile update failed' })
  }
})

app.post('/api/auth/logout', (_req, res) => {
  res.json({ ok: true })
})

app.get('/api/sol-price', async (_req, res) => {
  try {
    const sol = await getSolPrice()
    res.setHeader('Cache-Control', 'public, max-age=10, stale-while-revalidate=20')
    res.json(sol)
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch SOL price' })
  }
})

app.get('/api/arenas', async (_req, res) => {
  try {
    const [arenas, sol] = await Promise.all([getArenas(), getSolPrice()])
    res.setHeader('Cache-Control', 'public, max-age=10, stale-while-revalidate=20')
    res.json({ ...arenas, solPriceUsd: sol.usd, solChange24h: sol.change24h })
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch Solana arenas' })
  }
})

app.get('/api/pools/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim()
    if (!q) {
      res.json({ pools: [] })
      return
    }
    const pools = await searchSolanaPools(q)
    res.json({ pools })
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to search Solana pools' })
  }
})

app.get('/api/pools/resolve', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim()
    if (!q) {
      res.status(400).json({ error: 'Missing query parameter q' })
      return
    }
    const pool = await findPool(q)
    if (!pool) {
      res.status(404).json({ error: 'No active Solana pool found for that contract address or symbol.' })
      return
    }
    res.json({ pool })
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to resolve Solana pool' })
  }
})

app.get('/api/pools/:poolAddress/ohlcv', async (req, res) => {
  try {
    const tf = String(req.query.tf || '1m')
    const limit = req.query.limit ? Number(req.query.limit) : undefined
    const beforeTimestamp = req.query.before ? Number(req.query.before) : undefined
    const candles = await getPoolOhlcv(req.params.poolAddress, tf, { limit, beforeTimestamp })
    res.setHeader('Cache-Control', 'public, max-age=10, stale-while-revalidate=20')
    res.json({ candles })
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch OHLCV' })
  }
})

app.get('/api/pools/:poolAddress/trades', async (req, res) => {
  try {
    const sol = await getSolPrice()
    const trades = await getPoolTrades(req.params.poolAddress, sol.usd)
    res.setHeader('Cache-Control', 'public, max-age=8, stale-while-revalidate=15')
    res.json({ trades })
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch pool trades' })
  }
})

app.get('/api/tokens/:tokenAddress/health', async (req, res) => {
  try {
    const fallback = (req.query.risk === 'trap' || req.query.risk === 'caution' ? req.query.risk : 'clean') as
      | 'clean'
      | 'caution'
      | 'trap'
    const health = await getTokenHealth(req.params.tokenAddress, fallback)
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60')
    res.json(health)
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch token health' })
  }
})

app.get('/api/tokens/:tokenAddress/holders', async (req, res) => {
  try {
    const count = req.query.holders ? Number(req.query.holders) : 10
    const data = await getTokenTopHolders(req.params.tokenAddress, count)
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60')
    res.json(data)
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to fetch top token holders' })
  }
})

async function buildEnrichedPortfolio(sessionId?: string) {
  const [portfolio, sol, arenas] = await Promise.all([
    ensurePortfolioLoaded(sessionId),
    getSolPrice(),
    getArenas().catch(() => null),
  ])
  const allPools = arenas ? [...arenas.fresh, ...arenas.longtail, ...arenas.rwa] : []

  // Fetch live prices & logos for any custom CA positions or recent history not in the 3 arena lists
  const customPoolMap = new Map<string, LivePool>()
  const missingAddresses = new Set<string>()
  for (const pos of portfolio.positions) {
    if (!allPools.some((p) => p.poolAddress === pos.poolAddress)) {
      missingAddresses.add(pos.poolAddress)
    }
  }
  for (const h of portfolio.history.slice(0, 12)) {
    if (!h.imageUrl && !allPools.some((p) => p.poolAddress === h.poolAddress)) {
      missingAddresses.add(h.poolAddress)
    }
  }
  if (missingAddresses.size > 0) {
    const fetched = await Promise.all(
      Array.from(missingAddresses).map((addr) => getPoolByAddress(addr).catch(() => null)),
    )
    for (const pool of fetched) {
      if (pool) customPoolMap.set(pool.poolAddress, pool)
    }
  }

  const enrichedPositions = portfolio.positions.map((pos) => {
    const livePool =
      allPools.find((p) => p.poolAddress === pos.poolAddress) ||
      customPoolMap.get(pos.poolAddress) ||
      allPools.find((p) => p.symbol === pos.symbol)
    const drained = Boolean(livePool && livePool.reserveUsd < 500)
    const markPrice = drained ? 0 : (livePool?.price ?? pos.entryPrice)
    const currentValSol = drained ? 0 : sol.usd > 0 ? (pos.tokens * markPrice) / sol.usd : pos.costSol
    const pnlSol = currentValSol - pos.costSol
    const pnlPct = pos.costSol > 0 ? (pnlSol / pos.costSol) * 100 : 0
    return {
      ...pos,
      name: pos.name || livePool?.name || pos.symbol,
      imageUrl: pos.imageUrl ?? livePool?.imageUrl ?? null,
      markPrice,
      valueSol: Number(currentValSol.toFixed(4)),
      pnlSol: Number(pnlSol.toFixed(3)),
      pnlPct: Number(pnlPct.toFixed(1)),
    }
  })

  const enrichedHistory = portfolio.history.map((h) => {
    const livePool =
      allPools.find((p) => p.poolAddress === h.poolAddress) ||
      customPoolMap.get(h.poolAddress) ||
      allPools.find((p) => p.symbol === h.symbol)
    return {
      ...h,
      name: h.name || livePool?.name || h.symbol,
      imageUrl: h.imageUrl ?? livePool?.imageUrl ?? null,
    }
  })

  const unrealizedSol = enrichedPositions.reduce((s, p) => s + p.pnlSol, 0)
  const inPositionsSol = enrichedPositions.reduce((s, p) => s + p.valueSol, 0)
  const totalEquitySol = Number((portfolio.balanceSol + inPositionsSol).toFixed(4))
  const totalFundedSol = portfolio.totalFundedSol ?? 100
  const totalPnlSol = Number((totalEquitySol - totalFundedSol).toFixed(3))
  const coachSummary = buildSessionCoachSummary({
    history: portfolio.history.filter((h) => h.side === 'sell'),
    lockedPositions: enrichedPositions.filter((p) => p.locked),
    totalPnlSol,
  })
  const level = getLevelSnapshotForPortfolio(portfolio)

  const snapForDuel = portfolio.activeDuel ? agentsEngine.getSnapshot(sessionId) : null
  const activeDuel = portfolio.activeDuel
    ? (() => {
        const d = portfolio.activeDuel!
        const rival = snapForDuel?.agents.find((a) => a.id === d.rivalId)
        const rivalCurrentPnl = rival?.pnlSol ?? d.rivalStartPnl
        return {
          ...d,
          rivalName: DUEL_BOUNTIES[d.rivalId]?.name ?? d.rivalId,
          userCurrentPnl: totalPnlSol,
          rivalCurrentPnl,
          userDelta: Number((totalPnlSol - d.userStartPnl).toFixed(3)),
          rivalDelta: Number((rivalCurrentPnl - d.rivalStartPnl).toFixed(3)),
          minTradeSol: DUEL_MIN_TRADE_SOL,
        }
      })()
    : null

  return {
    balanceSol: portfolio.balanceSol,
    totalFundedSol,
    inPositionsSol: Number(inPositionsSol.toFixed(4)),
    unrealizedSol: Number(unrealizedSol.toFixed(3)),
    totalEquitySol,
    solPriceUsd: sol.usd,
    positions: enrichedPositions,
    history: enrichedHistory,
    levelClaims: portfolio.levelClaims ?? [],
    fills: portfolio.fills,
    coachSummary,
    level,
    activeDuel,
    duelWins: portfolio.duelWins ?? 0,
  }
}

app.get('/api/portfolio', async (req, res) => {
  try {
    const data = await buildEnrichedPortfolio(getSessionId(req))
    res.setHeader('Cache-Control', 'no-store')
    res.json(data)
  } catch (err) {
    res.status(503).json({ error: err instanceof Error ? err.message : 'Failed to load portfolio' })
  }
})

app.get('/api/agents', async (req, res) => {
  try {
    const sessionId = getSessionId(req)
    const snap = agentsEngine.getSnapshot(sessionId)
    const portfolio = await ensurePortfolioLoaded(sessionId)
    const [sol, arenas] = await Promise.all([getSolPrice().catch(() => ({ usd: 80 })), getArenas().catch(() => null)])
    const allPools = arenas ? [...arenas.fresh, ...arenas.longtail, ...arenas.rwa] : []

    const inPositionsSol = portfolio.positions.reduce((sum, pos) => {
      const live = allPools.find((p) => p.poolAddress === pos.poolAddress)
      if (live && live.reserveUsd < 500) return sum
      const mark = live?.price ?? pos.entryPrice
      return sum + (sol.usd > 0 ? (pos.tokens * mark) / sol.usd : pos.costSol)
    }, 0)
    const userEquity = Number((portfolio.balanceSol + inPositionsSol).toFixed(3))
    const userFunded = portfolio.totalFundedSol ?? 100
    const userPnlSol = Number((userEquity - userFunded).toFixed(3))
    const closedSells = portfolio.history.filter((h) => h.side === 'sell')
    const coach = buildSessionCoachSummary({
      history: closedSells,
      lockedPositions: portfolio.positions.filter((p) => p.locked),
      totalPnlSol: userPnlSol,
    })
    const userWins = closedSells.filter((h) => h.pnlSol >= 0).length
    const userWinRate =
      closedSells.length > 0 ? Math.round((userWins / closedSells.length) * 100) : 0

    const authUser = getAuthUser(req)
    const leaderboard = [
      {
        id: 'you' as const,
        name: authUser ? `@${authUser.username}` : 'You (Paper Trader)',
        isUser: true,
        pnlSol: userPnlSol,
        equitySol: userEquity,
        winRate: userWinRate,
        trades: portfolio.history.length,
        dnaTitle: coach.dnaTitle,
      },
      ...snap.agents.map((a) => ({
        id: a.id,
        name: a.name,
        isUser: false,
        pnlSol: a.pnlSol,
        equitySol: a.equitySol,
        winRate: a.winRate,
        trades: a.trades,
        dnaTitle: a.id === 'quant' ? 'Strict Risk Quant' : a.id === 'degen' ? 'Momentum Chaser' : 'Whale Follower',
      })),
    ].sort((x, y) => y.pnlSol - x.pnlSol)

    const activeDuel = portfolio.activeDuel
      ? (() => {
          const d = portfolio.activeDuel!
          const rival = snap.agents.find((a) => a.id === d.rivalId)
          const rivalCurrentPnl = rival?.pnlSol ?? d.rivalStartPnl
          return {
            ...d,
            rivalName: DUEL_BOUNTIES[d.rivalId]?.name ?? d.rivalId,
            userCurrentPnl: userPnlSol,
            rivalCurrentPnl,
            userDelta: Number((userPnlSol - d.userStartPnl).toFixed(3)),
            rivalDelta: Number((rivalCurrentPnl - d.rivalStartPnl).toFixed(3)),
            minTradeSol: DUEL_MIN_TRADE_SOL,
          }
        })()
      : null

    res.setHeader('Cache-Control', 'no-store')
    res.json({
      ...snap,
      leaderboard,
      userPnlSol,
      activeDuel,
      duelWins: portfolio.duelWins ?? 0,
      duelCooldowns: portfolio.duelCooldowns ?? {},
      duelBounties: DUEL_BOUNTIES,
    })
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to load live agents' })
  }
})

async function computeLiveUserPnl(sessionId: string | undefined, forceRefresh = false): Promise<number> {
  const portfolio = await ensurePortfolioLoaded(sessionId, forceRefresh)
  const [sol, arenas] = await Promise.all([
    withSoftTimeout(getSolPrice(), 1000, { usd: 80, change24h: 0 }),
    withSoftTimeout(getArenas(), 1000, null),
  ])
  const allPools = arenas ? [...arenas.fresh, ...arenas.longtail, ...arenas.rwa] : []
  const missingAddrs = portfolio.positions
    .map((p) => p.poolAddress)
    .filter((addr) => !allPools.some((ap) => ap.poolAddress === addr))
  const customMap = new Map<string, LivePool>()
  if (missingAddrs.length > 0) {
    const fetched = await Promise.all(
      Array.from(new Set(missingAddrs)).map((addr) =>
        withSoftTimeout(getPoolByAddress(addr).catch(() => null), 1200, null),
      ),
    )
    for (const p of fetched) {
      if (p) customMap.set(p.poolAddress, p)
    }
  }
  const inPositionsSol = portfolio.positions.reduce((sum, pos) => {
    const live = allPools.find((p) => p.poolAddress === pos.poolAddress) ?? customMap.get(pos.poolAddress)
    if (live && live.reserveUsd < 500) return sum
    const mark = live?.price ?? pos.entryPrice
    return sum + (sol.usd > 0 ? (pos.tokens * mark) / sol.usd : pos.costSol)
  }, 0)
  const userEquity = Number((portfolio.balanceSol + inPositionsSol).toFixed(3))
  const userFunded = portfolio.totalFundedSol ?? 100
  return Number((userEquity - userFunded).toFixed(3))
}

app.post('/api/duel/start', tradeRateLimit, async (req, res) => {
  try {
    const rivalId = String(req.body?.rivalId || '') as DuelBotId
    if (!['quant', 'degen', 'whale'].includes(rivalId)) {
      res.status(400).json({ ok: false, error: 'Choose Quant, Degen, or Whale to duel.' })
      return
    }
    const sessionId = getSessionId(req)
    const userPnl = await computeLiveUserPnl(sessionId, false)
    const snap = agentsEngine.getSnapshot(sessionId)
    const rival = snap.agents.find((a) => a.id === rivalId)
    const rivalPnl = rival?.pnlSol ?? 0
    const result = startBotDuel({
      rivalId,
      userCurrentPnl: userPnl,
      rivalCurrentPnl: rivalPnl,
      sessionId,
    })
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error })
      return
    }
    res.setHeader('Cache-Control', 'no-store')
    res.json({
      ok: true,
      duel: {
        ...result.duel,
        rivalName: DUEL_BOUNTIES[rivalId].name,
        userCurrentPnl: userPnl,
        rivalCurrentPnl: rivalPnl,
        userDelta: 0,
        rivalDelta: 0,
        minTradeSol: DUEL_MIN_TRADE_SOL,
      },
      duelWins: result.duelWins,
      duelCooldowns: result.duelCooldowns,
    })
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Failed to start duel' })
  }
})

app.post('/api/duel/claim', tradeRateLimit, async (req, res) => {
  try {
    const sessionId = getSessionId(req)
    const userPnl = await computeLiveUserPnl(sessionId, true)
    const portfolio = await ensurePortfolioLoaded(sessionId)
    const rivalId = portfolio.activeDuel?.rivalId
    const snap = agentsEngine.getSnapshot(sessionId)
    const rivalPnl = rivalId ? (snap.agents.find((a) => a.id === rivalId)?.pnlSol ?? 0) : 0
    const result = claimBotDuelReward({
      userCurrentPnl: userPnl,
      rivalCurrentPnl: rivalPnl,
      sessionId,
    })
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error })
      return
    }
    await flushPortfolioWrite(sessionId)
    res.setHeader('Cache-Control', 'no-store')
    res.json(result)
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Failed to claim duel reward' })
  }
})

app.post('/api/duel/clear', tradeRateLimit, async (req, res) => {
  try {
    const sessionId = getSessionId(req)
    await ensurePortfolioLoaded(sessionId, true)
    clearBotDuel(sessionId)
    await flushPortfolioWrite(sessionId)
    res.setHeader('Cache-Control', 'no-store')
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Failed to clear duel' })
  }
})

function withSoftTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        resolve(fallback)
      }
    }, ms)
    promise
      .then((val) => {
        if (!settled) {
          settled = true
          clearTimeout(timer)
          resolve(val)
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true
          clearTimeout(timer)
          resolve(fallback)
        }
      })
  })
}

type CachedPoolTelemetry = {
  expiresAt: number
  solUsd: number
  solChange24h: number
  recentCandles: Awaited<ReturnType<typeof getPoolOhlcv>>
  recentTrades: Awaited<ReturnType<typeof getPoolTrades>>
  tokenHealth: Awaited<ReturnType<typeof getTokenHealth>> | null
  topHolders: NonNullable<Awaited<ReturnType<typeof getTokenTopHolders>>>['holders']
  arenaAlternatives: ArenaAlternative[]
}

const coachTelemetryCache = new Map<string, CachedPoolTelemetry>()

async function gatherCoachLiveContext(pool: LivePool, sessionId?: string) {
  const portfolio = await ensurePortfolioLoaded(sessionId)
  const cacheKey = pool.poolAddress.toLowerCase()
  const now = Date.now()
  let cached = coachTelemetryCache.get(cacheKey)

  if (!cached || cached.expiresAt <= now) {
    const sol = await withSoftTimeout(getSolPrice(), 1200, { usd: 80, change24h: 0 })
    const [recentCandles, recentTrades, tokenHealth, holdersData, arenas] = await Promise.all([
      withSoftTimeout(getPoolOhlcv(pool.poolAddress, '5m', { limit: 24 }), 1500, []),
      withSoftTimeout(getPoolTrades(pool.poolAddress, sol.usd), 1200, []),
      withSoftTimeout(getTokenHealth(pool.baseTokenAddress, pool.risk), 2400, null),
      withSoftTimeout(getTokenTopHolders(pool.baseTokenAddress, 5), 900, null),
      withSoftTimeout(getArenas(), 800, null),
    ])

    const arenaAlternatives: ArenaAlternative[] = arenas
      ? [...arenas.longtail, ...arenas.fresh, ...arenas.rwa]
          .filter(
            (p) =>
              p.poolAddress.toLowerCase() !== cacheKey &&
              p.risk === 'clean' &&
              p.reserveUsd >= 20_000 &&
              p.buysH1 + p.sellsH1 >= 10,
          )
          .sort((a, b) => {
            const aBuy = a.buysH1 / Math.max(1, a.buysH1 + a.sellsH1)
            const bBuy = b.buysH1 / Math.max(1, b.buysH1 + b.sellsH1)
            return bBuy * Math.log10(b.vol24h + 10) - aBuy * Math.log10(a.vol24h + 10)
          })
          .slice(0, 3)
          .map((p) => ({
            symbol: p.symbol,
            dex: p.dex,
            liq: p.liq,
            change: p.change,
            buyPct: Math.round((p.buysH1 / Math.max(1, p.buysH1 + p.sellsH1)) * 100),
            risk: p.risk,
          }))
      : []

    cached = {
      expiresAt: now + 10_000,
      solUsd: sol.usd,
      solChange24h: sol.change24h ?? 0,
      recentCandles,
      recentTrades,
      tokenHealth,
      topHolders: holdersData?.holders ?? [],
      arenaAlternatives,
    }
    coachTelemetryCache.set(cacheKey, cached)
    if (coachTelemetryCache.size > 80) {
      for (const [k, v] of coachTelemetryCache) {
        if (v.expiresAt <= now) coachTelemetryCache.delete(k)
      }
    }
  }

  const closedSells = portfolio.history.filter((h) => h.side === 'sell')
  const wins = closedSells.filter((h) => h.pnlSol >= 0).length
  const winRatePct = closedSells.length > 0 ? Math.round((wins / closedSells.length) * 100) : 0
  const coachSummary = buildSessionCoachSummary({
    history: closedSells,
    lockedPositions: portfolio.positions.filter((p) => p.locked),
    totalPnlSol: 0,
  })
  const otherOpenSymbols = portfolio.positions
    .filter((p) => p.poolAddress.toLowerCase() !== cacheKey)
    .map((p) => p.symbol)

  const recentClosed = closedSells.slice(0, 3).map((t) => ({
    symbol: t.symbol,
    pnlSol: t.pnlSol,
    pnlPct: t.pnlPct,
  }))

  const recentOnThisPool = portfolio.history
    .filter((h) => h.poolAddress.toLowerCase() === cacheKey)
    .slice(0, 4)
    .map((h) => ({
      side: h.side,
      sizeSol: h.sizeSol,
      pnlSol: h.pnlSol,
      pnlPct: h.pnlPct,
      agoMins: Math.max(0, Math.round((now - (Date.parse(h.closedAt) || now)) / 60_000)),
    }))

  const realizedPnlSol = Number(closedSells.reduce((sum, h) => sum + (h.pnlSol || 0), 0).toFixed(3))

  const walletSummary = {
    balanceSol: portfolio.balanceSol,
    openPositionsCount: portfolio.positions.length,
    otherOpenSymbols,
    closedTradesCount: closedSells.length,
    winRatePct,
    avgImpactPct: coachSummary.avgImpactPct,
    dnaTitle: coachSummary.dnaTitle,
    recentClosed,
    recentOnThisPool,
    realizedPnlSol,
  }

  return {
    solUsd: cached.solUsd,
    solChange24h: cached.solChange24h,
    recentCandles: cached.recentCandles,
    recentTrades: cached.recentTrades,
    tokenHealth: cached.tokenHealth,
    topHolders: cached.topHolders,
    arenaAlternatives: cached.arenaAlternatives,
    walletSummary,
  }
}

type PreparedCoachResult =
  | { ok: false; errorStatus: number; error: string }
  | { ok: true; input: CoachChatInput }

async function prepareCoachChatInput(req: express.Request): Promise<PreparedCoachResult> {
  const {
    poolAddress,
    symbol,
    question,
    orderSol = 1,
    orderImpactPct = 0,
    top10Pct = null,
    position = null,
    recentHistory = [],
  } = req.body ?? {}

  const q = String(question || '').trim()
  if (!q) {
    return { ok: false, errorStatus: 400, error: 'Question is required' }
  }

  const pool = await findPool(String(poolAddress || symbol || ''))
  if (!pool) {
    return { ok: false, errorStatus: 404, error: 'Pool not found' }
  }

  const sessionId = getSessionId(req)
  const {
    solUsd,
    solChange24h,
    recentCandles,
    recentTrades,
    tokenHealth,
    topHolders,
    arenaAlternatives,
    walletSummary,
  } = await gatherCoachLiveContext(pool, sessionId)

  const snap = agentsEngine.getSnapshot(sessionId)
  const holders = snap.agents.filter((a) =>
    a.positions.some((p) => p.poolAddress.toLowerCase() === pool.poolAddress.toLowerCase()),
  )
  const recentLog = snap.feed.find((f) => f.poolAddress.toLowerCase() === pool.poolAddress.toLowerCase())
  const botContext = holders.length
    ? `${holders.map((h) => h.name).join(' and ')} currently hold ${pool.symbol}.`
    : recentLog
      ? `Latest bot decision (${recentLog.agent} ${recentLog.action}): ${recentLog.why}`
      : `None of the 3 autonomous bots currently hold ${pool.symbol}.`

  return {
    ok: true,
    input: {
      question: q,
      pool,
      solPriceUsd: solUsd,
      solChange24h,
      orderSol: Number(orderSol) || 0,
      orderImpactPct: Number(orderImpactPct) || 0,
      top10Pct: typeof top10Pct === 'number' ? top10Pct : tokenHealth?.top10Pct ?? null,
      tokenHealth,
      topHolders,
      arenaAlternatives,
      position,
      recentCandles,
      recentTrades,
      walletSummary,
      botContext,
      recentHistory: Array.isArray(recentHistory) ? recentHistory : [],
    },
  }
}

app.post('/api/coach/chat', coachRateLimit, async (req, res) => {
  try {
    const prepared = await prepareCoachChatInput(req)
    if (!prepared.ok) {
      res.status(prepared.errorStatus).json({ error: prepared.error })
      return
    }
    const reply = await askNvidiaCoach(prepared.input)
    res.json(reply)
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Coach request failed' })
  }
})

app.post('/api/coach/stream', coachRateLimit, async (req, res) => {
  try {
    const prepared = await prepareCoachChatInput(req)
    if (!prepared.ok) {
      res.status(prepared.errorStatus).json({ error: prepared.error })
      return
    }

    res.status(200)
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache, no-transform')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    res.flushHeaders?.()

    const abortController = new AbortController()
    req.on('close', () => {
      if (!res.writableEnded) abortController.abort()
    })

    const sendEvent = (eventName: string, data: unknown) => {
      if (res.writableEnded) return
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
    }

    const finalReply = await streamNvidiaCoach(
      prepared.input,
      (visibleText) => {
        sendEvent('token', { text: visibleText })
      },
      abortController.signal,
    )

    if (!abortController.signal.aborted) {
      sendEvent('done', finalReply)
    }
    if (!res.writableEnded) {
      res.end()
    }
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Coach stream failed' })
    } else if (!res.writableEnded) {
      res.write(`event: error\ndata: ${JSON.stringify({ error: 'Stream interrupted' })}\n\n`)
      res.end()
    }
  }
})

app.post('/api/coach/react', coachRateLimit, async (req, res) => {
  try {
    const { poolAddress, symbol, event, top10Pct = null, position = null } = req.body ?? {}
    if (!event?.kind) {
      res.status(400).json({ error: 'Missing reaction event' })
      return
    }
    const pool = await findPool(String(poolAddress || symbol || ''))
    if (!pool) {
      res.status(404).json({ error: 'Pool not found' })
      return
    }
    const { solUsd, solChange24h, recentCandles, recentTrades, tokenHealth, topHolders, walletSummary } =
      await gatherCoachLiveContext(pool, getSessionId(req))
    const reply = await reactWithNvidiaCoach({
      event,
      pool,
      solPriceUsd: solUsd,
      solChange24h,
      top10Pct: typeof top10Pct === 'number' ? top10Pct : tokenHealth?.top10Pct ?? null,
      tokenHealth,
      topHolders,
      position,
      recentCandles,
      recentTrades,
      walletSummary,
    })
    res.json(reply)
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Coach reaction failed' })
  }
})

app.post('/api/trade', tradeRateLimit, async (req, res) => {
  try {
    const { poolAddress, symbol, side, amountSol, slippagePct = 5, forceExit = false } = req.body ?? {}
    const pool = await findPool(String(poolAddress || symbol || ''))
    if (!pool) {
      res.status(404).json({ ok: false, error: 'No active Solana pool found for that contract address.' })
      return
    }
    const sessionId = getSessionId(req)
    await ensurePortfolioLoaded(sessionId, true)
    const [sol, rug] = await Promise.all([
      getSolPrice(),
      getRugCheckSummary(pool.baseTokenAddress).catch(() => null),
    ])
    const result = executePaperTrade({
      pool,
      side: side === 'sell' ? 'sell' : 'buy',
      amountSol: Number(amountSol),
      slippagePct: Number(slippagePct) || 5,
      solPriceUsd: sol.usd,
      sessionId,
      forceExit: Boolean(forceExit),
      onChainTrap: Boolean(rug?.isHoneypot),
    })

    if (result.ok && 'autopsy' in result && result.autopsy && result.closedTrade) {
      const enriched = await enrichAutopsyWithNvidia({
        symbol: pool.symbol,
        sizeSol: result.closedTrade.sizeSol,
        pnlSol: result.closedTrade.pnlSol,
        pnlPct: result.closedTrade.pnlPct,
        entryImpactPct: result.closedTrade.entryImpactPct ?? 0.5,
        exitImpactPct: result.closedTrade.exitImpactPct ?? 0.5,
        reserveUsd: pool.reserveUsd,
        autopsy: result.autopsy,
      })
      result.autopsy = enriched
      result.closedTrade.autopsy = enriched
    }

    if (result.ok) {
      await flushPortfolioWrite(sessionId)
    }

    res.status(result.ok ? 200 : 400).json(result)
  } catch (err) {
    res.status(503).json({ ok: false, error: err instanceof Error ? err.message : 'Trade failed' })
  }
})

app.post('/api/levels/claim', tradeRateLimit, async (req, res) => {
  try {
    const authUser = getAuthUser(req)
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Log in to claim level rewards.' })
      return
    }
    const sessionId = `user_${authUser.id}`
    await ensurePortfolioLoaded(sessionId, true)
    const { level } = req.body ?? {}
    const result = claimLevelReward(Number(level), sessionId)
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error })
      return
    }
    await flushPortfolioWrite(sessionId)
    const portfolio = await buildEnrichedPortfolio(sessionId)
    res.setHeader('Cache-Control', 'no-store')
    res.json({
      ok: true,
      level: result.level,
      title: result.title,
      rewardSol: result.rewardSol,
      portfolio,
    })
  } catch (err) {
    res.status(503).json({ ok: false, error: err instanceof Error ? err.message : 'Could not claim level reward' })
  }
})

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`TrenchFun CoinGecko API & WS server listening on http://0.0.0.0:${PORT} (WS at /ws)`)
})
