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
        <div className="flex items-center justify-between gap-3 px-4 py-4 text-[12.5px] leading-relaxed font-normal text-mute">
          <span>
            {recentNote ? (
              <>
                <span className="font-semibold text-ink">{recentNote.action}:</span> {recentNote.why}
              </>
            ) : (
              <>No bots holding {pool.symbol} right now.</>
            )}
          </span>
          {embedded && onOpenAgents && (
            <button
              type="button"
              onClick={onOpenAgents}
              className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-[var(--t-border)] px-2.5 py-1 text-[12px] font-medium text-ink transition-colors hover:border-ink"
            >
              All agents <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ) : (
        <ul>
          {holders.map(({ agent, pos }) => (
            <li key={agent.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
              <AgentLogo id={agent.id} className="h-8 w-8 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-bold tracking-[-0.015em]">{agent.name}</div>
                <div className="mt-0.5 text-[11.5px] font-normal text-mute tabular">
                  {pos.sizeSol.toFixed(1)} SOL · {fmtPrice(pos.entryPrice)}
                </div>
              </div>
              <span className={`text-[13px] font-semibold tabular ${pos.pnlPct >= 0 ? 'text-up' : 'text-down'}`}>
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
