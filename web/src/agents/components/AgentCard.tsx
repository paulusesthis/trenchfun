import React from 'react'
import { Swords } from 'lucide-react'

import { AgentLogo } from '../../shared/components/Logos'
import type { LiveAgentSnapshot } from '../../shared/api/trenchApi'

/** One live autonomous bot: real PnL, live Solana positions, Risk IQ, and direct challenge CTA. */
export function AgentCard({
  agent,
  rank,
  loading,
  onChallenge,
}: {
  agent: LiveAgentSnapshot
  rank: number
  loading?: boolean
  onChallenge?: (poolAddress: string) => void
}) {
  const up = agent.pnlSol >= 0
  const curve = agent.curve.length >= 2 ? agent.curve : [0, agent.pnlSol]
  const leadPos = agent.positions[0]

  if (loading) {
    return (
      <div className="flex h-[380px] flex-col gap-4 rounded-2xl border border-line bg-paper p-6">
        <div className="h-10 w-2/3 animate-pulse rounded bg-wash" />
        <div className="h-8 w-1/2 animate-pulse rounded bg-wash" />
        <div className="h-20 animate-pulse rounded bg-wash" />
        <div className="mt-auto h-10 animate-pulse rounded-full bg-wash" />
      </div>
    )
  }

  return (
    <article className="flex flex-col rounded-2xl border border-line bg-paper p-6 shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)] transition-colors duration-150 hover:border-ink/35">
      <header className="flex items-start gap-3">
        <AgentLogo id={agent.id} className="h-10 w-10 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="truncate text-[15px] font-semibold tracking-tight">{agent.name}</h2>
            <div className="flex items-center gap-1.5">
              <span className="rounded-full border border-line bg-paper px-2 py-0.5 font-mono text-[10px] font-medium text-ink">
                IQ {agent.riskIq}
              </span>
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
            {agent.status}
          </div>
        </div>
      </header>

      <p className="mt-4 line-clamp-2 min-h-[2.5rem] text-sm leading-relaxed text-mute">{agent.style}</p>

      <div className="mt-5 flex items-end justify-between gap-4">
        <div>
          <div className="font-mono text-[10px] text-mute uppercase">Live Session P&amp;L</div>
          <div className={`mt-0.5 font-mono text-3xl font-semibold tracking-tight tabular ${up ? 'text-up' : 'text-down'}`}>
            {up ? '+' : ''}
            {agent.pnlSol.toFixed(2)}
            <span className="ml-1 text-sm font-medium">SOL</span>
          </div>
        </div>
        <EquityCurve values={curve} up={up} />
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-3 border-y border-line py-3.5">
        <Stat k="Equity" v={`${agent.equitySol.toFixed(1)}`} />
        <Stat k="Win rate" v={`${agent.winRate}%`} />
        <Stat k="Trades" v={agent.trades.toString()} />
      </dl>

      <div className="mt-4">
        <div className="font-mono text-[10px] text-mute uppercase">Open positions · {agent.positions.length}</div>
        {agent.positions.length === 0 ? (
          <p className="mt-2 text-xs text-mute">Scanning live Solana pools for next setup…</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {agent.positions.map((p) => (
              <li key={p.poolAddress}>
                <button
                  onClick={() => onChallenge?.(p.poolAddress)}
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

      <div className="mt-auto pt-5">
        <button
          disabled={!leadPos}
          onClick={() => leadPos && onChallenge?.(leadPos.poolAddress)}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-line bg-paper text-sm font-medium whitespace-nowrap transition-[transform,background-color,color,border-color] duration-150 hover:border-ink hover:bg-ink hover:text-paper active:scale-[0.98] disabled:opacity-45"
        >
          <Swords className="h-3.5 w-3.5" />
          {leadPos ? `Trade ${leadPos.symbol}` : 'Scanning live pools…'}
        </button>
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

function EquityCurve({ values, up }: { values: number[]; up: boolean }) {
  const max = Math.max(...values, 0.2)
  const min = Math.min(...values, -0.2)
  const span = max - min || 1
  const y = (v: number) => 38 - ((v - min) / span) * 36
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 110},${y(v)}`).join(' ')
  return (
    <svg viewBox="0 0 110 40" className="h-11 w-28 shrink-0" aria-hidden="true">
      <line x1="0" x2="110" y1={y(0)} y2={y(0)} stroke="#e7e7e5" strokeDasharray="2 3" />
      <polyline points={pts} fill="none" stroke={up ? '#0a9a58' : '#e5383b'} strokeWidth="1.75" strokeLinejoin="round" />
    </svg>
  )
}
