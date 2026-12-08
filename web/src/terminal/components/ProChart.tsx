import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import { ArrowDown, ArrowRight, ArrowUp, Loader2, Lock, Maximize2, Minus, Plus, X } from 'lucide-react'

import type { OhlcvCandle } from '../../shared/api/trenchApi'
import { fmtPrice } from '../../shared/data/tokens'

export type ChartMetric = 'price' | 'mcap'

export type ProChartMarker = {
  id: string
  time: number
  side: 'buy' | 'sell'
  label: string
  color?: string
}

export type ChartLivePosition = {
  entryPrice: number
  costSol: number
  valueSol: number
  pnlSol: number
  pnlPct: number
  locked?: boolean
}

export function fmtMcapAxis(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '$0'
  if (v >= 1_000_000_000) return `$${(v / 1_000_000_000).toFixed(2)}B`
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`
  return `$${v.toFixed(0)}`
}

export function fmtChartPrice(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '$0'
  return fmtPrice(v)
}

function fmtVolume(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '$0'
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`
  return `$${v.toFixed(0)}`
}

function fmtCandleTime(unixSec: number, showSeconds: boolean): string {
  const d = new Date(unixSec * 1000)
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...(showSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  })
}

function computePrecision(sampleValue: number, metric: ChartMetric): { precision: number; minMove: number } {
  if (!Number.isFinite(sampleValue) || sampleValue <= 0) {
    return { precision: 4, minMove: 0.0001 }
  }
  if (metric === 'mcap') {
    if (sampleValue >= 10_000) return { precision: 0, minMove: 1 }
    return { precision: 2, minMove: 0.01 }
  }
  const exp = Math.floor(Math.log10(sampleValue))
  const decimals = Math.max(2, Math.min(12, 3 - exp))
  return { precision: decimals, minMove: Number(Math.pow(10, -decimals).toFixed(decimals)) }
}

type HoverInfo = {
  t: number
  o: number
  h: number
  l: number
  c: number
  v: number
}

/**
 * Interactive TradingView Lightweight Charts component with:
 * - Drag to pan back in time + mousewheel/button zoom
 * - Lazy-loaded CoinGecko historical pagination on left-edge scroll
 * - Price / Market Cap mode toggle
 * - Crosshair OHLCV + timestamp + % change HUD
 * - Color-coded volume histogram, entry price line & buy/sell trade markers
 */
export const ProChart = React.memo(function ProChart({
  candles,
  tf,
  metric,
  supplyMultiplier,
  height = 400,
  dark = false,
  loadingMore = false,
  hasMoreHistory = true,
  onLoadMoreHistory,
  markers = [],
  entryPrice,
  position,
  showPnlOverlay = true,
  onHidePnlOverlay,
  solPriceUsd = 0,
  seriesKey,
}: {
  candles: OhlcvCandle[]
  tf: string
  metric: ChartMetric
  supplyMultiplier: number
  height?: number
  dark?: boolean
  loadingMore?: boolean
  hasMoreHistory?: boolean
  onLoadMoreHistory?: () => void
  markers?: ProChartMarker[]
  entryPrice?: number | null
  position?: ChartLivePosition | null
  showPnlOverlay?: boolean
  onHidePnlOverlay?: () => void
  solPriceUsd?: number
  seriesKey: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null)
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const entryLineRef = useRef<IPriceLine | null>(null)

  const [hovered, setHovered] = useState<HoverInfo | null>(null)
  const [scrolledBack, setScrolledBack] = useState(false)
  const [entryOverlay, setEntryOverlay] = useState<{
    y: number
    clamped: 'none' | 'top' | 'bottom'
    rightPx: number
  } | null>(null)

  // Keep latest callbacks/flags in refs for chart event listeners
  const loadMoreRef = useRef(onLoadMoreHistory)
  const loadingMoreRef = useRef(loadingMore)
  const hasMoreRef = useRef(hasMoreHistory)
  const heightRef = useRef(height)
  const darkRef = useRef(dark)
  const prevSeriesKeyRef = useRef<string>('')
  const prevScaleKeyRef = useRef<string>('')
  const prevFormatKeyRef = useRef<string>('')
  const prevCountRef = useRef<number>(0)
  const prevFirstTimeRef = useRef<number>(0)
  const candleMapRef = useRef<Map<number, HoverInfo>>(new Map())
  const programmaticRef = useRef(false)
  const userInteractedRef = useRef(false)
  const userDraggedRef = useRef(false)

  loadMoreRef.current = onLoadMoreHistory
  loadingMoreRef.current = loadingMore
  hasMoreRef.current = hasMoreHistory
  heightRef.current = height
  darkRef.current = dark

  const activeEntryPrice = position?.entryPrice ?? entryPrice ?? null
  const scaledEntryPrice =
    activeEntryPrice && activeEntryPrice > 0
      ? activeEntryPrice * (metric === 'mcap' && supplyMultiplier > 0 ? supplyMultiplier : 1)
      : null
  const scaledEntryRef = useRef<number | null>(scaledEntryPrice)
  scaledEntryRef.current = scaledEntryPrice

  const syncEntryOverlay = () => {
    const chart = chartRef.current
    const series = candleSeriesRef.current
    const targetPrice = scaledEntryRef.current
    if (!chart || !series || !targetPrice || targetPrice <= 0) {
      setEntryOverlay(null)
      return
    }
    const coord = series.priceToCoordinate(targetPrice)
    if (coord === null || !Number.isFinite(coord)) {
      setEntryOverlay(null)
      return
    }
    const minY = 38
    const maxY = Math.max(minY + 10, heightRef.current - 42)
    let clamped: 'none' | 'top' | 'bottom' = 'none'
    let y: number = Number(coord)
    if (y < minY) {
      y = minY
      clamped = 'top'
    } else if (y > maxY) {
      y = maxY
      clamped = 'bottom'
    }
    let axisW = 68
    try {
      const measured = chart.priceScale('right').width()
      if (Number.isFinite(measured) && measured > 20) axisW = measured
    } catch {
      // Fallback axis width
    }
    const rightPx = Math.round(axisW) + 8
    setEntryOverlay((prev) =>
      prev && Math.abs(prev.y - y) < 0.5 && prev.clamped === clamped && prev.rightPx === rightPx
        ? prev
        : { y, clamped, rightPx },
    )
  }
  const syncEntryOverlayRef = useRef(syncEntryOverlay)
  syncEntryOverlayRef.current = syncEntryOverlay

  // Deduplicate & sort candles strictly ascending, scaled by metric (Price vs Market Cap)
  const scaled = useMemo(() => {
    const mult = metric === 'mcap' && supplyMultiplier > 0 ? supplyMultiplier : 1
    const byTime = new Map<number, OhlcvCandle>()
    for (const c of candles) {
      if (Number.isFinite(c.t) && c.t > 0 && Number.isFinite(c.c) && c.c > 0) {
        byTime.set(Math.floor(c.t), c)
      }
    }
    const sorted = Array.from(byTime.values()).sort((a, b) => a.t - b.t)
    const candleData: CandlestickData<Time>[] = []
    const volumeData: HistogramData<Time>[] = []
    const lookup = new Map<number, HoverInfo>()

    for (const c of sorted) {
      const o = c.o * mult
      const h = c.h * mult
      const l = c.l * mult
      const close = c.c * mult
      const up = close >= o
      const time = c.t as UTCTimestamp
      candleData.push({ time, open: o, high: h, low: l, close })
      volumeData.push({
        time,
        value: Math.max(0, c.v || 0),
        color: up ? 'rgba(10, 154, 88, 0.28)' : 'rgba(229, 56, 59, 0.24)',
      })
      lookup.set(c.t, { t: c.t, o, h, l, c: close, v: c.v || 0 })
    }
    return { candleData, volumeData, lookup }
  }, [candles, metric, supplyMultiplier])

  candleMapRef.current = scaled.lookup

  // Create chart instance once
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const isDark = darkRef.current
    const chart = createChart(el, {
      width: el.clientWidth,
      height: heightRef.current,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#0e1016' : '#ffffff' },
        textColor: isDark ? '#8a93a6' : '#6b6b6b',
        fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: isDark ? '#171b24' : '#f3f3f1' },
        horzLines: { color: isDark ? '#171b24' : '#f3f3f1' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isDark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(10, 10, 10, 0.28)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#1f2533' : '#0a0a0a',
        },
        horzLine: {
          color: isDark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(10, 10, 10, 0.28)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#1f2533' : '#0a0a0a',
        },
      },
      rightPriceScale: {
        borderColor: isDark ? '#1e2432' : '#e7e7e5',
        scaleMargins: { top: 0.14, bottom: 0.22 },
      },
      timeScale: {
        borderColor: isDark ? '#1e2432' : '#e7e7e5',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
        barSpacing: 8,
        minBarSpacing: 2,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: {
          time: true,
          price: true,
        },
        axisDoubleClickReset: {
          time: true,
          price: true,
        },
        mouseWheel: true,
        pinch: true,
      },
    })

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: isDark ? '#2fe3a0' : '#14f195',
      downColor: isDark ? '#f24957' : '#e5383b',
      borderUpColor: isDark ? '#2fe3a0' : '#0a9a58',
      borderDownColor: isDark ? '#f24957' : '#c92a2d',
      wickUpColor: isDark ? '#2fe3a0' : '#0a9a58',
      wickDownColor: isDark ? '#f24957' : '#c92a2d',
      lastValueVisible: true,
      priceLineVisible: true,
      priceLineStyle: LineStyle.Dashed,
      priceLineWidth: 1,
    })

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
      lastValueVisible: false,
      priceLineVisible: false,
    })
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    })

    const markersPlugin = createSeriesMarkers(candleSeries, [])

    chartRef.current = chart
    candleSeriesRef.current = candleSeries
    volumeSeriesRef.current = volumeSeries
    markersPluginRef.current = markersPlugin

    // Track crosshair hover for OHLCV HUD
    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== 'number') {
        setHovered(null)
        return
      }
      const info = candleMapRef.current.get(param.time)
      setHovered(info ?? null)
    })

    const markUserInteraction = () => {
      userInteractedRef.current = true
      requestAnimationFrame(() => syncEntryOverlayRef.current())
    }
    const onPointerMoveAxis = (e: PointerEvent) => {
      if (e.buttons !== 0) {
        requestAnimationFrame(() => syncEntryOverlayRef.current())
      }
    }
    // Enable vertical touch-drag scaling specifically when dragging the right price axis on mobile,
    // while keeping normal page scroll over the main candle area
    const onTouchStartAxis = (e: TouchEvent) => {
      markUserInteraction()
      const touch = e.touches[0]
      if (!touch) return
      const rect = el.getBoundingClientRect()
      const axisWidth = Math.max(chart.priceScale('right').width(), 64)
      const onPriceAxis = touch.clientX >= rect.right - axisWidth - 6
      chart.applyOptions({ handleScroll: { vertTouchDrag: onPriceAxis } })
      el.style.touchAction = onPriceAxis ? 'none' : ''
    }
    const onTouchMoveAxis = () => {
      requestAnimationFrame(() => syncEntryOverlayRef.current())
    }
    const onTouchEndAxis = () => {
      el.style.touchAction = ''
      chart.applyOptions({ handleScroll: { vertTouchDrag: false } })
      requestAnimationFrame(() => syncEntryOverlayRef.current())
    }
    el.addEventListener('pointerdown', markUserInteraction, { passive: true })
    el.addEventListener('pointermove', onPointerMoveAxis, { passive: true })
    el.addEventListener('touchstart', onTouchStartAxis, { capture: true, passive: true })
    el.addEventListener('touchmove', onTouchMoveAxis, { passive: true })
    el.addEventListener('touchend', onTouchEndAxis, { passive: true })
    el.addEventListener('touchcancel', onTouchEndAxis, { passive: true })
    el.addEventListener('wheel', markUserInteraction, { passive: true })

    // Track panning left to trigger historical pagination + "Jump to live" button
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      requestAnimationFrame(() => syncEntryOverlayRef.current())
      if (!range || programmaticRef.current || !userInteractedRef.current) return
      const scrollPos = chart.timeScale().scrollPosition()
      const awayFromLive = scrollPos < -3
      userDraggedRef.current = awayFromLive
      setScrolledBack(awayFromLive)

      if (awayFromLive && range.from < 20 && hasMoreRef.current && !loadingMoreRef.current && loadMoreRef.current) {
        loadMoreRef.current()
      }
    })

    // Responsive resize observer
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect && rect.width > 0) {
        chart.applyOptions({ width: Math.floor(rect.width) })
        requestAnimationFrame(() => syncEntryOverlayRef.current())
      }
    })
    ro.observe(el)

    return () => {
      el.style.touchAction = ''
      el.removeEventListener('pointerdown', markUserInteraction)
      el.removeEventListener('pointermove', onPointerMoveAxis)
      el.removeEventListener('touchstart', onTouchStartAxis, true)
      el.removeEventListener('touchmove', onTouchMoveAxis)
      el.removeEventListener('touchend', onTouchEndAxis)
      el.removeEventListener('touchcancel', onTouchEndAxis)
      el.removeEventListener('wheel', markUserInteraction)
      ro.disconnect()
      markersPlugin.detach()
      chart.remove()
      chartRef.current = null
      candleSeriesRef.current = null
      volumeSeriesRef.current = null
      markersPluginRef.current = null
      entryLineRef.current = null
      // Reset series tracking refs so React StrictMode re-mounts always call full setData()
      prevSeriesKeyRef.current = ''
      prevScaleKeyRef.current = ''
      prevFormatKeyRef.current = ''
      prevCountRef.current = 0
      prevFirstTimeRef.current = 0
    }
  }, [])

  // Smooth 60fps height resize without destroying or resetting the chart instance
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    chart.applyOptions({ height })
    requestAnimationFrame(() => syncEntryOverlayRef.current())
  }, [height])

  // Seamlessly re-theme chart canvas synchronously when toggling light / dark mode
  useLayoutEffect(() => {
    const chart = chartRef.current
    const candleSeries = candleSeriesRef.current
    if (!chart || !candleSeries) return
    chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: dark ? '#0e1016' : '#ffffff' },
        textColor: dark ? '#8a93a6' : '#6b6b6b',
      },
      grid: {
        vertLines: { color: dark ? '#171b24' : '#f3f3f1' },
        horzLines: { color: dark ? '#171b24' : '#f3f3f1' },
      },
      crosshair: {
        vertLine: {
          color: dark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(10, 10, 10, 0.28)',
          labelBackgroundColor: dark ? '#1f2533' : '#0a0a0a',
        },
        horzLine: {
          color: dark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(10, 10, 10, 0.28)',
          labelBackgroundColor: dark ? '#1f2533' : '#0a0a0a',
        },
      },
      rightPriceScale: { borderColor: dark ? '#1e2432' : '#e7e7e5' },
      timeScale: { borderColor: dark ? '#1e2432' : '#e7e7e5' },
    })
    candleSeries.applyOptions({
      upColor: dark ? '#2fe3a0' : '#14f195',
      downColor: dark ? '#f24957' : '#e5383b',
      borderUpColor: dark ? '#2fe3a0' : '#0a9a58',
      borderDownColor: dark ? '#f24957' : '#c92a2d',
      wickUpColor: dark ? '#2fe3a0' : '#0a9a58',
      wickDownColor: dark ? '#f24957' : '#c92a2d',
    })
    const el = containerRef.current
    if (el && el.clientWidth > 0) {
      chart.resize(el.clientWidth, el.clientHeight || height, true)
    }
  }, [dark])

  // Update time scale seconds visibility when timeframe changes
  useEffect(() => {
    chartRef.current?.applyOptions({
      timeScale: {
        timeVisible: tf !== '1d',
        secondsVisible: tf === '1s',
      },
    })
  }, [tf])

  // Push candle & volume data, applying exact price/MCap precision BEFORE updating series
  const scaleKey = `${metric}:${metric === 'mcap' ? supplyMultiplier : 1}`
  useEffect(() => {
    const chart = chartRef.current
    const candleSeries = candleSeriesRef.current
    const volumeSeries = volumeSeriesRef.current
    if (!chart || !candleSeries || !volumeSeries) return

    const { candleData, volumeData } = scaled
    const isNewSeries = prevSeriesKeyRef.current !== seriesKey
    const isNewScale = prevScaleKeyRef.current !== scaleKey

    if (candleData.length === 0) {
      candleSeries.setData([])
      volumeSeries.setData([])
      prevSeriesKeyRef.current = seriesKey
      prevScaleKeyRef.current = scaleKey
      prevCountRef.current = 0
      prevFirstTimeRef.current = 0
      return
    }

    // Only re-apply priceFormat when metric or minMove precision actually changes
    const sampleVal = candleData[candleData.length - 1].close
    const { minMove } = computePrecision(sampleVal, metric)
    const formatKey = `${metric}:${minMove}`
    if (prevFormatKeyRef.current !== formatKey) {
      prevFormatKeyRef.current = formatKey
      candleSeries.applyOptions({
        priceFormat: {
          type: 'custom',
          minMove,
          formatter: (priceValue: number) =>
            metric === 'mcap' ? fmtMcapAxis(priceValue) : fmtChartPrice(priceValue),
        },
      })
    }

    const firstTime = Number(candleData[0].time)
    const prevCount = prevCountRef.current
    const prevFirstTime = prevFirstTimeRef.current

    if (isNewSeries || prevCount === 0) {
      programmaticRef.current = true
      userInteractedRef.current = false
      userDraggedRef.current = false
      candleSeries.setData(candleData)
      volumeSeries.setData(volumeData)
      chart.priceScale('right').applyOptions({ autoScale: true })
      // Always start pinned to live on load (comfortable ~90-bar zoom window)
      const total = candleData.length
      if (total > 95) {
        chart.timeScale().setVisibleLogicalRange({ from: total - 90, to: total + 6 })
      } else {
        chart.timeScale().fitContent()
      }
      chart.timeScale().scrollToRealTime()
      setScrolledBack(false)
      requestAnimationFrame(() => {
        programmaticRef.current = false
      })
    } else if (isNewScale) {
      // Price <-> MCap switch: replace full dataset cleanly and auto-scale Y-axis without losing scroll
      programmaticRef.current = true
      const currentRange = chart.timeScale().getVisibleLogicalRange()
      candleSeries.setData(candleData)
      volumeSeries.setData(volumeData)
      chart.priceScale('right').applyOptions({ autoScale: true })
      if (currentRange && userDraggedRef.current) {
        chart.timeScale().setVisibleLogicalRange(currentRange)
      } else {
        chart.timeScale().scrollToRealTime()
      }
      requestAnimationFrame(() => {
        programmaticRef.current = false
      })
    } else if (firstTime < prevFirstTime && candleData.length > prevCount && prevCount >= 10) {
      // Older historical candles were prepended -> preserve exact visible window!
      programmaticRef.current = true
      const added = candleData.length - prevCount
      const currentRange = chart.timeScale().getVisibleLogicalRange()
      candleSeries.setData(candleData)
      volumeSeries.setData(volumeData)
      if (currentRange) {
        chart.timeScale().setVisibleLogicalRange({
          from: currentRange.from + added,
          to: currentRange.to + added,
        })
      }
      requestAnimationFrame(() => {
        programmaticRef.current = false
      })
    } else if (
      candleData.length === prevCount ||
      candleData.length === prevCount + 1
    ) {
      // Live WebSocket tick on latest bar or 1 new bar rolled -> fast incremental update!
      const lastCandle = candleData[candleData.length - 1]
      const lastVol = volumeData[volumeData.length - 1]
      try {
        candleSeries.update(lastCandle)
        volumeSeries.update(lastVol)
      } catch {
        candleSeries.setData(candleData)
        volumeSeries.setData(volumeData)
      }
      // Keep pinned to live edge unless user explicitly dragged back in time
      if (!userDraggedRef.current && candleData.length === prevCount + 1) {
        programmaticRef.current = true
        chart.timeScale().scrollToRealTime()
        requestAnimationFrame(() => {
          programmaticRef.current = false
        })
      }
    } else {
      candleSeries.setData(candleData)
      volumeSeries.setData(volumeData)
    }

    prevSeriesKeyRef.current = seriesKey
    prevScaleKeyRef.current = scaleKey
    prevCountRef.current = candleData.length
    prevFirstTimeRef.current = firstTime
    requestAnimationFrame(() => syncEntryOverlayRef.current())
  }, [scaled, seriesKey, scaleKey, metric])

  // Sync user's average entry price line on the chart (green when gaining, red when losing)
  const isGain = (position?.pnlSol ?? 0) >= 0
  const isLocked = Boolean(position?.locked)
  useEffect(() => {
    const series = candleSeriesRef.current
    if (!series) return
    if (entryLineRef.current) {
      series.removePriceLine(entryLineRef.current)
      entryLineRef.current = null
    }
    if (scaledEntryPrice && scaledEntryPrice > 0 && showPnlOverlay) {
      const lineColor = position ? (isLocked ? '#e5383b' : isGain ? '#0a9a58' : '#e5383b') : '#0a0a0a'
      entryLineRef.current = series.createPriceLine({
        price: scaledEntryPrice,
        color: lineColor,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: position ? '' : 'Avg Entry',
      })
    }
    requestAnimationFrame(() => syncEntryOverlayRef.current())
  }, [scaledEntryPrice, Boolean(position), isGain, isLocked, showPnlOverlay, seriesKey])

  // Sync Buy / Sell trade markers pinned onto candle timestamps
  useEffect(() => {
    const plugin = markersPluginRef.current
    if (!plugin) return
    if (markers.length === 0 || scaled.candleData.length === 0) {
      plugin.setMarkers([])
      return
    }
    const times = scaled.candleData.map((c) => Number(c.time))
    const firstTime = times[0]
    const barStep = times.length >= 2 ? Math.max(1, times[times.length - 1] - times[times.length - 2]) : 300
    const mapped: SeriesMarker<Time>[] = markers
      .map((m) => ({
        ...m,
        sec: m.time > 1e12 ? Math.floor(m.time / 1000) : Math.floor(m.time),
      }))
      .filter((m) => m.sec >= firstTime - barStep)
      .map((m) => {
        // Snap marker to the candle open time covering m.sec (largest t <= m.sec), else nearest candle
        let targetTime = times[0]
        if (m.sec >= times[times.length - 1]) {
          targetTime = times[times.length - 1]
        } else if (m.sec <= times[0]) {
          targetTime = times[0]
        } else {
          for (let i = times.length - 1; i >= 0; i -= 1) {
            if (times[i] <= m.sec) {
              targetTime = times[i]
              break
            }
          }
        }
        const isBuy = m.side === 'buy'
        return {
          time: targetTime as UTCTimestamp,
          position: (isBuy ? 'belowBar' : 'aboveBar') as 'belowBar' | 'aboveBar',
          shape: (isBuy ? 'arrowUp' : 'arrowDown') as 'arrowUp' | 'arrowDown',
          color: m.color ?? (isBuy ? '#0a9a58' : '#e5383b'),
          text: m.label,
        }
      })
      .sort((a, b) => Number(a.time) - Number(b.time))

    plugin.setMarkers(mapped)
  }, [markers, scaled.candleData])

  const latestCandle = scaled.candleData.length
    ? scaled.lookup.get(Number(scaled.candleData[scaled.candleData.length - 1].time)) ?? null
    : null
  const hud = hovered ?? latestCandle
  const hudUp = hud ? hud.c >= hud.o : true
  const hudPct = hud && hud.o > 0 ? ((hud.c - hud.o) / hud.o) * 100 : 0
  const fmtVal = (n: number) => (metric === 'mcap' ? fmtMcapAxis(n) : fmtChartPrice(n))

  const zoom = (factor: number) => {
    const chart = chartRef.current
    if (!chart) return
    const range = chart.timeScale().getVisibleLogicalRange()
    if (!range) return
    const span = Math.max(16, (range.to - range.from) * factor)
    if (!userDraggedRef.current) {
      programmaticRef.current = true
      chart.timeScale().setVisibleLogicalRange({ from: range.to - span, to: range.to })
      chart.timeScale().scrollToRealTime()
      requestAnimationFrame(() => {
        programmaticRef.current = false
      })
    } else {
      const center = (range.from + range.to) / 2
      chart.timeScale().setVisibleLogicalRange({ from: center - span / 2, to: center + span / 2 })
    }
  }

  const resetView = () => {
    const chart = chartRef.current
    if (!chart) return
    programmaticRef.current = true
    userDraggedRef.current = false
    setScrolledBack(false)
    const total = scaled.candleData.length
    if (total > 95) {
      chart.timeScale().setVisibleLogicalRange({ from: total - 90, to: total + 6 })
    } else {
      chart.timeScale().fitContent()
    }
    chart.timeScale().scrollToRealTime()
    chart.priceScale('right').applyOptions({ autoScale: true })
    requestAnimationFrame(() => {
      programmaticRef.current = false
    })
  }

  const jumpToLive = () => {
    const chart = chartRef.current
    if (!chart) return
    programmaticRef.current = true
    userDraggedRef.current = false
    setScrolledBack(false)
    chart.timeScale().scrollToRealTime()
    requestAnimationFrame(() => {
      programmaticRef.current = false
    })
  }

  return (
    <div className="relative w-full select-none" style={{ height }}>
      {/* Live Crosshair OHLCV + Timestamp HUD */}
      {hud && (
        <div className="pointer-events-none absolute top-2 left-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-paper/94 px-2.5 py-1 font-mono text-[10px] text-mute tabular">
          <span className="font-medium text-ink">{fmtCandleTime(hud.t, tf === '1s')}</span>
          <span>
            O <span className="text-ink">{fmtVal(hud.o)}</span>
          </span>
          <span>
            H <span className="text-ink">{fmtVal(hud.h)}</span>
          </span>
          <span>
            L <span className="text-ink">{fmtVal(hud.l)}</span>
          </span>
          <span>
            C <span className={hudUp ? 'font-medium text-up' : 'font-medium text-down'}>{fmtVal(hud.c)}</span>
          </span>
          <span className={hudUp ? 'font-medium text-up' : 'font-medium text-down'}>
            {hudPct >= 0 ? '+' : ''}
            {hudPct.toFixed(2)}%
          </span>
          <span>
            Vol <span className="text-ink">{fmtVolume(hud.v)}</span>
          </span>
          {metric === 'mcap' && (
            <span className="rounded bg-wash px-1.5 py-0.5 text-[9px] font-semibold text-ink uppercase">MCap</span>
          )}
        </div>
      )}

      {/* Historical pagination indicator */}
      {loadingMore && (
        <div className="pointer-events-none absolute top-10 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-line bg-paper/95 px-2.5 py-1 font-mono text-[10px] text-mute shadow-xs">
          <Loader2 className="h-3 w-3 animate-spin" />
          Loading earlier history…
        </div>
      )}

      {/* Chart Canvas Container */}
      <div ref={containerRef} className="h-full w-full cursor-crosshair" />

      {/* TradingView-style live floating Position P&L tag pinned to the entry line */}
      {position && entryOverlay && showPnlOverlay && (
        <div
          style={{ top: entryOverlay.y, right: entryOverlay.rightPx }}
          className="pointer-events-none absolute z-10 -translate-y-1/2"
        >
          {(() => {
            const up = position.pnlSol >= 0
            const sign = up ? '+' : '-'
            const absSol = Math.abs(position.pnlSol)
            const solLabel = `${sign}${absSol >= 1 ? absSol.toFixed(2) : absSol.toFixed(3)} SOL`
            const absUsd = Math.abs(position.pnlSol * (solPriceUsd > 0 ? solPriceUsd : 0))
            const usdLabel =
              solPriceUsd > 0
                ? `${sign}$${absUsd >= 100 ? absUsd.toFixed(1) : absUsd.toFixed(2)}`
                : null
            const pctLabel = `${position.pnlPct >= 0 ? '+' : ''}${position.pnlPct.toFixed(1)}%`
            const toneBg = position.locked
              ? 'bg-down text-white'
              : up
                ? dark
                  ? 'bg-[#2fe3a0] text-[#0a0a0a]'
                  : 'bg-up text-white'
                : 'bg-down text-white'
            const toneBorder = position.locked ? 'border-down/70' : up ? 'border-up/70' : 'border-down/70'

            return (
              <div
                className={`inline-flex items-stretch overflow-hidden rounded-md border ${toneBorder} bg-paper font-mono text-[10.5px] leading-none shadow-[0_6px_18px_-8px_rgba(0,0,0,0.34)] tabular`}
              >
                {/* Real-time Gain / Loss segment */}
                <span className={`flex items-center gap-1.5 px-2.5 py-1.5 font-semibold ${toneBg}`}>
                  {entryOverlay.clamped === 'top' && <ArrowUp className="h-2.5 w-2.5 opacity-85" />}
                  {entryOverlay.clamped === 'bottom' && <ArrowDown className="h-2.5 w-2.5 opacity-85" />}
                  {position.locked ? (
                    <>
                      <Lock className="h-2.5 w-2.5" />
                      <span>LOCKED</span>
                    </>
                  ) : (
                    <>
                      <span>{solLabel}</span>
                      {usdLabel && <span className="hidden opacity-90 sm:inline">{usdLabel}</span>}
                      <span className="rounded bg-black/15 px-1 py-0.5 text-[9.5px]">{pctLabel}</span>
                    </>
                  )}
                </span>

                {/* Dismiss tag button (hides the P&L overlay without selling) */}
                {onHidePnlOverlay && (
                  <button
                    type="button"
                    onClick={onHidePnlOverlay}
                    title="Hide P&L overlay"
                    aria-label="Hide P&L overlay"
                    className="pointer-events-auto grid w-6 place-items-center bg-paper text-mute transition-colors hover:bg-wash hover:text-ink"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )
          })()}
        </div>
      )}

      {/* Bottom-right Zoom & Jump-to-live controls */}
      <div className="absolute right-16 bottom-9 z-10 flex items-center gap-1">
        {scrolledBack && (
          <button
            onClick={jumpToLive}
            title="Jump to latest live candle"
            className={`mr-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] font-medium shadow-sm transition-opacity hover:opacity-90 ${
              dark ? 'border border-white/15 bg-[#161b26] text-white' : 'bg-ink text-paper'
            }`}
          >
            <span>Live</span>
            <ArrowRight className="h-3 w-3 text-signal" />
          </button>
        )}
        <div className="flex items-center overflow-hidden rounded-lg border border-line bg-paper/95 shadow-xs">
          <button
            onClick={() => zoom(0.75)}
            title="Zoom in"
            aria-label="Zoom in"
            className="grid h-6 w-6 place-items-center text-mute transition-colors hover:bg-wash hover:text-ink"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            onClick={() => zoom(1.33)}
            title="Zoom out"
            aria-label="Zoom out"
            className="grid h-6 w-6 place-items-center border-x border-line text-mute transition-colors hover:bg-wash hover:text-ink"
          >
            <Minus className="h-3 w-3" />
          </button>
          <button
            onClick={resetView}
            title="Reset zoom"
            aria-label="Reset zoom"
            className="grid h-6 w-6 place-items-center text-mute transition-colors hover:bg-wash hover:text-ink"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  )
})
