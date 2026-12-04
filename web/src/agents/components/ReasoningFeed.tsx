import React, { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, ChevronDown } from 'lucide-react'

import { AgentLogo, CoinGeckoLogo } from '../../shared/components/Logos'
import type { AgentReasoningEntry, LiveAgentId } from '../../shared/api/trenchApi'
import { fmtPrice } from '../../shared/data/tokens'

const AGENT_NAMES: Record<LiveAgentId, string> = {
  quant: 'The Quant',
  degen: 'The Momentum Degen',
  whale: 'The Whale Shadower',
}

/** Live CoinGecko-grounded reasoning log from the 3 autonomous backend agents. */
export function ReasoningFeed({
  entries,
  loading,
  onChallenge,
}: {
  entries: AgentReasoningEntry[]
  loading?: boolean
  onChallenge?: (poolAddress: string) => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | LiveAgentId>('all')

  const shown = entries.filter((e) => filter === 'all' || e.agent === filter)

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-paper text-ink shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-semibold">Live reasoning feed</h2>
          <span className="flex items-center gap-1.5 font-mono text-[11px] text-up">
            <span className="animate-blink h-1.5 w-1.5 rounded-full bg-up" />
            Live
          </span>
        </div>
        <div className="flex rounded-lg bg-wash p-0.5 text-xs">
          {(['all', 'quant', 'degen', 'whale'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-md px-2.5 py-1 whitespace-nowrap transition-colors duration-150 ${
                filter === f ? 'bg-paper font-medium text-ink shadow-xs' : 'text-mute hover:text-ink'
              }`}
            >
              {{ all: 'All', quant: 'Quant', degen: 'Degen', whale: 'Whale' }[f]}
            </button>
          ))}
        </div>
      </header>

      <ol className="h-[460px] overflow-y-auto">
        {loading && shown.length === 0 ? (
          <li className="px-5 py-16 text-center font-mono text-xs text-mute">
            Autonomous agents evaluating live CoinGecko Solana pools…
          </li>
        ) : shown.length === 0 ? (
          <li className="px-5 py-16 text-center font-mono text-xs text-mute">
            Waiting for next agent decision…
          </li>
        ) : (
          <AnimatePresence initial={false}>
            {shown.map((e) => {
              const name = AGENT_NAMES[e.agent]
              const expanded = open === e.id
              return (
                <motion.li
                  key={e.id}
                  layout="position"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="border-b border-line last:border-b-0"
                >
                  <button
                    onClick={() => setOpen(expanded ? null : e.id)}
                    aria-expanded={expanded}
                    className={`grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-3 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-wash/60 ${
                      expanded ? 'bg-wash/60' : ''
                    }`}
                  >
                    <AgentLogo id={e.agent} className="h-7 w-7 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span className="font-semibold">{name}</span>
                        <ActionBadge action={e.action} />
                        <span className="font-mono font-semibold">{e.symbol}</span>
                        <span className="font-mono text-[11px] text-mute tabular">{fmtPrice(e.price)}</span>
                        <span className="ml-auto flex items-center gap-1 font-mono text-[11px] text-mute">
                          {e.time}
                          <ChevronDown className={`h-3 w-3 transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`} />
                        </span>
                      </div>
                      <p className="mt-1.5 text-[13px] leading-snug text-ink/85">{e.why}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {e.metrics.map((m) => (
                          <span key={m} className="rounded-md border border-line bg-wash/70 px-1.5 py-0.5 font-mono text-[10px] text-mute">
                            {m}
                          </span>
                        ))}
                      </div>
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden bg-wash/50"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                          <span className="text-[11px] text-mute">
                            {e.action === 'SKIP'
                              ? `${name} passed on ${e.symbol}. Think it's wrong?`
                              : `${name} executed ${e.action} on ${e.symbol} at ${fmtPrice(e.price)}. Trade the exact same live pool.`}
                          </span>
                          <button
                            onClick={() => onChallenge?.(e.poolAddress)}
                            className="inline-flex items-center gap-1 rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium whitespace-nowrap text-paper transition-transform duration-150 active:scale-[0.97]"
                          >
                            Trade {e.symbol} <ArrowUpRight className="h-3 w-3 text-signal" />
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.li>
              )
            })}
          </AnimatePresence>
        )}
      </ol>

      <footer className="flex items-center gap-2 border-t border-line bg-wash/40 px-5 py-2.5 text-[11px] text-mute">
        <CoinGeckoLogo className="h-3.5 w-3.5 opacity-70" />
        100% live CoinGecko Solana pools, G2 swaps &amp; reserve telemetry
      </footer>
    </section>
  )
}

function ActionBadge({ action }: { action: 'ENTER' | 'EXIT' | 'SKIP' }) {
  const cls =
    action === 'ENTER'
      ? 'bg-up/12 text-up'
      : action === 'EXIT'
        ? 'bg-ink text-paper'
        : 'bg-down/10 text-down'
  return <span className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide ${cls}`}>{action}</span>
}
