import React, { useEffect, useState } from 'react'
import { ArrowUpRight, CandlestickChart, ChevronDown } from 'lucide-react'

import { CoinGeckoAttribution } from '../../shared/components/CoinGeckoAttribution'
import { AgentLogo } from '../../shared/components/Logos'
import type { AgentReasoningEntry, LiveAgentId } from '../../shared/api/trenchApi'
import { fmtPrice } from '../../shared/data/tokens'

const AGENT_STYLE: Record<LiveAgentId, { name: string; border: string; dot: string }> = {
  quant: { name: 'The Quant', border: 'border-l-[#0284c7]', dot: 'bg-[#0284c7]' },
  degen: { name: 'The Momentum Degen', border: 'border-l-[#d97706]', dot: 'bg-[#d97706]' },
  whale: { name: 'The Whale Shadower', border: 'border-l-[#9333ea]', dot: 'bg-[#9333ea]' },
}

type ActionFilter = 'all' | 'ENTER' | 'EXIT' | 'SKIP'

function fmtRelative(ts: number, nowMs: number): string {
  const sec = Math.max(0, Math.floor((nowMs - ts) / 1000))
  if (sec < 60) return `${sec}s ago`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ago`
  return `${Math.floor(min / 60)}h ago`
}

/** Upgraded live CoinGecko-grounded reasoning log with agent + action filters, conviction scores, P&L pills, and chart inspection. */
export function ReasoningFeed({
  entries,
  loading,
  onInspectPool,
  onChallenge,
}: {
  entries: AgentReasoningEntry[]
  loading?: boolean
  onInspectPool?: (poolAddress: string) => void
  onChallenge?: (poolAddress: string) => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  const [agentFilter, setAgentFilter] = useState<'all' | LiveAgentId>('all')
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all')
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setNowMs(Date.now())
    }, 5_000)
    return () => window.clearInterval(id)
  }, [])

  const byAgent = entries.filter((e) => agentFilter === 'all' || e.agent === agentFilter)
  const shown = byAgent.filter((e) => actionFilter === 'all' || e.action === actionFilter)

  const counts = {
    all: byAgent.length,
    ENTER: byAgent.filter((e) => e.action === 'ENTER').length,
    EXIT: byAgent.filter((e) => e.action === 'EXIT').length,
    SKIP: byAgent.filter((e) => e.action === 'SKIP').length,
  }

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-paper text-ink shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)]">
      <header className="space-y-2.5 border-b border-line px-4 py-3 sm:px-5 sm:py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-[13.5px] font-bold tracking-[-0.015em] whitespace-nowrap sm:text-sm">
              Live reasoning feed
            </h2>
            <span className="flex items-center gap-1.5 font-mono text-[11px] text-up">
              <span className="animate-blink h-1.5 w-1.5 rounded-full bg-up" />
              Live
            </span>
          </div>

          {/* Agent filter */}
          <div className="flex max-w-full overflow-x-auto rounded-lg bg-wash p-0.5 text-[11.5px] [scrollbar-width:none] sm:text-xs [&::-webkit-scrollbar]:hidden">
            {(['all', 'quant', 'degen', 'whale'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setAgentFilter(f)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 whitespace-nowrap transition-colors duration-150 ${
                  agentFilter === f ? 'bg-paper font-medium text-ink shadow-xs' : 'text-mute hover:text-ink'
                }`}
              >
                {f !== 'all' && <span className={`h-1.5 w-1.5 rounded-full ${AGENT_STYLE[f].dot}`} />}
                {{ all: 'All', quant: 'Quant', degen: 'Degen', whale: 'Whale' }[f]}
              </button>
            ))}
          </div>
        </div>

        {/* Action filter pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'ENTER', 'EXIT', 'SKIP'] as const).map((act) => {
            const active = actionFilter === act
            return (
              <button
                key={act}
                type="button"
                onClick={() => setActionFilter(act)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] transition-colors ${
                  active
                    ? 'border-ink bg-ink font-semibold text-paper'
                    : 'border-line bg-wash/50 text-mute hover:border-ink/40 hover:text-ink'
                }`}
              >
                <span>{act === 'all' ? 'All decisions' : act}</span>
                <span className={active ? 'text-paper/70' : 'text-faint'}>{counts[act]}</span>
              </button>
            )
          })}
        </div>
      </header>

      <ol className="subtle-scroll h-[490px] overflow-y-auto divide-y divide-line">
        {loading && shown.length === 0 ? (
          <li className="px-5 py-16 text-center font-mono text-xs text-mute">
            Autonomous agents evaluating live CoinGecko Solana pools…
          </li>
        ) : shown.length === 0 ? (
          <li className="px-5 py-16 text-center font-mono text-xs text-mute">
            No {actionFilter === 'all' ? '' : `${actionFilter} `}decisions logged yet for this filter…
          </li>
        ) : (
          shown.map((e) => {
            const meta = AGENT_STYLE[e.agent]
            const expanded = open === e.id
            const exitUp = (e.pnlSol ?? 0) >= 0

            return (
              <li key={e.id} className={`border-l-[3px] ${meta.border}`}>
                <button
                  type="button"
                  onClick={() => setOpen(expanded ? null : e.id)}
                  aria-expanded={expanded}
                  className={`grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-3 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-wash/60 sm:px-5 ${
                    expanded ? 'bg-wash/60' : ''
                  }`}
                >
                  <AgentLogo id={e.agent} className="h-7 w-7 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="font-semibold">{meta.name}</span>
                      <ActionBadge action={e.action} />
                      {e.ruleTag && (
                        <span className="rounded bg-wash px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-mute">
                          {e.ruleTag}
                        </span>
                      )}
                      <span className="font-mono font-semibold">{e.symbol}</span>
                      <span className="font-mono text-[11px] text-mute tabular">{fmtPrice(e.price)}</span>

                      {e.action === 'ENTER' && e.sizeSol != null && (
                        <span className="rounded bg-up/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-up tabular">
                          {e.sizeSol.toFixed(1)} SOL
                        </span>
                      )}

                      {e.action === 'EXIT' && e.pnlSol != null && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular ${
                            exitUp ? 'bg-up/12 text-up' : 'bg-down/12 text-down'
                          }`}
                        >
                          {exitUp ? '+' : ''}
                          {e.pnlSol.toFixed(2)} SOL
                          {e.pnlPct != null ? ` (${e.pnlPct >= 0 ? '+' : ''}${e.pnlPct.toFixed(1)}%)` : ''}
                        </span>
                      )}

                      <span className="ml-auto flex items-center gap-1 font-mono text-[10.5px] text-mute tabular">
                        <span>{fmtRelative(e.timestamp, nowMs)}</span>
                        <ChevronDown
                          className={`h-3 w-3 transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}
                        />
                      </span>
                    </div>

                    <p className="mt-1.5 text-[13px] leading-snug text-ink/85">{e.why}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {e.confidence != null && (
                        <span className="rounded-md border border-ink/15 bg-ink/[0.04] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink tabular">
                          Conviction {e.confidence}/100
                        </span>
                      )}
                      {e.metrics.map((m) => (
                        <span
                          key={m}
                          className="rounded-md border border-line bg-wash/70 px-1.5 py-0.5 font-mono text-[10px] text-mute"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-line/60 bg-wash/50 px-5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[11px] text-mute">
                        {e.action === 'SKIP'
                          ? `${meta.name} passed on ${e.symbol} at ${e.time}. Think it missed an entry?`
                          : `${meta.name} logged ${e.action} on ${e.symbol} at ${fmtPrice(e.price)} (${e.time}).`}
                      </span>
                      <div className="flex items-center gap-2">
                        {onInspectPool && e.action !== 'SKIP' && (
                          <button
                            type="button"
                            onClick={() => onInspectPool(e.poolAddress)}
                            className="inline-flex items-center gap-1 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-medium whitespace-nowrap text-ink transition-colors hover:border-ink"
                          >
                            <CandlestickChart className="h-3.5 w-3.5" />
                            <span>View on chart</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onChallenge?.(e.poolAddress)}
                          className="inline-flex items-center gap-1 rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium whitespace-nowrap text-paper transition-transform duration-150 active:scale-[0.97]"
                        >
                          Trade {e.symbol} <ArrowUpRight className="h-3 w-3 text-signal" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </li>
            )
          })
        )}
      </ol>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-wash/40 px-5 py-2.5 text-[11px] text-mute">
        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>Live Solana pools, swaps &amp; reserve telemetry</span>
          <span aria-hidden="true" className="text-black/25">·</span>
          <CoinGeckoAttribution variant="text" textPreset="api" />
        </span>
        <span className="hidden font-mono text-[10px] sm:inline">{shown.length} entries</span>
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
