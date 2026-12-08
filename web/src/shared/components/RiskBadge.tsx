import React from 'react'
import { ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react'

import type { LivePool } from '../api/trenchApi'

type PoolRiskInput = Pick<LivePool, 'risk' | 'reserveUsd' | 'liq' | 'buysH1' | 'sellsH1' | 'gtScore'>

export function getRiskReasons(pool: PoolRiskInput): { title: string; reasons: string[] } {
  const totalTx = pool.buysH1 + pool.sellsH1
  const sellRatio = totalTx > 0 ? pool.sellsH1 / totalTx : 1
  const sellPct = Math.round(sellRatio * 100)
  const reasons: string[] = []

  if (pool.risk === 'trap') {
    if (pool.gtScore !== null && pool.gtScore < 40) {
      reasons.push(`Low CoinGecko GT Security Score (${Math.round(pool.gtScore)}/100)`)
    }
    if (pool.buysH1 >= 25 && pool.sellsH1 <= 1) {
      reasons.push(`Honeypot signature: ${pool.buysH1} buys vs ${pool.sellsH1} sell in 1h`)
    }
    if (pool.reserveUsd < 10_000) {
      reasons.push(`Very thin liquidity (${pool.liq} reserves)`)
    }
    if (reasons.length === 0) {
      reasons.push('High-risk on-chain signature detected: sells may fail or lock')
    }
    return { title: 'High risk detected', reasons }
  }

  if (pool.risk === 'caution') {
    if (pool.reserveUsd < 10_000) {
      reasons.push(`Thin liquidity (${pool.liq} reserves): larger orders face heavy slippage`)
    }
    if (pool.gtScore !== null && pool.gtScore < 65) {
      reasons.push(`Moderate GT Security Score (${Math.round(pool.gtScore)}/100, below 65 threshold)`)
    }
    if (totalTx > 20 && sellRatio < 0.08) {
      reasons.push(`Skewed flow: only ${sellPct}% sells (${pool.sellsH1}/${totalTx} swaps in 1h)`)
    }
    if (reasons.length === 0) {
      reasons.push(`Elevated volatility or unverified pool telemetry (${pool.liq} liquidity)`)
    }
    return { title: 'Why Caution is shown', reasons }
  }

  reasons.push(`Healthy reserve depth (${pool.liq} liquidity)`)
  if (pool.gtScore !== null) {
    reasons.push(`Solid GT Security Score (${Math.round(pool.gtScore)}/100)`)
  }
  if (totalTx > 0) {
    reasons.push(`Two-sided activity (${pool.buysH1} buys / ${pool.sellsH1} sells in 1h)`)
  }
  return { title: 'Pool checks passed', reasons }
}

/**
 * Interactive risk badge with a hover/focus popover explaining the exact live
 * CoinGecko metrics behind Clean / Thin / Caution / High risk.
 */
export function RiskBadge({
  pool,
  align = 'left',
}: {
  pool: PoolRiskInput
  align?: 'left' | 'right'
}) {
  const { title, reasons } = getRiskReasons(pool)

  const badge =
    pool.risk === 'trap' ? (
      <span className="inline-flex cursor-help items-center gap-1 rounded-md bg-down/10 px-1.5 py-0.5 text-[10px] font-medium text-down">
        <ShieldAlert className="h-3 w-3" /> High risk
      </span>
    ) : pool.risk === 'caution' ? (
      <span className="inline-flex cursor-help items-center gap-1 rounded-md bg-warn/15 px-1.5 py-0.5 text-[10px] font-medium text-caution">
        <ShieldQuestion className="h-3 w-3" /> {pool.reserveUsd < 10_000 ? 'Thin / Caution' : 'Caution'}
      </span>
    ) : (
      <span className="inline-flex cursor-help items-center gap-1 rounded-md bg-up/10 px-1.5 py-0.5 text-[10px] font-medium text-up">
        <ShieldCheck className="h-3 w-3" /> Clean
      </span>
    )

  const dotColor =
    pool.risk === 'trap' ? 'bg-down' : pool.risk === 'caution' ? 'bg-caution' : 'bg-up'

  return (
    <span
      tabIndex={0}
      className="group/risk relative inline-flex items-center outline-none"
      onClick={(e) => e.stopPropagation()}
    >
      {badge}
      <span
        role="tooltip"
        className={`pointer-events-none absolute top-full z-50 mt-2 w-64 rounded-xl border border-[var(--t-elevated-border)] bg-[var(--t-elevated)] p-3 text-left text-ink opacity-0 shadow-[0_18px_44px_-12px_rgba(0,0,0,0.42)] transition-all duration-150 ease-out group-hover/risk:translate-y-0 group-hover/risk:opacity-100 group-focus-visible/risk:translate-y-0 group-focus-visible/risk:opacity-100 translate-y-1 ${
          align === 'right' ? 'right-0' : 'left-0'
        }`}
      >
        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
          <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
          {title}
        </span>
        <ul className="mt-1.5 space-y-1">
          {reasons.map((reason) => (
            <li key={reason} className="text-[11px] leading-snug text-mute">
              • {reason}
            </li>
          ))}
        </ul>
      </span>
    </span>
  )
}
