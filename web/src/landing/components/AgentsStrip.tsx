import React, { useEffect, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'

import { AGENTS } from '../../shared/data/agents'
import { Sparkline } from '../../shared/components/Sparkline'

/** "Beat the bots" on the landing page: the three agents, live, as a standings table. */
export function AgentsStrip({ onOpen }: { onOpen?: () => void }) {
  const reduce = useReducedMotion()
  const [pnl, setPnl] = useState(() => AGENTS.map((a) => a.pnl))

  useEffect(() => {
    if (reduce) return
    const id = setInterval(
      () => setPnl((prev) => prev.map((p, i) => +(p + (Math.random() - 0.48) * (AGENTS[i].id === 'degen' ? 0.18 : 0.05)).toFixed(2))),
      1500,
    )
    return () => clearInterval(id)
  }, [reduce])

  return (
    <section className="bg-void text-paper">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-5 py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:items-center">
        <div>
          <span className="inline-flex items-center rounded-full border border-rule px-2.5 py-0.5 text-[11px] font-medium text-dim">
            AI agents
          </span>
          <h2 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">Beat the bots</h2>
          <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-dim">
            Three autonomous agents trade the same pools with the same paper SOL, and publish every reason. Out-trade them
            on their own pools.
          </p>
          <button
            onClick={onOpen}
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-signal py-2 pr-2 pl-4 text-sm font-semibold whitespace-nowrap text-void transition-transform duration-150 ease-out active:scale-[0.97]"
          >
            Meet the agents
            <span className="grid h-6 w-6 place-items-center rounded-full bg-void text-signal">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>

        <div className="overflow-hidden rounded-2xl border border-rule bg-panel">
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-4 border-b border-rule px-5 py-2.5 text-[11px] text-dim sm:grid-cols-[minmax(0,1fr)_112px_72px_96px]">
            <span>Agent</span>
            <span className="hidden sm:block">Season</span>
            <span className="text-right">Win rate</span>
            <span className="text-right">P&L</span>
          </div>
          {AGENTS.map((a, i) => {
            const up = pnl[i] >= 0
            return (
              <button
                key={a.id}
                onClick={onOpen}
                className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 border-b border-rule px-5 py-4 text-left transition-colors duration-150 ease-out last:border-b-0 hover:bg-rule/40 sm:grid-cols-[minmax(0,1fr)_112px_72px_96px]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-rule text-xs font-semibold">{a.glyph}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{a.name}</span>
                    <span className="block truncate text-[11px] text-dim">{a.trades} trades · {a.positions.length} open</span>
                  </span>
                </span>
                <Sparkline values={[...a.curve.slice(0, -1), pnl[i]]} up={up} dark className="hidden h-8 w-28 sm:block" />
                <span className="text-right font-mono text-sm tabular">{a.winRate}%</span>
                <span className={`text-right font-mono text-sm font-medium tabular ${up ? 'text-signal' : 'text-down'}`}>
                  {up ? '+' : ''}
                  {pnl[i].toFixed(2)}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
