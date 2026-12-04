import React from 'react'

import type { LivePool } from '../../shared/api/trenchApi'
import { fmtPrice } from '../../shared/data/tokens'

/**
 * Liquidity depth from the pool's live CoinGecko reserve_in_usd.
 */
export function DepthChart({
  pool,
  solPriceUsd,
  height = 380,
}: {
  pool: LivePool
  solPriceUsd: number
  height?: number
}) {
  const solPx = solPriceUsd > 0 ? solPriceUsd : 100
  const R = Math.max(1, pool.reserveUsd / 2 / solPx)
  const range = 0.1
  const steps = 40
  const asks: [number, number][] = []
  const bids: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const f = (i / steps) * range
    asks.push([1 + f, R * (Math.sqrt(1 + f) - 1)])
    bids.push([1 - f, R * (1 - Math.sqrt(1 - f))])
  }
  const maxSol = Math.max(asks[steps][1], bids[steps][1], 0.001)
  const X = (p: number) => ((p - (1 - range)) / (range * 2)) * 400
  const Y = (s: number) => 200 - (s / maxSol) * 190
  const line = (pts: [number, number][]) => pts.map(([p, s]) => `${X(p)},${Y(s)}`).join(' L ')
  const d2 = (R * (Math.sqrt(1.02) - 1)).toFixed(2)
  const d2b = (R * (1 - Math.sqrt(0.98))).toFixed(2)

  return (
    <div className="relative w-full" style={{ height }}>
      <svg viewBox="0 0 400 200" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path d={`M ${X(1)},200 L ${line(bids)} L ${X(1 - range)},200 Z`} fill="rgba(10,154,88,0.12)" />
        <path d={`M ${line(bids)}`} fill="none" stroke="#0a9a58" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        <path d={`M ${X(1)},200 L ${line(asks)} L ${X(1 + range)},200 Z`} fill="rgba(229,56,59,0.10)" />
        <path d={`M ${line(asks)}`} fill="none" stroke="#e5383b" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        <line x1={X(1)} x2={X(1)} y1="0" y2="200" stroke="#a3a3a3" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        {[0.98, 1.02].map((p) => (
          <line key={p} x1={X(p)} x2={X(p)} y1="0" y2="200" stroke="#e7e7e5" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>

      <div className="absolute top-2 left-1/2 -translate-x-1/2 rounded-md border border-line bg-paper px-2.5 py-1 text-center font-mono text-[10px] shadow-xs">
        <div className="text-mute">Mid</div>
        <div className="font-medium text-ink tabular">{fmtPrice(pool.price)}</div>
      </div>
      <div className="absolute top-2 left-2 rounded-md border border-line bg-paper/90 px-2.5 py-1.5 text-[10px] leading-relaxed">
        <div className="font-medium text-up">Sell {d2b} SOL to move price −2%</div>
        <div className="font-medium text-down">Buy {d2} SOL to move price +2%</div>
      </div>
      <div className="absolute right-2 bottom-1 left-2 flex justify-between font-mono text-[10px] text-mute">
        <span>−10%</span>
        <span>−2%</span>
        <span />
        <span>+2%</span>
        <span>+10%</span>
      </div>
      <div className="absolute top-2 right-2 text-right font-mono text-[10px] text-mute">
        Pool reserves
        <div className="font-medium text-ink tabular">{R.toFixed(1)} SOL</div>
      </div>
    </div>
  )
}
