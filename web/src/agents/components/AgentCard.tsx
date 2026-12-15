import React from 'react'
import { Flame, Swords } from 'lucide-react'

import { AgentLogo } from '../../shared/components/Logos'
import type { LiveAgentId, LiveAgentSnapshot } from '../../shared/api/trenchApi'

const AGENT_ACCENT: Record<LiveAgentId, { color: string; dot: string }> = {
  quant: { color: '#0284c7', dot: 'bg-[#0284c7]' },
  degen: { color: '#d97706', dot: 'bg-[#d97706]' },
  whale: { color: '#9333ea', dot: 'bg-[#9333ea]' },
}

/** One live autonomous bot: trained rules, real PnL, live Solana positions, and Duel/Trade CTAs. */
export function AgentCard({
  agent,
  rank,
  loading,
  isRival = false,
  hasActiveDuel = false,
  duelBusy = false,
  onStartDuel,
  onInspectPool,
  onChallenge,
}: {
  agent: LiveAgentSnapshot
  rank: number
  loading?: boolean
  isRival?: boolean
  hasActiveDuel?: boolean
  duelBusy?: boolean
  onStartDuel?: (rivalId: LiveAgentId) => void
  onInspectPool?: (poolAddress: string) => void
  onChallenge?: (poolAddress: string) => void
}) {
  const up = agent.pnlSol >= 0
  const curve = agent.curve.length >= 2 ? agent.curve : [0, agent.pnlSol]
  const leadPos = agent.positions[0]
  const accent = AGENT_ACCENT[agent.id]

  if (loading) {
    return (
      <div className="flex h-[410px] flex-col gap-4 rounded-2xl border border-line bg-paper p-6">
        <div className="h-10 w-2/3 animate-pulse rounded bg-wash" />
        <div className="h-8 w-1/2 animate-pulse rounded bg-wash" />
        <div className="h-20 animate-pulse rounded bg-wash" />
        <div className="mt-auto h-10 animate-pulse rounded-full bg-wash" />
      </div>
    )
  }

  return (
    <article
      className={`flex flex-col rounded-2xl border bg-paper p-4 shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)] transition-colors duration-150 sm:p-6 ${
        isRival ? 'border-ink ring-1 ring-ink/10' : 'border-line hover:border-ink/35'
      }`}
    >
      <header className="flex items-start gap-3">
        <AgentLogo id={agent.id} className="h-10 w-10 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className={`h-2 w-2 shrink-0 rounded-full ${accent.dot}`} />
              <h2 className="truncate text-[15px] font-semibold tracking-tight">{agent.name}</h2>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                  rank === 1 ? 'bg-signal/25 text-up' : 'bg-wash text-mute'
                }`}
              >
                #{rank}
              </span>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-mute">
            <span
              className={`h-1.5 w-1.5 rounded-full ${agent.status === 'Scanning' ? 'bg-warn' : 'animate-blink bg-up'}`}
            />
            <span>{agent.status}</span>
            {isRival && (
              <span className="ml-1 rounded-full bg-ink px-1.5 py-0.5 font-mono text-[9px] font-semibold text-signal uppercase">
                Active Duel
              </span>
            )}
          </div>
        </div>
      </header>

      <p className="mt-3.5 line-clamp-2 min-h-[2.4rem] text-[13px] leading-relaxed text-mute">{agent.style}</p>

      {/* Trained strategy rulebook pills */}
      {agent.rules && agent.rules.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {agent.rules.map((rule) => (
            <span
              key={rule}
              className="rounded-md border border-line bg-wash/60 px-2 py-0.5 font-mono text-[10px] text-ink/80"
            >
              {rule}
            </span>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-end justify-between gap-4">
        <div>
          <div className="font-mono text-[10px] text-mute uppercase">Live Session P&amp;L</div>
          <div className={`mt-0.5 font-mono text-2xl font-bold tracking-[-0.03em] whitespace-nowrap tabular sm:text-3xl ${up ? 'text-up' : 'text-down'}`}>
            {up ? '+' : ''}
            {agent.pnlSol.toFixed(2)}
            <span className="ml-1 text-xs font-semibold sm:text-sm">SOL</span>
          </div>
        </div>
        <EquityCurve values={curve} stroke={accent.color} />
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-3 border-y border-line py-3">
        <Stat k="Win rate" v={`${agent.winRate}%`} />
        <Stat k="Avg slip" v={`${(agent.avgImpactPct ?? 0.5).toFixed(2)}%`} />
        <Stat k="Trades" v={agent.trades.toString()} />
      </dl>

      <div className="mt-3.5">
        <div className="font-mono text-[10px] text-mute uppercase">Open positions · {agent.positions.length}</div>
        {agent.positions.length === 0 ? (
          <p className="mt-2 text-xs text-mute">Scanning live Solana pools for next setup…</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {agent.positions.map((p) => (
              <li key={p.poolAddress}>
                <button
                  type="button"
                  onClick={() => (onInspectPool ? onInspectPool(p.poolAddress) : onChallenge?.(p.poolAddress))}
                  title={`Inspect ${p.symbol} bot entry on chart`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-wash/50 px-2.5 py-1 text-xs transition-colors duration-150 hover:border-ink"
                >
                  <span className="font-medium">{p.symbol}</span>
                  <span className={`font-mono font-medium tabular ${p.pnlPct >= 0 ? 'text-up' : 'text-down'}`}>
                    {p.pnlPct >= 0 ? '+' : ''}
                    {p.pnlPct.toFixed(1)}%
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-auto grid grid-cols-[minmax(0,1fr)_auto] gap-2 pt-5">
        <button
          type="button"
          disabled={!leadPos}
          onClick={() => leadPos && onChallenge?.(leadPos.poolAddress)}
          className="flex h-10 items-center justify-center gap-2 rounded-full border border-line bg-paper px-4 text-xs font-semibold whitespace-nowrap transition-[transform,background-color,color,border-color] duration-150 hover:border-ink hover:bg-ink hover:text-paper active:scale-[0.98] disabled:opacity-45"
        >
          <Swords className="h-3.5 w-3.5" />
          {leadPos ? `Trade ${leadPos.symbol}` : 'Scanning…'}
        </button>

        {onStartDuel && (
          <button
            type="button"
            disabled={duelBusy || (hasActiveDuel && !isRival)}
            onClick={() => {
              if (!isRival) onStartDuel(agent.id)
            }}
            title={
              isRival
                ? `Currently dueling ${agent.name}`
                : hasActiveDuel
                  ? 'Finish or cancel your active duel first'
                  : `Start a 5-minute 1v1 duel against ${agent.name}`
            }
            className={`inline-flex h-10 items-center gap-1 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-all active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 ${
              isRival
                ? 'bg-signal text-[#0a0a0a]'
                : 'bg-ink text-paper hover:opacity-90'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>{isRival ? 'Dueling' : 'Duel'}</span>
          </button>
        )}
      </div>
    </article>
  )
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="font-mono text-[10px] text-mute uppercase">{k}</dt>
      <dd className="mt-0.5 font-mono text-sm font-semibold tabular">{v}</dd>
    </div>
  )
}

function EquityCurve({ values, stroke }: { values: number[]; stroke: string }) {
  const max = Math.max(...values, 0.2)
  const min = Math.min(...values, -0.2)
  const span = max - min || 1
  const y = (v: number) => 38 - ((v - min) / span) * 36
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 110},${y(v)}`).join(' ')
  return (
    <svg viewBox="0 0 110 40" className="h-11 w-28 shrink-0" aria-hidden="true">
      <line x1="0" x2="110" y1={y(0)} y2={y(0)} stroke="#e7e7e5" strokeDasharray="2 3" />
      <polyline points={pts} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}
