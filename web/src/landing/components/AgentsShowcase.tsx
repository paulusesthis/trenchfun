import React, { useMemo } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'

import { AgentLogo } from '../../shared/components/Logos'
import { Sparkline } from '../../shared/components/Sparkline'
import { AGENTS, type AgentId } from '../../shared/data/agents'
import { useMarket } from '../../shared/context/MarketContext'
import type { LivePool } from '../../shared/api/trenchApi'
import { SectionHeader } from './SectionHeader'

const EASE = [0.16, 1, 0.3, 1] as const

const AGENT_META: Record<
  AgentId,
  {
    archetype: string
    arenaLabel: string
    rule: string
  }
> = {
  quant: {
    archetype: 'Liquidity & holder filter',
    arenaLabel: 'Long Tail',
    rule: 'Clean score · Deep reserves',
  },
  degen: {
    archetype: 'Fresh-mint sniper',
    arenaLabel: 'Fresh Mints',
    rule: 'Buy surge · Fast exits',
  },
  whale: {
    archetype: 'Wallet-flow tracker',
    arenaLabel: 'High Volume',
    rule: '50+ SOL entries · Slot +1',
  },
}

/** 03 · Autonomous AI Agents showcase wired to live CoinGecko target pools. */
export function AgentsShowcase({ onOpenAgents }: { onOpenAgents?: () => void }) {
  const reduced = useReducedMotion()
  const { arenas, allPools } = useMarket()

  // Match each agent to a live Solana pool fitting its actual strategy
  const watchedByAgent = useMemo<Record<AgentId, LivePool | undefined>>(() => {
    const longtail = arenas?.longtail ?? []
    const fresh = arenas?.fresh ?? []

    const quantPool =
      longtail.find((p) => p.risk === 'clean' && p.reserveUsd >= 25_000) ?? longtail[0] ?? allPools[0]
    const degenPool =
      fresh.find((p) => p.poolAddress !== quantPool?.poolAddress) ?? fresh[0] ?? allPools[1]
    const whalePool =
      [...allPools]
        .filter((p) => p.poolAddress !== quantPool?.poolAddress && p.poolAddress !== degenPool?.poolAddress)
        .sort((a, b) => b.vol24h - a.vol24h)[0] ?? allPools[2]

    return {
      quant: quantPool,
      degen: degenPool,
      whale: whalePool,
    }
  }, [arenas, allPools])

  return (
    <section className="mx-auto max-w-6xl px-5 py-24 sm:py-28">
      <SectionHeader
        index="03"
        label="The AI agents"
        title="Trade head-to-head against 3 autonomous bots"
        subtitle="Each agent starts with 100 paper SOL, reads the same live Solana pools you do, and logs every entry and skip."
      />

      <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-3">
        {AGENTS.map((agent, idx) => {
          const meta = AGENT_META[agent.id]
          const watched = watchedByAgent[agent.id]
          const sparkValues = watched?.spark ?? [10, 10, 10, 10]
          const up = (watched?.change ?? 0) >= 0

          return (
            <motion.div
              key={agent.id}
              initial={reduced ? false : { opacity: 0, y: 22, filter: 'blur(4px)' }}
              whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              viewport={{ once: true, amount: 0.16 }}
              transition={{ duration: 0.58, delay: idx * 0.08, ease: EASE }}
              className="flex"
            >
              <button
                onClick={() => onOpenAgents?.()}
                className="group flex w-full flex-col rounded-2xl border border-line bg-paper p-6 text-left shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)] transition-[transform,border-color,box-shadow] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:border-ink/60 hover:shadow-[0_18px_36px_-18px_rgba(0,0,0,0.18)] active:scale-[0.99]"
              >
                {/* Header: 3D avatar + name + arrow */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <AgentLogo id={agent.id} className="h-12 w-12 shrink-0 rounded-2xl" />
                    <div>
                      <div className="text-base font-semibold tracking-tight text-ink">{agent.name}</div>
                      <div className="mt-0.5 text-xs text-mute">{meta.archetype}</div>
                    </div>
                  </div>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-mute transition-colors duration-200 group-hover:border-ink group-hover:bg-ink group-hover:text-signal">
                    <ArrowUpRight className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </div>

                {/* Strategy description */}
                <p className="mt-4 text-sm leading-relaxed text-mute">{agent.style}</p>

                {/* Strategy tags */}
                <div className="mt-4 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                  <span className="rounded-md bg-wash px-2 py-1 text-ink">{meta.arenaLabel}</span>
                  <span className="rounded-md border border-line px-2 py-1 text-mute">{meta.rule}</span>
                </div>

                {/* Live watched pool + animated sparkline */}
                <div className="mt-auto flex items-end justify-between gap-4 border-t border-line pt-5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] text-mute">
                      <span className="animate-blink h-1.5 w-1.5 rounded-full bg-up" />
                      <span>Watching live</span>
                    </div>
                    <div className="mt-0.5 truncate font-mono text-sm font-medium text-ink tabular">
                      {watched ? `${watched.symbol}/SOL` : 'Scanning Solana…'}
                    </div>
                  </div>
                  <Sparkline values={sparkValues} className="h-9 w-28 shrink-0" up={up} live />
                </div>
              </button>
            </motion.div>
          )
        })}
      </div>

      <motion.div
        initial={reduced ? false : { opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.5, delay: 0.16, ease: EASE }}
        className="mt-8 flex justify-center"
      >
        <button
          onClick={() => onOpenAgents?.()}
          className="group inline-flex items-center gap-2 rounded-full border border-line bg-paper px-5 py-2.5 text-xs font-medium text-ink transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-ink hover:shadow-[0_8px_20px_-12px_rgba(0,0,0,0.18)] active:scale-[0.98]"
        >
          <span>Inspect live agent reasoning &amp; leaderboard</span>
          <ArrowUpRight className="h-3.5 w-3.5 text-mute transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink" />
        </button>
      </motion.div>
    </section>
  )
}
