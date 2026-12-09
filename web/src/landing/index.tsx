import React, { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, ArrowRight } from 'lucide-react'

import { LiveCandles } from '../shared/components/LiveCandles'
import { LogoLockup } from '../shared/components/Logos'
import { Pill } from '../shared/components/Pill'
import { Sparkline } from '../shared/components/Sparkline'
import type { Page } from '../shared/components/TopNav'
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
  onNavigate?: (page: Page) => void
}

const EASE = [0.16, 1, 0.3, 1] as const
const STABLE_SYMBOLS = new Set(['USDC', 'USDT', 'USD1', 'USDS', 'PYUSD', 'DAI', 'FDUSD', 'USDE'])
const HERO_CANDLE_LIMIT = 104
const MIN_HERO_CANDLES = 75
const MIN_HERO_AGE_MS = 10 * 60 * 60 * 1000 // >= 10h old so 5m OHLCV fills the entire chart width

function isMaturePool(createdAt: string | null): boolean {
  if (!createdAt) return true
  const ms = Date.parse(createdAt)
  return Number.isFinite(ms) && Date.now() - ms >= MIN_HERO_AGE_MS
}

/** Rejects half-empty, flatlined, or single-wick outlier charts that crush the Y-axis. */
function isReadableHeroChart(candles: OhlcvCandle[]): boolean {
  if (candles.length < MIN_HERO_CANDLES) return false
  const slice = candles.slice(-HERO_CANDLE_LIMIT)
  const highs = slice.map((c) => c.h).filter((v) => Number.isFinite(v) && v > 0)
  const lows = slice.map((c) => c.l).filter((v) => Number.isFinite(v) && v > 0)
  if (highs.length < MIN_HERO_CANDLES || lows.length < MIN_HERO_CANDLES) return false

  const sortedH = [...highs].sort((a, b) => a - b)
  const sortedL = [...lows].sort((a, b) => a - b)
  const maxH = sortedH[sortedH.length - 1]
  const minL = sortedL[0]
  const totalSpan = maxH - minL
  if (totalSpan <= 0) return false

  // Ensure the middle 80% of candles aren't squashed into a flat line by a single outlier spike
  const p90H = sortedH[Math.floor(sortedH.length * 0.9)]
  const p10L = sortedL[Math.floor(sortedL.length * 0.1)]
  const coreSpan = p90H - p10L
  if (coreSpan / totalSpan < 0.25) return false

  // Reject if a single candle dominates > 55% of the entire chart height
  const maxSingleBar = Math.max(...slice.map((c) => Math.max(0, c.h - c.l)))
  if (maxSingleBar / totalSpan > 0.55) return false

  // Require real candle movement rather than flat zero-range ticks
  const activeBars = slice.filter((c) => c.c > 0 && (c.h - c.l) / c.c > 0.0005).length
  return activeBars / slice.length >= 0.45
}

export default function Landing(props: Props) {
  const { headline, startingBalance, onEnter, onOpenTerminal, onNavigate } = { ...args, ...props }
  const reduced = useReducedMotion()
  const { arenas, allPools, loading } = useMarket()

  // Pin a ranked list of mature, high-velocity pools once loaded so background refreshes don't jump the chart
  const [heroQueue, setHeroQueue] = useState<string[]>([])
  const [heroQueueIdx, setHeroQueueIdx] = useState(0)
  const [heroCandles, setHeroCandles] = useState<OhlcvCandle[]>([])
  const [liveHeroPrice, setLiveHeroPrice] = useState<number | null>(null)
  const [tickPulse, setTickPulse] = useState<'up' | 'down' | null>(null)
  const pulseTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (heroQueue.length > 0 || allPools.length === 0) return
    const established = [...(arenas?.longtail ?? []), ...(arenas?.rwa ?? [])].filter(
      (p) => !STABLE_SYMBOLS.has(p.symbol.toUpperCase()) && p.risk !== 'trap' && isMaturePool(p.createdAt),
    )
    const fallbackMature = allPools.filter(
      (p) => !STABLE_SYMBOLS.has(p.symbol.toUpperCase()) && p.risk !== 'trap' && isMaturePool(p.createdAt),
    )
    const poolSet = established.length > 0 ? established : fallbackMature.length > 0 ? fallbackMature : allPools
    const ranked = [...poolSet]
      .sort((a, b) => {
        const txDiff = b.buysH1 + b.sellsH1 - (a.buysH1 + a.sellsH1)
        if (txDiff !== 0) return txDiff
        return b.vol24h - a.vol24h
      })
      .slice(0, 12)
      .map((p) => p.poolAddress)
    if (ranked.length > 0) {
      setHeroQueue(ranked)
      setHeroQueueIdx(0)
    }
  }, [arenas, allPools, heroQueue.length])

  const pinnedHeroAddr = heroQueue[heroQueueIdx] ?? null

  const heroPool = useMemo(() => {
    if (pinnedHeroAddr) {
      return allPools.find((p) => p.poolAddress === pinnedHeroAddr) ?? arenas?.longtail[0] ?? allPools[0]
    }
    return arenas?.longtail[0] ?? allPools[0]
  }, [pinnedHeroAddr, allPools, arenas])

  useEffect(() => {
    const addr = pinnedHeroAddr
    if (!addr) return
    let active = true
    setLiveHeroPrice(null)

    const HERO_BUCKET_SEC = 300 // 5m candles for calm, readable live chart cadence

    trenchApi
      .getOhlcv(addr, '5m')
      .then((res) => {
        if (!active) return
        // Skip sparse, flatlined, or outlier-wick charts if another mature candidate exists
        if (!isReadableHeroChart(res.candles) && heroQueueIdx + 1 < heroQueue.length) {
          setHeroQueueIdx((i) => i + 1)
          return
        }
        if (res.candles.length > 0) {
          setHeroCandles(res.candles.slice(-HERO_CANDLE_LIMIT))
        }
      })
      .catch(() => {
        if (active && heroQueueIdx + 1 < heroQueue.length) {
          setHeroQueueIdx((i) => i + 1)
        }
      })

    // Stream matching 5m CoinGecko OHLCV + live G2 swaps bucketed into the active 5m candle
    wsClient.watchPool(addr, '5m')
    const target = addr.toLowerCase()

    const unsubscribe = wsClient.subscribe((event) => {
      if (!active) return

      if (event.type === 'ohlcv' && event.poolAddress.toLowerCase() === target && event.interval === '5m') {
        const incoming = event.candle
        setHeroCandles((prev) => {
          if (prev.length === 0) return prev
          const last = prev[prev.length - 1]
          // Guard against corrupted/MEV outlier wicks that would crush the hero chart Y-axis
          if (last.c > 0 && (incoming.h > last.c * 2.2 || incoming.l < last.c * 0.45)) return prev
          if (incoming.c > 0) setLiveHeroPrice(incoming.c)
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
  }, [pinnedHeroAddr, heroQueueIdx, heroQueue.length])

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

  const marketsCarouselRef = useRef<HTMLDivElement>(null)
  const [marketMobileIdx, setMarketMobileIdx] = useState(0)

  const handleMarketsScroll = () => {
    const el = marketsCarouselRef.current
    if (!el) return
    const cards = Array.from(el.children) as HTMLElement[]
    if (cards.length === 0) return
    const scrollCenter = el.scrollLeft + el.clientWidth / 2
    let nearest = 0
    let bestDist = Infinity
    cards.forEach((card, idx) => {
      const cardCenter = card.offsetLeft + card.offsetWidth / 2
      const dist = Math.abs(cardCenter - scrollCenter)
      if (dist < bestDist) {
        bestDist = dist
        nearest = idx
      }
    })
    setMarketMobileIdx(nearest)
  }

  const scrollToMarketCard = (idx: number) => {
    const el = marketsCarouselRef.current
    if (!el) return
    const card = el.children[idx] as HTMLElement | undefined
    if (!card) return
    el.scrollTo({
      left: Math.max(0, card.offsetLeft - 16),
      behavior: reduced ? 'auto' : 'smooth',
    })
    setMarketMobileIdx(idx)
  }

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
            Explore newly launched Solana tokens with live DEX prices, AMM slippage, and real market risks.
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

          {/* Mobile: horizontal swipeable market cards with next card peeking from the right */}
          <div className="mt-8 md:hidden">
            <div
              ref={marketsCarouselRef}
              onScroll={handleMarketsScroll}
              className="-mx-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {liveArenas.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onEnter?.(a.id)}
                  className="group flex w-[82vw] max-w-[336px] shrink-0 snap-start scroll-ml-4 flex-col rounded-2xl border border-line bg-paper p-5 text-left shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)] transition-[border-color,transform] duration-200 active:scale-[0.99]"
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
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-mute">{a.line}</p>

                  <div className="mt-5 flex items-end justify-between gap-4 border-t border-line pt-4">
                    <div>
                      <div className="font-mono text-[11px] text-mute">{a.tag}</div>
                      <div className="mt-0.5 font-mono text-sm font-medium tabular">{a.count}</div>
                    </div>
                    <Sparkline values={a.spark} className="h-9 w-28" up={a.up} live />
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-3.5 flex items-center justify-center gap-1.5" role="tablist" aria-label="Live market slides">
              {liveArenas.map((a, idx) => {
                const active = idx === marketMobileIdx
                return (
                  <button
                    key={a.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Show ${a.name}`}
                    onClick={() => scrollToMarketCard(idx)}
                    className={`h-1.5 rounded-full transition-all duration-200 ${
                      active ? 'w-5 bg-ink' : 'w-1.5 bg-black/15'
                    }`}
                  />
                )
              })}
            </div>
          </div>

          {/* Desktop: 3-column grid */}
          <div className="mt-14 hidden gap-6 md:grid md:grid-cols-3">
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
              Claim 100 virtual SOL, compete head-to-head against 3 autonomous AI agents, and sharpen your edge on live markets.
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
            <div className="mt-4 flex items-center gap-1.5">
              <a
                href="https://x.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X"
                className="grid h-8 w-8 place-items-center rounded-lg border border-black/[0.09] text-mute transition-colors duration-150 hover:border-black/[0.22] hover:text-ink"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a
                href="https://t.me"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Telegram"
                className="grid h-8 w-8 place-items-center rounded-lg border border-black/[0.09] text-mute transition-colors duration-150 hover:border-black/[0.22] hover:text-ink"
              >
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                  <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
                </svg>
              </a>
              <a
                href="https://github.com/paulusesthis/trenchfun"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="grid h-8 w-8 place-items-center rounded-lg border border-black/[0.09] text-mute transition-colors duration-150 hover:border-black/[0.22] hover:text-ink"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
                </svg>
              </a>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-12 text-xs">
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
                  <button onClick={() => onNavigate?.('leaderboard')} className="transition-colors hover:text-mute">
                    Leaderboard
                  </button>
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
