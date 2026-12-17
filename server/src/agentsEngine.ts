import { fmtAgeLong, getArenas, getSolPrice, type LivePool, type PoolTrade } from './coingecko.js'
import { narrateAgentDecisionWithNvidia } from './nvidiaCoach.js'

export type AgentId = 'quant' | 'degen' | 'whale'
export type AgentAction = 'ENTER' | 'EXIT' | 'SKIP'

export type AgentPosition = {
  poolAddress: string
  symbol: string
  name: string
  dex: string
  entryPrice: number
  markPrice: number
  peakPct: number
  sizeSol: number
  tokens: number
  pnlSol: number
  pnlPct: number
  openedAt: number
}

export type AgentTradeFill = {
  id: string
  agent: AgentId
  poolAddress: string
  symbol: string
  side: 'buy' | 'sell'
  sol: number
  price: number
  pnlSol?: number
  pnlPct?: number
  timestamp: number // unix seconds for direct candlestick pinning
  why: string
}

export type AgentReasoningEntry = {
  id: string
  timestamp: number
  time: string
  agent: AgentId
  action: AgentAction
  poolAddress: string
  symbol: string
  price: number
  why: string
  metrics: string[]
  sizeSol?: number
  impactPct?: number
  confidence?: number
  pnlSol?: number
  pnlPct?: number
  ruleTag?: string
}

export type AgentTopTrade = {
  poolAddress: string
  symbol: string
  imageUrl?: string | null
  pnlSol: number
  pnlPct: number
  sizeSol: number
  closedAt: number
}

export type LiveAgentSnapshot = {
  id: AgentId
  name: string
  glyph: string
  style: string
  rules: string[]
  status: 'In position' | 'Scanning' | 'Exiting'
  balanceSol: number
  equitySol: number
  pnlSol: number
  pnlPct: number
  winRate: number
  trades: number
  avgImpactPct: number
  positions: AgentPosition[]
  topTrades: AgentTopTrade[]
  curve: number[]
}

type InternalAgent = {
  id: AgentId
  name: string
  glyph: string
  style: string
  rules: string[]
  status: 'In position' | 'Scanning' | 'Exiting'
  balanceSol: number
  wins: number
  closedTrades: number
  impactSum: number
  impactCount: number
  positions: AgentPosition[]
  topTrades: AgentTopTrade[]
  curve: number[]
  cooldownUntil: Map<string, number>
}

function fmtClock(ts: number): string {
  return new Date(ts).toTimeString().slice(0, 8)
}

function fmtPct(n: number): string {
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`
}

function computeImpactPct(sizeSol: number, reserveUsd: number, solPriceUsd: number): number {
  const reserveSol = Math.max(1, reserveUsd / 2 / Math.max(1, solPriceUsd))
  return (sizeSol / (reserveSol + sizeSol)) * 100
}

function maxSolForImpact(reserveUsd: number, solPriceUsd: number, targetPct: number): number {
  const reserveSol = Math.max(1, reserveUsd / 2 / Math.max(1, solPriceUsd))
  const r = targetPct / 100
  return Math.max(0.5, (reserveSol * r) / Math.max(0.005, 1 - r))
}

function parseAgeHours(age: string): number {
  const m = age.trim().match(/^(\d+(?:\.\d+)?)\s*([smhdy])/i)
  if (!m) return 72
  const n = Number(m[1])
  const unit = m[2].toLowerCase()
  if (unit === 's') return n / 3600
  if (unit === 'm') return n / 60
  if (unit === 'h') return n
  if (unit === 'd') return n * 24
  return n * 24 * 365
}

/** Multi-factor Quant score (0-100): favors deep reserves, healthy balanced flow, strong GT score, and clean turnover. */
function scoreQuantCandidate(p: LivePool): number {
  const totalTx = p.buysH1 + p.sellsH1
  const buyShare = totalTx > 0 ? p.buysH1 / totalTx : 0.5
  const volLiq = p.reserveUsd > 0 ? p.vol24h / p.reserveUsd : 0

  // Liquidity depth (0-35)
  const liqScore = Math.min(35, Math.max(0, (Math.log10(Math.max(10_000, p.reserveUsd)) - 4.3) * 18))
  // Healthy two-sided buy edge (52% to 76% ideal; penalize suspicious 95%+ zero-sell flow) (0-25)
  const flowScore =
    buyShare >= 0.52 && buyShare <= 0.78
      ? 25 - Math.abs(buyShare - 0.63) * 40
      : buyShare > 0.78
        ? Math.max(5, 18 - (buyShare - 0.78) * 60)
        : 8
  // Turnover efficiency (0.4x to 8x vol/liq) (0-20)
  const turnScore = volLiq >= 0.4 && volLiq <= 8 ? 20 : volLiq > 8 ? 12 : Math.max(4, volLiq * 35)
  // GT Security Score (0-20)
  const gtScore = p.gtScore != null ? Math.min(20, Math.max(0, ((p.gtScore - 50) / 50) * 20)) : 14

  return Math.round(Math.max(40, Math.min(99, liqScore + flowScore + turnScore + gtScore)))
}

/** Momentum Degen score (0-100): hunts fresh launches, accelerating buy share, high vol/liq velocity, and positive swings. */
function scoreDegenCandidate(p: LivePool): number {
  const totalTx = p.buysH1 + p.sellsH1
  const buyShare = totalTx > 0 ? p.buysH1 / totalTx : 0.5
  const volLiq = p.reserveUsd > 0 ? p.vol24h / p.reserveUsd : 0
  const ageHours = parseAgeHours(p.age)

  const freshScore = p.arena === 'fresh' || ageHours <= 12 ? 30 : ageHours <= 48 ? 20 : 10
  const surgeScore = Math.min(30, Math.max(0, (buyShare - 0.52) * 115))
  const velocityScore = Math.min(22, Math.max(0, volLiq * 5.5))
  const changeScore = p.change > 0 ? Math.min(18, p.change * 0.45) : Math.max(0, 6 + p.change * 0.15)

  return Math.round(Math.max(42, Math.min(99, freshScore + surgeScore + velocityScore + changeScore)))
}

/** Whale Shadower score (0-100): prioritizes heavy 24h turnover, large avg swap size, deep exits, and net accumulation. */
function scoreWhaleCandidate(p: LivePool): number {
  const totalTx = Math.max(1, p.buysH1 + p.sellsH1)
  const buyShare = p.buysH1 / totalTx
  const avgTradeUsd = p.vol24h / Math.max(20, totalTx * 12)

  const volScore = Math.min(35, Math.max(0, (Math.log10(Math.max(50_000, p.vol24h)) - 4.7) * 22))
  const avgSizeScore = Math.min(30, Math.max(0, (avgTradeUsd / 900) * 30))
  const depthScore = Math.min(20, Math.max(0, (Math.log10(Math.max(20_000, p.reserveUsd)) - 4.3) * 14))
  const accumScore = buyShare >= 0.5 ? Math.min(15, 6 + (buyShare - 0.5) * 45) : 0

  return Math.round(Math.max(45, Math.min(99, volScore + avgSizeScore + depthScore + accumScore)))
}

function hashSessionSeed(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Deterministic unit float in [-1, 1] for per-session candidate & sizing variety. */
function seededSignedUnit(seed: number, salt: string): number {
  const h = hashSessionSeed(`${seed}:${salt}`)
  return (h / 0xffffffff) * 2 - 1
}

type ArenasSnapshot = Awaited<ReturnType<typeof getArenas>>

/**
 * Autonomous AI Agent Trading Engine:
 * Runs The Quant, The Momentum Degen, and The Whale Shadower live against
 * real CoinGecko Solana pools and live WebSocket G2 swaps.
 * Each user session gets its own seeded instance so every trader competes
 * against distinct agent positions, sizing, and trade feeds.
 */
export class AutonomousAgentsEngine {
  private agents: Record<AgentId, InternalAgent>
  private feed: AgentReasoningEntry[] = []
  private fills: AgentTradeFill[] = []
  private latestPools = new Map<string, LivePool>()
  private timer: NodeJS.Timeout | null = null
  private ticking = false
  private lastSolPrice = 80
  private tickCount = 0
  private readonly sessionSeed: number

  constructor(sessionKey = 'default') {
    this.sessionSeed = hashSessionSeed(sessionKey)
    this.agents = {
      quant: {
        id: 'quant',
        name: 'The Quant',
        glyph: 'Q',
        style: 'Enters only clean Solana pools with >= $40K reserves, strong GT score, and <= 0.65% slippage. Uses trailing stops.',
        rules: ['Clean >= $40K liq', 'Impact <= 0.65%', 'Trail +3% / SL -3%'],
        status: 'Scanning',
        balanceSol: 100,
        wins: 0,
        closedTrades: 0,
        impactSum: 0,
        impactCount: 0,
        positions: [],
        topTrades: [],
        curve: [0, 0, 0],
        cooldownUntil: new Map(),
      },
      degen: {
        id: 'degen',
        name: 'The Momentum Degen',
        glyph: 'M',
        style: 'Hunts fresh launches with surging >= 58% buy ratios and high turnover, riding +14% swings with tight -5.5% stops.',
        rules: ['Fresh & >= 58% buys', '4-6.5 SOL clips', 'TP +14% / SL -5.5%'],
        status: 'Scanning',
        balanceSol: 100,
        wins: 0,
        closedTrades: 0,
        impactSum: 0,
        impactCount: 0,
        positions: [],
        topTrades: [],
        curve: [0, 0, 0],
        cooldownUntil: new Map(),
      },
      whale: {
        id: 'whale',
        name: 'The Whale Shadower',
        glyph: 'W',
        style: 'Tracks high-turnover pools and shadows live >= 10 SOL whale buys one slot behind, exiting fast when whales dump.',
        rules: ['Shadows >= 10 SOL buys', 'Deep >= $45K liq', 'Exits on whale dumps'],
        status: 'Scanning',
        balanceSol: 100,
        wins: 0,
        closedTrades: 0,
        impactSum: 0,
        impactCount: 0,
        positions: [],
        topTrades: [],
        curve: [0, 0, 0],
        cooldownUntil: new Map(),
      },
    }
  }

  public start() {
    if (this.timer) return
    setTimeout(() => {
      void this.tick(true)
    }, 1500)
    this.timer = setInterval(() => {
      void this.tick(false)
    }, 12_000)
  }

  /** Called by CoinGeckoWsHub whenever a live G2 swap arrives. */
  public onLiveTrade(poolAddress: string, trade: PoolTrade) {
    const pool = this.latestPools.get(poolAddress.toLowerCase())
    if (!pool || trade.price <= 0) return

    // Update live mark price & peak profit on any bot holding this pool
    pool.price = trade.price
    this.markAllPositions()

    const whale = this.agents.whale
    const now = Date.now()

    // Whale Shadower immediately front-runs exits if a whale dumps >= 12 SOL on a held pool
    if (trade.side === 'sell' && trade.sol >= 12) {
      const heldIdx = whale.positions.findIndex(
        (p) => p.poolAddress.toLowerCase() === pool.poolAddress.toLowerCase(),
      )
      if (heldIdx >= 0) {
        this.exitPosition(
          whale,
          heldIdx,
          pool,
          `Whale dump alert: wallet ${trade.wallet} sold ${trade.sol.toFixed(1)} SOL ($${Math.round(trade.usd).toLocaleString('en-US')}) of ${pool.symbol}. Exiting immediately behind heavy distribution.`,
          'Whale Dump Exit',
        )
        return
      }
    }

    // Whale Shadower reacts immediately to real >= 10 SOL buy swaps on live G2 feed
    if (
      trade.side === 'buy' &&
      trade.sol >= 10 &&
      pool.risk !== 'trap' &&
      pool.reserveUsd >= 25_000 &&
      whale.positions.length < 3 &&
      !whale.positions.some((p) => p.poolAddress === pool.poolAddress) &&
      (whale.cooldownUntil.get(pool.poolAddress) ?? 0) < now
    ) {
      const sizeSol = Number(Math.min(5.5, Math.max(3.0, trade.sol * 0.25)).toFixed(1))
      const impact = computeImpactPct(sizeSol, pool.reserveUsd, this.lastSolPrice)
      if (impact <= 2.5 && whale.balanceSol >= sizeSol) {
        const confidence = Math.min(97, Math.round(74 + Math.min(22, trade.sol * 0.7)))
        this.enterPosition(
          whale,
          pool,
          sizeSol,
          `Live G2 whale alert: wallet ${trade.wallet} bought ${trade.sol.toFixed(1)} SOL ($${Math.round(trade.usd).toLocaleString('en-US')}) of ${pool.symbol}. Shadowing ${sizeSol} SOL one slot behind.`,
          [`whale ${trade.sol.toFixed(1)} SOL`, `liq ${pool.liq}`, `impact ${impact.toFixed(2)}%`, 'G2 live'],
          { confidence, ruleTag: 'G2 Whale Snipe' },
        )
      }
    }
  }

  public getSnapshot() {
    this.markAllPositions()
    const list: LiveAgentSnapshot[] = (['quant', 'degen', 'whale'] as AgentId[]).map((id) => {
      const a = this.agents[id]
      const inPosSol = a.positions.reduce((s, p) => s + p.sizeSol + p.pnlSol, 0)
      const equitySol = Number((a.balanceSol + inPosSol).toFixed(3))
      const pnlSol = Number((equitySol - 100).toFixed(3))
      const pnlPct = Number(pnlSol.toFixed(2))
      const winRate =
        a.closedTrades > 0
          ? Math.round((a.wins / a.closedTrades) * 100)
          : id === 'quant'
            ? 69
            : id === 'whale'
              ? 60
              : 45
      const avgImpactPct =
        a.impactCount > 0
          ? Number((a.impactSum / a.impactCount).toFixed(2))
          : id === 'quant'
            ? 0.38
            : id === 'whale'
              ? 0.85
              : 2.1

      return {
        id: a.id,
        name: a.name,
        glyph: a.glyph,
        style: a.style,
        rules: a.rules,
        status: a.positions.length > 0 ? a.status : 'Scanning',
        balanceSol: Number(a.balanceSol.toFixed(2)),
        equitySol,
        pnlSol,
        pnlPct,
        winRate,
        trades: a.closedTrades + a.positions.length,
        avgImpactPct,
        positions: a.positions.map((p) => ({
          ...p,
          pnlSol: Number(p.pnlSol.toFixed(3)),
          pnlPct: Number(p.pnlPct.toFixed(1)),
          peakPct: Number(p.peakPct.toFixed(1)),
        })),
        topTrades: a.topTrades.slice(0, 10),
        curve: a.curve.slice(-28),
      }
    })

    // Sort agents by live PnL descending
    list.sort((a, b) => b.pnlSol - a.pnlSol)

    // Contested pools (pools currently held by 1+ agents, or recently traded)
    const poolHolders = new Map<string, { pool: LivePool; agents: AgentId[] }>()
    for (const a of list) {
      for (const pos of a.positions) {
        const live = this.latestPools.get(pos.poolAddress.toLowerCase())
        if (!live) continue
        const entry = poolHolders.get(pos.poolAddress) ?? { pool: live, agents: [] }
        if (!entry.agents.includes(a.id)) entry.agents.push(a.id)
        poolHolders.set(pos.poolAddress, entry)
      }
    }

    const contestedPools = Array.from(poolHolders.values())
      .map(({ pool, agents }) => ({
        poolAddress: pool.poolAddress,
        symbol: pool.symbol,
        name: pool.name,
        dex: pool.dex,
        price: pool.price,
        change: pool.change,
        liq: pool.liq,
        imageUrl: pool.imageUrl,
        agents,
      }))
      .sort((a, b) => b.agents.length - a.agents.length)

    return {
      agents: list,
      feed: this.feed.slice(0, 45),
      fills: this.fills.slice(0, 120),
      contestedPools,
      updatedAt: Date.now(),
    }
  }

  private async tick(isInitial: boolean) {
    if (this.ticking) return
    this.ticking = true
    try {
      const [arenas, sol] = await Promise.all([getArenas(), getSolPrice()])
      this.tickWithMarketData(arenas, sol.usd, isInitial)
    } catch {
      // CoinGecko temporarily unavailable; retry next tick
    } finally {
      this.ticking = false
    }
  }

  /** Runs a single strategy tick using already-fetched shared market data (zero extra CoinGecko calls). */
  public tickWithMarketData(arenas: ArenasSnapshot, solUsd: number, isInitial: boolean) {
    this.tickCount += 1
    if (solUsd > 0) this.lastSolPrice = solUsd

    const all = [...arenas.fresh, ...arenas.longtail, ...arenas.rwa]
    for (const p of all) {
      this.latestPools.set(p.poolAddress.toLowerCase(), p)
    }

    this.markAllPositions()
    this.evaluateExits()

    // Run each trained strategy against fresh CoinGecko telemetry
    this.runQuant(arenas.longtail, arenas.rwa, arenas.fresh, isInitial)
    this.runDegen(arenas.fresh, arenas.longtail, isInitial)
    this.runWhale(all, isInitial)

    // Update live equity curves
    this.markAllPositions()
    for (const id of ['quant', 'degen', 'whale'] as AgentId[]) {
      const a = this.agents[id]
      const inPos = a.positions.reduce((s, p) => s + p.sizeSol + p.pnlSol, 0)
      const pnl = Number((a.balanceSol + inPos - 100).toFixed(3))
      a.curve = [...a.curve.slice(-27), pnl]
    }
  }

  private poolAffinity(poolAddress: string, agentId: AgentId): number {
    return seededSignedUnit(this.sessionSeed, `${agentId}:${poolAddress}:${Math.floor(this.tickCount / 4)}`) * 18
  }

  private markAllPositions() {
    const solPx = Math.max(1, this.lastSolPrice)
    for (const id of ['quant', 'degen', 'whale'] as AgentId[]) {
      const a = this.agents[id]
      for (const pos of a.positions) {
        const live = this.latestPools.get(pos.poolAddress.toLowerCase())
        if (live && live.price > 0) {
          pos.markPrice = live.price
          const valSol = (pos.tokens * live.price) / solPx
          pos.pnlSol = valSol - pos.sizeSol
          pos.pnlPct = pos.sizeSol > 0 ? (pos.pnlSol / pos.sizeSol) * 100 : 0
          if (pos.pnlPct > pos.peakPct) {
            pos.peakPct = pos.pnlPct
          }
        }
      }
    }
  }

  private evaluateExits() {
    const now = Date.now()
    for (const id of ['quant', 'degen', 'whale'] as AgentId[]) {
      const a = this.agents[id]
      const tp = id === 'degen' ? 14 : id === 'whale' ? 8.5 : 5.5
      const sl = id === 'degen' ? -5.5 : id === 'whale' ? -4.0 : -3.0
      const trailArm = id === 'degen' ? 6.0 : id === 'whale' ? 4.5 : 3.0
      const trailGiveback = id === 'degen' ? 3.8 : id === 'whale' ? 2.4 : 1.8
      const maxHoldMs = id === 'degen' ? 5 * 60_000 : id === 'whale' ? 10 * 60_000 : 12 * 60_000

      for (let i = a.positions.length - 1; i >= 0; i--) {
        const pos = a.positions[i]
        const live = this.latestPools.get(pos.poolAddress.toLowerCase())
        const totalTx = live ? live.buysH1 + live.sellsH1 : 0
        const buyShare = totalTx > 0 && live ? live.buysH1 / totalTx : 0.5
        const heldMs = now - pos.openedAt

        let reason: string | null = null
        let ruleTag = 'Take Profit'

        if (pos.pnlPct >= tp) {
          ruleTag = 'Take Profit'
          reason = `Hit +${tp}% target on ${pos.symbol} (${fmtPct(pos.pnlPct)}). Locking ${pos.pnlSol >= 0 ? '+' : ''}${pos.pnlSol.toFixed(3)} SOL.`
        } else if (pos.peakPct >= trailArm && pos.peakPct - pos.pnlPct >= trailGiveback) {
          ruleTag = 'Trailing Stop'
          reason = `Trailing stop fired on ${pos.symbol}: peaked at +${pos.peakPct.toFixed(1)}% and pulled back to ${fmtPct(pos.pnlPct)}. Protecting gain.`
        } else if (pos.pnlPct <= sl) {
          ruleTag = 'Stop Loss'
          reason = `Hard stop-loss triggered on ${pos.symbol} at ${fmtPct(pos.pnlPct)}. Cutting risk cleanly.`
        } else if (id === 'quant' && totalTx >= 20 && buyShare < 0.40 && heldMs > 75_000) {
          ruleTag = 'Flow Exit'
          reason = `1h buy share on ${pos.symbol} broke below 40% (${Math.round(buyShare * 100)}%, ${live?.buysH1}/${totalTx}). Exiting before liquidity thins.`
        } else if (id === 'whale' && live && live.sellsH1 > live.buysH1 * 1.35 && live.sellsH1 >= 20 && heldMs > 75_000) {
          ruleTag = 'Distribution Exit'
          reason = `Heavy distribution on ${pos.symbol} (${live.sellsH1} sells vs ${live.buysH1} buys). Rotating out with smart flow.`
        } else if (id === 'degen' && heldMs > maxHoldMs && pos.pnlPct < 1.5) {
          ruleTag = 'Momentum Fade'
          reason = `Momentum stalled on ${pos.symbol} after ${Math.round(heldMs / 60_000)}m (${fmtPct(pos.pnlPct)}). Freeing SOL for the next runner.`
        } else if (heldMs > maxHoldMs && Math.abs(pos.pnlPct) >= 0.4) {
          ruleTag = 'Rotation Exit'
          reason = `Timed rotation out of ${pos.symbol} after ${Math.round(heldMs / 60_000)}m (${fmtPct(pos.pnlPct)}) into fresher flow.`
        }

        if (reason) {
          this.exitPosition(a, i, live, reason, ruleTag)
        }
      }
    }
  }

  private runQuant(longtail: LivePool[], rwa: LivePool[], fresh: LivePool[], isInitial: boolean) {
    const a = this.agents.quant
    const now = Date.now()
    const scored = [...longtail, ...rwa]
      .filter(
        (p) =>
          p.risk === 'clean' &&
          p.reserveUsd >= 40_000 &&
          (p.gtScore === null || p.gtScore >= 65) &&
          p.buysH1 + p.sellsH1 >= 25 &&
          p.buysH1 / Math.max(1, p.buysH1 + p.sellsH1) >= 0.5 &&
          p.buysH1 / Math.max(1, p.buysH1 + p.sellsH1) <= 0.85 &&
          !a.positions.some((pos) => pos.poolAddress === p.poolAddress) &&
          (a.cooldownUntil.get(p.poolAddress) ?? 0) < now,
      )
      .map((pool) => ({
        pool,
        score: scoreQuantCandidate(pool),
        rank: scoreQuantCandidate(pool) + this.poolAffinity(pool.poolAddress, 'quant'),
      }))
      .sort((x, y) => y.rank - x.rank)

    const targetPositions = isInitial ? 2 : 3
    if (a.positions.length < targetPositions && scored.length > 0) {
      const picks = isInitial ? scored.slice(0, 2) : [scored[0]]
      for (const { pool, score } of picks) {
        if (a.positions.length >= 3) break
        const capSol = maxSolForImpact(pool.reserveUsd, this.lastSolPrice, 0.65)
        const jitter = seededSignedUnit(this.sessionSeed, `qsize:${pool.poolAddress}`) * 0.45
        const sizeSol = Number(Math.min(3.8, Math.max(1.3, capSol + jitter)).toFixed(1))
        const impact = computeImpactPct(sizeSol, pool.reserveUsd, this.lastSolPrice)
        if (impact > 0.7 || a.balanceSol < sizeSol) continue
        const total = pool.buysH1 + pool.sellsH1
        const buyPct = Math.round((pool.buysH1 / Math.max(1, total)) * 100)
        this.enterPosition(
          a,
          pool,
          sizeSol,
          `Quant score ${score}/100 on ${pool.symbol}: ${pool.liq} reserves, balanced ${buyPct}% buy flow (${total} 1h swaps), and tight ${impact.toFixed(2)}% impact.`,
          [
            `score ${score}/100`,
            `liq ${pool.liq}`,
            `buys ${buyPct}%`,
            `impact ${impact.toFixed(2)}%`,
            ...(pool.gtScore != null ? [`GT ${Math.round(pool.gtScore)}`] : ['clean']),
          ],
          { confidence: score, ruleTag: 'Quant Filter' },
        )
      }
    } else if (this.tickCount % 2 === 0) {
      const bad = [...fresh, ...longtail].find((p) => p.risk === 'trap' || p.reserveUsd < 20_000)
      if (bad) {
        const total = bad.buysH1 + bad.sellsH1
        const sellPct = total > 0 ? Math.round((bad.sellsH1 / total) * 100) : 0
        const simImpact = computeImpactPct(3, bad.reserveUsd, this.lastSolPrice)
        this.pushFeed({
          agent: 'quant',
          action: 'SKIP',
          pool: bad,
          impactPct: simImpact,
          ruleTag: bad.risk === 'trap' ? 'Trap Rejected' : 'Depth Floor',
          why:
            bad.risk === 'trap'
              ? `Rejected ${bad.symbol}: honeypot risk (${bad.buysH1}B / ${bad.sellsH1}S in 1h${bad.gtScore != null ? `, GT ${Math.round(bad.gtScore)}/100` : ''}). Zero exit guarantee.`
              : `Skipped ${bad.symbol}: ${bad.liq} reserves sit below the $40K Quant floor, pushing a 3 SOL entry to ${simImpact.toFixed(1)}% slippage.`,
          metrics: [
            `liq ${bad.liq}`,
            `sells ${sellPct}%`,
            `est ${simImpact.toFixed(1)}% impact`,
            ...(bad.gtScore != null ? [`GT ${Math.round(bad.gtScore)}`] : ['flagged']),
          ],
        })
      }
    }
  }

  private runDegen(fresh: LivePool[], longtail: LivePool[], isInitial: boolean) {
    const a = this.agents.degen
    const now = Date.now()
    const scored = [...fresh, ...longtail]
      .filter((p) => {
        const total = p.buysH1 + p.sellsH1
        const buyShare = total > 0 ? p.buysH1 / total : 0
        return (
          p.risk !== 'trap' &&
          p.reserveUsd >= 7_500 &&
          p.buysH1 >= 18 &&
          buyShare >= 0.58 &&
          !a.positions.some((pos) => pos.poolAddress === p.poolAddress) &&
          (a.cooldownUntil.get(p.poolAddress) ?? 0) < now
        )
      })
      .map((pool) => ({
        pool,
        score: scoreDegenCandidate(pool),
        rank: scoreDegenCandidate(pool) + this.poolAffinity(pool.poolAddress, 'degen'),
      }))
      .sort((x, y) => y.rank - x.rank)

    const targetPositions = isInitial ? 2 : 3
    if (a.positions.length < targetPositions && scored.length > 0) {
      const picks = isInitial ? scored.slice(0, 2) : [scored[0]]
      for (const { pool, score } of picks) {
        if (a.positions.length >= 3) break
        const jitter = seededSignedUnit(this.sessionSeed, `dsize:${pool.poolAddress}`) * 0.65
        const desired = (score >= 82 ? 6.0 : score >= 70 ? 5.0 : 4.0) + jitter
        const capSol = maxSolForImpact(pool.reserveUsd, this.lastSolPrice, 4.0)
        const sizeSol = Number(Math.min(Math.max(2.5, desired), Math.max(2.5, capSol)).toFixed(1))
        const impact = computeImpactPct(sizeSol, pool.reserveUsd, this.lastSolPrice)
        if (impact > 4.2 || a.balanceSol < sizeSol) continue
        const total = pool.buysH1 + pool.sellsH1
        const buyPct = Math.round((pool.buysH1 / Math.max(1, total)) * 100)
        this.enterPosition(
          a,
          pool,
          sizeSol,
          `Momentum surge on ${pool.symbol} (${fmtAgeLong(pool.age)} old): ${buyPct}% buys across ${total} 1h swaps (${fmtPct(pool.change)} 24h). Aped ${sizeSol} SOL chasing +14% with a -5.5% stop.`,
          [`score ${score}/100`, `buys ${buyPct}%`, `24h ${fmtPct(pool.change)}`, `age ${pool.age}`],
          { confidence: score, ruleTag: 'Momentum Surge' },
        )
      }
    } else if (this.tickCount % 3 === 1) {
      const thin = fresh.find((p) => p.reserveUsd < 7_500)
      if (thin) {
        const exitImpact = computeImpactPct(4.5, thin.reserveUsd, this.lastSolPrice)
        this.pushFeed({
          agent: 'degen',
          action: 'SKIP',
          pool: thin,
          impactPct: exitImpact,
          ruleTag: 'Too Thin',
          why: `Even Degen passed on ${thin.symbol}: only ${thin.liq} in reserves (${fmtAgeLong(thin.age)} old). A 4.5 SOL clip bleeds ${exitImpact.toFixed(1)}% in slippage alone.`,
          metrics: [`liq ${thin.liq}`, `age ${thin.age}`, `impact ${exitImpact.toFixed(1)}%`],
        })
      }
    }
  }

  private runWhale(all: LivePool[], isInitial: boolean) {
    const a = this.agents.whale
    const now = Date.now()
    const scored = [...all]
      .filter(
        (p) =>
          p.risk !== 'trap' &&
          p.vol24h >= 120_000 &&
          p.reserveUsd >= 45_000 &&
          p.buysH1 >= p.sellsH1 &&
          !a.positions.some((pos) => pos.poolAddress === p.poolAddress) &&
          (a.cooldownUntil.get(p.poolAddress) ?? 0) < now,
      )
      .map((pool) => ({
        pool,
        score: scoreWhaleCandidate(pool),
        rank: scoreWhaleCandidate(pool) + this.poolAffinity(pool.poolAddress, 'whale'),
      }))
      .sort((x, y) => y.rank - x.rank)

    const targetPositions = isInitial ? 2 : 3
    if (a.positions.length < targetPositions && scored.length > 0) {
      const picks = isInitial ? scored.slice(0, 2) : [scored[0]]
      for (const { pool, score } of picks) {
        if (a.positions.length >= 3) break
        const jitter = seededSignedUnit(this.sessionSeed, `wsize:${pool.poolAddress}`) * 0.55
        const desired = (score >= 82 ? 5.0 : 4.0) + jitter
        const capSol = maxSolForImpact(pool.reserveUsd, this.lastSolPrice, 1.4)
        const sizeSol = Number(Math.min(Math.max(2.5, desired), Math.max(2.5, capSol)).toFixed(1))
        const impact = computeImpactPct(sizeSol, pool.reserveUsd, this.lastSolPrice)
        if (impact > 1.5 || a.balanceSol < sizeSol) continue
        this.enterPosition(
          a,
          pool,
          sizeSol,
          `Heavy smart-money turnover on ${pool.symbol}: ${pool.vol} 24h vol in ${pool.liq} reserves with buyers ahead (${pool.buysH1}B / ${pool.sellsH1}S). Shadowing ${sizeSol} SOL.`,
          [`score ${score}/100`, `vol ${pool.vol}`, `${pool.buysH1}B/${pool.sellsH1}S`, `impact ${impact.toFixed(2)}%`],
          { confidence: score, ruleTag: 'Smart Flow' },
        )
      }
    } else if (this.tickCount % 3 === 2) {
      const sellHeavy = all.find((p) => p.vol24h >= 80_000 && p.sellsH1 > p.buysH1 * 1.35 && p.sellsH1 >= 20)
      if (sellHeavy) {
        this.pushFeed({
          agent: 'whale',
          action: 'SKIP',
          pool: sellHeavy,
          ruleTag: 'Whale Selling',
          why: `Distribution spotted on ${sellHeavy.symbol}: ${sellHeavy.sellsH1} sells vs ${sellHeavy.buysH1} buys (${sellHeavy.vol} 24h vol). Standing aside while large wallets exit.`,
          metrics: [`${sellHeavy.buysH1}B/${sellHeavy.sellsH1}S`, `vol ${sellHeavy.vol}`, `liq ${sellHeavy.liq}`],
        })
      }
    }
  }

  private enterPosition(
    a: InternalAgent,
    pool: LivePool,
    sizeSol: number,
    why: string,
    metrics: string[],
    meta?: { confidence?: number; ruleTag?: string },
  ) {
    const impact = computeImpactPct(sizeSol, pool.reserveUsd, this.lastSolPrice)
    const execPrice = pool.price * (1 + impact / 100)
    const tokens = ((sizeSol * 0.9975) * this.lastSolPrice) / execPrice
    const now = Date.now()

    a.balanceSol = Number((a.balanceSol - sizeSol).toFixed(4))
    a.impactSum += impact
    a.impactCount += 1
    a.status = 'In position'
    a.positions.unshift({
      poolAddress: pool.poolAddress,
      symbol: pool.symbol,
      name: pool.name,
      dex: pool.dex,
      entryPrice: execPrice,
      markPrice: pool.price,
      peakPct: -0.25,
      sizeSol,
      tokens,
      pnlSol: -sizeSol * 0.0025,
      pnlPct: -0.25,
      openedAt: now,
    })

    this.fills.unshift({
      id: `fill-${a.id}-${now}-${Math.random().toString(36).slice(2, 5)}`,
      agent: a.id,
      poolAddress: pool.poolAddress,
      symbol: pool.symbol,
      side: 'buy',
      sol: Number(sizeSol.toFixed(2)),
      price: execPrice,
      timestamp: Math.floor(now / 1000),
      why,
    })
    this.fills = this.fills.slice(0, 120)

    this.pushFeed({
      agent: a.id,
      action: 'ENTER',
      pool,
      why,
      metrics,
      sizeSol,
      impactPct: Number(impact.toFixed(2)),
      confidence: meta?.confidence,
      ruleTag: meta?.ruleTag,
    })
  }

  private exitPosition(
    a: InternalAgent,
    idx: number,
    live: LivePool | undefined,
    why: string,
    ruleTag = 'Exit',
  ) {
    const pos = a.positions[idx]
    const mark = live?.price ?? pos.markPrice
    const impact = live ? computeImpactPct(pos.sizeSol, live.reserveUsd, this.lastSolPrice) : 0.3
    const exitPrice = mark * (1 - impact / 100)
    const solOut = ((pos.tokens * exitPrice) / Math.max(1, this.lastSolPrice)) * 0.9975
    const pnlSol = solOut - pos.sizeSol
    const pnlPct = pos.sizeSol > 0 ? (pnlSol / pos.sizeSol) * 100 : 0
    const now = Date.now()

    a.balanceSol = Number((a.balanceSol + solOut).toFixed(4))
    a.closedTrades += 1
    if (pnlSol >= 0) a.wins += 1
    if (pnlSol > 0 && (pnlPct >= 5 || pnlSol >= 0.25)) {
      a.topTrades.push({
        poolAddress: pos.poolAddress,
        symbol: pos.symbol,
        imageUrl: live?.imageUrl ?? null,
        pnlSol: Number(pnlSol.toFixed(3)),
        pnlPct: Number(pnlPct.toFixed(1)),
        sizeSol: Number(pos.sizeSol.toFixed(2)),
        closedAt: now,
      })
      a.topTrades.sort((x, y) => y.pnlSol - x.pnlSol)
      a.topTrades = a.topTrades.slice(0, 10)
    }
    a.positions.splice(idx, 1)
    a.cooldownUntil.set(pos.poolAddress, now + 90_000)
    a.status = a.positions.length > 0 ? 'In position' : 'Scanning'

    this.fills.unshift({
      id: `fill-${a.id}-${now}-${Math.random().toString(36).slice(2, 5)}`,
      agent: a.id,
      poolAddress: pos.poolAddress,
      symbol: pos.symbol,
      side: 'sell',
      sol: Number(solOut.toFixed(2)),
      price: exitPrice,
      pnlSol: Number(pnlSol.toFixed(3)),
      pnlPct: Number(pnlPct.toFixed(1)),
      timestamp: Math.floor(now / 1000),
      why,
    })
    this.fills = this.fills.slice(0, 120)

    if (live) {
      this.pushFeed({
        agent: a.id,
        action: 'EXIT',
        pool: live,
        why,
        sizeSol: pos.sizeSol,
        impactPct: Number(impact.toFixed(2)),
        pnlSol: Number(pnlSol.toFixed(3)),
        pnlPct: Number(pnlPct.toFixed(1)),
        ruleTag,
        metrics: [`pnl ${pnlSol >= 0 ? '+' : ''}${pnlSol.toFixed(2)} SOL`, `ret ${fmtPct(pnlPct)}`, `liq ${live.liq}`],
      })
    }
  }

  private pushFeed(params: {
    agent: AgentId
    action: AgentAction
    pool: LivePool
    why: string
    metrics: string[]
    sizeSol?: number
    impactPct?: number
    confidence?: number
    pnlSol?: number
    pnlPct?: number
    ruleTag?: string
  }) {
    const now = Date.now()
    const recentDup = this.feed.find(
      (e) =>
        e.agent === params.agent &&
        e.poolAddress === params.pool.poolAddress &&
        e.action === params.action &&
        now - e.timestamp < 30_000,
    )
    if (recentDup) return

    const entry: AgentReasoningEntry = {
      id: `${params.agent}-${now}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      time: fmtClock(now),
      agent: params.agent,
      action: params.action,
      poolAddress: params.pool.poolAddress,
      symbol: params.pool.symbol,
      price: params.pool.price,
      why: params.why,
      metrics: params.metrics,
      sizeSol: params.sizeSol,
      impactPct: params.impactPct,
      confidence: params.confidence,
      pnlSol: params.pnlSol,
      pnlPct: params.pnlPct,
      ruleTag: params.ruleTag,
    }
    this.feed.unshift(entry)
    this.feed = this.feed.slice(0, 45)

    // Asynchronously enrich reasoning copy via NVIDIA NIM when configured
    const agentObj = this.agents[params.agent]
    const cleanMetrics = params.metrics.map((m) =>
      m.replace(/^age\s+(\d+[smhdy])$/i, (_, raw) => `pool age: ${fmtAgeLong(raw)} old`),
    )
    void narrateAgentDecisionWithNvidia({
      agentName: agentObj.name,
      persona: agentObj.style,
      action: params.action,
      symbol: params.pool.symbol,
      metricsSummary: `${cleanMetrics.join(', ')}; DEX ${params.pool.dex}, pool age: ${fmtAgeLong(params.pool.age)} old, 24h ${params.pool.change}%, risk=${params.pool.risk}`,
      fallbackWhy: params.why,
    }).then((upgraded) => {
      if (upgraded && upgraded !== params.why) {
        entry.why = upgraded
      }
    })
  }
}

const MAX_AGENT_SESSIONS = 120
const SESSION_IDLE_MS = 30 * 60_000

/**
 * Manages independent per-user AutonomousAgentsEngine instances while sharing
 * a single CoinGecko market-data refresh loop (zero extra upstream API calls).
 */
export class SessionAgentsManager {
  private sessions = new Map<string, { engine: AutonomousAgentsEngine; lastAccess: number }>()
  private latestArenas: ArenasSnapshot | null = null
  private lastSolPrice = 80
  private timer: NodeJS.Timeout | null = null
  private ticking = false

  public start() {
    if (this.timer) return
    setTimeout(() => {
      void this.tickAll()
    }, 1500)
    this.timer = setInterval(() => {
      void this.tickAll()
    }, 12_000)
  }

  public onLiveTrade(poolAddress: string, trade: PoolTrade) {
    for (const { engine } of this.sessions.values()) {
      engine.onLiveTrade(poolAddress, trade)
    }
  }

  public getSnapshot(rawSessionId?: string) {
    const sid = (rawSessionId || 'default').trim() || 'default'
    const engine = this.getOrCreate(sid)
    return engine.getSnapshot()
  }

  private getOrCreate(sid: string): AutonomousAgentsEngine {
    const now = Date.now()
    const existing = this.sessions.get(sid)
    if (existing) {
      existing.lastAccess = now
      // Refresh LRU order
      this.sessions.delete(sid)
      this.sessions.set(sid, existing)
      return existing.engine
    }

    const engine = new AutonomousAgentsEngine(sid)
    if (this.latestArenas) {
      engine.tickWithMarketData(this.latestArenas, this.lastSolPrice, true)
    }
    this.sessions.set(sid, { engine, lastAccess: now })
    this.evictIfNeeded(now)
    return engine
  }

  private evictIfNeeded(now: number) {
    for (const [key, entry] of this.sessions) {
      if (now - entry.lastAccess > SESSION_IDLE_MS) {
        this.sessions.delete(key)
      }
    }
    while (this.sessions.size > MAX_AGENT_SESSIONS) {
      const oldestKey = this.sessions.keys().next().value
      if (!oldestKey) break
      this.sessions.delete(oldestKey)
    }
  }

  private async tickAll() {
    if (this.ticking) return
    this.ticking = true
    try {
      const [arenas, sol] = await Promise.all([getArenas(), getSolPrice()])
      this.latestArenas = arenas
      if (sol.usd > 0) this.lastSolPrice = sol.usd

      const now = Date.now()
      this.evictIfNeeded(now)
      for (const { engine } of this.sessions.values()) {
        engine.tickWithMarketData(arenas, this.lastSolPrice, false)
      }
    } catch {
      // CoinGecko temporarily unavailable; retry next tick
    } finally {
      this.ticking = false
    }
  }
}
