import React, { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, Copy, Eye, EyeOff, RefreshCw, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'

import { RiskBadge } from '../shared/components/RiskBadge'
import { TokenTicker } from '../shared/components/TokenTicker'
import { TrenchLoader } from '../shared/components/TrenchLoader'
import { useMarket } from '../shared/context/MarketContext'
import { trenchApi, type ClosedTrade, type EnrichedPosition, type OhlcvCandle, type PoolTrade } from '../shared/api/trenchApi'
import { wsClient } from '../shared/api/wsClient'
import { fmtPrice, fmtChange } from '../shared/data/tokens'
import { getDexTradeUrl } from '../shared/utils/dexLinks'
import { DepthChart } from './components/DepthChart'
import { ProChart, type ChartMetric, type ProChartMarker } from './components/ProChart'
import { AgentsInPool } from './components/AgentsInPool'
import { TokenSwitcher } from './components/TokenSwitcher'
import { TradePanel, type TradePanelCommand } from './components/TradePanel'
import { ActivityTabs } from './components/ActivityTabs'
import { PoolHealth } from './components/PoolHealth'
import { FlowBar } from './components/FlowBar'
import { HoneypotModal, type HoneypotEvent } from './components/HoneypotModal'
import { TradeAutopsyModal } from './components/TradeAutopsyModal'
import { CoachConsole, type CoachAction, type CoachTradeEvent } from './components/CoachConsole'

type Props = {
  poolQuery?: string
  walkthroughActive?: boolean
  onNavigate?: (page: 'landing' | 'arenas' | 'terminal' | 'agents') => void
  onSelectPool?: (poolAddress: string) => void
}

const LAST_TERMINAL_POOL_KEY = 'trenchfun:last_terminal_pool_v1'

function readLastTerminalPool(): string | null {
  try {
    const raw = window.localStorage.getItem(LAST_TERMINAL_POOL_KEY)?.trim()
    return raw || null
  } catch {
    return null
  }
}

function writeLastTerminalPool(poolAddress: string) {
  try {
    window.localStorage.setItem(LAST_TERMINAL_POOL_KEY, poolAddress)
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function clearLastTerminalPool() {
  try {
    window.localStorage.removeItem(LAST_TERMINAL_POOL_KEY)
  } catch {
    // Ignore storage failures
  }
}

export default function Terminal({ poolQuery, walkthroughActive = false, onNavigate, onSelectPool }: Props) {
  const { findPool, resolvePool, allPools, portfolio, loading, error, solPriceUsd, wsConnected, refresh } = useMarket()
  const [savedPoolQuery, setSavedPoolQuery] = useState<string | null>(() =>
    poolQuery ? null : readLastTerminalPool(),
  )
  const effectiveQuery = poolQuery ?? savedPoolQuery ?? undefined
  const matchedPool = findPool(effectiveQuery)
  const [resolving, setResolving] = useState(false)
  const [notFoundQuery, setNotFoundQuery] = useState<string | null>(null)

  useEffect(() => {
    setNotFoundQuery(null)
    if (!effectiveQuery || matchedPool) {
      setResolving(false)
      return
    }
    let active = true
    setResolving(true)
    resolvePool(effectiveQuery).then((found) => {
      if (!active) return
      setResolving(false)
      if (!found) {
        if (poolQuery) {
          setNotFoundQuery(poolQuery)
        } else {
          // Stale saved pool no longer resolvable: clear it and fall back cleanly
          clearLastTerminalPool()
          setSavedPoolQuery(null)
        }
      }
    })
    return () => {
      active = false
    }
  }, [effectiveQuery, poolQuery, matchedPool, resolvePool])

  const pool = matchedPool ?? (!effectiveQuery ? allPools[0] : undefined)

  // Remember the active terminal coin so returning to /terminal opens the same pair
  useEffect(() => {
    if (pool?.poolAddress) {
      writeLastTerminalPool(pool.poolAddress)
    }
  }, [pool?.poolAddress])

  const [tf, setTf] = useState('5m')
  const [view, setView] = useState<'chart' | 'depth'>('chart')
  const [metric, setMetric] = useState<ChartMetric>('price')
  const [showPnlOverlay, setShowPnlOverlay] = useState(true)
  const [candles, setCandles] = useState<OhlcvCandle[]>([])
  const [chartVersion, setChartVersion] = useState(0)
  const [chartLoading, setChartLoading] = useState(false)
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false)
  const [hasMoreHistory, setHasMoreHistory] = useState(true)
  const [livePrice, setLivePrice] = useState<number | null>(null)
  const [liveFlow, setLiveFlow] = useState<{ buysH1: number; sellsH1: number } | null>(null)
  const [latestTrade, setLatestTrade] = useState<PoolTrade | null>(null)
  const [orderPreview, setOrderPreview] = useState<{ sol: number; impact: number }>({ sol: 1, impact: 0 })
  const [tradeCommand, setTradeCommand] = useState<TradePanelCommand | null>(null)
  const [lastTradeEvent, setLastTradeEvent] = useState<CoachTradeEvent | null>(null)
  const [copiedCa, setCopiedCa] = useState(false)
  const [mobileInfoOpen, setMobileInfoOpen] = useState(false)
  const [top10Pct, setTop10Pct] = useState<number | null>(null)
  const [honeypotEvent, setHoneypotEvent] = useState<HoneypotEvent | null>(null)
  const [autopsyTrade, setAutopsyTrade] = useState<ClosedTrade | null>(null)
  const [toast, setToast] = useState<null | { kind: 'fill' | 'trap'; text: string }>(null)
  const oldestTsRef = useRef<number>(0)
  const loadingMoreRef = useRef(false)
  const restReadyRef = useRef(false)

  // Keep oldest loaded timestamp in ref for left-edge scrollback pagination
  useEffect(() => {
    oldestTsRef.current = candles.length > 0 ? candles[0].t : 0
  }, [candles])

  // Auto-dismiss order fill / error toast cleanly
  useEffect(() => {
    if (!toast) return
    const ms = toast.kind === 'fill' ? 2600 : 4000
    const id = window.setTimeout(() => setToast(null), ms)
    return () => window.clearTimeout(id)
  }, [toast])

  // Reset per-pool live overrides when pool switches
  useEffect(() => {
    setLivePrice(null)
    setLiveFlow(null)
    setLatestTrade(null)
    setCopiedCa(false)
    setMobileInfoOpen(false)
    setTop10Pct(null)
  }, [pool?.poolAddress])

  // Fetch initial deep REST OHLCV history (300 bars) + subscribe to live CoinGecko WS (G2, G3, G5)
  useEffect(() => {
    if (!pool?.poolAddress) return
    let active = true
    const poolAddress = pool.poolAddress
    const target = poolAddress.toLowerCase()

    restReadyRef.current = false
    setCandles([])
    setChartLoading(true)
    setHasMoreHistory(true)
    setLoadingMoreHistory(false)
    loadingMoreRef.current = false

    trenchApi
      .getOhlcv(poolAddress, tf, { limit: 300 })
      .then((res) => {
        if (!active) return
        restReadyRef.current = true
        setCandles(res.candles)
        setChartVersion((v) => v + 1)
        setHasMoreHistory(res.candles.length >= 20)
        setChartLoading(false)
      })
      .catch(() => {
        if (!active) return
        restReadyRef.current = true
        setChartLoading(false)
      })

    wsClient.watchPool(poolAddress, tf)

    const unsubscribe = wsClient.subscribe((event) => {
      if (!active) return
      if (event.type === 'ohlcv' && event.poolAddress.toLowerCase() === target && event.interval === tf) {
        const incoming = event.candle
        if (!Number.isFinite(incoming.c) || incoming.c <= 0) return
        setLivePrice(incoming.c)
        if (!restReadyRef.current) return
        setCandles((prev) => {
          if (prev.length === 0) return [incoming]
          const last = prev[prev.length - 1]
          // Sanity check against extreme bogus outliers
          if (last.c > 0 && (incoming.c > last.c * 5 || incoming.c < last.c * 0.2)) return prev
          if (incoming.t === last.t) {
            return [...prev.slice(0, -1), incoming]
          }
          if (incoming.t > last.t) {
            return [...prev, incoming]
          }
          return prev
        })
      } else if (event.type === 'trade' && event.poolAddress.toLowerCase() === target) {
        const px = event.trade.price
        setLatestTrade(event.trade)
        if (!Number.isFinite(px) || px <= 0) return
        setCandles((prev) => {
          if (!restReadyRef.current || prev.length === 0) return prev
          const last = { ...prev[prev.length - 1] }
          // Guard against inverted-quote or MEV outlier trade ticks that would crush the chart Y-axis
          if (last.c > 0 && (px > last.c * 2.5 || px < last.c * 0.4)) return prev
          setLivePrice(px)
          last.c = px
          last.h = Math.max(last.h, px)
          last.l = Math.min(last.l, px)
          last.v = last.v + event.trade.usd
          return [...prev.slice(0, -1), last]
        })
      } else if (event.type === 'pool_stats' && event.poolAddress.toLowerCase() === target) {
        setLiveFlow({ buysH1: event.buysH1, sellsH1: event.sellsH1 })
      }
    })

    return () => {
      active = false
      restReadyRef.current = false
      unsubscribe()
      wsClient.unwatch()
    }
  }, [pool?.poolAddress, tf])

  // Lazy-load earlier historical candles when user drags left toward the oldest bar
  const loadMoreHistory = useCallback(() => {
    const addr = pool?.poolAddress
    const oldest = oldestTsRef.current
    if (!addr || !oldest || loadingMoreRef.current || !hasMoreHistory) return

    loadingMoreRef.current = true
    setLoadingMoreHistory(true)

    trenchApi
      .getOhlcv(addr, tf, { limit: 300, before: oldest - 1 })
      .then((res) => {
        const older = res.candles
        if (!older.length) {
          setHasMoreHistory(false)
          return
        }
        setCandles((prev) => {
          const map = new Map<number, OhlcvCandle>()
          for (const c of older) map.set(c.t, c)
          for (const c of prev) map.set(c.t, c)
          const merged = Array.from(map.values()).sort((a, b) => a.t - b.t)
          if (merged.length === prev.length) {
            setHasMoreHistory(false)
          }
          return merged
        })
        if (older.length < 20) {
          setHasMoreHistory(false)
        }
      })
      .catch(() => {
        setHasMoreHistory(false)
      })
      .finally(() => {
        loadingMoreRef.current = false
        setLoadingMoreHistory(false)
      })
  }, [pool?.poolAddress, tf, hasMoreHistory])

  if ((loading || resolving) && !pool) {
    return (
      <div className="min-h-full bg-wash/50 px-4 py-16 text-center text-sm text-mute">
        {resolving ? 'Looking up live Solana pool on CoinGecko…' : 'Connecting to live CoinGecko Solana pools…'}
      </div>
    )
  }

  if (!pool) {
    return (
      <div className="min-h-full bg-wash/50 px-4 py-20 text-center">
        <p className="text-base font-semibold text-down">
          {notFoundQuery ? 'Solana pool not found' : 'Live CoinGecko data unavailable'}
        </p>
        <p className="mt-1 text-xs text-mute">
          {notFoundQuery
            ? `No active Solana DEX pool found for "${notFoundQuery}". Check the contract address and try again.`
            : error || 'Start the backend API server with `npm --prefix server run dev`.'}
        </p>
        <div className="mt-4 flex items-center justify-center gap-2">
          {notFoundQuery && allPools[0] ? (
            <button
              onClick={() => onSelectPool?.(allPools[0].poolAddress)}
              className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-medium text-paper hover:opacity-90"
            >
              Back to live markets
            </button>
          ) : (
            <button
              onClick={() => refresh()}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-4 py-2 text-xs font-medium hover:border-ink"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          )}
        </div>
      </div>
    )
  }

  const activePool = livePrice ? { ...pool, price: livePrice } : pool
  const up = activePool.change >= 0
  const buysH1 = liveFlow?.buysH1 ?? activePool.buysH1
  const sellsH1 = liveFlow?.sellsH1 ?? activePool.sellsH1
  const supplyMultiplier = pool.mcapUsd > 0 && pool.price > 0 ? pool.mcapUsd / pool.price : 0
  const canShowMcap = supplyMultiplier > 0
  const effectiveMetric: ChartMetric = metric === 'mcap' && canShowMcap ? 'mcap' : 'price'
  const rawPosition = portfolio?.positions.find((p) => p.poolAddress === activePool.poolAddress)
  const livePosition: EnrichedPosition | undefined = rawPosition
    ? (() => {
        const markPrice = activePool.price
        const valueSol = solPriceUsd > 0 ? (rawPosition.tokens * markPrice) / solPriceUsd : rawPosition.valueSol
        const pnlSol = valueSol - rawPosition.costSol
        const pnlPct = rawPosition.costSol > 0 ? (pnlSol / rawPosition.costSol) * 100 : 0
        return {
          ...rawPosition,
          markPrice,
          valueSol: Number(valueSol.toFixed(4)),
          pnlSol: Number(pnlSol.toFixed(3)),
          pnlPct: Number(pnlPct.toFixed(1)),
        }
      })()
    : undefined

  // Derive persistent Buy & Sell chart markers directly from saved portfolio fills
  const persistedMarkers: ProChartMarker[] = (portfolio?.fills ?? [])
    .filter((f) => f.poolAddress.toLowerCase() === activePool.poolAddress.toLowerCase())
    .map((f) => ({
      id: f.id,
      time: f.timestamp,
      side: f.side,
      label: `${f.side === 'buy' ? 'B' : 'S'} ${f.sol} SOL`,
    }))

  const handleCoachAction = (action: CoachAction) => {
    if (action.kind === 'set_size') {
      setTradeCommand({ seq: Date.now(), kind: 'set_size', value: action.sol })
    } else if (action.kind === 'quick_sell') {
      setTradeCommand({ seq: Date.now(), kind: 'quick_sell', value: action.pct })
    } else if (action.kind === 'open_agents') {
      onNavigate?.('agents')
    }
  }

  const pick = (nextPoolAddress: string) => {
    onSelectPool?.(nextPoolAddress)
  }

  const contractAddress = activePool.baseTokenAddress || activePool.poolAddress
  const copyContract = () => {
    navigator.clipboard?.writeText(contractAddress).catch(() => {})
    setCopiedCa(true)
    setTimeout(() => setCopiedCa(false), 1600)
  }

  return (
    <div className="min-h-full bg-wash/50 font-sans text-ink">
      <div className="[&>div]:border-t-0 border-b border-line">
        <TokenTicker onSelect={pick} />
      </div>

      <main className="mx-auto max-w-[1400px] space-y-4 px-4 py-5 pb-14">
        {/* Framed Pair Header (compact 2-row card + collapsible details dropdown on mobile, sleek horizontal ribbon on desktop) */}
        <div className="rounded-2xl border border-black/[0.08] bg-paper shadow-[0_2px_12px_-8px_rgba(0,0,0,0.08)]">
          {/* Top / Main Row */}
          <div className="flex flex-col gap-2.5 px-3.5 py-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:px-5 lg:py-3.5">
            {/* Left cluster: Token switcher + identity + price */}
            <div className="flex flex-col gap-2.5 lg:min-w-0 lg:flex-row lg:items-center lg:gap-5">
              {/* Row 1: Switcher (plus desktop copy button & metadata) and mobile RiskBadge pinned right */}
              <div className="flex items-center justify-between gap-2.5 lg:justify-start">
                <div className="flex items-center gap-1.5">
                  <TokenSwitcher current={activePool} onPick={pick} />
                  <button
                    type="button"
                    onClick={copyContract}
                    title={copiedCa ? 'Copied!' : `Copy CA: ${contractAddress}`}
                    aria-label="Copy token contract address"
                    className="hidden h-9 w-9 shrink-0 place-items-center rounded-xl border border-black/[0.08] bg-[#fafafa] text-black/50 transition-colors duration-150 hover:border-black/30 hover:bg-white hover:text-ink lg:grid"
                  >
                    {copiedCa ? <Check className="h-3.5 w-3.5 text-up" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {/* Risk badge visible on mobile top-right */}
                <div className="shrink-0 lg:hidden">
                  <RiskBadge pool={activePool} />
                </div>

                {/* Desktop token name + risk + dex meta */}
                <div className="hidden min-w-0 flex-col justify-center gap-1 pl-1.5 lg:flex">
                  <div className="flex items-center gap-2 leading-none">
                    <span className="max-w-[190px] truncate text-[14.5px] font-semibold tracking-tight text-ink">
                      {activePool.name}
                    </span>
                    <RiskBadge pool={activePool} />
                  </div>
                  <div className="flex items-center gap-1.5 text-[11.5px] leading-none text-black/50">
                    <a
                      href={getDexTradeUrl(activePool)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Trade ${activePool.symbol} live on ${activePool.dex}`}
                      className="inline-flex items-center gap-0.5 rounded-md bg-black/[0.045] px-1.5 py-[3px] font-medium text-ink transition-colors duration-150 hover:bg-black/[0.09]"
                    >
                      <span>{activePool.dex}</span>
                      <ArrowUpRight className="h-3 w-3 text-black/45" />
                    </a>
                    <span aria-hidden="true" className="text-black/25">·</span>
                    <span className="tabular">{activePool.age} old</span>
                  </div>
                </div>
              </div>

              {/* Vertical hairline divider on desktop */}
              <span aria-hidden="true" className="hidden h-8 w-px shrink-0 bg-black/[0.08] lg:block" />

              {/* Row 2 (mobile): Hero price + 24h change on left, clean Details dropdown toggle on right */}
              <div className="flex items-center justify-between gap-2 lg:block">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-[22px] leading-none font-semibold tracking-[-0.03em] text-ink tabular lg:text-[23px]">
                    {fmtPrice(activePool.price)}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-mono text-[11px] leading-none font-semibold tabular ${
                      up ? 'bg-up/10 text-up' : 'bg-down/10 text-down'
                    }`}
                  >
                    {fmtChange(activePool.change)}
                  </span>
                  <span className="hidden font-mono text-[10.5px] text-black/40 lg:inline">24h</span>
                </div>

                <button
                  type="button"
                  onClick={() => setMobileInfoOpen((v) => !v)}
                  aria-expanded={mobileInfoOpen}
                  aria-label={mobileInfoOpen ? 'Hide token details' : 'Show token details'}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors lg:hidden ${
                    mobileInfoOpen
                      ? 'border-ink/25 bg-ink/[0.05] text-ink'
                      : 'border-black/[0.08] bg-[#fafafa] text-black/60 hover:text-ink'
                  }`}
                >
                  <span>Details</span>
                  <ChevronDown
                    className={`h-3 w-3 transition-transform duration-200 ${mobileInfoOpen ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>
            </div>

            {/* Desktop Key Stats (evenly spaced with crisp hairline dividers) */}
            <dl className="hidden shrink-0 items-center divide-x divide-black/[0.07] lg:flex">
              {[
                ['Liquidity', activePool.liq],
                ['Market cap', activePool.mcap],
                ['24h volume', activePool.vol],
              ].map(([k, v], idx) => (
                <div key={k} className={idx === 0 ? 'pr-5' : idx === 2 ? 'pl-5' : 'px-5'}>
                  <dt className="text-[10.5px] font-medium text-black/45">{k}</dt>
                  <dd className="mt-0.5 font-mono text-[13.5px] font-semibold tracking-tight text-ink tabular">
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Mobile always-visible 3-column key stats strip */}
          <dl
            className={`grid grid-cols-3 divide-x divide-black/[0.06] border-t border-black/[0.06] bg-[#fafafa]/80 lg:hidden ${
              mobileInfoOpen ? '' : 'rounded-b-2xl'
            }`}
          >
            {[
              ['Liquidity', activePool.liq],
              ['Market cap', activePool.mcap],
              ['24h vol', activePool.vol],
            ].map(([k, v]) => (
              <div key={k} className="px-3.5 py-2">
                <dt className="text-[10px] font-medium text-black/45">{k}</dt>
                <dd className="mt-0.5 truncate font-mono text-[12.5px] font-semibold tracking-tight text-ink tabular">
                  {v}
                </dd>
              </div>
            ))}
          </dl>

          {/* Mobile collapsible details dropdown (secondary token info + Copy CA) */}
          <AnimatePresence initial={false}>
            {mobileInfoOpen && (
              <motion.div
                key="mobile-pair-details"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden lg:hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-2xl border-t border-black/[0.06] bg-[#fafafa]/80 px-3.5 py-2.5 text-[11.5px] text-black/55">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                    <span className="max-w-[140px] truncate font-medium text-ink">{activePool.name}</span>
                    <span aria-hidden="true" className="text-black/25">·</span>
                    <a
                      href={getDexTradeUrl(activePool)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Trade ${activePool.symbol} live on ${activePool.dex}`}
                      className="inline-flex items-center gap-0.5 rounded bg-black/[0.05] px-1.5 py-[2px] font-medium text-ink"
                    >
                      <span>{activePool.dex}</span>
                      <ArrowUpRight className="h-3 w-3 text-black/45" />
                    </a>
                    <span aria-hidden="true" className="text-black/25">·</span>
                    <span className="tabular">{activePool.age} old</span>
                  </div>

                  <button
                    type="button"
                    onClick={copyContract}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/[0.09] bg-paper px-2.5 py-1 font-mono text-[10.5px] font-medium text-ink transition-colors hover:border-black/30"
                  >
                    {copiedCa ? (
                      <>
                        <Check className="h-3 w-3 text-up" />
                        <span className="text-up">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3 text-black/50" />
                        <span>Copy CA</span>
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Main 2-column workspace (mobile: Chart -> Trade Ticket -> Live Trades; desktop: Chart+Activity left, Trade Ticket right) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_350px] lg:grid-rows-[auto_1fr] lg:items-start">
          {/* Chart */}
          <section
            data-tour="terminal-chart"
            className="min-w-0 overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_2px_10px_-6px_rgba(0,0,0,0.06)] lg:col-start-1 lg:row-start-1"
          >
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Primary View Switcher: Chart vs Depth */}
                  <div className="flex rounded-lg bg-[#f3f3f4] p-0.5">
                    {(['chart', 'depth'] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setView(v)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors duration-150 ${
                          view === v ? 'bg-ink text-paper shadow-xs' : 'text-black/50 hover:text-ink'
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>

                  {/* Metric Switcher: Price vs MCap */}
                  {view === 'chart' && (
                    <>
                      <span aria-hidden="true" className="hidden h-4 w-px bg-black/[0.1] sm:block" />
                      <div className="flex rounded-lg border border-black/[0.09] bg-white p-0.5">
                        {(
                          [
                            { id: 'price', label: 'Price', disabled: false },
                            { id: 'mcap', label: 'MCap', disabled: !canShowMcap },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            disabled={m.disabled}
                            title={m.disabled ? 'Market cap unavailable for this pool' : `Chart by ${m.label}`}
                            onClick={() => setMetric(m.id)}
                            className={`rounded-[6px] px-2 py-0.5 text-[11px] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-35 ${
                              effectiveMetric === m.id
                                ? 'bg-black/[0.07] font-semibold text-ink'
                                : 'text-black/45 hover:text-ink'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  {/* TradingView-style bare inline timeframes */}
                  {view === 'chart' && (
                    <>
                      <span aria-hidden="true" className="hidden h-4 w-px bg-black/[0.1] sm:block" />
                      <div className="flex items-center gap-0.5">
                        {['1s', '1m', '5m', '15m', '1h', '4h', '1d'].map((t) => {
                          const activeTf = tf === t
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setTf(t)}
                              className={`relative rounded-md px-2 py-1 font-mono text-[11px] transition-colors duration-150 ${
                                activeTf
                                  ? 'bg-black/[0.06] font-semibold text-ink'
                                  : 'text-black/45 hover:bg-black/[0.03] hover:text-ink'
                              }`}
                            >
                              {t}
                            </button>
                          )
                        })}
                      </div>
                    </>
                  )}

                  {/* P&L chart overlay toggle icon */}
                  {view === 'chart' && (
                    <>
                      <span aria-hidden="true" className="hidden h-4 w-px bg-black/[0.1] sm:block" />
                      <button
                        type="button"
                        onClick={() => setShowPnlOverlay((v) => !v)}
                        aria-pressed={showPnlOverlay}
                        aria-label={showPnlOverlay ? 'Hide P&L overlay on chart' : 'Show P&L overlay on chart'}
                        title={showPnlOverlay ? 'Hide P&L on chart' : 'Show P&L on chart'}
                        className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 font-mono text-[10.5px] font-medium transition-colors duration-150 ${
                          showPnlOverlay
                            ? 'border-black/[0.12] bg-white text-ink hover:border-black/30'
                            : 'border-transparent bg-black/[0.04] text-black/45 hover:text-ink'
                        }`}
                      >
                        {showPnlOverlay ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                        <span>P&amp;L</span>
                        {livePosition && (
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              livePosition.pnlSol >= 0 ? 'bg-up' : 'bg-down'
                            }`}
                          />
                        )}
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                      wsConnected ? 'bg-up/10 text-up' : 'bg-wash text-mute'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${wsConnected ? 'animate-blink bg-up' : 'bg-faint'}`}
                    />
                    {wsConnected ? 'WS LIVE' : 'CONNECTING'}
                  </span>
                  {view === 'chart' && (
                    <span className="hidden font-mono text-[10px] text-black/40 xl:inline">
                      Drag to pan · Scroll to zoom
                    </span>
                  )}
                </div>
              </div>

              <div className={view === 'chart' ? 'relative' : 'px-3 pt-3'}>
                {view === 'chart' ? (
                  <>
                    <ProChart
                      candles={candles}
                      tf={tf}
                      metric={effectiveMetric}
                      supplyMultiplier={supplyMultiplier}
                      height={420}
                      loadingMore={loadingMoreHistory}
                      hasMoreHistory={hasMoreHistory}
                      onLoadMoreHistory={loadMoreHistory}
                      markers={persistedMarkers}
                      entryPrice={livePosition?.entryPrice ?? null}
                      position={
                        livePosition
                          ? {
                              entryPrice: livePosition.entryPrice,
                              costSol: livePosition.costSol,
                              valueSol: livePosition.valueSol,
                              pnlSol: livePosition.pnlSol,
                              pnlPct: livePosition.pnlPct,
                              locked: livePosition.locked,
                            }
                          : null
                      }
                      showPnlOverlay={showPnlOverlay}
                      onHidePnlOverlay={() => setShowPnlOverlay(false)}
                      solPriceUsd={solPriceUsd}
                      seriesKey={`${activePool.poolAddress}:${tf}:${chartVersion}`}
                    />
                    {chartLoading && candles.length === 0 && (
                      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-paper/85 backdrop-blur-[2px]">
                        <TrenchLoader size="md" label="Loading chart history" />
                      </div>
                    )}
                  </>
                ) : (
                  <DepthChart pool={activePool} solPriceUsd={solPriceUsd} height={408} />
                )}
              </div>

              <FlowBar buysH1={buysH1} sellsH1={sellsH1} />
            </section>

          {/* Trade Ticket (directly below Chart on mobile, clean sticky right column on desktop) */}
          <aside
            data-tour="terminal-trade"
            className="flex flex-col gap-4 lg:sticky lg:top-[72px] lg:col-start-2 lg:row-span-2 lg:row-start-1"
          >
            <TradePanel
              key={activePool.poolAddress}
              pool={activePool}
              livePosition={livePosition}
              externalCommand={tradeCommand}
              onOrderChange={setOrderPreview}
              onFill={(text, f) => {
                setToast({ kind: 'fill', text })
                setLastTradeEvent({
                  seq: Date.now(),
                  side: f.side,
                  sol: f.sol,
                  symbol: activePool.symbol,
                  impactPct: f.impactPct,
                  pnlSol: f.pnlSol,
                  pnlPct: f.pnlPct,
                })
                if (f.market) {
                  setView('chart')
                }
              }}
              onTrap={(text) => setToast({ kind: 'trap', text })}
              onHoneypot={(ev) => setHoneypotEvent(ev)}
            />
          </aside>

          {/* Live Trades / Positions / History + side-by-side Pool Health & Bots */}
          <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-2">
            <ActivityTabs
              pool={activePool}
              onPick={pick}
              onPositionClosed={(kind, text) => setToast({ kind, text })}
            />
            <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
              <div data-tour="terminal-health">
                <PoolHealth pool={activePool} onTop10Change={setTop10Pct} />
              </div>
              <AgentsInPool pool={activePool} onOpenAgents={() => onNavigate?.('agents')} />
            </div>
          </div>
        </div>
      </main>

      {/* Peeping Animated AI Coach docked to right screen edge + clickable chat */}
      <CoachConsole
        pool={activePool}
        solPriceUsd={solPriceUsd}
        orderSol={orderPreview.sol}
        orderImpact={orderPreview.impact}
        top10Pct={top10Pct}
        position={livePosition}
        latestTrade={latestTrade}
        lastTradeEvent={lastTradeEvent}
        suppressed={walkthroughActive}
        onAction={handleCoachAction}
      />

      {/* Dramatic Honeypot Triggered Educational Modal */}
      <HoneypotModal event={honeypotEvent} onClose={() => setHoneypotEvent(null)} />

      {/* 4-Axis AI Trade Autopsy & Shareable Trader DNA Card Modal */}
      <TradeAutopsyModal trade={autopsyTrade} onClose={() => setAutopsyTrade(null)} />

      {/* Toast (docked bottom-left so it never collides with the peeping Coach on right) */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`fixed bottom-4 left-4 z-40 flex max-w-sm items-start gap-3 rounded-xl p-4 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.28)] ${
              toast.kind === 'trap' ? 'bg-down text-paper' : 'bg-ink text-paper'
            }`}
          >
            {toast.kind === 'trap' ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
            )}
            <div className="text-xs leading-snug">
              <div className="font-semibold">{toast.kind === 'trap' ? 'Order blocked / Honeypot' : 'Order filled'}</div>
              <p className="mt-0.5 opacity-85">{toast.text}</p>
            </div>
            <button onClick={() => setToast(null)} aria-label="Dismiss" className="shrink-0 opacity-70 hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
