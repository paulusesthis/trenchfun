import React, { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'

import { AgentLogo } from '../../shared/components/Logos'
import { trenchApi, type AgentsResponse, type LivePool } from '../../shared/api/trenchApi'
import { fmtPrice } from '../../shared/data/tokens'

/** Live autonomous bots currently holding or monitoring this exact Solana pool. */
export function AgentsInPool({
  pool,
  onOpenAgents,
  embedded = false,
}: {
  pool: LivePool
  onOpenAgents?: () => void
  embedded?: boolean
}) {
  const [snap, setSnap] = useState<AgentsResponse | null>(null)

  useEffect(() => {
    let active = true
    const load = () => {
      trenchApi
        .getAgents()
        .then((res) => {
          if (active && res && Array.isArray(res.agents)) setSnap(res)
        })
        .catch(() => {})
    }
    load()
    const id = window.setInterval(() => {
      if (!document.hidden) load()
    }, 20_000)
    return () => {
      active = false
      window.clearInterval(id)
    }
  }, [pool.poolAddress])

  const holders = (snap?.agents ?? []).flatMap((agent) => {
    const pos = (agent.positions ?? []).find(
      (p) => p.poolAddress?.toLowerCase() === pool.poolAddress.toLowerCase(),
    )
    return pos ? [{ agent, pos }] : []
  })

  const recentNote = (snap?.feed ?? []).find(
    (f) => f.poolAddress?.toLowerCase() === pool.poolAddress.toLowerCase(),
  )

  return (
    <div
      className={
        embedded
          ? 'bg-paper text-ink'
          : 'rounded-2xl border border-line bg-paper text-ink shadow-[0_2px_10px_-6px_rgba(0,0,0,0.06)]'
      }
    >
      {!embedded && (
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <span className="text-[13px] font-semibold">Bots in {pool.symbol}</span>
          <button
            onClick={onOpenAgents}
            className="inline-flex items-center gap-0.5 text-[11px] text-mute transition-colors duration-150 hover:text-ink"
          >
            All agents <ArrowUpRight className="h-3 w-3" />
          </button>
        </div>
      )}
      {holders.length === 0 ? (
        <div className="flex items-center justify-between gap-3 px-4 py-4 text-[11.5px] leading-relaxed text-mute">
          <span>
            {recentNote ? (
              <>
                <span className="font-semibold text-ink">{recentNote.action}:</span> {recentNote.why}
              </>
            ) : (
              <>No autonomous bot holds {pool.symbol} yet. Quant, Degen &amp; Whale are scanning live flow.</>
            )}
          </span>
          {embedded && onOpenAgents && (
            <button
              type="button"
              onClick={onOpenAgents}
              className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-[var(--t-border)] px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:border-ink"
            >
              All agents <ArrowUpRight className="h-3 w-3" />
            </button>
          )}
        </div>
      ) : (
        <ul>
          {holders.map(({ agent, pos }) => (
            <li key={agent.id} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-b-0">
              <AgentLogo id={agent.id} className="h-7 w-7 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium">{agent.name}</div>
                <div className="font-mono text-[10px] text-mute tabular">
                  {pos.sizeSol.toFixed(1)} SOL · in at {fmtPrice(pos.entryPrice)}
                </div>
              </div>
              <span className={`font-mono text-xs font-medium tabular ${pos.pnlPct >= 0 ? 'text-up' : 'text-down'}`}>
                {pos.pnlPct >= 0 ? '+' : ''}
                {pos.pnlPct.toFixed(1)}%
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
