import React, { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

import type { OhlcvCandle } from '../api/trenchApi'
import { fmtPrice } from '../data/tokens'

type Tone = 'light' | 'dark' | 'onSignal'

/**
 * A trade pinned to a candle. `ago` is how many candles back from the latest
 * one it lands on when first seen (0 = the candle trading now); from then on it
 * stays on that candle and scrolls left with it.
 */
export type ChartMarker = {
  key: string
  ago: number
  side: 'buy' | 'sell'
  label: string
  who?: 'you' | 'agent'
}

/**
 * A candlestick chart that keeps trading: the last candle ticks every
 * ~700ms and a new one opens every few ticks, shifting the series left.
 */
export function LiveCandles({
  height = 300,
  count = 60,
  tone = 'light',
  seed = 7,
  showPriceLine = true,
  showVolume = true,
  price = 0.0041,
  markers = [],
  data,
}: {
  markers?: ChartMarker[]
  height?: number
  count?: number
  tone?: Tone
  seed?: number
  showPriceLine?: boolean
  showVolume?: boolean
  price?: number
  data?: OhlcvCandle[]
}) {
  const reduce = useReducedMotion()
  const hasRealData = Boolean(data && data.length > 0)
  const initial = useMemo(() => makeSeries(count, seed), [count, seed])
  const [simCandles, setSimCandles] = useState<Candle[]>(initial)
  const [tick, setTick] = useState(0)
  const [containerW, setContainerW] = useState(0)
  const wrapRef = useRef<HTMLDivElement>(null)
  const pinned = useRef(new Map<string, number>())

  // Track real pixel width so mobile view shows fewer, generously spaced candles instead of squishing 60 bars
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const update = () => {
      const w = Math.round(el.clientWidth)
      if (w > 0) setContainerW(w)
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (reduce || hasRealData) return
    const rand = mulberry(seed + 99)
    const id = setInterval(() => {
      setTick((t) => t + 1)
      setSimCandles((prev) => {
        const next = prev.slice()
        const last = { ...next[next.length - 1] }
        const drift = (rand() - 0.47) * 2.2
        last.c = Math.max(4, last.c + drift)
        last.h = Math.max(last.h, last.c)
        last.l = Math.min(last.l, last.c)
        last.v = last.v + rand() * 3
        next[next.length - 1] = last
        return next
      })
    }, 700)
    return () => clearInterval(id)
  }, [reduce, seed, hasRealData])

  useEffect(() => {
    if (hasRealData) return
    if (tick > 0 && tick % 5 === 0) {
      setSimCandles((prev) => {
        const last = prev[prev.length - 1]
        const o = last.c
        return [...prev.slice(1), { o, c: o, h: o + 0.3, l: o - 0.3, v: 2, id: last.id + 1 }]
      })
    }
  }, [tick, hasRealData])

  const allCandles: Candle[] = hasRealData
    ? data!.map((d, idx) => ({ id: d.t || idx, o: d.o, h: d.h, l: d.l, c: d.c, v: d.v }))
    : simCandles

  // Reserve room on the right for the live price badge:
  // Balanced & compact across both desktop (~10px pitch, ~95-104 bars) and mobile (~10.5px pitch, ~26-32 bars)
  const rightPad = showPriceLine ? 66 : 8
  const effectiveW = containerW > 0 ? containerW : Math.max(10, allCandles.length) * 10
  const plotW = Math.max(120, effectiveW - rightPad)
  const isMobile = effectiveW < 640
  const targetPitch = isMobile ? 10.5 : 10
  const maxVisible = Math.max(22, Math.floor(plotW / targetPitch))
  const candles = allCandles.length > maxVisible ? allCandles.slice(-maxVisible) : allCandles

  const maxStepX = isMobile ? 12 : 11.5
  const stepX = Math.min(maxStepX, plotW / Math.max(1, candles.length))
  const startX = Math.max(0, plotW - candles.length * stepX)
  const bodyW = Math.max(4, Math.min(7.5, stepX * 0.66))
  const volH = showVolume ? height * 0.16 : 0
  const chartH = height - volH - 8
  const hi = Math.max(...candles.map((c) => c.h))
  const lo = Math.min(...candles.map((c) => c.l))
  const pad = (hi - lo || hi * 0.02 || 1) * 0.12
  const y = (v: number) => ((hi + pad - v) / (hi - lo + pad * 2)) * chartH
  const maxV = Math.max(...candles.map((c) => c.v), 1e-9)
  const last = candles[candles.length - 1]
  const lastUp = last.c >= last.o
  const pal = PALETTES[tone]
  const displayPrice = hasRealData ? last.c : price * (last.c / candles[0].o)
  for (const m of markers) {
    if (!pinned.current.has(m.key)) pinned.current.set(m.key, last.id - m.ago)
  }
  const placed = markers
    .map((m) => {
      const i = candles.findIndex((c) => c.id === pinned.current.get(m.key))
      if (i < 0) return null
      const c = candles[i]
      const cx = startX + i * stepX + stepX / 2
      return { m, left: (cx / effectiveW) * 100, top: (y(m.side === 'buy' ? c.l : c.h) / height) * 100 }
    })
    .filter(Boolean) as { m: ChartMarker; left: number; top: number }[]

  return (
    <div ref={wrapRef} className="relative w-full" style={{ height }}>
      <svg viewBox={`0 0 ${effectiveW} ${height}`} className="absolute inset-0 h-full w-full">
        <defs>
          <pattern id={`dots-${tone}-${seed}`} width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="0.7" fill={pal.grid} />
          </pattern>
        </defs>
        <rect width={effectiveW} height={chartH} fill={`url(#dots-${tone}-${seed})`} />
        {candles.map((c, i) => {
          const up = c.c >= c.o
          const cx = startX + i * stepX + stepX / 2
          const x = cx - bodyW / 2
          const top = y(Math.max(c.o, c.c))
          const bodyH = Math.max(1.5, Math.abs(y(c.o) - y(c.c)))
          const isLast = i === candles.length - 1
          return (
            <g key={c.id}>
              {isLast ? (
                <>
                  <motion.line
                    x1={cx}
                    x2={cx}
                    initial={false}
                    animate={{ y1: y(c.h), y2: y(c.l) }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    stroke={up ? pal.upWick : pal.downWick}
                    strokeWidth={1.1}
                  />
                  <motion.rect
                    x={x}
                    width={bodyW}
                    rx={1}
                    initial={false}
                    animate={{ y: top, height: bodyH }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    fill={up ? pal.up : pal.down}
                    stroke={up ? pal.upStroke : 'none'}
                    strokeWidth={up ? 1 : 0}
                  />
                </>
              ) : (
                <>
                  <line
                    x1={cx}
                    x2={cx}
                    y1={y(c.h)}
                    y2={y(c.l)}
                    stroke={up ? pal.upWick : pal.downWick}
                    strokeWidth={1.1}
                  />
                  <rect
                    x={x}
                    y={top}
                    width={bodyW}
                    height={bodyH}
                    rx={1}
                    fill={up ? pal.up : pal.down}
                    stroke={up ? pal.upStroke : 'none'}
                    strokeWidth={up ? 1 : 0}
                  />
                </>
              )}
              {showVolume && (
                <rect
                  x={x}
                  width={bodyW}
                  y={height - (c.v / maxV) * volH}
                  height={(c.v / maxV) * volH}
                  fill={pal.vol}
                />
              )}
            </g>
          )
        })}
        {showPriceLine && (
          <motion.line
            x1={0}
            x2={effectiveW}
            initial={false}
            animate={{ y1: y(last.c), y2: y(last.c) }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            stroke={lastUp ? pal.lineUp : pal.lineDown}
            strokeDasharray="3 4"
            strokeWidth={1}
          />
        )}
      </svg>
      {showPriceLine && (
        <motion.div
          className="absolute right-0 -translate-y-1/2 rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-medium tabular"
          initial={false}
          animate={{ top: `${(y(last.c) / height) * 100}%` }}
          transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
          style={{ background: lastUp ? pal.tagUp : pal.tagDown, color: lastUp ? pal.tagUpText : pal.tagDownText }}
        >
          {fmtPrice(displayPrice)}
        </motion.div>
      )}
      {placed.map(({ m, left, top }) => {
        const buy = m.side === 'buy'
        const you = m.who !== 'agent'
        const fill = you ? (buy ? '#14f195' : '#e5383b') : 'transparent'
        const stroke = you ? fill : tone === 'dark' ? '#ffffff' : '#0a0a0a'
        return (
          <motion.div
            key={m.key}
            className={`pointer-events-none absolute flex -translate-x-1/2 flex-col items-center gap-0.5 ${buy ? '' : '-translate-y-full flex-col-reverse'}`}
            initial={{ opacity: 0, left: `${left}%`, top: `${top}%` }}
            animate={{ opacity: 1, left: `${left}%`, top: `${top}%` }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            style={{ marginTop: buy ? 4 : -4 }}
          >
            <svg width="10" height="8" viewBox="0 0 10 8" style={{ transform: buy ? undefined : 'rotate(180deg)' }}>
              <path d="M5 0.5 9.5 7.5H0.5Z" fill={fill} stroke={stroke} strokeWidth="1" />
            </svg>
            <span
              className="rounded-sm px-1 py-px font-sans text-[9px] leading-tight font-semibold whitespace-nowrap"
              style={
                you
                  ? { background: fill, color: buy ? '#08090a' : '#fff' }
                  : { border: `1px solid ${stroke}`, color: stroke, background: tone === 'dark' ? '#0f1112' : '#fff' }
              }
            >
              {m.label}
            </span>
          </motion.div>
        )
      })}
    </div>
  )
}

type Candle = { o: number; c: number; h: number; l: number; v: number; id: number }

const PALETTES: Record<Tone, Record<string, string>> = {
  light: {
    grid: '#d9d9d6', up: '#14f195', upStroke: '#0a0a0a', down: '#0a0a0a', upWick: '#0a0a0a', downWick: '#0a0a0a',
    vol: '#ececea', lineUp: '#0a9a58', lineDown: '#e5383b', tagUp: '#14f195', tagUpText: '#0a0a0a', tagDown: '#e5383b', tagDownText: '#fff',
  },
  dark: {
    grid: '#1c1f21', up: '#14f195', upStroke: '#14f195', down: '#e5383b', upWick: '#14f195', downWick: '#e5383b',
    vol: '#1a1d1f', lineUp: '#14f195', lineDown: '#e5383b', tagUp: '#14f195', tagUpText: '#08090a', tagDown: '#e5383b', tagDownText: '#fff',
  },
  onSignal: {
    grid: 'rgba(10,10,10,0.12)', up: 'transparent', upStroke: '#0a0a0a', down: '#0a0a0a', upWick: '#0a0a0a', downWick: '#0a0a0a',
    vol: 'rgba(10,10,10,0.1)', lineUp: '#0a0a0a', lineDown: '#0a0a0a', tagUp: '#0a0a0a', tagUpText: '#14f195', tagDown: '#0a0a0a', tagDownText: '#14f195',
  },
}

function mulberry(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeSeries(count: number, seed: number): Candle[] {
  const r = mulberry(seed)
  let p = 40
  const out: Candle[] = []
  for (let i = 0; i < count; i++) {
    // a launch pump, a dump, then a grind: the shape of a new pool
    const phase = i / count
    const bias = phase < 0.35 ? 0.9 : phase < 0.5 ? -1.4 : 0.35
    const o = p
    const c = Math.max(6, o + (r() - 0.5) * 5 + bias)
    const h = Math.max(o, c) + r() * 2.2
    const l = Math.min(o, c) - r() * 2.2
    out.push({ o, c, h, l, v: 4 + r() * 20 + (phase < 0.4 ? 12 : 0), id: i })
    p = c
  }
  return out
}
