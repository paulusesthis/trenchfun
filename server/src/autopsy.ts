import type { RiskLevel } from './coingecko.js'

export type AutopsyDimension = {
  key: 'entryTiming' | 'liquidityAwareness' | 'rugAvoidance' | 'exitDiscipline'
  label: string
  score: number // 0-100
  note: string
}

export type TradeAutopsy = {
  riskIq: number // 0-100
  grade: 'S' | 'A' | 'B' | 'C' | 'D'
  dnaTitle: string
  summary: string
  coachTip: string
  dimensions: AutopsyDimension[]
}

export type SessionCoachSummary = {
  riskIq: number
  grade: 'S' | 'A' | 'B' | 'C' | 'D'
  dnaTitle: string
  dnaTagline: string
  trapsTriggered: number
  solSavedFromTraps: number
  avgImpactPct: number
  dimensions: {
    entryTiming: number
    liquidityAwareness: number
    rugAvoidance: number
    exitDiscipline: number
  }
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(n)))
}

export function gradeFromScore(score: number): 'S' | 'A' | 'B' | 'C' | 'D' {
  if (score >= 88) return 'S'
  if (score >= 76) return 'A'
  if (score >= 62) return 'B'
  if (score >= 48) return 'C'
  return 'D'
}

export function classifyTraderDna(params: {
  riskIq: number
  avgImpactPct: number
  rugScore: number
  exitScore: number
  pnlSol: number
  trapsTriggered: number
}): { title: string; tagline: string } {
  if (params.trapsTriggered > 0 && params.rugScore < 55) {
    return {
      title: 'Rug Survivor',
      tagline: 'Caught a live honeypot in simulation instead of burning real SOL.',
    }
  }
  if (params.riskIq >= 84 && params.avgImpactPct <= 1.2) {
    return {
      title: 'Surgical Sniper',
      tagline: 'Clean pool selection, disciplined sizing, and sharp execution.',
    }
  }
  if (params.avgImpactPct <= 1.5 && params.rugScore >= 75) {
    return {
      title: 'Liquidity Respecter',
      tagline: 'Sizes orders to real reserves and avoids thin exit traps.',
    }
  }
  if (params.avgImpactPct > 4) {
    return {
      title: 'Slippage Cannon',
      tagline: 'Swinging heavy size into thin Solana books. Watch reserve impact.',
    }
  }
  if (params.pnlSol > 0 && params.exitScore >= 70) {
    return {
      title: 'Momentum Raider',
      tagline: 'Captures live Solana swings and locks in realized gains.',
    }
  }
  return {
    title: 'Trench Apprentice',
    tagline: 'Sharpening long-tail instincts on live pools at zero real risk.',
  }
}

/**
 * Generates a 4-dimension AI Trade Autopsy grounded in the actual CoinGecko
 * pool liquidity, GT security score, slippage impact, and realized PnL.
 */
export function buildTradeAutopsy(input: {
  symbol: string
  sizeSol: number
  pnlSol: number
  pnlPct: number
  entryImpactPct: number
  exitImpactPct: number
  entryReserveUsd: number
  entryRisk: RiskLevel
  entryGtScore: number | null
  holdSeconds: number
}): TradeAutopsy {
  const totalImpact = Math.max(0, input.entryImpactPct + input.exitImpactPct)

  // 1. Entry Timing (0-100): rewards capturing clean upside without chasing blow-offs
  const entryTiming = clamp(
    input.pnlPct >= 15
      ? 92
      : input.pnlPct >= 4
        ? 82
        : input.pnlPct >= 0
          ? 70
          : input.pnlPct > -8
            ? 56
            : input.pnlPct > -20
              ? 42
              : 28,
  )
  const entryNote =
    input.pnlPct >= 10
      ? `Caught +${input.pnlPct.toFixed(1)}% upside on ${input.symbol} with clean momentum.`
      : input.pnlPct >= 0
        ? `Entered in a constructive zone (+${input.pnlPct.toFixed(1)}% net).`
        : `Entered ahead of a ${input.pnlPct.toFixed(1)}% drawdown; wait for buy-flow confirmation.`

  // 2. Liquidity Awareness (0-100): penalizes heavy slippage relative to pool reserves
  const liquidityAwareness = clamp(
    totalImpact <= 0.6
      ? 96
      : totalImpact <= 1.5
        ? 86
        : totalImpact <= 3.5
          ? 72
          : totalImpact <= 7
            ? 54
            : 30,
  )
  const liqNote =
    totalImpact <= 1.5
      ? `${totalImpact.toFixed(2)}% round-trip impact against $${Math.round(input.entryReserveUsd).toLocaleString('en-US')} reserves.`
      : `High ${totalImpact.toFixed(2)}% combined slippage; size smaller relative to pool depth.`

  // 3. Rug Avoidance (0-100): grades GT Security Score & pool risk discipline
  const rugAvoidance = clamp(
    input.entryRisk === 'trap'
      ? 22
      : input.entryRisk === 'caution'
        ? input.entryGtScore !== null && input.entryGtScore >= 55
          ? 68
          : 58
        : input.entryGtScore !== null && input.entryGtScore >= 75
          ? 95
          : 86,
  )
  const rugNote =
    input.entryRisk === 'trap'
      ? `Traded a high-risk flagged pool${input.entryGtScore != null ? ` (GT ${Math.round(input.entryGtScore)}/100)` : ''}.`
      : input.entryRisk === 'caution'
        ? `Caution-tier pool${input.entryGtScore != null ? ` (GT ${Math.round(input.entryGtScore)}/100)` : ''}; keep tight stops.`
        : `Clean security profile${input.entryGtScore != null ? ` (GT ${Math.round(input.entryGtScore)}/100)` : ''}.`

  // 4. Exit Discipline (0-100): rewards locking green gains or cutting losses tightly
  const exitDiscipline = clamp(
    input.pnlPct >= 5
      ? 90
      : input.pnlPct > 0
        ? 78
        : input.pnlPct >= -6
          ? 72 // disciplined tight stop-loss!
          : input.pnlPct >= -15
            ? 52
            : 32,
  )
  const holdMins = Math.max(1, Math.round(input.holdSeconds / 60))
  const exitNote =
    input.pnlPct > 0
      ? `Locked in +${input.pnlSol.toFixed(3)} SOL after ~${holdMins}m.`
      : input.pnlPct >= -6
        ? `Cut the loser early (${input.pnlPct.toFixed(1)}%), protecting your virtual bankroll.`
        : `Held through a ${input.pnlPct.toFixed(1)}% slide before exiting.`

  const riskIq = clamp(
    entryTiming * 0.25 + liquidityAwareness * 0.3 + rugAvoidance * 0.25 + exitDiscipline * 0.2,
  )
  const grade = gradeFromScore(riskIq)
  const dna = classifyTraderDna({
    riskIq,
    avgImpactPct: totalImpact / 2,
    rugScore: rugAvoidance,
    exitScore: exitDiscipline,
    pnlSol: input.pnlSol,
    trapsTriggered: input.entryRisk === 'trap' ? 1 : 0,
  })

  const weakest = [
    { name: 'liquidity sizing', score: liquidityAwareness, tip: `Scale orders under 1.5% price impact when reserves sit near $${Math.round(input.entryReserveUsd / 1000)}K.` },
    { name: 'pool safety', score: rugAvoidance, tip: `Check the Pool Health GT Score and Top 10 holder dropdown before entering fresh mints.` },
    { name: 'entry timing', score: entryTiming, tip: `Wait for 1h buy share above 55% before chasing a vertical candle.` },
    { name: 'exit discipline', score: exitDiscipline, tip: `Pre-define a −5% stop or scale out 50% once up +10% on volatile long-tail pools.` },
  ].sort((a, b) => a.score - b.score)[0]

  const summary =
    input.pnlSol >= 0
      ? `Closed ${input.symbol} for +${input.pnlSol.toFixed(3)} SOL (${input.pnlPct >= 0 ? '+' : ''}${input.pnlPct.toFixed(1)}%) with a ${riskIq}/100 Risk IQ.`
      : `Closed ${input.symbol} at ${input.pnlSol.toFixed(3)} SOL (${input.pnlPct.toFixed(1)}%), ${riskIq}/100 Risk IQ.`

  return {
    riskIq,
    grade,
    dnaTitle: dna.title,
    summary,
    coachTip: riskIq >= 82 ? `Strong execution across all 4 axes. Keep sizing consistently to real pool depth.` : weakest.tip,
    dimensions: [
      { key: 'entryTiming', label: 'Entry Timing', score: entryTiming, note: entryNote },
      { key: 'liquidityAwareness', label: 'Liquidity Awareness', score: liquidityAwareness, note: liqNote },
      { key: 'rugAvoidance', label: 'Rug Avoidance', score: rugAvoidance, note: rugNote },
      { key: 'exitDiscipline', label: 'Exit Discipline', score: exitDiscipline, note: exitNote },
    ],
  }
}

export function buildSessionCoachSummary(params: {
  history: Array<{ pnlSol: number; entryImpactPct?: number; autopsy?: TradeAutopsy }>
  lockedPositions: Array<{ costSol: number }>
  totalPnlSol: number
}): SessionCoachSummary {
  const autopsies = params.history.map((h) => h.autopsy).filter((a): a is TradeAutopsy => Boolean(a))
  const trapsTriggered = params.lockedPositions.length
  const solSavedFromTraps = Number(params.lockedPositions.reduce((s, p) => s + p.costSol, 0).toFixed(2))

  if (autopsies.length === 0) {
    const baseRug = trapsTriggered > 0 ? Math.max(25, 75 - trapsTriggered * 25) : 80
    const baseIq = trapsTriggered > 0 ? 52 : 74
    const dna = classifyTraderDna({
      riskIq: baseIq,
      avgImpactPct: 0.8,
      rugScore: baseRug,
      exitScore: 72,
      pnlSol: params.totalPnlSol,
      trapsTriggered,
    })
    return {
      riskIq: baseIq,
      grade: gradeFromScore(baseIq),
      dnaTitle: dna.title,
      dnaTagline: dna.tagline,
      trapsTriggered,
      solSavedFromTraps,
      avgImpactPct: 0,
      dimensions: {
        entryTiming: 72,
        liquidityAwareness: 76,
        rugAvoidance: baseRug,
        exitDiscipline: 72,
      },
    }
  }

  const avgDim = (key: AutopsyDimension['key']) =>
    clamp(
      autopsies.reduce((sum, a) => sum + (a.dimensions.find((d) => d.key === key)?.score ?? 70), 0) / autopsies.length,
    )

  const entryTiming = avgDim('entryTiming')
  const liquidityAwareness = avgDim('liquidityAwareness')
  const rugAvoidance = clamp(avgDim('rugAvoidance') - trapsTriggered * 12)
  const exitDiscipline = avgDim('exitDiscipline')
  const riskIq = clamp(entryTiming * 0.25 + liquidityAwareness * 0.3 + rugAvoidance * 0.25 + exitDiscipline * 0.2)
  const impacts = params.history.map((h) => h.entryImpactPct ?? 0.5)
  const avgImpactPct = Number((impacts.reduce((s, v) => s + v, 0) / Math.max(1, impacts.length)).toFixed(2))

  const dna = classifyTraderDna({
    riskIq,
    avgImpactPct,
    rugScore: rugAvoidance,
    exitScore: exitDiscipline,
    pnlSol: params.totalPnlSol,
    trapsTriggered,
  })

  return {
    riskIq,
    grade: gradeFromScore(riskIq),
    dnaTitle: dna.title,
    dnaTagline: dna.tagline,
    trapsTriggered,
    solSavedFromTraps,
    avgImpactPct,
    dimensions: {
      entryTiming,
      liquidityAwareness,
      rugAvoidance,
      exitDiscipline,
    },
  }
}
