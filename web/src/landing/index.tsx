import React, { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, ArrowRight } from 'lucide-react'

import { LiveCandles } from '../shared/components/LiveCandles'
import { LogoLockup } from '../shared/components/Logos'
import { Pill } from '../shared/components/Pill'
import { Sparkline } from '../shared/components/Sparkline'
import { TrenchLoader } from '../shared/components/TrenchLoader'
import { AgentsShowcase } from './components/AgentsShowcase'
import { PipLetterO } from './components/PipHeroTease'
import { PoweredBy } from './components/PoweredBy'
import { SectionHeader } from './components/SectionHeader'
import { TerminalPreview } from './components/TerminalPreview'
import { useMarket } from '../shared/context/MarketContext'
import { trenchApi, type OhlcvCandle } from '../shared/api/trenchApi'
import { wsClient } from '../shared/api/wsClient'
import { fmtChange, fmtPrice } from '../shared/data/tokens'

type ArenaId = 'fresh' | 'longtail' | 'rwa'

type Props = Partial<typeof args> & {
  onEnter?: (arena?: ArenaId) => void
  onOpenTerminal?: (poolAddress?: string) => void
  onNavigate?: (page: 'landing' | 'arenas' | 'terminal' | 'agents') => void
}

const EASE = [0.16, 1, 0.3, 1] as const
const STABLE_SYMBOLS = new Set(['USDC', 'USDT', 'USD1', 'USDS', 'PYUSD', 'DAI', 'FDUSD', 'USDE'])
const HERO_CANDLE_LIMIT = 104

export default function Landing(props: Props) {
  const { headline, startingBalance, onEnter, onOpenTerminal, onNavigate } = { ...args, ...props }
  const reduced = useReducedMotion()
  const { arenas, allPools, loading } = useMarket()

  // Pin the highest-velocity live Solana pool once loaded so background refreshes don't jump the chart
  const [pinnedHeroAddr, setPinnedHeroAddr] = useState<string | null>(null)
  const [heroCandles, setHeroCandles] = useState<OhlcvCandle[]>([])
  const [liveHeroPrice, setLiveHeroPrice] = useState<number | null>(null)
  const [tickPulse, setTickPulse] = useState<'up' | 'down' | null>(null)
  const pulseTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (pinnedHeroAddr || allPools.length === 0) return
    const activeCandidates = [...(arenas?.longtail ?? []), ...(arenas?.fresh ?? [])].filter(
      (p) => !STABLE_SYMBOLS.has(p.symbol.toUpperCase()),
    )
    const poolSet = activeCandidates.length > 0 ? activeCandidates : allPools
    const hottest = [...poolSet].sort((a, b) => {
      const txDiff = b.buysH1 + b.sellsH1 - (a.buysH1 + a.sellsH1)
      if (txDiff !== 0) return txDiff
      return b.vol24h - a.vol24h
    })[0]
    if (hottest) setPinnedHeroAddr(hottest.poolAddress)
  }, [arenas, allPools, pinnedHeroAddr])

  const heroPool = useMemo(() => {
    if (pinnedHeroAddr) {
      return allPools.find((p) => p.poolAddress === pinnedHeroAddr) ?? arenas?.longtail[0] ?? allPools[0]
    }
    return arenas?.longtail[0] ?? allPools[0]
  }, [pinnedHeroAddr, allPools, arenas])

  useEffect(() => {
    const addr = heroPool?.poolAddress
    if (!addr) return
    let active = true
    setLiveHeroPrice(null)

    const HERO_BUCKET_SEC = 300 // 5m candles for calm, readable live chart cadence

    trenchApi
      .getOhlcv(addr, '5m')
      .then((res) => {
        if (active && res.candles.length > 0) {
          setHeroCandles(res.candles.slice(-HERO_CANDLE_LIMIT))
        }
      })
      .catch(() => {})

    // Stream matching 5m CoinGecko OHLCV + live G2 swaps bucketed into the active 5m candle
    wsClient.watchPool(addr, '5m')
    const target = addr.toLowerCase()

    const unsubscribe = wsClient.subscribe((event) => {
      if (!active) return

      if (event.type === 'ohlcv' && event.poolAddress.toLowerCase() === target && event.interval === '5m') {
        const incoming = event.candle
        if (incoming.c > 0) setLiveHeroPrice(incoming.c)
        setHeroCandles((prev) => {
          if (prev.length === 0) return [incoming]
          const last = prev[prev.length - 1]
          if (incoming.t === last.t) {
            return [...prev.slice(0, -1), incoming]
          }
          if (incoming.t > last.t) {
            return [...prev.slice(-(HERO_CANDLE_LIMIT - 1)), incoming]
          }
          return prev
        })
      } else if (event.type === 'trade' && event.poolAddress.toLowerCase() === target) {
        const tradePrice = event.trade.price
        if (!Number.isFinite(tradePrice) || tradePrice <= 0) return

        const tradeSec = Math.floor(
          (Number.isFinite(Date.parse(event.trade.timestamp)) ? Date.parse(event.trade.timestamp) : Date.now()) / 1000,
        )
        const bucketT = Math.floor(tradeSec / HERO_BUCKET_SEC) * HERO_BUCKET_SEC

        setHeroCandles((prev) => {
          if (prev.length === 0) return prev
          const last = prev[prev.length - 1]
          // Guard against inverted-quote or MEV outlier spikes that would distort the Y-axis
          if (last.c > 0 && (tradePrice > last.c * 1.6 || tradePrice < last.c * 0.6)) return prev

          setLiveHeroPrice((prevPx) => {
            if (prevPx && prevPx !== tradePrice) {
              setTickPulse(tradePrice > prevPx ? 'up' : 'down')
              if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current)
              pulseTimerRef.current = window.setTimeout(() => setTickPulse(null), 500)
            }
            return tradePrice
          })

          if (bucketT > last.t) {
            const o = last.c
            const nextCandle: OhlcvCandle = {
              t: bucketT,
              o,
              h: Math.max(o, tradePrice),
              l: Math.min(o, tradePrice),
              c: tradePrice,
              v: event.trade.usd,
            }
            return [...prev.slice(-(HERO_CANDLE_LIMIT - 1)), nextCandle]
          }
          const updated: OhlcvCandle = {
            ...last,
            c: tradePrice,
            h: Math.max(last.h, tradePrice),
            l: Math.min(last.l, tradePrice),
            v: last.v + event.trade.usd,
          }
          return [...prev.slice(0, -1), updated]
        })
      }
    })

    return () => {
      active = false
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current)
      unsubscribe()
      wsClient.unwatch()
    }
  }, [heroPool?.poolAddress])

  const liveArenas = useMemo(() => {
    return ARENA_DEFS.map((def) => {
      const list = arenas?.[def.id] ?? []
      const lead = list[0]
      return {
        ...def,
        count: list.length ? `${list.length} live pools` : loading ? 'Streaming…' : 'Live via CoinGecko',
        spark: lead?.spark ?? [10, 10, 10, 10],
        up: (lead?.change ?? 0) >= 0,
      }
    })
  }, [arenas, loading])

  return (
    <div className="min-h-full bg-paper text-ink">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="mx-auto max-w-6xl px-5 pt-16 text-center sm:pt-24">
          <motion.h1
            initial={reduced ? false : { opacity: 0, y: 16, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.62, ease: EASE }}
            className="mx-auto max-w-3xl text-4xl font-semibold leading-[1.06] tracking-tight sm:text-6xl"
          >
            {headline.includes('SOL.') ? (
              <>
                {headline.slice(0, headline.indexOf('SOL.'))}
                <span className="inline-flex items-baseline whitespace-nowrap">
                  S<PipLetterO onClick={() => onOpenTerminal?.(heroPool?.poolAddress)} />L.
                </span>
              </>
            ) : (
              headline
            )}
          </motion.h1>
          <motion.p
            initial={reduced ? false : { opacity: 0, y: 12, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.56, delay: 0.1, ease: EASE }}
            className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-mute"
          >
            Practice on fresh Solana DEX launches, micro-caps, and tokenized RWAs using real CoinGecko
            reserves, live slippage, honeypot traps, and <span className="font-medium text-ink">Pip</span> watching every fill.
          </motion.p>
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, delay: 0.18, ease: EASE }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <button
              onClick={() => onEnter?.()}
              className="group inline-flex items-center gap-2 rounded-full bg-ink py-2.5 pr-2.5 pl-5 text-sm font-medium whitespace-nowrap text-paper shadow-[0_10px_24px_-12px_rgba(0,0,0,0.4)] transition-[box-shadow,transform,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:shadow-[0_16px_32px_-12px_rgba(0,0,0,0.5)] active:scale-[0.98]"
            >
              Pick an arena
              <span className="grid h-6 w-6 place-items-center rounded-full bg-signal text-ink">
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </button>
            <button
              onClick={() => onOpenTerminal?.()}
              className="rounded-full border border-line bg-paper px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-[border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-ink hover:shadow-[0_8px_20px_-14px_rgba(0,0,0,0.2)] active:scale-[0.98]"
            >
              Watch the live terminal
            </button>
          </motion.div>
        </div>

        <motion.div
          initial={reduced ? false : { opacity: 0, y: 24, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.72, delay: 0.24, ease: EASE }}
          className="relative mx-auto mt-10 max-w-6xl px-3 sm:mt-12 sm:px-5"
        >
          {heroPool && (
            <motion.div
              initial={reduced ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.42, ease: EASE }}
              className="mb-3 flex sm:absolute sm:top-2 sm:left-5 sm:z-10 sm:mb-0"
            >
              <button
                onClick={() => onOpenTerminal?.(heroPool.poolAddress)}
                className="group flex items-center gap-2 rounded-full border border-line bg-paper py-1 pr-1 pl-2.5 text-xs shadow-[0_8px_24px_-12px_rgba(0,0,0,0.2)] transition-[transform,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-ink active:translate-y-0"
              >
                <span className="relative flex h-4 w-4 items-center justify-center">
                  {heroPool.imageUrl ? (
                    <img src={heroPool.imageUrl} alt={heroPool.symbol} className="h-4 w-4 rounded-full object-cover" />
                  ) : (
                    <span className="animate-blink h-1.5 w-1.5 rounded-full bg-up" />
                  )}
                  <span
                    className={`absolute -right-0.5 -bottom-0.5 h-1.5 w-1.5 rounded-full ring-1 ring-paper ${
                      tickPulse === 'down' ? 'bg-down' : 'bg-up'
                    }`}
                  />
                </span>
                <span className="font-semibold">{heroPool.symbol}/SOL</span>
                <span
                  className={`font-mono tabular transition-colors duration-200 ${
                    tickPulse === 'up' ? 'text-up' : tickPulse === 'down' ? 'text-down' : 'text-ink'
                  }`}
                >
                  {fmtPrice(liveHeroPrice ?? heroPool.price)}
                </span>
                <span className={`font-mono tabular ${heroPool.change >= 0 ? 'text-up' : 'text-down'}`}>
                  {fmtChange(heroPool.change)}
                </span>
                <span className="hidden text-mute sm:inline">Trade this pool</span>
                <span className="grid h-5 w-5 place-items-center rounded-full bg-ink text-paper">
                  <ArrowUpRight className="h-3 w-3" />
                </span>
              </button>
            </motion.div>
          )}

          {heroCandles.length > 0 && heroPool ? (
            <LiveCandles
              key={heroPool.poolAddress}
              height={280}
              count={HERO_CANDLE_LIMIT}
              tone="light"
              price={liveHeroPrice ?? heroPool.price}
              data={heroCandles}
            />
          ) : (
            <div className="flex h-[280px] items-center justify-center rounded-xl border border-line bg-wash/40">
              <TrenchLoader
                size="md"
                label={loading ? 'Streaming live Solana chart' : 'Connecting to live market feed'}
              />
            </div>
          )}
        </motion.div>

        {/* Powered by */}
        <PoweredBy />
      </section>

      {/* 01 · Live markets */}
      <section className="border-b border-line bg-wash/50 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-5">
          <SectionHeader
            index="01"
            label="Live markets"
            title="Pick a market to practice right now"
            subtitle="Switch between fresh DEX launches, active micro-caps, and deeper tokenized assets streaming live."
          />

          <div className="mt-10 grid grid-cols-1 gap-6 sm:mt-14 md:grid-cols-3">
            {liveArenas.map((a, idx) => (
              <motion.div
                key={a.id}
                initial={reduced ? false : { opacity: 0, y: 22, filter: 'blur(4px)' }}
                whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                viewport={{ once: true, amount: 0.16 }}
                transition={{ duration: 0.58, delay: idx * 0.08, ease: EASE }}
                className="flex"
              >
                <button
                  onClick={() => onEnter?.(a.id)}
                  className="group flex w-full flex-col rounded-2xl border border-line bg-paper p-6 text-left shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)] transition-[transform,border-color,box-shadow] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:border-ink/60 hover:shadow-[0_18px_36px_-18px_rgba(0,0,0,0.18)] active:scale-[0.99]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-lg font-semibold tracking-tight">{a.name}</span>
                      <div className="mt-1.5 flex items-center gap-2 text-[11px] text-mute">
                        <span className="flex gap-0.5" aria-hidden="true">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <span
                              key={n}
                              className={`h-2.5 w-1 rounded-[1px] ${
                                n <= a.level ? (a.level >= 4 ? 'bg-down' : 'bg-ink') : 'bg-line'
                              }`}
                            />
                          ))}
                        </span>
                        {a.risk}
                      </div>
                    </div>
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-mute transition-colors duration-200 group-hover:border-ink group-hover:bg-ink group-hover:text-signal">
                      <ArrowUpRight className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-mute">{a.line}</p>

                  <div className="mt-auto flex items-end justify-between gap-4 border-t border-line pt-5">
                    <div>
                      <div className="font-mono text-[11px] text-mute">{a.tag}</div>
                      <div className="mt-0.5 font-mono text-sm font-medium tabular">{a.count}</div>
                    </div>
                    <Sparkline values={a.spark} className="h-9 w-28" up={a.up} live />
                  </div>
                </button>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 02 · How it works */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-5 sm:py-24">
        <SectionHeader
          index="02"
          label="How it works"
          title="Built like a real Solana DEX"
          subtitle="Real slippage, honeypot traps, and live AI coaching."
        />

        <div className="mt-6 sm:mt-10">
          <TerminalPreview onTrade={(addr) => onOpenTerminal?.(addr)} />
        </div>
      </section>

      {/* 03 · AI competition */}
      <AgentsShowcase onOpenAgents={() => onNavigate?.('agents')} />

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 pt-16 pb-20 sm:px-5 sm:pt-20 sm:pb-24">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 24, scale: 0.975, filter: 'blur(4px)' }}
          whileInView={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.65, ease: EASE }}
          className="relative grid grid-cols-1 items-center gap-8 overflow-hidden rounded-2xl bg-signal px-6 py-12 sm:px-12 md:grid-cols-[1.1fr_0.9fr]"
        >
          <div className="relative z-10">
            <Pill tone="dark">Zero risk · Live pools</Pill>
            <h2 className="mt-5 max-w-lg text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              Practice on live Solana pools before risking real SOL
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-ink/75">
              Claim 100 virtual SOL, compete head-to-head against 3 autonomous AI agents, and earn your Risk IQ score.
            </p>
            <button
              onClick={() => onEnter?.()}
              className="group mt-8 inline-flex items-center gap-2 rounded-full bg-ink py-2.5 pr-2.5 pl-5 text-sm font-medium whitespace-nowrap text-paper shadow-[0_12px_26px_-12px_rgba(0,0,0,0.45)] transition-[box-shadow,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:shadow-[0_16px_32px_-12px_rgba(0,0,0,0.55)] active:scale-[0.98]"
            >
              Claim {startingBalance} paper SOL
              <span className="grid h-6 w-6 place-items-center rounded-full bg-paper text-ink">
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5" />
              </span>
            </button>
          </div>
          <div className="pointer-events-none hidden w-full self-center opacity-90 md:block">
            <LiveCandles height={210} count={36} tone="onSignal" showPriceLine={false} />
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="mx-auto max-w-6xl px-5 pt-6 pb-12">
        <div className="flex flex-col justify-between gap-8 border-t border-line pt-8 sm:flex-row sm:items-start">
          <div className="max-w-sm">
            <LogoLockup />
            <p className="mt-2.5 text-xs leading-relaxed text-mute">
              Zero-risk Solana long-tail paper-trading arena powered by CoinGecko Analyst API and live WebSockets.
              No real assets are bought, sold or held.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-10 text-xs sm:grid-cols-3">
            <div>
              <div className="font-mono text-[11px] text-mute">ARENA</div>
              <ul className="mt-3 space-y-2 text-ink">
                <li>
                  <button onClick={() => onEnter?.('fresh')} className="transition-colors hover:text-mute">
                    Fresh Mints
                  </button>
                </li>
                <li>
                  <button onClick={() => onEnter?.('longtail')} className="transition-colors hover:text-mute">
                    Long Tail
                  </button>
                </li>
                <li>
                  <button onClick={() => onEnter?.('rwa')} className="transition-colors hover:text-mute">
                    Real Yield (RWAs)
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <div className="font-mono text-[11px] text-mute">PLATFORM</div>
              <ul className="mt-3 space-y-2 text-ink">
                <li>
                  <button onClick={() => onNavigate?.('terminal')} className="transition-colors hover:text-mute">
                    Live Terminal
                  </button>
                </li>
                <li>
                  <button onClick={() => onNavigate?.('agents')} className="transition-colors hover:text-mute">
                    AI Agents
                  </button>
                </li>
                <li>
                  <button onClick={() => onNavigate?.('agents')} className="transition-colors hover:text-mute">
                    Leaderboard
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <div className="font-mono text-[11px] text-mute">COMMUNITY</div>
              <ul className="mt-3 space-y-2 text-ink">
                <li>
                  <a href="https://x.com" target="_blank" rel="noreferrer" className="transition-colors hover:text-mute">
                    X / Twitter
                  </a>
                </li>
                <li>
                  <a href="https://t.me" target="_blank" rel="noreferrer" className="transition-colors hover:text-mute">
                    Telegram
                  </a>
                </li>
                <li>
                  <a href="https://github.com" target="_blank" rel="noreferrer" className="transition-colors hover:text-mute">
                    GitHub
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div className="mt-8 flex flex-col justify-between gap-2 border-t border-line pt-5 text-[11px] text-mute sm:flex-row">
          <span>© {new Date().getFullYear()} TrenchFun · Simulation only, not financial advice.</span>
          <span>Data by CoinGecko</span>
        </div>
      </footer>
    </div>
  )
}

export const args = {
  headline: 'Paper-trade live Solana pools. Risk zero SOL.',
  startingBalance: '100',
}

const ARENA_DEFS: {
  id: ArenaId
  tag: string
  risk: string
  level: number
  line: string
  name: string
}[] = [
  {
    id: 'fresh',
    tag: 'New pools',
    risk: 'Extreme risk',
    level: 5,
    line: 'Pools minted in the last hour on Raydium, Orca and Pump. Snipe the launch, survive the dump.',
    name: 'Fresh Mints',
  },
  {
    id: 'longtail',
    tag: 'Micro-caps',
    risk: 'High risk',
    level: 3,
    line: 'Trending Solana micro-caps with active volume and thin books. Where size moves price.',
    name: 'Long Tail',
  },
  {
    id: 'rwa',
    tag: 'Tokenized RWAs',
    risk: 'Lower risk',
    level: 1,
    line: 'Tokenized stocks, RWAs and deep Solana pools. Tighter spreads and deeper reserves.',
    name: 'Real Yield',
  },
]
