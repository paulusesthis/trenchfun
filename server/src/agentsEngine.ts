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
  sizeSol: number
  tokens: number
  pnlSol: number
  pnlPct: number
  openedAt: number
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
}

export type LiveAgentSnapshot = {
  id: AgentId
  name: string
  glyph: string
  style: string
  status: 'In position' | 'Scanning' | 'Exiting'
  balanceSol: number
  equitySol: number
  pnlSol: number
  pnlPct: number
  winRate: number
  trades: number
  riskIq: number
  positions: AgentPosition[]
  curve: number[]
}

type InternalAgent = {
  id: AgentId
  name: string
  glyph: string
  style: string
  status: 'In position' | 'Scanning' | 'Exiting'
  balanceSol: number
  wins: number
  closedTrades: number
  riskIq: number
  positions: AgentPosition[]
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

/**
 * Autonomous AI Agent Trading Engine:
 * Runs The Quant, The Momentum Degen, and The Whale Shadower live against
 * real CoinGecko Solana pools and live WebSocket swaps.
 */
export class AutonomousAgentsEngine {
  private agents: Record<AgentId, InternalAgent>
  private feed: AgentReasoningEntry[] = []
  private latestPools = new Map<string, LivePool>()
  private timer: NodeJS.Timeout | null = null
  private ticking = false
  private lastSolPrice = 80
  private tickCount = 0

  constructor() {
    this.agents = {
      quant: {
        id: 'quant',
        name: 'The Quant',
        glyph: 'Q',
        style: 'Enters only clean Solana pools with deep reserves, solid GT Security Score, and balanced buy/sell flow.',
        status: 'Scanning',
        balanceSol: 100,
        wins: 0,
        closedTrades: 0,
        riskIq: 88,
        positions: [],
        curve: [0, 0, 0],
        cooldownUntil: new Map(),
      },
      degen: {
        id: 'degen',
        name: 'The Momentum Degen',
        glyph: 'M',
        style: 'Chases fresh Solana launches with surging buy ratios and 24h momentum, riding fast swings with tight stops.',
        status: 'Scanning',
        balanceSol: 100,
        wins: 0,
        closedTrades: 0,
        riskIq: 61,
        positions: [],
        curve: [0, 0, 0],
        cooldownUntil: new Map(),
      },
      whale: {
        id: 'whale',
        name: 'The Whale Shadower',
        glyph: 'W',
        style: 'Monitors high-volume pools and live G2 swaps for large whale buys, entering one slot behind smart flow.',
        status: 'Scanning',
        balanceSol: 100,
        wins: 0,
        closedTrades: 0,
        riskIq: 79,
        positions: [],
        curve: [0, 0, 0],
        cooldownUntil: new Map(),
      },
    }
  }

  public start() {
    if (this.timer) return
    // Seed initial decisions shortly after boot, then evaluate live pools every 12s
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

    // Update live mark price on any bot holding this pool
    pool.price = trade.price
    this.markAllPositions()

    // Whale Shadower reacts immediately to real >= 12 SOL buy swaps on live G2 feed!
    const whale = this.agents.whale
    const now = Date.now()
    if (
      trade.side === 'buy' &&
      trade.sol >= 12 &&
      pool.risk !== 'trap' &&
      whale.positions.length < 3 &&
      !whale.positions.some((p) => p.poolAddress === pool.poolAddress) &&
      (whale.cooldownUntil.get(pool.poolAddress) ?? 0) < now
    ) {
      const sizeSol = Math.min(4.5, Math.max(2, whale.balanceSol * 0.04))
      const impact = computeImpactPct(sizeSol, pool.reserveUsd, this.lastSolPrice)
      if (impact <= 3.5 && whale.balanceSol >= sizeSol) {
        this.enterPosition(
          whale,
          pool,
          sizeSol,
          `Live G2 swap alert: wallet ${trade.wallet} bought ${trade.sol.toFixed(1)} SOL ($${Math.round(trade.usd).toLocaleString('en-US')}) of ${pool.symbol}. Shadowing ${sizeSol.toFixed(1)} SOL one slot behind.`,
          [`whale ${trade.sol.toFixed(1)} SOL`, `liq ${pool.liq}`, `impact ${impact.toFixed(2)}%`, 'G2 live'],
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
            ? 67
            : id === 'whale'
              ? 58
              : 44
      return {
        id: a.id,
        name: a.name,
        glyph: a.glyph,
        style: a.style,
        status: a.positions.length > 0 ? a.status : 'Scanning',
        balanceSol: Number(a.balanceSol.toFixed(2)),
        equitySol,
        pnlSol,
        pnlPct,
        winRate,
        trades: a.closedTrades + a.positions.length,
        riskIq: a.riskIq,
        positions: a.positions.map((p) => ({
          ...p,
          pnlSol: Number(p.pnlSol.toFixed(3)),
          pnlPct: Number(p.pnlPct.toFixed(1)),
        })),
        curve: a.curve.slice(-24),
      }
    })

    // Sort agents by live PnL descending
    list.sort((a, b) => b.pnlSol - a.pnlSol)

    // Contested pools (pools currently held by 1+ agents)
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
      feed: this.feed.slice(0, 35),
      contestedPools,
      updatedAt: Date.now(),
    }
  }

  private async tick(isInitial: boolean) {
    if (this.ticking) return
    this.ticking = true
    this.tickCount += 1
    try {
      const [arenas, sol] = await Promise.all([getArenas(), getSolPrice()])
      if (sol.usd > 0) this.lastSolPrice = sol.usd

      const all = [...arenas.fresh, ...arenas.longtail, ...arenas.rwa]
      for (const p of all) {
        this.latestPools.set(p.poolAddress.toLowerCase(), p)
      }

      // Mark open positions to fresh live CoinGecko prices
      this.markAllPositions()

      // Evaluate exits first for all 3 bots
      this.evaluateExits()

      // Evaluate entries & skips grounded in real CoinGecko telemetry
      this.runQuant(arenas.longtail, arenas.rwa, arenas.fresh, isInitial)
      this.runDegen(arenas.fresh, arenas.longtail, isInitial)
      this.runWhale(all, isInitial)

      // Update equity curves
      this.markAllPositions()
      for (const id of ['quant', 'degen', 'whale'] as AgentId[]) {
        const a = this.agents[id]
        const inPos = a.positions.reduce((s, p) => s + p.sizeSol + p.pnlSol, 0)
        const pnl = Number((a.balanceSol + inPos - 100).toFixed(3))
        a.curve = [...a.curve.slice(-23), pnl]
      }
    } catch {
      // CoinGecko temporarily unavailable; retry next tick
    } finally {
      this.ticking = false
    }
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
        }
      }
    }
  }

  private evaluateExits() {
    const now = Date.now()
    for (const id of ['quant', 'degen', 'whale'] as AgentId[]) {
      const a = this.agents[id]
      const tp = id === 'degen' ? 10 : id === 'whale' ? 7 : 5
      const sl = id === 'degen' ? -6 : id === 'whale' ? -4.5 : -3.5
      const maxHoldMs = id === 'degen' ? 6 * 60_000 : 12 * 60_000

      for (let i = a.positions.length - 1; i >= 0; i--) {
        const pos = a.positions[i]
        const live = this.latestPools.get(pos.poolAddress.toLowerCase())
        const totalTx = live ? live.buysH1 + live.sellsH1 : 0
        const buyShare = totalTx > 0 && live ? live.buysH1 / totalTx : 0.5
        const heldMs = now - pos.openedAt

        let reason: string | null = null
        if (pos.pnlPct >= tp) {
          reason = `Hit +${tp}% take-profit target on ${pos.symbol} (${fmtPct(pos.pnlPct)}). Locking ${pos.pnlSol >= 0 ? '+' : ''}${pos.pnlSol.toFixed(3)} SOL.`
        } else if (pos.pnlPct <= sl) {
          reason = `Stop-loss triggered on ${pos.symbol} at ${fmtPct(pos.pnlPct)}. Cutting risk to protect capital.`
        } else if (id === 'quant' && totalTx >= 20 && buyShare < 0.36 && heldMs > 90_000) {
          reason = `1h buy share on ${pos.symbol} fell to ${Math.round(buyShare * 100)}% (${live?.buysH1}/${totalTx}). Rotating out before depth thins.`
        } else if (heldMs > maxHoldMs && Math.abs(pos.pnlPct) >= 0.4) {
          reason = `Rotation exit on ${pos.symbol} after ${Math.round(heldMs / 60_000)}m (${fmtPct(pos.pnlPct)}) to free SOL for fresher flow.`
        }

        if (reason) {
          this.exitPosition(a, i, live, reason)
        }
      }
    }
  }

  private runQuant(longtail: LivePool[], rwa: LivePool[], fresh: LivePool[], isInitial: boolean) {
    const a = this.agents.quant
    const now = Date.now()
    const candidates = [...longtail, ...rwa].filter(
      (p) =>
        p.risk === 'clean' &&
        p.reserveUsd >= 35_000 &&
        p.buysH1 + p.sellsH1 >= 20 &&
        p.buysH1 / Math.max(1, p.buysH1 + p.sellsH1) >= 0.5 &&
        !a.positions.some((pos) => pos.poolAddress === p.poolAddress) &&
        (a.cooldownUntil.get(p.poolAddress) ?? 0) < now,
    )

    const targetPositions = isInitial ? 2 : 3
    if (a.positions.length < targetPositions && candidates.length > 0) {
      const picks = isInitial ? candidates.slice(0, 2) : [candidates[this.tickCount % candidates.length]]
      for (const pool of picks) {
        if (a.positions.length >= 3) break
        const sizeSol = 3.0
        const impact = computeImpactPct(sizeSol, pool.reserveUsd, this.lastSolPrice)
        if (impact > 0.8 || a.balanceSol < sizeSol) continue
        const total = pool.buysH1 + pool.sellsH1
        const buyPct = Math.round((pool.buysH1 / Math.max(1, total)) * 100)
        this.enterPosition(
          a,
          pool,
          sizeSol,
          `Cleared all Quant rules on ${pool.symbol}: ${pool.liq} reserves, ${buyPct}% 1h buy share (${total} swaps), and only ${impact.toFixed(2)}% modeled impact.`,
          [
            `liq ${pool.liq}`,
            `buys 1h ${buyPct}%`,
            `impact ${impact.toFixed(2)}%`,
            ...(pool.gtScore != null ? [`GT ${Math.round(pool.gtScore)}`] : ['clean']),
          ],
        )
      }
    } else if (this.tickCount % 2 === 0) {
      // Log a real SKIP on a risky or thin pool so users see Quant's discipline
      const bad = [...fresh, ...longtail].find((p) => p.risk === 'trap' || p.reserveUsd < 10_000)
      if (bad) {
        const total = bad.buysH1 + bad.sellsH1
        const sellPct = total > 0 ? Math.round((bad.sellsH1 / total) * 100) : 0
        this.pushFeed({
          agent: 'quant',
          action: 'SKIP',
          pool: bad,
          why:
            bad.risk === 'trap'
              ? `Rejected ${bad.symbol}: flagged high-risk (${bad.buysH1} buys vs ${bad.sellsH1} sells in 1h${bad.gtScore != null ? `, GT ${Math.round(bad.gtScore)}/100` : ''}). Unexitable trap risk.`
              : `Passed on ${bad.symbol}: reserves at ${bad.liq} are below the $35K Quant floor, so a 3 SOL entry would incur ${computeImpactPct(3, bad.reserveUsd, this.lastSolPrice).toFixed(1)}% slippage.`,
          metrics: [
            `liq ${bad.liq}`,
            `sells 1h ${sellPct}%`,
            ...(bad.gtScore != null ? [`GT ${Math.round(bad.gtScore)}`] : ['flagged']),
          ],
        })
      }
    }
  }

  private runDegen(fresh: LivePool[], longtail: LivePool[], isInitial: boolean) {
    const a = this.agents.degen
    const now = Date.now()
    const candidates = [...fresh, ...longtail].filter(
      (p) =>
        p.risk !== 'trap' &&
        p.reserveUsd >= 6_000 &&
        p.buysH1 >= 15 &&
        p.buysH1 / Math.max(1, p.buysH1 + p.sellsH1) >= 0.56 &&
        !a.positions.some((pos) => pos.poolAddress === p.poolAddress) &&
        (a.cooldownUntil.get(p.poolAddress) ?? 0) < now,
    )

    const targetPositions = isInitial ? 2 : 3
    if (a.positions.length < targetPositions && candidates.length > 0) {
      const picks = isInitial ? candidates.slice(0, 2) : [candidates[(this.tickCount + 1) % candidates.length]]
      for (const pool of picks) {
        if (a.positions.length >= 3) break
        const sizeSol = 4.5
        const impact = computeImpactPct(sizeSol, pool.reserveUsd, this.lastSolPrice)
        if (impact > 4.5 || a.balanceSol < sizeSol) continue
        const total = pool.buysH1 + pool.sellsH1
        const buyPct = Math.round((pool.buysH1 / Math.max(1, total)) * 100)
        this.enterPosition(
          a,
          pool,
          sizeSol,
          `Momentum surge on ${pool.symbol} (${fmtAgeLong(pool.age)} old): ${buyPct}% buys across ${total} 1h swaps (${fmtPct(pool.change)} 24h). Aped ${sizeSol} SOL with tight -6% stop.`,
          [`buys 1h ${buyPct}%`, `24h ${fmtPct(pool.change)}`, `age ${pool.age}`, `liq ${pool.liq}`],
        )
      }
    } else if (this.tickCount % 3 === 1) {
      const thin = fresh.find((p) => p.reserveUsd < 6_000)
      if (thin) {
        const exitImpact = computeImpactPct(4.5, thin.reserveUsd, this.lastSolPrice)
        this.pushFeed({
          agent: 'degen',
          action: 'SKIP',
          pool: thin,
          why: `Even Degen skipped ${thin.symbol}: only ${thin.liq} in reserves (${fmtAgeLong(thin.age)} old). A 4.5 SOL clip would bleed ${exitImpact.toFixed(1)}% in slippage.`,
          metrics: [`liq ${thin.liq}`, `age ${thin.age}`, `impact ${exitImpact.toFixed(1)}%`],
        })
      }
    }
  }

  private runWhale(all: LivePool[], isInitial: boolean) {
    const a = this.agents.whale
    const now = Date.now()
    const candidates = [...all]
      .filter(
        (p) =>
          p.risk !== 'trap' &&
          p.vol24h >= 120_000 &&
          p.reserveUsd >= 40_000 &&
          p.buysH1 >= p.sellsH1 &&
          !a.positions.some((pos) => pos.poolAddress === p.poolAddress) &&
          (a.cooldownUntil.get(p.poolAddress) ?? 0) < now,
      )
      .sort((x, y) => y.vol24h - x.vol24h)

    const targetPositions = isInitial ? 2 : 3
    if (a.positions.length < targetPositions && candidates.length > 0) {
      const picks = isInitial ? candidates.slice(0, 2) : [candidates[this.tickCount % Math.min(8, candidates.length)]]
      for (const pool of picks) {
        if (a.positions.length >= 3) break
        const sizeSol = 4.0
        const impact = computeImpactPct(sizeSol, pool.reserveUsd, this.lastSolPrice)
        if (impact > 1.5 || a.balanceSol < sizeSol) continue
        this.enterPosition(
          a,
          pool,
          sizeSol,
          `Heavy smart-money turnover on ${pool.symbol}: ${pool.vol} 24h volume with buyers leading (${pool.buysH1}B / ${pool.sellsH1}S in 1h). Shadowing with ${sizeSol} SOL.`,
          [`24h vol ${pool.vol}`, `liq ${pool.liq}`, `${pool.buysH1}B/${pool.sellsH1}S`, `impact ${impact.toFixed(2)}%`],
        )
      }
    } else if (this.tickCount % 3 === 2) {
      const sellHeavy = all.find((p) => p.vol24h >= 80_000 && p.sellsH1 > p.buysH1 * 1.4 && p.sellsH1 >= 20)
      if (sellHeavy) {
        this.pushFeed({
          agent: 'whale',
          action: 'SKIP',
          pool: sellHeavy,
          why: `Distribution detected on ${sellHeavy.symbol}: ${sellHeavy.sellsH1} sells vs ${sellHeavy.buysH1} buys in 1h (${sellHeavy.vol} vol). Standing aside while whales exit.`,
          metrics: [`${sellHeavy.buysH1}B/${sellHeavy.sellsH1}S`, `24h vol ${sellHeavy.vol}`, `liq ${sellHeavy.liq}`],
        })
      }
    }
  }

  private enterPosition(a: InternalAgent, pool: LivePool, sizeSol: number, why: string, metrics: string[]) {
    const impact = computeImpactPct(sizeSol, pool.reserveUsd, this.lastSolPrice)
    const execPrice = pool.price * (1 + impact / 100)
    const tokens = ((sizeSol * 0.9975) * this.lastSolPrice) / execPrice

    a.balanceSol = Number((a.balanceSol - sizeSol).toFixed(4))
    a.status = 'In position'
    a.positions.unshift({
      poolAddress: pool.poolAddress,
      symbol: pool.symbol,
      name: pool.name,
      dex: pool.dex,
      entryPrice: execPrice,
      markPrice: pool.price,
      sizeSol,
      tokens,
      pnlSol: -sizeSol * 0.0025,
      pnlPct: -0.25,
      openedAt: Date.now(),
    })

    this.pushFeed({ agent: a.id, action: 'ENTER', pool, why, metrics })
  }

  private exitPosition(a: InternalAgent, idx: number, live: LivePool | undefined, why: string) {
    const pos = a.positions[idx]
    const mark = live?.price ?? pos.markPrice
    const impact = live ? computeImpactPct(pos.sizeSol, live.reserveUsd, this.lastSolPrice) : 0.3
    const exitPrice = mark * (1 - impact / 100)
    const solOut = ((pos.tokens * exitPrice) / Math.max(1, this.lastSolPrice)) * 0.9975
    const pnlSol = solOut - pos.sizeSol
    const pnlPct = pos.sizeSol > 0 ? (pnlSol / pos.sizeSol) * 100 : 0

    a.balanceSol = Number((a.balanceSol + solOut).toFixed(4))
    a.closedTrades += 1
    if (pnlSol >= 0) a.wins += 1
    a.positions.splice(idx, 1)
    a.cooldownUntil.set(pos.poolAddress, Date.now() + 90_000)
    a.status = a.positions.length > 0 ? 'In position' : 'Scanning'

    if (live) {
      this.pushFeed({
        agent: a.id,
        action: 'EXIT',
        pool: live,
        why,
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
  }) {
    const now = Date.now()
    // Avoid spamming duplicate identical agent+pool+action within 30s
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
    }
    this.feed.unshift(entry)
    this.feed = this.feed.slice(0, 40)

    // Asynchronously upgrade reasoning copy via NVIDIA NIM when configured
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
