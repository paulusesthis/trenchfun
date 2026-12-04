import React, { useEffect, useState } from 'react'
import { useReducedMotion } from 'framer-motion'

import { Pill } from '../../shared/components/Pill'
import { CoinGeckoLogo } from '../../shared/components/Logos'

/**
 * By the numbers, led by the one that matters: how much of Solana's long tail
 * is live in the arena right now. Everything else is supporting detail.
 */
export function DataCoverage() {
  const reduce = useReducedMotion()
  const [pools, setPools] = useState(14218)

  useEffect(() => {
    if (reduce) return
    const id = setInterval(() => setPools((p) => p + (Math.random() > 0.55 ? 1 : 0)), 1600)
    return () => clearInterval(id)
  }, [reduce])

  const max = Math.max(...HOURLY)

  return (
    <section className="mx-auto max-w-6xl px-5 py-24">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Pill>By the numbers</Pill>
          <h2 className="mt-4 max-w-md text-2xl font-semibold tracking-tight sm:text-3xl">
            The long tail of Solana, live in the arena
          </h2>
        </div>
        <span className="flex items-center gap-2 text-xs text-mute">
          <CoinGeckoLogo className="h-4 w-4" />
          Source: CoinGecko on-chain DEX API
        </span>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-12 border-t border-ink pt-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-16">
        {/* Primary metric */}
        <div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-mute">
            <span className="animate-blink h-1.5 w-1.5 rounded-full bg-up" />
            POOLS STREAMING NOW
          </div>
          <div className="mt-3 font-mono text-6xl font-medium tracking-tighter tabular sm:text-7xl">
            {pools.toLocaleString('en-US')}
          </div>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-mute">
            Every Solana DEX pool with a trade in the last 24 hours, priced and tradable in the sim.
          </p>

          <div className="mt-10">
            <div className="flex justify-between font-mono text-[11px] text-mute">
              <span>New pools per hour, last 24h</span>
              <span className="tabular">{HOURLY.reduce((a, b) => a + b, 0).toLocaleString('en-US')} total</span>
            </div>
            <div className="mt-3 flex h-28 items-end gap-[3px]">
              {HOURLY.map((v, i) => (
                <span
                  key={i}
                  className={`flex-1 ${i === HOURLY.length - 1 ? 'bg-signal' : 'bg-ink/80'}`}
                  style={{ height: `${(v / max) * 100}%` }}
                  title={`${v} pools`}
                />
              ))}
            </div>
            <div className="mt-2 flex justify-between font-mono text-[10px] text-faint">
              <span>24h ago</span>
              <span>12h</span>
              <span>Now</span>
            </div>
          </div>
        </div>

        {/* Supporting metrics */}
        <dl className="divide-y divide-line border-y border-line lg:border-t-0">
          {METRICS.map((m) => (
            <div key={m.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-1 py-5">
              <dt className="text-sm font-medium">{m.label}</dt>
              <dd className="row-span-2 text-right font-mono text-2xl font-medium tracking-tight tabular">{m.value}</dd>
              <dd className="text-xs leading-relaxed text-mute">{m.note}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

const HOURLY = [42, 38, 31, 27, 22, 19, 24, 33, 41, 52, 61, 58, 66, 74, 81, 77, 69, 72, 88, 96, 91, 84, 79, 63]

const METRICS = [
  { label: 'Price latency', value: '380ms', note: 'Median from on-chain swap to your chart.' },
  { label: 'Fresh mints flagged', value: '26%', note: 'New pools that fail the contract scan within 24h.' },
  { label: 'Tokenized RWAs', value: '48', note: 'Treasuries, gold and equities trading on Solana.' },
  { label: 'Capital at risk', value: '$0', note: 'Every balance is paper. Losses are tuition.' },
]
