import React from 'react'
import { ArrowUpRight, CandlestickChart } from 'lucide-react'

import { AgentLogo } from '../../shared/components/Logos'
import type { ContestedPool, LiveAgentId } from '../../shared/api/trenchApi'
import { fmtPrice, fmtChange } from '../../shared/data/tokens'

const AGENT_NAMES: Record<LiveAgentId, string> = {
  quant: 'The Quant',
  degen: 'The Momentum Degen',
  whale: 'The Whale Shadower',
}

/** Live Solana pools the autonomous bots hold right now. */
export function ContestedPools({
  pools,
  selectedPoolAddress,
  onInspectPool,
  onChallenge,
}: {
  pools: ContestedPool[]
  selectedPoolAddress?: string | null
  onInspectPool?: (poolAddress: string) => void
  onChallenge?: (poolAddress: string) => void
}) {
  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)]">
      <header className="border-b border-line px-4 py-3 sm:px-5 sm:py-3.5">
        <h2 className="text-[13.5px] font-bold tracking-[-0.015em] sm:text-sm">Live pools the bots hold</h2>
        <p className="mt-0.5 text-[11.5px] text-mute sm:text-xs">Inspect bot markers on the chart or jump straight in.</p>
      </header>

      {pools.length === 0 ? (
        <div className="px-5 py-12 text-center font-mono text-xs text-mute">
          Bots are scanning live Solana arenas for entries…
        </div>
      ) : (
        <ul className="flex-1">
          {pools.map((p) => {
            const selected =
              Boolean(selectedPoolAddress) &&
              p.poolAddress.toLowerCase() === selectedPoolAddress?.toLowerCase()
            return (
              <li
                key={p.poolAddress}
                className={`border-b border-line last:border-b-0 ${selected ? 'bg-wash/60' : ''}`}
              >
                <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2.5 px-4 py-3 transition-colors duration-150 hover:bg-wash/70 sm:gap-3 sm:px-5 sm:py-3.5">
                  <button
                    type="button"
                    onClick={() => (onInspectPool ? onInspectPool(p.poolAddress) : onChallenge?.(p.poolAddress))}
                    className="min-w-0 text-left"
                  >
                    <div className="flex items-center gap-2">
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt={p.symbol} className="h-5 w-5 rounded-full object-cover" />
                      ) : (
                        <span className="grid h-5 w-5 place-items-center rounded-full bg-wash font-mono text-[8px] font-semibold">
                          {p.symbol.slice(0, 2)}
                        </span>
                      )}
                      <span className="font-mono text-sm font-semibold">{p.symbol}</span>
                      <span className={`font-mono text-xs font-medium tabular ${p.change >= 0 ? 'text-up' : 'text-down'}`}>
                        {fmtChange(p.change)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="flex -space-x-1">
                        {p.agents.map((id) => (
                          <span key={id} title={AGENT_NAMES[id]} className="rounded-lg bg-paper ring-2 ring-paper">
                            <AgentLogo id={id} className="h-5 w-5" />
                          </span>
                        ))}
                      </span>
                      <span className="truncate font-mono text-[11px] text-mute">
                        {p.agents.length === 1 ? AGENT_NAMES[p.agents[0]] : `${p.agents.length} agents`} · {fmtPrice(p.price)} · {p.liq}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {onInspectPool && (
                      <button
                        type="button"
                        onClick={() => onInspectPool(p.poolAddress)}
                        title={`View ${p.symbol} bot trades on chart`}
                        aria-label={`View ${p.symbol} bot trades on chart`}
                        className={`grid h-8 w-8 place-items-center rounded-full border transition-colors ${
                          selected
                            ? 'border-ink bg-ink text-paper'
                            : 'border-line bg-paper text-mute hover:border-ink hover:text-ink'
                        }`}
                      >
                        <CandlestickChart className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onChallenge?.(p.poolAddress)}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-paper px-3 text-xs font-medium whitespace-nowrap transition-colors duration-150 hover:border-ink hover:bg-ink hover:text-paper"
                    >
                      Trade <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
