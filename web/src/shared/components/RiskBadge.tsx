import React, { useEffect, useRef, useState } from 'react'
import { ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react'

import type { LivePool } from '../api/trenchApi'

type PoolRiskInput = Pick<LivePool, 'risk' | 'reserveUsd' | 'liq' | 'buysH1' | 'sellsH1' | 'gtScore'>

export function getRiskReasons(pool: PoolRiskInput): { title: string; reasons: string[] } {
  const totalTx = pool.buysH1 + pool.sellsH1
  const sellRatio = totalTx > 0 ? pool.sellsH1 / totalTx : 1
  const sellPct = Math.round(sellRatio * 100)
  const reasons: string[] = []

  if (pool.reserveUsd < 500) {
    reasons.push(`Pool liquidity is drained (${pool.liq}): sells will exit near 0 SOL`)
    if (pool.gtScore !== null && pool.gtScore < 50) {
      reasons.push(`Low CoinGecko GT Security Score (${Math.round(pool.gtScore)}/100)`)
    }
    return { title: 'Rugged / No liquidity', reasons }
  }

  if (pool.risk === 'trap') {
    if (pool.gtScore !== null && pool.gtScore < 40) {
      reasons.push(`Low CoinGecko GT Security Score (${Math.round(pool.gtScore)}/100)`)
    }
    if (pool.buysH1 >= 25 && pool.sellsH1 <= 1) {
      reasons.push(`Honeypot signature: ${pool.buysH1} buys vs ${pool.sellsH1} sell in 1h`)
    }
    if (pool.reserveUsd < 10_000) {
      reasons.push(`Very thin liquidity (${pool.liq})`)
    }
    if (reasons.length === 0) {
      reasons.push('High-risk on-chain signature detected: sells may fail or lock')
    }
    return { title: 'High risk detected', reasons }
  }

  if (pool.risk === 'caution') {
    if (pool.reserveUsd < 10_000) {
      reasons.push(`Thin liquidity (${pool.liq}): larger orders face heavy slippage`)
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

  reasons.push(`Healthy liquidity depth (${pool.liq})`)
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
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLSpanElement>(null)
  const { title, reasons } = getRiskReasons(pool)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const isDrained = pool.reserveUsd < 500
  const badge =
    isDrained ? (
      <span className="inline-flex items-center gap-1 rounded-md bg-down/10 px-1.5 py-0.5 text-[10px] font-medium text-down">
        <ShieldAlert className="h-3 w-3" /> Rugged / No Liq
      </span>
    ) : pool.risk === 'trap' ? (
      <span className="inline-flex items-center gap-1 rounded-md bg-down/10 px-1.5 py-0.5 text-[10px] font-medium text-down">
        <ShieldAlert className="h-3 w-3" /> High risk
      </span>
    ) : pool.risk === 'caution' ? (
      <span className="inline-flex items-center gap-1 rounded-md bg-warn/15 px-1.5 py-0.5 text-[10px] font-medium text-caution">
        <ShieldQuestion className="h-3 w-3" /> Caution
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 rounded-md bg-up/10 px-1.5 py-0.5 text-[10px] font-medium text-up">
        <ShieldCheck className="h-3 w-3" /> Clean
      </span>
    )

  const dotColor =
    isDrained || pool.risk === 'trap' ? 'bg-down' : pool.risk === 'caution' ? 'bg-caution' : 'bg-up'

  return (
    <span
      ref={rootRef}
      className="group/risk relative inline-flex items-center"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        aria-expanded={open}
        aria-label={title}
        className="inline-flex cursor-pointer items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
      >
        {badge}
      </button>
      <span
        role="tooltip"
        className={`absolute top-full z-50 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--t-elevated-border)] bg-[var(--t-elevated)] p-3 text-left text-ink shadow-[0_18px_44px_-12px_rgba(0,0,0,0.42)] transition-all duration-150 ease-out sm:w-64 ${
          align === 'right' ? 'right-0' : 'left-0'
        } ${
          open
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-1 opacity-0 sm:group-hover/risk:translate-y-0 sm:group-hover/risk:opacity-100'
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
