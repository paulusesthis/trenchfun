import React from 'react'
import { ArrowUpRight, Flame } from 'lucide-react'

import { LiveCandles } from '../../shared/components/LiveCandles'
import { TOKENS, fmtPrice, fmtChange } from '../../shared/data/tokens'

/**
 * The arena's top mover that passes the contract scan, shown with a live chart,
 * so there is always one obvious place to start.
 */
export function Spotlight({
  arenaName,
  symbols,
  onTrade,
}: {
  arenaName: string
  symbols: string[]
  onTrade?: (symbol: string) => void
}) {
  const pool = TOKENS.filter((t) => symbols.includes(t.symbol))
  const pick = [...pool].filter((t) => t.risk !== 'trap').sort((a, b) => b.change - a.change)[0]
  const trapped = pool.filter((t) => t.risk === 'trap').length
  if (!pick) return null
  const up = pick.change >= 0

  return (
    <section className="mt-10 grid grid-cols-1 overflow-hidden rounded-2xl bg-void text-paper lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <div className="flex flex-col p-6 sm:p-8">
        <div className="flex items-center gap-2 text-xs text-dim">
          <Flame className="h-3.5 w-3.5 text-signal" />
          Top mover in {arenaName}
        </div>
        <div className="mt-5 flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-rule font-mono text-xs font-semibold">
            {pick.symbol.slice(0, 2)}
          </span>
          <div>
            <div className="text-xl font-semibold tracking-tight">
              {pick.symbol}
              <span className="font-normal text-dim">/SOL</span>
            </div>
            <div className="text-xs text-dim">
              {pick.name} · {pick.dex} · {pick.age} old
            </div>
          </div>
        </div>
        <div className="mt-6 flex items-baseline gap-3">
          <span className="font-mono text-4xl font-medium tracking-tight tabular">{fmtPrice(pick.price)}</span>
          <span className={`font-mono text-sm tabular ${up ? 'text-signal' : 'text-down'}`}>{fmtChange(pick.change)}</span>
        </div>
        <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-rule pt-4">
          {[
            ['Liquidity', pick.liq],
            ['24h volume', pick.vol],
            ['Holders', pick.holders.toLocaleString('en-US')],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-[11px] text-dim">{k}</dt>
              <dd className="mt-0.5 font-mono text-sm tabular">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-3 pt-8">
          <button
            onClick={() => onTrade?.(pick.symbol)}
            className="inline-flex items-center gap-2 rounded-full bg-signal py-2 pr-2 pl-4 text-sm font-semibold whitespace-nowrap text-void transition-transform duration-150 ease-out active:scale-[0.97]"
          >
            Trade {pick.symbol}
            <span className="grid h-6 w-6 place-items-center rounded-full bg-void text-signal">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </button>
          {trapped > 0 && (
            <span className="text-xs text-dim">
              Passed over {trapped} {trapped === 1 ? 'pool' : 'pools'} that failed the contract scan
            </span>
          )}
        </div>
      </div>
      <div className="relative border-t border-rule p-4 lg:border-t-0 lg:border-l">
        <span className="absolute top-4 left-5 z-10 flex items-center gap-1.5 font-mono text-[10px] text-signal">
          <span className="animate-blink h-1.5 w-1.5 rounded-full bg-signal" />
          LIVE · 1m
        </span>
        <div className="pt-6">
          <LiveCandles key={pick.symbol} height={300} count={56} tone="dark" seed={pick.symbol.length * 7 + 5} price={pick.price} />
        </div>
      </div>
    </section>
  )
}
