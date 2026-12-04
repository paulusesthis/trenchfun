import React, { useState } from 'react'
import { motion } from 'framer-motion'

import { Pill } from '../../shared/components/Pill'

const EASE = [0.23, 1, 0.32, 1] as const
const MID = 0.004127
const RESERVE_SOL = 105 // GRUB/SOL pool, $38.4K liquidity

/**
 * Market physics as an itemised receipt: one order, broken into every cost
 * the simulator charges between the quoted price and the price you actually get.
 */
export function FillAnatomy() {
  const [size, setSize] = useState(5)
  const rows = costs(size)
  const total = rows.reduce((s, r) => s + r.pct, 0)
  const fill = MID * (1 + total / 100)
  let run = 0

  return (
    <section className="border-y border-line bg-wash">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          {/* Intro + control */}
          <div>
            <Pill>Why paper trading lies</Pill>
            <h2 className="mt-4 max-w-sm text-2xl font-semibold tracking-tight sm:text-3xl">The anatomy of a fill</h2>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-mute">
              Most paper trading fills you at the chart price. On chain, thin pools, fees and a late slot all take a cut,
              and honeypots take everything. TrenchFun itemises every order against the pool's live state, so you learn
              what size really costs before it costs you.
            </p>

            <div className="mt-10">
              <div className="font-mono text-[11px] text-mute">ORDER · BUY GRUB/SOL · $38.4K LIQUIDITY</div>
              <div className="mt-3 inline-grid grid-cols-3 rounded-full border border-line bg-paper p-1">
                {[0.5, 5, 20].map((s) => (
                  <button
                    key={s}
                    onClick={() => setSize(s)}
                    className={`rounded-full px-4 py-1.5 font-mono text-sm whitespace-nowrap transition-colors duration-150 ease-out ${
                      size === s ? 'bg-ink text-paper' : 'text-mute hover:text-ink'
                    }`}
                  >
                    {s} SOL
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Receipt */}
          <div className="rounded-xl border border-line bg-paper">
            <div className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4">
              <span className="text-sm font-medium">Quoted mid price</span>
              <span className="font-mono text-sm tabular">{MID.toFixed(6)}</span>
            </div>

            <ul>
              {rows.map((r) => {
                const left = (run / total) * 100
                const width = (r.pct / total) * 100
                run += r.pct
                return (
                  <li
                    key={r.label}
                    className="grid grid-cols-[minmax(0,1fr)_72px] items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3.5 sm:grid-cols-[180px_minmax(0,1fr)_72px]"
                  >
                    <div className="min-w-0">
                      <div className="text-sm">{r.label}</div>
                      <div className="font-mono text-[11px] text-mute">{r.engine}</div>
                    </div>
                    <div className="relative order-3 col-span-2 h-2 bg-wash sm:order-none sm:col-span-1">
                      <motion.span
                        className={`absolute inset-y-0 ${r.tone}`}
                        initial={false}
                        animate={{ left: `${left}%`, width: `${Math.max(width, 0.6)}%` }}
                        transition={{ duration: 0.25, ease: EASE }}
                      />
                    </div>
                    <span className="text-right font-mono text-sm tabular">+{r.pct.toFixed(2)}%</span>
                  </li>
                )
              })}
            </ul>

            <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-5">
              <div>
                <div className="text-sm font-medium">Effective fill price</div>
                <div className="mt-1 font-mono text-[11px] text-mute">What the simulator books to your position</div>
              </div>
              <div className="text-right">
                <div className="font-mono text-2xl font-medium tabular">{fill.toFixed(6)}</div>
                <div className={`font-mono text-xs tabular ${total > 5 ? 'text-down' : 'text-mute'}`}>
                  {Math.round(total * 100).toLocaleString('en-US')} bps over quote
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Engines */}
        <dl className="mt-16 grid grid-cols-1 border-t border-ink sm:grid-cols-3">
          {ENGINES.map((e) => (
            <div key={e.name} className="border-b border-line py-6 sm:border-b-0 sm:pr-8 sm:[&:not(:first-child)]:border-l sm:[&:not(:first-child)]:pl-8">
              <dt className="flex items-center gap-2 text-sm font-semibold">
                <span className={`h-2 w-2 ${e.swatch}`} />
                {e.name}
              </dt>
              <dd className="mt-2 text-sm leading-relaxed text-mute">{e.body}</dd>
              <dd className="mt-3 font-mono text-[11px] text-ink">{e.spec}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

function costs(size: number) {
  const impact = (size / (RESERVE_SOL + size)) * 100
  const drift = size < 1 ? 0.12 : size < 10 ? 0.31 : 0.64
  const priority = (0.0005 / size) * 100
  return [
    { label: 'Pool fee', engine: 'Fee tier from pool', pct: 0.25, tone: 'bg-ink' },
    { label: 'Price impact', engine: 'AMM curve walk', pct: impact, tone: 'bg-signal' },
    { label: 'Slot latency', engine: 'Tape drift, ~1 slot', pct: drift, tone: 'bg-faint' },
    { label: 'Priority fee', engine: '0.0005 SOL flat', pct: priority, tone: 'bg-mute' },
  ]
}

const ENGINES = [
  {
    name: 'Curve engine',
    swatch: 'bg-signal',
    body: 'Walks constant-product and concentrated-liquidity ticks exactly as Raydium, Orca and Meteora do.',
    spec: 'CPMM · CLMM · DLMM',
  },
  {
    name: 'Reserve stream',
    swatch: 'bg-ink',
    body: 'Pool reserves arrive over WebSocket from CoinGecko each block, so depth that vanishes on chain vanishes here.',
    spec: 'Updated every ~400ms',
  },
  {
    name: 'Contract scanner',
    swatch: 'bg-down',
    body: 'Every mint is screened at launch. Fail it and sells revert, leaving your position stuck as it would be.',
    spec: '11 checks · freeze, tax, mint, LP',
  },
]
