import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'

import { useMarket } from '../context/MarketContext'
import type { LivePool } from '../api/trenchApi'
import { wsClient } from '../api/wsClient'
import { fmtPrice, fmtChange } from '../data/tokens'

function MiniLogo({ src, symbol }: { src: string | null; symbol: string }) {
  const [failed, setFailed] = useState(false)
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={symbol}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-5 w-5 shrink-0 rounded-full border border-line object-cover"
      />
    )
  }
  return (
    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-line bg-wash font-mono text-[8px] font-semibold text-ink">
      {symbol.slice(0, 2)}
    </span>
  )
}

const NORMAL_SPEED = 48 // px per second
const HOVER_SPEED = 9 // gentle slow crawl on hover
const ROTATE_MS = 18_000 // cycle fresh batches of live CoinGecko pools every 18s
const WINDOW_SIZE = 16

/** Interleaves trending, brand-new launches, and active movers, rotating smoothly through all live pools. */
function buildRotatingBatch(
  fresh: LivePool[],
  longtail: LivePool[],
  rwa: LivePool[],
  fallback: LivePool[],
  cycle: number,
): LivePool[] {
  const interleaved: LivePool[] = []
  const seen = new Set<string>()
  const maxLen = Math.max(fresh.length, longtail.length, rwa.length)

  for (let i = 0; i < maxLen; i++) {
    const candidates = [longtail[i], fresh[i], rwa[i]]
    for (const p of candidates) {
      if (p && !seen.has(p.poolAddress)) {
        seen.add(p.poolAddress)
        interleaved.push(p)
      }
    }
  }

  const universe = interleaved.length > 0 ? interleaved : fallback
  if (universe.length <= WINDOW_SIZE) return universe

  // Advance by 6 tokens per rotation cycle so fresh coins & movers continually enter the tape
  const start = (cycle * 6) % universe.length
  const slice: LivePool[] = []
  for (let i = 0; i < WINDOW_SIZE; i++) {
    slice.push(universe[(start + i) % universe.length])
  }
  return slice
}

/** Smooth-inertia live marquee cycling across CoinGecko Solana pools with real-time price tick flashes. */
export function TokenTicker({ onSelect }: { onSelect?: (poolAddress: string) => void }) {
  const { arenas, allPools } = useMarket()
  const reduced = useReducedMotion()
  const trackRef = useRef<HTMLDivElement>(null)
  const targetSpeedRef = useRef(NORMAL_SPEED)
  const currentSpeedRef = useRef(NORMAL_SPEED)
  const offsetRef = useRef(0)

  const [cycle, setCycle] = useState(0)
  const [wsPrices, setWsPrices] = useState<Record<string, number>>({})
  const [flashes, setFlashes] = useState<Record<string, 'up' | 'down'>>({})
  const prevPricesRef = useRef<Record<string, number>>({})

  // Rotate through the full ~150 live CoinGecko pool universe every 18s
  useEffect(() => {
    const id = window.setInterval(() => {
      setCycle((c) => c + 1)
    }, ROTATE_MS)
    return () => window.clearInterval(id)
  }, [])

  // Patch live WebSocket swap prices directly into the marquee in real time
  useEffect(() => {
    return wsClient.subscribe((event) => {
      if (event.type === 'trade' && Number.isFinite(event.trade.price) && event.trade.price > 0) {
        const key = event.poolAddress.toLowerCase()
        setWsPrices((prev) => (prev[key] === event.trade.price ? prev : { ...prev, [key]: event.trade.price }))
      }
    })
  }, [])

  const items = useMemo(() => {
    const base = buildRotatingBatch(
      arenas?.fresh ?? [],
      arenas?.longtail ?? [],
      arenas?.rwa ?? [],
      allPools,
      cycle,
    )
    return base.map((p) => {
      const livePx = wsPrices[p.poolAddress.toLowerCase()]
      return livePx && livePx > 0 ? { ...p, price: livePx } : p
    })
  }, [arenas?.fresh, arenas?.longtail, arenas?.rwa, allPools, cycle, wsPrices])

  // Briefly highlight any token whose real CoinGecko price ticked up or down
  useEffect(() => {
    const nextFlashes: Record<string, 'up' | 'down'> = {}
    let changed = false
    for (const p of items) {
      const key = p.poolAddress.toLowerCase()
      const prev = prevPricesRef.current[key]
      if (prev !== undefined && prev > 0 && p.price !== prev) {
        nextFlashes[key] = p.price > prev ? 'up' : 'down'
        changed = true
      }
      prevPricesRef.current[key] = p.price
    }
    if (!changed) return
    setFlashes((cur) => ({ ...cur, ...nextFlashes }))
    const timer = window.setTimeout(() => {
      setFlashes((cur) => {
        const copy = { ...cur }
        for (const k of Object.keys(nextFlashes)) delete copy[k]
        return copy
      })
    }, 900)
    return () => window.clearTimeout(timer)
  }, [items])

  useEffect(() => {
    if (reduced || items.length === 0) return
    let rafId = 0
    let lastTime = performance.now()

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now

      // Smooth exponential ease toward target speed (no abrupt stop/start)
      const ease = 1 - Math.exp(-5.5 * dt)
      currentSpeedRef.current += (targetSpeedRef.current - currentSpeedRef.current) * ease

      const el = trackRef.current
      if (el) {
        const halfWidth = el.scrollWidth / 2
        if (halfWidth > 0) {
          offsetRef.current = (offsetRef.current + currentSpeedRef.current * dt) % halfWidth
          el.style.transform = `translate3d(-${offsetRef.current}px, 0, 0)`
        }
      }

      rafId = requestAnimationFrame(step)
    }

    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [reduced, items.length])

  if (items.length === 0) return null
  const loop = [...items, ...items]

  return (
    <div
      onMouseEnter={() => {
        targetSpeedRef.current = HOVER_SPEED
      }}
      onMouseLeave={() => {
        targetSpeedRef.current = NORMAL_SPEED
      }}
      className="overflow-hidden border-t border-line bg-paper py-2.5"
    >
      <div ref={trackRef} className="flex w-max gap-6 font-mono text-xs will-change-transform">
        {loop.map((t, i) => {
          const tickFlash = flashes[t.poolAddress.toLowerCase()]
          const content = (
            <>
              <MiniLogo src={t.imageUrl} symbol={t.symbol} />
              <span className="font-semibold text-ink">{t.symbol}</span>
              {t.arena === 'fresh' && (
                <span className="rounded bg-ink/[0.06] px-1 py-[1px] text-[9px] font-medium text-mute">NEW</span>
              )}
              <span
                className={`rounded px-1 tabular transition-colors duration-300 ${
                  tickFlash === 'up'
                    ? 'bg-[#0ecb81]/15 text-[#0b9e63]'
                    : tickFlash === 'down'
                      ? 'bg-[#f6465d]/15 text-[#e02d46]'
                      : 'text-mute'
                }`}
              >
                {fmtPrice(t.price)}
              </span>
              <span className={`font-medium tabular ${t.change >= 0 ? 'text-[#0b9e63]' : 'text-[#e02d46]'}`}>
                {fmtChange(t.change)}
              </span>
            </>
          )
          return onSelect ? (
            <button
              key={`${t.poolAddress}-${i}`}
              onClick={() => onSelect(t.poolAddress)}
              className="flex items-center gap-1.5 rounded-full px-2 py-0.5 whitespace-nowrap transition-colors hover:bg-wash"
            >
              {content}
            </button>
          ) : (
            <span key={`${t.poolAddress}-${i}`} className="flex items-center gap-1.5 px-2 py-0.5 whitespace-nowrap">
              {content}
            </span>
          )
        })}
      </div>
    </div>
  )
}
