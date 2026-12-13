import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import {
  trenchApi,
  type ArenasResponse,
  type LivePool,
  type PortfolioResponse,
  type TradeResult,
} from '../api/trenchApi'
import { wsClient } from '../api/wsClient'
import { useAuth } from './AuthContext'
import { preloadTokenImages } from '../components/TokenAvatar'

type MarketContextValue = {
  arenas: ArenasResponse | null
  allPools: LivePool[]
  solPriceUsd: number
  wsConnected: boolean
  loading: boolean
  error: string | null
  portfolio: PortfolioResponse | null
  findPool: (query?: string) => LivePool | undefined
  registerPool: (pool: LivePool) => void
  resolvePool: (query: string) => Promise<LivePool | null>
  executeTrade: (params: {
    pool: LivePool
    side: 'buy' | 'sell'
    amountSol: number
    slippagePct: number
  }) => Promise<TradeResult>
  claimLevelReward: (level: number) => Promise<{ level: number; title: string; rewardSol: number }>
  refresh: () => Promise<void>
}

const ARENAS_CACHE_KEY = 'trenchfun:arenas_cache_v1'
const ARENAS_CACHE_MAX_AGE_MS = 30 * 60 * 1000 // 30m instant-hydration window
const ACCOUNT_SNAP_PREFIX = 'trenchfun:acct_snap_v1:'

/** Read-only display cache for signed-in accounts so reloads don't flash a blank or placeholder balance. */
function readAccountSnapshot(userId?: string | null): PortfolioResponse | null {
  if (!userId || typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(`${ACCOUNT_SNAP_PREFIX}${userId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PortfolioResponse
    if (typeof parsed?.balanceSol === 'number' && Array.isArray(parsed?.positions)) {
      return parsed
    }
  } catch {
    // Ignore storage errors
  }
  return null
}

function saveAccountSnapshot(userId: string | null, p: PortfolioResponse) {
  if (!userId || typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(`${ACCOUNT_SNAP_PREFIX}${userId}`, JSON.stringify(p))
  } catch {
    // Ignore storage quota errors
  }
}

function clearAccountSnapshot(userId?: string | null) {
  if (!userId || typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(`${ACCOUNT_SNAP_PREFIX}${userId}`)
  } catch {
    // Ignore storage errors
  }
}

function readLocalArenas(): ArenasResponse | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(ARENAS_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ArenasResponse & { _cachedAt?: number }
    if (
      Array.isArray(parsed?.fresh) &&
      Array.isArray(parsed?.longtail) &&
      Array.isArray(parsed?.rwa) &&
      (!parsed._cachedAt || Date.now() - parsed._cachedAt <= ARENAS_CACHE_MAX_AGE_MS)
    ) {
      return parsed
    }
  } catch {
    // Ignore corrupt cache
  }
  return null
}

function saveLocalArenas(a: ArenasResponse) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(ARENAS_CACHE_KEY, JSON.stringify({ ...a, _cachedAt: Date.now() }))
  } catch {
    // Ignore storage quota errors
  }
}

const MarketContext = createContext<MarketContextValue | null>(null)

export function MarketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const activeUserId = user?.id ?? null
  const activeUserIdRef = useRef<string | null>(activeUserId)
  activeUserIdRef.current = activeUserId

  const initialArenas = useMemo(() => readLocalArenas(), [])
  const [arenas, setArenas] = useState<ArenasResponse | null>(initialArenas)
  const [customPools, setCustomPools] = useState<LivePool[]>([])
  const [portfolio, setPortfolio] = useState<PortfolioResponse | null>(() => readAccountSnapshot(activeUserId))
  const [liveSolUsd, setLiveSolUsd] = useState<number>(0)
  const [wsConnected, setWsConnected] = useState(false)
  const [loading, setLoading] = useState(!initialArenas)
  const [error, setError] = useState<string | null>(null)
  const refreshInFlightRef = useRef(false)
  const lastSolTickRef = useRef<{ usd: number; at: number }>({ usd: 0, at: 0 })

  useEffect(() => {
    return wsClient.subscribe((event) => {
      if (event.type === 'status') {
        setWsConnected(event.upstreamConnected)
      } else if (event.type === 'sol_price' && event.usd > 0) {
        // Throttle SOL price context updates to meaningful moves (>= $0.05 or >= 2.5s)
        // to avoid re-rendering the entire tree on every micro-tick.
        const now = Date.now()
        const prev = lastSolTickRef.current
        if (prev.usd === 0 || Math.abs(event.usd - prev.usd) >= 0.05 || now - prev.at >= 2500) {
          lastSolTickRef.current = { usd: event.usd, at: now }
          setLiveSolUsd(event.usd)
        }
      }
    })
  }, [])

  const refresh = useCallback(async () => {
    if (refreshInFlightRef.current) return
    refreshInFlightRef.current = true
    const reqUserId = activeUserIdRef.current
    try {
      const [arenasData, portfolioData] = await Promise.all([
        trenchApi.getArenas(),
        trenchApi.getPortfolio(),
      ])
      setArenas(arenasData)
      saveLocalArenas(arenasData)
      if (activeUserIdRef.current === reqUserId) {
        setPortfolio(portfolioData)
        saveAccountSnapshot(reqUserId, portfolioData)
      }
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live market data right now. Please try again.')
    } finally {
      refreshInFlightRef.current = false
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    const id = window.setInterval(() => {
      if (!document.hidden) refresh()
    }, 15_000)

    const onVisibility = () => {
      if (!document.hidden) refresh()
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refresh])

  // Immediately reload portfolio whenever the authenticated user changes (login / signup / logout)
  const prevAuthUidRef = useRef<string | null>(activeUserId)
  useEffect(() => {
    if (prevAuthUidRef.current === activeUserId) return
    const prevUid = prevAuthUidRef.current
    prevAuthUidRef.current = activeUserId
    if (prevUid && !activeUserId) {
      clearAccountSnapshot(prevUid)
    }
    const targetUid = activeUserId
    let cancelled = false
    setPortfolio(readAccountSnapshot(targetUid))
    void trenchApi
      .getPortfolio()
      .then((fresh) => {
        if (cancelled || activeUserIdRef.current !== targetUid) return
        setPortfolio(fresh)
        saveAccountSnapshot(targetUid, fresh)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [activeUserId])

  const registerPool = useCallback((pool: LivePool) => {
    if (pool.imageUrl) preloadTokenImages([pool.imageUrl], 1)
    setCustomPools((prev) => {
      const idx = prev.findIndex((p) => p.poolAddress === pool.poolAddress)
      if (idx >= 0) {
        const next = prev.slice()
        next[idx] = pool
        return next
      }
      return [pool, ...prev.slice(0, 24)]
    })
  }, [])

  const allPools = useMemo(() => {
    const seen = new Set<string>()
    const merged: LivePool[] = []
    const sources = arenas
      ? [...arenas.longtail, ...arenas.fresh, ...arenas.rwa, ...customPools]
      : [...customPools]
    for (const p of sources) {
      if (!seen.has(p.poolAddress)) {
        seen.add(p.poolAddress)
        merged.push(p)
      }
    }
    return merged
  }, [arenas, customPools])

  // Warm browser image cache as soon as pools or positions load so token logos appear instantly
  useEffect(() => {
    const urls: Array<string | null | undefined> = []
    for (const p of allPools) urls.push(p.imageUrl)
    if (portfolio?.positions) {
      for (const pos of portfolio.positions) urls.push(pos.imageUrl)
    }
    if (urls.length > 0) preloadTokenImages(urls)
  }, [allPools, portfolio?.positions])

  const findPool = useCallback(
    (query?: string) => {
      if (!allPools.length) return undefined
      if (!query) return allPools[0]
      const q = query.trim().toLowerCase()
      return (
        allPools.find((p) => p.poolAddress.toLowerCase() === q) ||
        allPools.find((p) => p.baseTokenAddress.toLowerCase() === q) ||
        allPools.find((p) => p.symbol.toLowerCase() === q)
      )
    },
    [allPools],
  )

  const resolvePool = useCallback(
    async (query: string): Promise<LivePool | null> => {
      const q = query.trim()
      if (!q) return null
      try {
        const res = await trenchApi.resolvePool(q)
        if (res.pool) {
          registerPool(res.pool)
          return res.pool
        }
      } catch {
        // Not found
      }
      return null
    },
    [registerPool],
  )

  const executeTrade = useCallback(
    async ({
      pool,
      side,
      amountSol,
      slippagePct,
    }: {
      pool: LivePool
      side: 'buy' | 'sell'
      amountSol: number
      slippagePct: number
    }) => {
      const reqUserId = activeUserIdRef.current
      const res = await trenchApi.executeTrade({
        poolAddress: pool.poolAddress,
        symbol: pool.symbol,
        side,
        amountSol,
        slippagePct,
      })

      const updated = await trenchApi.getPortfolio().catch(() => null)
      if (updated && activeUserIdRef.current === reqUserId) {
        setPortfolio(updated)
        saveAccountSnapshot(reqUserId, updated)
      }
      return res
    },
    [],
  )

  const claimLevelReward = useCallback(async (level: number) => {
    const reqUserId = activeUserIdRef.current
    const res = await trenchApi.claimLevelReward(level)
    if (res.portfolio && activeUserIdRef.current === reqUserId) {
      setPortfolio(res.portfolio)
      saveAccountSnapshot(reqUserId, res.portfolio)
    }
    return { level: res.level, title: res.title, rewardSol: res.rewardSol }
  }, [])

  const solPriceUsd = liveSolUsd || arenas?.solPriceUsd || portfolio?.solPriceUsd || 0

  const value = useMemo<MarketContextValue>(
    () => ({
      arenas,
      allPools,
      solPriceUsd,
      wsConnected,
      loading,
      error,
      portfolio,
      findPool,
      registerPool,
      resolvePool,
      executeTrade,
      claimLevelReward,
      refresh,
    }),
    [
      arenas,
      allPools,
      solPriceUsd,
      wsConnected,
      loading,
      error,
      portfolio,
      findPool,
      registerPool,
      resolvePool,
      executeTrade,
      claimLevelReward,
      refresh,
    ],
  )

  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>
}

export function useMarket() {
  const ctx = useContext(MarketContext)
  if (!ctx) throw new Error('useMarket must be used inside MarketProvider')
  return ctx
}
