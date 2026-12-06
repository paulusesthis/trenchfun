import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'

import { useMarket } from '../context/MarketContext'
import type { LivePool } from '../api/trenchApi'
import { wsClient } from '../api/wsClient'
import { fmtPrice, fmtChange } from '../data/tokens'

function MiniLogo({ src, symbol }: { src: string | null; symbol: string }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setFailed(false)
  }, [src])

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={symbol}
        loading="lazy"
        decoding="async"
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

const SLOT_COUNT = 26
const SWAP_INTERVAL_MS = 7_500 // smoothly introduce a fresh coin off-screen every 7.5s
const PIXELS_PER_SEC = 54
const HOVER_RATE = 0.22 // smooth slow-down while hovering a token

/** Interleaves trending, fresh launches, and deeper pools into one deduplicated universe. */
function buildUniverse(
  fresh: LivePool[],
  longtail: LivePool[],
  rwa: LivePool[],
  fallback: LivePool[],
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
  return interleaved.length > 0 ? interleaved : fallback
}

/**
 * GPU-composited seamless live marquee powered by the Web Animations API:
 * - Runs on the compositor thread (translate3d), so switching arenas never pauses or hitches it.
 * - Renders every token at its full natural width (zero symbol truncation, uniform spacing).
 * - Swaps new coins ONLY into slots whose both copies are off-screen, compensating the exact
 *   pixel delta via an on-screen anchor before paint (0.0px jump or restart).
 * - Smoothly decelerates to 22% speed on hover via playbackRate easing.
 */
function TokenTickerInner({ onSelect }: { onSelect?: (poolAddress: string) => void }) {
  const { arenas, allPools } = useMarket()
  const reduced = useReducedMotion()
  const trackRef = useRef<HTMLDivElement>(null)
  const animRef = useRef<Animation | null>(null)
  const halfWidthRef = useRef<number>(0)
  const targetRateRef = useRef<number>(1)
  const rateRafRef = useRef<number>(0)
  const pendingAnchorRef = useRef<{ childIdx: number; offsetLeft: number } | null>(null)

  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect

  const universe = useMemo(
    () => buildUniverse(arenas?.fresh ?? [], arenas?.longtail ?? [], arenas?.rwa ?? [], allPools),
    [arenas?.fresh, arenas?.longtail, arenas?.rwa, allPools],
  )
  const universeRef = useRef<LivePool[]>(universe)
  universeRef.current = universe

  const [slots, setSlots] = useState<LivePool[]>(() =>
    universe.slice(0, Math.min(SLOT_COUNT, universe.length)),
  )
  const slotsRef = useRef<LivePool[]>(slots)
  slotsRef.current = slots

  const [wsPrices, setWsPrices] = useState<Record<string, number>>({})
  const [flashes, setFlashes] = useState<Record<string, 'up' | 'down'>>({})
  const prevPricesRef = useRef<Record<string, number>>({})
  const cursorRef = useRef(slots.length)

  const getCurrentPosPx = () => {
    const anim = animRef.current
    const half = halfWidthRef.current
    if (!anim || half <= 0) return 0
    const timing = anim.effect?.getComputedTiming()
    if (timing && typeof timing.progress === 'number' && Number.isFinite(timing.progress)) {
      return timing.progress * half
    }
    const dur = (half / PIXELS_PER_SEC) * 1000
    const t = typeof anim.currentTime === 'number' ? anim.currentTime : 0
    const mod = ((t % dur) + dur) % dur
    return (mod / dur) * half
  }

  const startOrSyncAnimation = (posPx: number, halfWidth: number) => {
    const el = trackRef.current
    if (!el || reduced || halfWidth <= 0) return
    const durationMs = (halfWidth / PIXELS_PER_SEC) * 1000
    const wrappedPos = ((posPx % halfWidth) + halfWidth) % halfWidth
    const rate = animRef.current ? animRef.current.playbackRate : targetRateRef.current

    animRef.current?.cancel()
    const anim = el.animate(
      [
        { transform: 'translate3d(0px, 0, 0)' },
        { transform: `translate3d(-${halfWidth}px, 0, 0)` },
      ],
      {
        duration: durationMs,
        iterations: Infinity,
        easing: 'linear',
      },
    )
    anim.currentTime = (wrappedPos / PIXELS_PER_SEC) * 1000
    anim.playbackRate = rate
    animRef.current = anim
    halfWidthRef.current = halfWidth
  }

  const easePlaybackRate = (target: number) => {
    targetRateRef.current = target
    if (rateRafRef.current) cancelAnimationFrame(rateRafRef.current)
    const step = () => {
      const anim = animRef.current
      if (!anim) return
      const cur = anim.playbackRate
      const next = cur + (targetRateRef.current - cur) * 0.18
      if (Math.abs(targetRateRef.current - next) < 0.008) {
        anim.playbackRate = targetRateRef.current
        rateRafRef.current = 0
        return
      }
      anim.playbackRate = next
      rateRafRef.current = requestAnimationFrame(step)
    }
    rateRafRef.current = requestAnimationFrame(step)
  }

  // Seed initial slots once, and update existing slots in-place on 15s CoinGecko refreshes
  useEffect(() => {
    if (universe.length === 0) return
    setSlots((prev) => {
      if (prev.length === 0) {
        const initial = universe.slice(0, Math.min(SLOT_COUNT, universe.length))
        cursorRef.current = initial.length
        return initial
      }
      const byAddr = new Map(universe.map((p) => [p.poolAddress.toLowerCase(), p]))
      let changed = false
      const updated = prev.map((slot) => {
        const fresh = byAddr.get(slot.poolAddress.toLowerCase())
        if (!fresh) return slot
        if (fresh.price === slot.price && fresh.change === slot.change && fresh.imageUrl === slot.imageUrl) {
          return slot
        }
        changed = true
        return fresh
      })
      return changed ? updated : prev
    })
  }, [universe])

  // Smoothly inject new coins ONLY into off-screen slots (preferring slots just past the right edge)
  useEffect(() => {
    if (reduced) return
    const id = window.setInterval(() => {
      const poolList = universeRef.current
      const prev = slotsRef.current
      if (prev.length === 0 || poolList.length <= prev.length) return

      const el = trackRef.current
      const n = prev.length
      if (!el || el.children.length < n * 2) return

      const activeAddrs = new Set(prev.map((p) => p.poolAddress.toLowerCase()))
      let candidate: LivePool | null = null
      for (let step = 0; step < poolList.length; step++) {
        const pick = poolList[(cursorRef.current + step) % poolList.length]
        if (pick && !activeAddrs.has(pick.poolAddress.toLowerCase())) {
          candidate = pick
          cursorRef.current = (cursorRef.current + step + 1) % poolList.length
          break
        }
      }
      if (!candidate) return

      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
      let bestIdx = -1
      let bestRightDist = Infinity
      let anchorIdx = -1

      for (let i = 0; i < n; i++) {
        const r1 = el.children[i].getBoundingClientRect()
        const r2 = el.children[i + n].getBoundingClientRect()

        // Capture a currently visible element to anchor the exact screen position across the swap
        if (anchorIdx === -1) {
          if (r1.left >= 0 && r1.left < vw) anchorIdx = i
          else if (r2.left >= 0 && r2.left < vw) anchorIdx = i + n
        }

        const off1 = r1.right < -24 || r1.left > vw + 24
        const off2 = r2.right < -24 || r2.left > vw + 24
        if (!off1 || !off2) continue

        const rightDist1 = r1.left > vw + 24 ? r1.left - vw : Infinity
        const rightDist2 = r2.left > vw + 24 ? r2.left - vw : Infinity
        const minRight = Math.min(rightDist1, rightDist2)
        if (minRight < bestRightDist) {
          bestRightDist = minRight
          bestIdx = i
        } else if (bestIdx === -1) {
          bestIdx = i
        }
      }

      if (bestIdx === -1) return

      if (anchorIdx !== -1) {
        pendingAnchorRef.current = {
          childIdx: anchorIdx,
          offsetLeft: (el.children[anchorIdx] as HTMLElement).offsetLeft,
        }
      }

      const next = prev.slice()
      next[bestIdx] = candidate
      setSlots(next)
    }, SWAP_INTERVAL_MS)

    return () => window.clearInterval(id)
  }, [reduced])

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
    return slots.map((p) => {
      const livePx = wsPrices[p.poolAddress.toLowerCase()]
      return livePx && livePx > 0 ? { ...p, price: livePx } : p
    })
  }, [slots, wsPrices])

  // Keep WAAPI track width & anchor position locked with 0.0px shift before browser paint
  useLayoutEffect(() => {
    const el = trackRef.current
    if (!el || items.length === 0 || reduced) {
      animRef.current?.cancel()
      animRef.current = null
      halfWidthRef.current = 0
      pendingAnchorRef.current = null
      return
    }

    const newHalf = el.scrollWidth / 2
    if (newHalf <= 0) return

    if (!animRef.current) {
      pendingAnchorRef.current = null
      startOrSyncAnimation(0, newHalf)
      return
    }

    const anchor = pendingAnchorRef.current
    pendingAnchorRef.current = null

    if (Math.abs(newHalf - halfWidthRef.current) > 0.5 || anchor) {
      const posBefore = getCurrentPosPx()
      let posAfter = posBefore
      if (anchor && el.children[anchor.childIdx]) {
        const offsetAfter = (el.children[anchor.childIdx] as HTMLElement).offsetLeft
        posAfter = posBefore + (offsetAfter - anchor.offsetLeft)
      }
      startOrSyncAnimation(posAfter, newHalf)
    }
  }, [items, reduced])

  // Re-sync exact loop width once webfonts finish loading (prevents seam drift)
  useEffect(() => {
    let active = true
    document.fonts?.ready.then(() => {
      if (!active || reduced || !trackRef.current || !animRef.current) return
      const newHalf = trackRef.current.scrollWidth / 2
      if (newHalf > 0 && Math.abs(newHalf - halfWidthRef.current) > 0.5) {
        startOrSyncAnimation(getCurrentPosPx(), newHalf)
      }
    })
    return () => {
      active = false
    }
  }, [reduced])

  // Clean up animation and hover easing on unmount
  useEffect(() => {
    return () => {
      if (rateRafRef.current) cancelAnimationFrame(rateRafRef.current)
      animRef.current?.cancel()
      animRef.current = null
    }
  }, [])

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

  if (items.length === 0) {
    return (
      <div
        aria-hidden="true"
        className="flex h-[45px] items-center overflow-hidden border-t border-line bg-paper px-4"
      >
        <div className="flex items-center gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex shrink-0 items-center gap-2">
              <span className="h-5 w-5 rounded-full bg-wash" />
              <span className="h-3 w-12 rounded bg-wash" />
              <span className="h-3 w-14 rounded bg-wash/80" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  const loop = [...items, ...items]

  return (
    <div
      style={{ contain: 'layout paint' }}
      onMouseEnter={() => {
        if (!reduced) easePlaybackRate(HOVER_RATE)
      }}
      onMouseLeave={() => {
        if (!reduced) easePlaybackRate(1)
      }}
      className="flex h-[45px] items-center overflow-hidden border-t border-line bg-paper"
    >
      <div
        ref={trackRef}
        className="flex w-max font-mono text-xs will-change-transform"
      >
        {loop.map((t, i) => {
          const tickFlash = flashes[t.poolAddress.toLowerCase()]
          const inner = (
            <>
              <MiniLogo src={t.imageUrl} symbol={t.symbol} />
              <span className="font-semibold text-ink">{t.symbol}</span>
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

          return (
            <div key={i} className="flex shrink-0 items-center pr-5">
              {onSelectRef.current ? (
                <button
                  type="button"
                  onClick={() => onSelectRef.current?.(t.poolAddress)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-transparent px-2.5 py-0.5 whitespace-nowrap transition-colors hover:border-line hover:bg-wash/70"
                >
                  {inner}
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 whitespace-nowrap">
                  {inner}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export const TokenTicker = React.memo(TokenTickerInner, () => true)
