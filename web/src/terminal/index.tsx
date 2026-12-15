import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Bot, Check, Copy, Eye, EyeOff, RefreshCw, ShieldAlert, ShieldCheck, Swords, Trophy, X } from 'lucide-react'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { useLocation, useNavigate } from 'react-router-dom'

import { CoinGeckoAttribution } from '../shared/components/CoinGeckoAttribution'
import { RiskBadge } from '../shared/components/RiskBadge'
import { TrenchLoader } from '../shared/components/TrenchLoader'
import { useAuth } from '../shared/context/AuthContext'
import { useMarket } from '../shared/context/MarketContext'
import {
  trenchApi,
  type AgentTradeFill,
  type ClosedTrade,
  type EnrichedPosition,
  type LiveAgentId,
  type OhlcvCandle,
  type PoolTrade,
} from '../shared/api/trenchApi'
import { wsClient } from '../shared/api/wsClient'
import { fmtPrice, fmtChange } from '../shared/data/tokens'
import { getDexTradeUrl } from '../shared/utils/dexLinks'
import { DepthChart } from './components/DepthChart'
import { ProChart, type ChartMetric, type ProChartMarker } from './components/ProChart'
import { TokenInfoPanel } from './components/TokenInfoPanel'
import { TokenSwitcher } from './components/TokenSwitcher'
import { TradePanel, type TradePanelCommand } from './components/TradePanel'
import { ActivityTabs } from './components/ActivityTabs'
import { PoolHealth } from './components/PoolHealth'
import { FlowBar } from './components/FlowBar'
import { HoneypotModal, type HoneypotEvent } from './components/HoneypotModal'
import { PnlCardModal } from '../shared/components/PnlCardModal'
import { FirstTradePromptModal } from '../shared/components/FirstTradePromptModal'
import { CoachConsole, type CoachAction, type CoachTradeEvent } from './components/CoachConsole'

type Props = {
  poolQuery?: string
  dark?: boolean
  onNavigate?: (page: 'landing' | 'arenas' | 'terminal' | 'agents') => void
  onSelectPool?: (poolAddress: string) => void
}

const LAST_TERMINAL_POOL_KEY = 'trenchfun:last_terminal_pool_v1'
const CHART_HEIGHT_KEY_DESKTOP = 'trenchfun:terminal_chart_height_v1'
const CHART_HEIGHT_KEY_MOBILE = 'trenchfun:terminal_chart_height_mobile_v2'
const FIRST_TRADE_PROMPT_KEY = 'trenchfun:signup_prompt_dismissed_v1'
const DEFAULT_DESKTOP_CHART_H = 450
const DEFAULT_MOBILE_CHART_H = 240

function readSavedChartHeight(desktop: boolean): number | null {
  try {
    const key = desktop ? CHART_HEIGHT_KEY_DESKTOP : CHART_HEIGHT_KEY_MOBILE
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const n = Number(raw)
    return Number.isFinite(n) && n >= 240 && n <= 780 ? Math.round(n) : null
  } catch {
    return null
  }
}

function writeSavedChartHeight(h: number, desktop: boolean) {
  try {
    const key = desktop ? CHART_HEIGHT_KEY_DESKTOP : CHART_HEIGHT_KEY_MOBILE
    window.localStorage.setItem(key, String(Math.round(h)))
  } catch {
    // Ignore storage quota / private mode failures
  }
}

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

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true,
  )
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches)
    setIsDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return isDesktop
}

export default function Terminal({ poolQuery, dark = false, onNavigate, onSelectPool }: Props) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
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

  const isDesktop = useIsDesktop()
  const [chartHeight, setChartHeight] = useState<number>(() => {
    const desktopNow = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
    const saved = readSavedChartHeight(desktopNow)
    if (saved !== null) return saved
    return desktopNow ? DEFAULT_DESKTOP_CHART_H : DEFAULT_MOBILE_CHART_H
  })
  useEffect(() => {
    const saved = readSavedChartHeight(isDesktop)
    setChartHeight(saved ?? (isDesktop ? DEFAULT_DESKTOP_CHART_H : DEFAULT_MOBILE_CHART_H))
  }, [isDesktop])
  const [resizingChart, setResizingChart] = useState(false)
  const [tf, setTf] = useState('5m')
  const [view, setView] = useState<'chart' | 'info' | 'depth' | 'health'>('chart')
  useEffect(() => {
    if (isDesktop && view === 'health') setView('chart')
  }, [isDesktop, view])
  const [mobileTradeSheet, setMobileTradeSheet] = useState<'buy' | 'sell' | null>(null)
  const desktopTradeAsideRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const onOpenTrade = () => {
      setTradeCommand(null)
      if (!isDesktop) {
        setMobileTradeSheet('buy')
        return
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
      window.requestAnimationFrame(() => {
        const input = desktopTradeAsideRef.current?.querySelector<HTMLInputElement>('input')
        input?.focus()
        input?.select()
      })
    }
    window.addEventListener('trenchfun:open-trade', onOpenTrade)
    return () => window.removeEventListener('trenchfun:open-trade', onOpenTrade)
  }, [isDesktop])
  const [metric, setMetric] = useState<ChartMetric>('price')
  const [showPnlOverlay, setShowPnlOverlay] = useState(true)
  const [showTradeMarkers, setShowTradeMarkers] = useState(true)
  const [showBotMarkers, setShowBotMarkers] = useState(false)
  const [botFills, setBotFills] = useState<AgentTradeFill[]>([])
  const [candles, setCandles] = useState<OhlcvCandle[]>([])
  const [chartVersion, setChartVersion] = useState(0)
  const [chartLoading, setChartLoading] = useState(false)
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false)
  const [hasMoreHistory, setHasMoreHistory] = useState(true)
  const [livePrice, setLivePrice] = useState<number | null>(null)
  const [priceFlash, setPriceFlash] = useState<'up' | 'down' | null>(null)
  const prevTickRef = useRef<{ pool: string; price: number } | null>(null)
  const [liveFlow, setLiveFlow] = useState<{ buysH1: number; sellsH1: number } | null>(null)
  const [latestTrade, setLatestTrade] = useState<PoolTrade | null>(null)
  const [orderPreview, setOrderPreview] = useState<{ sol: number; impact: number; userEdited: boolean }>({
    sol: 1,
    impact: 0,
    userEdited: false,
  })
  const [tradeCommand, setTradeCommand] = useState<TradePanelCommand | null>(null)
  const [lastTradeEvent, setLastTradeEvent] = useState<CoachTradeEvent | null>(null)
  const [copiedCa, setCopiedCa] = useState(false)
  const [top10Pct, setTop10Pct] = useState<number | null>(null)
  const [honeypotEvent, setHoneypotEvent] = useState<HoneypotEvent | null>(null)
  const [pnlCardTrade, setPnlCardTrade] = useState<ClosedTrade | null>(null)
  const [pendingSignupPrompt, setPendingSignupPrompt] = useState(false)
  const [showSignupPrompt, setShowSignupPrompt] = useState(false)
  const [toast, setToast] = useState<null | { kind: 'fill' | 'trap'; text: string }>(null)
  const [duelNowMs, setDuelNowMs] = useState(() => Date.now())
  const [claimingDuel, setClaimingDuel] = useState(false)
  const activeDuel = portfolio?.activeDuel ?? null

  useEffect(() => {
    if (!activeDuel) return
    setDuelNowMs(Date.now())
    let syncedAtEnd = Date.now() >= activeDuel.endsAt
    const tickId = window.setInterval(() => {
      if (document.hidden) return
      const now = Date.now()
      setDuelNowMs(now)
      if (!syncedAtEnd && now >= activeDuel.endsAt) {
        syncedAtEnd = true
        void refresh()
      }
    }, 1000)
    const pollId = window.setInterval(() => {
      if (!document.hidden) void refresh()
    }, 8000)
    return () => {
      window.clearInterval(tickId)
      window.clearInterval(pollId)
    }
  }, [activeDuel?.id, activeDuel?.endsAt, refresh])
  const oldestTsRef = useRef<number>(0)
  const loadingMoreRef = useRef(false)
  const restReadyRef = useRef(false)

  // Reveal the post-first-trade signup prompt once any higher-priority modal (PnL / Honeypot) closes
  useEffect(() => {
    if (user) {
      setPendingSignupPrompt(false)
      setShowSignupPrompt(false)
      return
    }
    if (!pendingSignupPrompt || pnlCardTrade || honeypotEvent) return
    const timer = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(FIRST_TRADE_PROMPT_KEY, '1')
      } catch {}
      setPendingSignupPrompt(false)
      setShowSignupPrompt(true)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [user, pendingSignupPrompt, pnlCardTrade, honeypotEvent])

  // Close mobile sheet cleanly when resizing up to desktop
  useEffect(() => {
    if (isDesktop) {
      setMobileTradeSheet(null)
    }
  }, [isDesktop])

  // Escape dismisses mobile trade sheet cleanly & lock background scroll while open
  useEffect(() => {
    if (!mobileTradeSheet) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileTradeSheet(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [mobileTradeSheet])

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
    setPriceFlash(null)
    prevTickRef.current = null
    setLiveFlow(null)
    setLatestTrade(null)
    setCopiedCa(false)
    setMobileTradeSheet(null)
    setTop10Pct(null)
  }, [pool?.poolAddress])

  // Live price tick flash + live browser tab title while viewing a pool
  const activeTickPrice = livePrice ?? pool?.price ?? 0
  const activeTickPoolAddr = pool?.poolAddress ?? ''
  const activeTickSymbol = pool?.symbol ?? ''

  useEffect(() => {
    if (!activeTickPoolAddr || !activeTickPrice || activeTickPrice <= 0) return
    const prev = prevTickRef.current
    prevTickRef.current = { pool: activeTickPoolAddr, price: activeTickPrice }
    if (!prev || prev.pool !== activeTickPoolAddr || prev.price === activeTickPrice) return
    setPriceFlash(activeTickPrice > prev.price ? 'up' : 'down')
    const id = window.setTimeout(() => setPriceFlash(null), 460)
    return () => window.clearTimeout(id)
  }, [activeTickPoolAddr, activeTickPrice])

  const lastTitleAtRef = useRef(0)

  useEffect(() => {
    if (!activeTickSymbol || !activeTickPrice || activeTickPrice <= 0) return
    const now = Date.now()
    if (now - lastTitleAtRef.current < 2000 && document.title.includes(activeTickSymbol)) return
    lastTitleAtRef.current = now
    document.title = `${fmtPrice(activeTickPrice)} · ${activeTickSymbol} | TrenchFun`
  }, [activeTickSymbol, activeTickPrice])

  useEffect(() => {
    return () => {
      document.title = 'TrenchFun | Solana Paper Trading Arena'
    }
  }, [])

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

    // Coalesce high-frequency WebSocket ticks (~3Hz max) so active Solana pools never thrash CPU/GPU
    let pendingOhlcv: OhlcvCandle | null = null
    let pendingTrade: PoolTrade | null = null
    let pendingTradeUsd = 0
    let pendingFlow: { buysH1: number; sellsH1: number } | null = null
    let tickFlushTimer: number | null = null

    const flushTicks = () => {
      tickFlushTimer = null
      if (!active) return

      const nextOhlcv = pendingOhlcv
      const nextTrade = pendingTrade
      const addedUsd = pendingTradeUsd
      const nextFlow = pendingFlow
      pendingOhlcv = null
      pendingTrade = null
      pendingTradeUsd = 0
      pendingFlow = null

      if (nextFlow) {
        setLiveFlow(nextFlow)
      }
      if (nextTrade) {
        setLatestTrade(nextTrade)
      }

      const nextPrice =
        nextTrade && Number.isFinite(nextTrade.price) && nextTrade.price > 0
          ? nextTrade.price
          : nextOhlcv && Number.isFinite(nextOhlcv.c) && nextOhlcv.c > 0
            ? nextOhlcv.c
            : null

      if (nextPrice !== null) {
        setLivePrice(nextPrice)
      }

      if (restReadyRef.current && (nextOhlcv || nextTrade)) {
        setCandles((prev) => {
          let cur = prev
          if (nextOhlcv) {
            if (cur.length === 0) {
              cur = [nextOhlcv]
            } else {
              const last = cur[cur.length - 1]
              if (!(last.c > 0 && (nextOhlcv.c > last.c * 5 || nextOhlcv.c < last.c * 0.2))) {
                if (nextOhlcv.t === last.t) {
                  cur = [...cur.slice(0, -1), nextOhlcv]
                } else if (nextOhlcv.t > last.t) {
                  cur = [...cur, nextOhlcv]
                }
              }
            }
          }
          if (nextTrade && cur.length > 0 && Number.isFinite(nextTrade.price) && nextTrade.price > 0) {
            const px = nextTrade.price
            const last = cur[cur.length - 1]
            if (!(last.c > 0 && (px > last.c * 2.5 || px < last.c * 0.4))) {
              const updated = {
                ...last,
                c: px,
                h: Math.max(last.h, px),
                l: Math.min(last.l, px),
                v: last.v + addedUsd,
              }
              cur = [...cur.slice(0, -1), updated]
            }
          }
          return cur
        })
      }
    }

    const scheduleFlush = () => {
      if (tickFlushTimer === null) {
        tickFlushTimer = window.setTimeout(flushTicks, 350)
      }
    }

    const unsubscribe = wsClient.subscribe((event) => {
      if (!active || document.hidden) return
      if (event.type === 'ohlcv' && event.poolAddress.toLowerCase() === target && event.interval === tf) {
        if (!Number.isFinite(event.candle.c) || event.candle.c <= 0) return
        pendingOhlcv = event.candle
        scheduleFlush()
      } else if (event.type === 'trade' && event.poolAddress.toLowerCase() === target) {
        pendingTrade = event.trade
        pendingTradeUsd += event.trade.usd || 0
        scheduleFlush()
      } else if (event.type === 'pool_stats' && event.poolAddress.toLowerCase() === target) {
        pendingFlow = { buysH1: event.buysH1, sellsH1: event.sellsH1 }
        scheduleFlush()
      }
    })

    return () => {
      active = false
      restReadyRef.current = false
      if (tickFlushTimer !== null) window.clearTimeout(tickFlushTimer)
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

  // Poll live bot fills calmly (every 15s when visible) so users can see bot entries/exits on the chart
  useEffect(() => {
    let active = true
    const loadBots = () => {
      trenchApi
        .getAgents()
        .then((res) => {
          if (active && Array.isArray(res?.fills)) {
            setBotFills(res.fills)
          }
        })
        .catch(() => {})
    }
    loadBots()
    const id = window.setInterval(() => {
      if (!document.hidden) loadBots()
    }, 15_000)
    return () => {
      active = false
      window.clearInterval(id)
    }
  }, [pool?.poolAddress])

  // Derive persistent Buy & Sell chart markers from user fills + live autonomous bot fills
  const poolAddrLower = pool?.poolAddress?.toLowerCase() ?? ''
  const poolBotFills = useMemo(() => {
    if (!poolAddrLower) return []
    return botFills.filter((f) => f.poolAddress?.toLowerCase() === poolAddrLower)
  }, [botFills, poolAddrLower])

  const persistedMarkers: ProChartMarker[] = useMemo(() => {
    if (!poolAddrLower) return []
    const botGlyph: Record<LiveAgentId, string> = { quant: 'Q', degen: 'M', whale: 'W' }
    const botColor: Record<LiveAgentId, string> = {
      quant: '#0ea5e9',
      degen: '#f59e0b',
      whale: '#a855f7',
    }
    const userList: ProChartMarker[] = showTradeMarkers
      ? (portfolio?.fills ?? [])
          .filter((f) => f.poolAddress?.toLowerCase() === poolAddrLower)
          .map((f) => ({
            id: f.id,
            time: f.timestamp,
            side: f.side,
            label: `${f.side === 'buy' ? 'B' : 'S'} ${f.sol} SOL`,
          }))
      : []
    if (!showBotMarkers || poolBotFills.length === 0) return userList
    const botList: ProChartMarker[] = poolBotFills.map((f) => ({
      id: f.id,
      time: f.timestamp,
      side: f.side,
      color: botColor[f.agent],
      label:
        f.side === 'buy'
          ? `${botGlyph[f.agent]} Buy ${f.sol}`
          : `${botGlyph[f.agent]} Exit${f.pnlPct != null ? ` ${f.pnlPct >= 0 ? '+' : ''}${f.pnlPct.toFixed(0)}%` : ''}`,
    }))
    return [...userList, ...botList]
  }, [portfolio?.fills, poolAddrLower, showTradeMarkers, showBotMarkers, poolBotFills])

  if ((loading || resolving) && !pool) {
    return (
      <div
        className={`${dark ? 'terminal-dark ' : ''}flex min-h-[calc(100dvh-64px)] items-center justify-center bg-[var(--t-gutter)] px-4`}
      >
        <div className="inline-flex items-center gap-2.5 rounded-full border border-[var(--t-border)] bg-paper px-4 py-2 font-mono text-xs text-mute">
          <span className="h-2 w-2 animate-pulse rounded-full bg-signal" />
          {resolving ? 'Looking up live Solana pool…' : 'Connecting to live Solana pools…'}
        </div>
      </div>
    )
  }

  if (!pool) {
    return (
      <div
        className={`${dark ? 'terminal-dark ' : ''}min-h-[calc(100dvh-64px)] bg-[var(--t-gutter)] px-4 py-20 text-center text-ink`}
      >
        <p className="text-base font-semibold text-down">
          {notFoundQuery ? 'Solana pool not found' : 'Live CoinGecko data unavailable'}
        </p>
        <p className="mt-1 text-xs text-mute">
          {notFoundQuery
            ? `No active Solana DEX pool found for "${notFoundQuery}". Check the contract address and try again.`
            : error || 'Live market data is temporarily unavailable. Please try again in a moment.'}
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
        const drained = activePool.reserveUsd < 500
        const markPrice = drained ? 0 : activePool.price
        const valueSol = drained
          ? 0
          : solPriceUsd > 0
            ? (rawPosition.tokens * markPrice) / solPriceUsd
            : rawPosition.valueSol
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

  const handleCoachAction = (action: CoachAction) => {
    if (action.kind === 'set_size') {
      setTradeCommand({ seq: Date.now(), kind: 'set_size', side: 'buy', value: action.sol })
      if (!isDesktop) setMobileTradeSheet('buy')
    } else if (action.kind === 'quick_sell') {
      setTradeCommand({ seq: Date.now(), kind: 'quick_sell', value: action.pct })
      if (!isDesktop) setMobileTradeSheet('sell')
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

  const leftTabs: ReadonlyArray<{ id: 'chart' | 'info' | 'depth' | 'health'; label: string }> = isDesktop
    ? [
        { id: 'chart', label: 'Chart' },
        { id: 'info', label: 'Info' },
        { id: 'depth', label: 'Depth' },
      ]
    : [
        { id: 'chart', label: 'Chart' },
        { id: 'info', label: 'Info' },
        { id: 'depth', label: 'Depth' },
        { id: 'health', label: 'Health' },
      ]
  const poolFlagged = activePool.risk === 'trap' || activePool.reserveUsd < 500

  const minChartH = isDesktop ? 260 : 240
  const maxChartH = isDesktop ? 780 : 560
  const activeChartHeight = Math.min(maxChartH, Math.max(minChartH, chartHeight))

  const startChartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    const startY = e.clientY
    const startH = activeChartHeight
    let latestH = startH
    setResizingChart(true)

    const prevCursor = document.body.style.cursor
    const prevSelect = document.body.style.userSelect
    document.body.style.cursor = 'row-resize'
    document.body.style.userSelect = 'none'

    const onMove = (ev: PointerEvent) => {
      latestH = Math.min(maxChartH, Math.max(minChartH, Math.round(startH + (ev.clientY - startY))))
      setChartHeight(latestH)
    }

    const onUp = () => {
      setResizingChart(false)
      document.body.style.cursor = prevCursor
      document.body.style.userSelect = prevSelect
      writeSavedChartHeight(latestH, isDesktop)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const resetChartHeight = () => {
    const def = isDesktop ? DEFAULT_DESKTOP_CHART_H : DEFAULT_MOBILE_CHART_H
    setChartHeight(def)
    writeSavedChartHeight(def, isDesktop)
  }

  const handleResizeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const delta = e.key === 'ArrowDown' ? 24 : -24
      const next = Math.min(maxChartH, Math.max(minChartH, activeChartHeight + delta))
      setChartHeight(next)
      writeSavedChartHeight(next, isDesktop)
    }
  }

  const handleTradeFill = (
    text: string,
    f: { side: 'buy' | 'sell'; sol: number; market: boolean; impactPct: number; pnlSol?: number; pnlPct?: number },
  ) => {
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
    setMobileTradeSheet(null)
    if (f.market && view !== 'chart') {
      setView('chart')
    }
    if (!user) {
      let dismissed = false
      try {
        dismissed = window.sessionStorage.getItem(FIRST_TRADE_PROMPT_KEY) === '1'
      } catch {}
      if (!dismissed) {
        setPendingSignupPrompt(true)
      }
    }
  }

  const handleClaimTerminalDuel = async () => {
    if (claimingDuel) return
    setClaimingDuel(true)
    try {
      const res = await trenchApi.claimDuel()
      setToast({
        kind: 'fill',
        text:
          res.rewardSol > 0
            ? `Duel won! +${res.rewardSol} SOL credited to your wallet.`
            : `Duel victory recorded against ${res.rivalName}!`,
      })
      await refresh()
    } catch (err) {
      setToast({ kind: 'trap', text: err instanceof Error ? err.message : 'Could not claim duel reward.' })
    } finally {
      setClaimingDuel(false)
    }
  }

  return (
    <div
      style={{ fontFamily: 'var(--font-wallet)' }}
      className={`${dark ? 'terminal-dark ' : ''}min-h-full bg-[var(--t-gutter)] text-ink transition-colors duration-200`}
    >
      <main className="mx-auto max-w-[1640px] space-y-[5px] p-[5px] pb-24 lg:pb-14">
        {/* Live Compact Bot Duel HUD (only shown while a 5m duel is active) */}
        {activeDuel && (() => {
          const remMs = Math.max(0, activeDuel.endsAt - duelNowMs)
          const ended = remMs <= 0
          const totalSec = Math.ceil(remMs / 1000)
          const countdown = `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, '0')}`
          const ahead = activeDuel.userDelta > activeDuel.rivalDelta
          const qualified = activeDuel.qualifyingTrades >= 1
          const canClaim = ended && ahead && qualified && !activeDuel.claimed
          return (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[var(--t-border-soft)] bg-paper px-3.5 py-2 text-[12px]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                  <Swords className="h-3.5 w-3.5 text-up" />
                  <span>Duel vs {activeDuel.rivalName}</span>
                </span>
                <span className="font-mono text-[11.5px] font-semibold tabular">
                  <span className={activeDuel.userDelta >= 0 ? 'text-up' : 'text-down'}>
                    {activeDuel.userDelta >= 0 ? '+' : ''}
                    {activeDuel.userDelta.toFixed(2)}
                  </span>
                  <span className="mx-1 text-[var(--t-muted)]">vs</span>
                  <span className={activeDuel.rivalDelta >= 0 ? 'text-up' : 'text-down'}>
                    {activeDuel.rivalDelta >= 0 ? '+' : ''}
                    {activeDuel.rivalDelta.toFixed(2)} SOL
                  </span>
                </span>
                <span className={`text-[11px] font-medium ${qualified ? 'text-up' : 'text-[var(--t-muted)]'}`}>
                  {qualified ? 'Qualified' : `Need 1 trade >= ${activeDuel.minTradeSol} SOL`}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                {!ended && (
                  <span className="rounded-full bg-[var(--t-well)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink tabular">
                    {countdown}
                  </span>
                )}
                {canClaim ? (
                  <button
                    type="button"
                    disabled={claimingDuel}
                    onClick={() => void handleClaimTerminalDuel()}
                    className="inline-flex items-center gap-1 rounded-full bg-[#2fe3a0] px-3 py-1 text-[11.5px] font-bold text-[#0a0a0a] transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    <Trophy className="h-3 w-3" />
                    <span>{activeDuel.rewardSol > 0 ? `Claim +${activeDuel.rewardSol} SOL` : 'Record Win'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate?.('agents')}
                    className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--t-muted)] transition-colors hover:text-ink"
                  >
                    <span>{ended ? 'View result' : 'Arena'}</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )
        })()}

        {/* Top Pair Header Panel (MEXC mobile split + desktop left-aligned flow) */}
        <div className="rounded-[6px] border border-[var(--t-border-soft)] bg-paper">
          <div className="flex flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:px-5 lg:py-2.5">
            {/* Left-aligned MEXC flow: Pair Switcher | Divider | Price + % | Open Stats */}
            <div className="flex flex-col gap-3 lg:min-w-0 lg:flex-row lg:items-center lg:gap-6 xl:gap-7">
              <div className="flex items-center justify-between gap-2.5 lg:justify-start">
                <TokenSwitcher current={activePool} onPick={pick} />

                {/* Risk badge & Copy CA on mobile top-right */}
                <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
                  <RiskBadge pool={activePool} align="right" />
                  <button
                    type="button"
                    onClick={copyContract}
                    title={copiedCa ? 'Copied!' : `Copy CA: ${contractAddress}`}
                    aria-label="Copy token contract address"
                    className="grid h-7 w-7 place-items-center rounded-lg text-[var(--t-muted)] transition-colors hover:bg-[var(--t-hover)] hover:text-ink"
                  >
                    {copiedCa ? <Check className="h-3.5 w-3.5 text-up" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {/* Single crisp MEXC vertical hairline separating pair identity from market data */}
              <span aria-hidden="true" className="hidden h-8 w-px shrink-0 bg-[var(--t-border)] lg:block" />

              {/* Mobile MEXC 2-column split: bold Price/% on left, 2x2 stats on right */}
              <div className="flex items-start justify-between gap-4 lg:hidden">
                <div className="min-w-0">
                  <div
                    className={`-ml-1 inline-block rounded-md px-1 text-[26px] leading-none font-bold tracking-[-0.035em] transition-colors duration-300 tabular ${
                      priceFlash === 'up'
                        ? 'bg-up/15 text-up'
                        : priceFlash === 'down'
                          ? 'bg-down/15 text-down'
                          : up
                            ? 'text-up'
                            : 'text-down'
                    }`}
                  >
                    {fmtPrice(activePool.price)}
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span
                      className={`inline-flex rounded-md px-1.5 py-0.5 text-[11.5px] leading-none font-semibold tabular ${
                        up ? 'bg-up/12 text-up' : 'bg-down/12 text-down'
                      }`}
                    >
                      {fmtChange(activePool.change)}
                    </span>
                  </div>
                </div>

                <dl className="grid shrink-0 grid-cols-2 gap-x-4 gap-y-2 text-left">
                  {[
                    ['Liquidity', activePool.liq],
                    ['MCap', activePool.mcap],
                    ['24H Vol', activePool.vol],
                    ['Age', activePool.age],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-[10.5px] leading-tight font-normal text-[var(--t-muted)]">{k}</dt>
                      <dd className="mt-0.5 text-[12.5px] leading-tight font-semibold tracking-[-0.01em] text-ink tabular">
                        {v}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Desktop Hero price + crisp 24h change pill */}
              <div className="hidden lg:flex lg:shrink-0 lg:items-center lg:gap-2.5">
                <span
                  className={`-ml-1 rounded-md px-1 text-[23px] leading-none font-bold tracking-[-0.035em] transition-colors duration-300 tabular ${
                    priceFlash === 'up'
                      ? 'bg-up/15 text-up'
                      : priceFlash === 'down'
                        ? 'bg-down/15 text-down'
                        : 'text-ink'
                  }`}
                >
                  {fmtPrice(activePool.price)}
                </span>
                <span
                  className={`inline-flex rounded-md px-1.5 py-0.5 text-[12px] leading-none font-semibold tabular ${
                    up ? 'bg-up/12 text-up' : 'bg-down/12 text-down'
                  }`}
                >
                  {fmtChange(activePool.change)}
                </span>
              </div>

              {/* Desktop Key Stats */}
              <dl className="hidden items-center gap-6 lg:flex xl:gap-8">
                {[
                  { k: 'Liquidity', v: activePool.liq, cls: '' },
                  { k: 'MCap', v: activePool.mcap, cls: '' },
                  { k: '24H Vol', v: activePool.vol, cls: '' },
                  { k: 'Age', v: activePool.age, cls: 'hidden xl:block' },
                ].map((stat) => (
                  <div key={stat.k} className={stat.cls}>
                    <dt className="text-[11px] leading-tight font-normal text-[var(--t-muted)] whitespace-nowrap">
                      {stat.k}
                    </dt>
                    <dd className="mt-0.5 text-[13.5px] leading-tight font-semibold tracking-[-0.01em] text-ink whitespace-nowrap tabular">
                      {stat.v}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Quiet right-side actions: Risk badge, DEX link, Copy CA */}
            <div className="hidden shrink-0 items-center gap-2 lg:flex">
              <RiskBadge pool={activePool} align="right" />
              <a
                href={getDexTradeUrl(activePool)}
                target="_blank"
                rel="noopener noreferrer"
                title={`Trade ${activePool.symbol} live on ${activePool.dex}`}
                className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[12px] font-medium text-[var(--t-muted)] transition-colors hover:bg-[var(--t-hover)] hover:text-ink"
              >
                <span>{activePool.dex}</span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-70" />
              </a>
              <button
                type="button"
                onClick={copyContract}
                title={copiedCa ? 'Copied!' : `Copy CA: ${contractAddress}`}
                aria-label="Copy token contract address"
                className="grid h-7 w-7 place-items-center rounded-lg text-[var(--t-muted)] transition-colors hover:bg-[var(--t-hover)] hover:text-ink"
              >
                {copiedCa ? <Check className="h-3.5 w-3.5 text-up" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* 2-Column Axiom Workspace: Wide Chart + Tabbed Ledger on Left, Sticky Buy/Sell + Pool Health on Right */}
        <div className="grid grid-cols-1 gap-[5px] lg:grid-cols-[minmax(0,1fr)_336px] lg:items-start xl:grid-cols-[minmax(0,1fr)_350px]">
          {/* Left Column: Resizable Chart/Info/Depth stacked over Transactions/Holdings/History/Bots */}
          <div className="flex min-w-0 flex-col">
            <section
              className="flex min-w-0 flex-col overflow-hidden rounded-[6px] border border-[var(--t-border-soft)] bg-paper"
            >
            {/* Primary MEXC underline tab bar */}
            <LayoutGroup id="terminal-view-tabs">
            <div className="flex h-[42px] shrink-0 items-center justify-between gap-3 border-b border-line px-3.5">
              <div className="flex h-full items-stretch gap-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {leftTabs.map((tabItem) => {
                  const active = view === tabItem.id
                  return (
                    <button
                      key={tabItem.id}
                      type="button"
                      onClick={() => setView(tabItem.id)}
                      className={`relative flex shrink-0 items-center text-[13.5px] tracking-[-0.015em] whitespace-nowrap transition-colors duration-150 ${
                        active ? 'font-bold text-ink' : 'font-medium text-[var(--t-muted)] hover:text-ink'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {tabItem.label}
                        {tabItem.id === 'health' && poolFlagged && (
                          <span className="h-1.5 w-1.5 rounded-full bg-down" aria-label="High risk" />
                        )}
                      </span>
                      {active && (
                        <motion.span
                          layoutId="terminal-view-tab-line"
                          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                          className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-ink"
                        />
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={`hidden items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold sm:inline-flex ${
                    wsConnected ? 'bg-up/10 text-up' : 'bg-wash text-mute'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${wsConnected ? 'animate-blink bg-up' : 'bg-faint'}`}
                  />
                  {wsConnected ? 'Live' : 'Connecting'}
                </span>
              </div>
            </div>
            </LayoutGroup>

              {/* Chart Sub-Toolbar: Timeframes, Price/MCap, P&L Overlay */}
              {view === 'chart' && (
                <div className="flex min-h-[38px] shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/80 px-3.5 py-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-0.5">
                      {['1s', '1m', '5m', '15m', '1h', '4h', '1d'].map((t) => {
                        const activeTf = tf === t
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTf(t)}
                            className={`rounded-md px-2 py-0.5 text-[12px] transition-colors duration-150 tabular ${
                              activeTf
                                ? 'bg-[var(--t-well-alt)] font-semibold text-ink'
                                : 'font-normal text-[var(--t-muted)] hover:bg-[var(--t-hover)] hover:text-ink'
                            }`}
                          >
                            {t}
                          </button>
                        )
                      })}
                    </div>

                    <span aria-hidden="true" className="hidden h-3.5 w-px bg-[var(--t-border)] sm:block" />

                    <div className="flex rounded-lg border border-[var(--t-border)] bg-[var(--t-well)] p-0.5">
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
                          className={`rounded-[6px] px-2 py-0.5 text-[11.5px] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-35 ${
                            effectiveMetric === m.id
                              ? 'bg-paper font-semibold text-ink shadow-xs'
                              : 'font-normal text-[var(--t-muted)] hover:text-ink'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowBotMarkers((v) => !v)}
                      aria-pressed={showBotMarkers}
                      title={showBotMarkers ? 'Hide bot trade markers on chart' : 'Show bot trade markers on chart'}
                      className={`inline-flex h-6 items-center gap-1 rounded-lg border px-2 text-[11.5px] font-medium transition-colors duration-150 ${
                        showBotMarkers
                          ? 'border-[var(--t-border-strong)] bg-paper text-ink hover:border-ink/40'
                          : 'border-transparent bg-[var(--t-well-alt)] text-[var(--t-muted)] hover:text-ink'
                      }`}
                    >
                      <Bot className="h-3 w-3" />
                      <span>Bots</span>
                      {poolBotFills.length > 0 && (
                        <span className="rounded bg-[var(--t-well-alt)] px-1 text-[10px] font-semibold text-up tabular">
                          {poolBotFills.length}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowTradeMarkers((v) => !v)}
                      aria-pressed={showTradeMarkers}
                      aria-label={showTradeMarkers ? 'Hide buy and sell markers on chart' : 'Show buy and sell markers on chart'}
                      title={showTradeMarkers ? 'Hide buy/sell markers' : 'Show buy/sell markers'}
                      className={`inline-flex h-6 items-center gap-1 rounded-lg border px-2 text-[11.5px] font-medium transition-colors duration-150 ${
                        showTradeMarkers
                          ? 'border-[var(--t-border-strong)] bg-paper text-ink hover:border-ink/40'
                          : 'border-transparent bg-[var(--t-well-alt)] text-[var(--t-muted)] hover:text-ink'
                      }`}
                    >
                      {showTradeMarkers ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      <span>Trades</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowPnlOverlay((v) => !v)}
                      aria-pressed={showPnlOverlay}
                      aria-label={showPnlOverlay ? 'Hide P&L overlay on chart' : 'Show P&L overlay on chart'}
                      title={showPnlOverlay ? 'Hide P&L on chart' : 'Show P&L on chart'}
                      className={`inline-flex h-6 items-center gap-1.5 rounded-lg border px-2 text-[11.5px] font-medium transition-colors duration-150 ${
                        showPnlOverlay
                          ? 'border-[var(--t-border-strong)] bg-paper text-ink hover:border-ink/40'
                          : 'border-transparent bg-[var(--t-well-alt)] text-[var(--t-muted)] hover:text-ink'
                      }`}
                    >
                      {showPnlOverlay ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      <span>P&amp;L</span>
                      {livePosition && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            livePosition.pnlSol >= 0 ? 'bg-up' : 'bg-down'
                          }`}
                        />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Active Left View Body */}
              <div key={view} className="animate-wallet-fade flex flex-1 flex-col">
              {view === 'chart' ? (
                <>
                  <div className="relative flex-1">
                    <ProChart
                      candles={candles}
                      tf={tf}
                      metric={effectiveMetric}
                      supplyMultiplier={supplyMultiplier}
                      height={activeChartHeight}
                      dark={dark}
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
                      <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-paper/90">
                        <TrenchLoader size="md" label="Loading chart history" />
                      </div>
                    )}
                  </div>
                  <FlowBar buysH1={buysH1} sellsH1={sellsH1} />
                </>
              ) : view === 'info' ? (
                <TokenInfoPanel
                  pool={activePool}
                  solPriceUsd={solPriceUsd}
                  buysH1={buysH1}
                  sellsH1={sellsH1}
                />
              ) : view === 'health' ? (
                <PoolHealth pool={activePool} onTop10Change={setTop10Pct} embedded />
              ) : (
                <div className="flex-1 p-3">
                  <DepthChart pool={activePool} solPriceUsd={solPriceUsd} height={activeChartHeight + 66} dark={dark} />
                </div>
              )}
              </div>

              {/* Official CoinGecko API attribution bar (adapts cleanly to terminal light & dark modes) */}
              <div className="flex items-center justify-center border-t border-line px-4 py-2 sm:justify-start">
                <CoinGeckoAttribution variant="logo" prefix="On-chain data provided by" dark={dark} />
              </div>
            </section>

            {/* Axiom-style bottom drag-resize handle between Chart and Transactions */}
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize chart height"
              aria-valuenow={activeChartHeight}
              aria-valuemin={minChartH}
              aria-valuemax={maxChartH}
              tabIndex={0}
              title="Drag to resize chart · Double-click to reset"
              onPointerDown={startChartResize}
              onDoubleClick={resetChartHeight}
              onKeyDown={handleResizeKeyDown}
              className="group relative flex h-2.5 w-full cursor-row-resize touch-none items-center justify-center select-none focus:outline-none"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-1 top-1/2 h-[2px] -translate-y-1/2 rounded-full transition-colors ${
                  resizingChart
                    ? 'bg-ink/35'
                    : 'bg-transparent group-hover:bg-[var(--t-border-strong)] group-focus-visible:bg-ink/35'
                }`}
              />
              <span
                aria-hidden="true"
                className={`relative z-10 flex items-center gap-[3px] rounded-full px-2.5 py-0.5 transition-colors ${
                  resizingChart ? 'bg-[var(--t-well-alt)]' : 'group-hover:bg-[var(--t-well-alt)]'
                }`}
              >
                {[0, 1, 2].map((dot) => (
                  <span
                    key={dot}
                    className={`h-[3px] w-[3px] rounded-full transition-colors ${
                      resizingChart ? 'bg-ink/75' : 'bg-[var(--t-subtle)] group-hover:bg-[var(--t-muted)]'
                    }`}
                  />
                ))}
              </span>
            </div>

            {/* Tabbed Bottom Ledger: Transactions | Holdings | Txn History | Bots */}
            <ActivityTabs
              pool={activePool}
              onPick={pick}
              onOpenAgents={() => onNavigate?.('agents')}
              onSharePnl={(trade) => setPnlCardTrade(trade)}
              onPositionClosed={(kind, text) => setToast({ kind, text })}
            />
          </div>

          {/* Right Column: Axiom Quick-Buy/Sell Card (desktop) + Pool Health */}
          <div className="flex min-w-0 flex-col gap-[5px] lg:sticky lg:top-[64px]">
            {isDesktop && (
              <aside
                ref={desktopTradeAsideRef}
                className="min-w-0 overflow-hidden rounded-[6px] border border-[var(--t-border-soft)] bg-paper"
              >
                <TradePanel
                  key={activePool.poolAddress}
                  pool={activePool}
                  livePosition={livePosition}
                  externalCommand={tradeCommand}
                  onCommandConsumed={(seq) => setTradeCommand((cur) => (cur?.seq === seq ? null : cur))}
                  embedded
                  onOrderChange={setOrderPreview}
                  onFill={handleTradeFill}
                  onTrap={(text) => setToast({ kind: 'trap', text })}
                  onHoneypot={(ev) => setHoneypotEvent(ev)}
                  onCloseTrade={(trade) => setPnlCardTrade(trade)}
                />
              </aside>
            )}

            {isDesktop && (
              <div className="min-w-0">
                <PoolHealth pool={activePool} onTop10Change={setTop10Pct} />
              </div>
            )}
          </div>
        </div>
      </main>

      {/* MEXC-style Mobile Floating Bottom Buy / Sell Action Bar (portaled to body so iOS Safari fixed positioning never detaches inside animated route containers) */}
      {!isDesktop &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            style={{ fontFamily: 'var(--font-wallet)', transform: 'translate3d(0, 0, 0)' }}
            className={`${dark ? 'terminal-dark ' : ''}fixed inset-x-0 bottom-0 z-30 border-t border-[var(--t-border)] bg-paper/98 px-3.5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] text-ink lg:hidden`}
          >
            <div className="mx-auto grid max-w-md grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setTradeCommand(null)
                  setMobileTradeSheet('buy')
                }}
                className="flex h-11 items-center justify-center rounded-full bg-[#2fe3a0] text-[15.5px] font-bold tracking-[-0.015em] text-[#0a0a0a] shadow-xs transition-transform active:scale-[0.98]"
              >
                Buy
              </button>
              <button
                type="button"
                onClick={() => {
                  setTradeCommand(null)
                  setMobileTradeSheet('sell')
                }}
                className="flex h-11 items-center justify-center gap-1.5 rounded-full bg-[#f24957] text-[15.5px] font-bold tracking-[-0.015em] text-white shadow-xs transition-transform active:scale-[0.98]"
              >
                <span>Sell</span>
                {livePosition && (
                  <span className="h-1.5 w-1.5 rounded-full bg-white/90" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>,
          document.body,
        )}

      {/* MEXC-style Mobile Slide-Up Trade Bottom Sheet Dialog (portaled to body for reliable iOS Safari fixed viewport anchoring) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {!isDesktop && mobileTradeSheet && (
              <motion.div
                key="mobile-trade-sheet"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, pointerEvents: 'none' }}
                transition={{ duration: 0.2 }}
                style={{ fontFamily: 'var(--font-wallet)' }}
                className={`${dark ? 'terminal-dark ' : ''}fixed inset-0 z-50 flex flex-col justify-end overflow-hidden text-ink lg:hidden`}
                role="dialog"
                aria-modal="true"
                aria-label={`Trade ${activePool.symbol}`}
              >
                <div
                  aria-hidden="true"
                  onClick={() => setMobileTradeSheet(null)}
                  className="absolute inset-0 bg-black/60"
                />
                <motion.div
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-10 max-h-[88dvh] overflow-y-auto rounded-t-[20px] border-t border-[var(--t-border)] bg-paper pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-12px_36px_rgba(0,0,0,0.28)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {/* Centered drag handle + quiet close button */}
                  <div className="relative flex items-center justify-center pt-2.5 pb-1">
                    <span aria-hidden="true" className="h-1 w-10 rounded-full bg-[var(--t-subtle)]" />
                    <button
                      type="button"
                      onClick={() => setMobileTradeSheet(null)}
                      aria-label="Close trade dialog"
                      className="absolute top-2 right-3 grid h-7 w-7 place-items-center rounded-full text-[var(--t-muted)] transition-colors hover:bg-[var(--t-hover)] hover:text-ink"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <TradePanel
                    key={`${activePool.poolAddress}:${mobileTradeSheet}`}
                    pool={activePool}
                    livePosition={livePosition}
                    externalCommand={tradeCommand}
                    onCommandConsumed={(seq) => setTradeCommand((cur) => (cur?.seq === seq ? null : cur))}
                    sheetMode
                    initialSide={mobileTradeSheet}
                    onOrderChange={setOrderPreview}
                    onFill={handleTradeFill}
                    onTrap={(text) => setToast({ kind: 'trap', text })}
                    onHoneypot={(ev) => {
                      setMobileTradeSheet(null)
                      setHoneypotEvent(ev)
                    }}
                    onCloseTrade={(trade) => {
                      setMobileTradeSheet(null)
                      setPnlCardTrade(trade)
                    }}
                  />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}

      {/* Peeping Animated AI Coach docked to right screen edge + clickable chat */}
      <CoachConsole
        pool={activePool}
        solPriceUsd={solPriceUsd}
        orderSol={orderPreview.sol}
        orderImpact={orderPreview.impact}
        orderUserEdited={orderPreview.userEdited}
        top10Pct={top10Pct}
        position={livePosition}
        latestTrade={latestTrade}
        lastTradeEvent={lastTradeEvent}
        suppressed={Boolean(mobileTradeSheet)}
        onAction={handleCoachAction}
      />

      {/* Dramatic Honeypot Triggered Educational Modal */}
      <HoneypotModal event={honeypotEvent} onClose={() => setHoneypotEvent(null)} />

      {/* Shareable PnL Card Modal */}
      <PnlCardModal
        trade={pnlCardTrade}
        tokenLogoUrl={
          pnlCardTrade
            ? pnlCardTrade.imageUrl ??
              allPools.find((p) => p.poolAddress === pnlCardTrade.poolAddress)?.imageUrl ??
              allPools.find((p) => p.symbol === pnlCardTrade.symbol)?.imageUrl ??
              null
            : null
        }
        onClose={() => setPnlCardTrade(null)}
      />

      {/* One-time post-first-trade Create Account prompt for guests */}
      <FirstTradePromptModal
        open={showSignupPrompt}
        dark={dark}
        onCreateAccount={() => {
          setShowSignupPrompt(false)
          navigate('/signup', { state: { from: location.pathname } })
        }}
        onLogin={() => {
          setShowSignupPrompt(false)
          navigate('/login', { state: { from: location.pathname } })
        }}
        onDismiss={() => setShowSignupPrompt(false)}
      />

      {/* Toast (elevated above mobile floating Buy/Sell dock, docked bottom-left on desktop) */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`fixed right-3 bottom-20 left-3 z-40 flex max-w-sm items-start gap-3 rounded-xl p-4 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.34)] sm:right-auto lg:bottom-4 lg:left-4 ${
              toast.kind === 'trap'
                ? 'bg-down text-white'
                : dark
                  ? 'border border-[var(--t-border-strong)] bg-[#141821] text-ink'
                  : 'bg-ink text-paper'
            }`}
          >
            {toast.kind === 'trap' ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-signal" />
            )}
            <div className="text-xs leading-snug">
              <div className="font-semibold">{toast.kind === 'trap' ? 'Swap reverted / Honeypot' : 'Swap confirmed'}</div>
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
