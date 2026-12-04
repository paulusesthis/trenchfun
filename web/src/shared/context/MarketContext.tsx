import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

import {
  trenchApi,
  type ArenasResponse,
  type LivePool,
  type PortfolioResponse,
  type TradeResult,
} from '../api/trenchApi'
import { wsClient } from '../api/wsClient'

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
  resetPortfolio: () => Promise<void>
  refresh: () => Promise<void>
}

const MarketContext = createContext<MarketContextValue | null>(null)

export function MarketProvider({ children }: { children: React.ReactNode }) {
  const [arenas, setArenas] = useState<ArenasResponse | null>(null)
  const [customPools, setCustomPools] = useState<LivePool[]>([])
  const [portfolio, setPortfolio] = useState<PortfolioResponse | null>(null)
  const [liveSolUsd, setLiveSolUsd] = useState<number>(0)
  const [wsConnected, setWsConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    return wsClient.subscribe((event) => {
      if (event.type === 'status') {
        setWsConnected(event.upstreamConnected)
      } else if (event.type === 'sol_price' && event.usd > 0) {
        setLiveSolUsd(event.usd)
      }
    })
  }, [])

  const refresh = useCallback(async () => {
    try {
      const [arenasData, portfolioData] = await Promise.all([
        trenchApi.getArenas(),
        trenchApi.getPortfolio(),
      ])
      setArenas(arenasData)
      setPortfolio(portfolioData)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach CoinGecko API server')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    const id = setInterval(refresh, 15_000)
    return () => clearInterval(id)
  }, [refresh])

  const registerPool = useCallback((pool: LivePool) => {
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
      const res = await trenchApi.executeTrade({
        poolAddress: pool.poolAddress,
        symbol: pool.symbol,
        side,
        amountSol,
        slippagePct,
      })
      const updated = await trenchApi.getPortfolio().catch(() => null)
      if (updated) setPortfolio(updated)
      return res
    },
    [],
  )

  const resetPortfolio = useCallback(async () => {
    await trenchApi.resetPortfolio()
    const updated = await trenchApi.getPortfolio().catch(() => null)
    if (updated) setPortfolio(updated)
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
      resetPortfolio,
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
      resetPortfolio,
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
