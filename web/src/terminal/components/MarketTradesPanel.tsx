import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'

import { trenchApi, type LivePool, type PoolTrade } from '../../shared/api/trenchApi'
import { wsClient } from '../../shared/api/wsClient'
import { TrenchLoader } from '../../shared/components/TrenchLoader'
import { fmtPrice } from '../../shared/data/tokens'

type TradeFilter = 'all' | 'buy' | 'sell' | 'whale'
type TimeMode = 'age' | 'clock'

const MAX_TRADES = 50
const WHALE_SOL_THRESHOLD = 5
const WHALE_USD_THRESHOLD = 500

function isWhaleTrade(t: PoolTrade): boolean {
  return t.sol >= WHALE_SOL_THRESHOLD || t.usd >= WHALE_USD_THRESHOLD
}

function fmtTradeClock(iso?: string): string {
  if (!iso) return '--:--:--'
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return '--:--:--'
  const d = new Date(ms)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function fmtTradeAge(iso: string | undefined, nowMs: number): string {
  if (!iso) return '--'
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return '--'
  const sec = Math.max(0, Math.floor((nowMs - ms) / 1000))
  if (sec < 60) return `${sec}s`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h`
  return `${Math.floor(hr / 24)}d`
}

function fmtCompactUsd(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '$0'
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`
  if (v >= 100) return `$${v.toFixed(0)}`
  return `$${v.toFixed(2)}`
}

function fmtSolCell(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '0.00'
  if (v >= 100) return v.toFixed(1)
  if (v >= 0.01) return v.toFixed(2)
  return v.toFixed(3)
}

/**
 * Wide live on-chain Solana transaction table (Axiom / DexScreener style)
 * with All / Buys / Sells / Whales filters, toggleable Age / Time column,
 * whale swap highlights, proportional size bars, wallet & Solscan links.
 */
export function MarketTradesPanel({
  pool,
  hideHeader = false,
}: {
  pool: LivePool
  hideHeader?: boolean
}) {
  const [filter, setFilter] = useState<TradeFilter>('all')
  const [timeMode, setTimeMode] = useState<TimeMode>('age')
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [trades, setTrades] = useState<PoolTrade[]>([])
  const [loading, setLoading] = useState(true)
  const freshIdsRef = useRef<Set<string>>(new Set())

  // Tick relative ages calmly every 5s (paused when tab is hidden)
  useEffect(() => {
    if (timeMode !== 'age') return
    setNowMs(Date.now())
    const id = window.setInterval(() => {
      if (!document.hidden) setNowMs(Date.now())
    }, 5_000)
    return () => window.clearInterval(id)
  }, [timeMode])

  useEffect(() => {
    let active = true
    setLoading(true)
    setTrades([])
    freshIdsRef.current.clear()

    trenchApi
      .getTrades(pool.poolAddress)
      .then((res) => {
        if (!active) return
        setTrades(res.trades.slice(0, MAX_TRADES))
        setLoading(false)
      })
      .catch(() => {
        if (active) setLoading(false)
      })

    const target = pool.poolAddress.toLowerCase()
    let pending: PoolTrade[] = []
    let flushTimer: number | null = null

    const flushPending = () => {
      flushTimer = null
      if (!active || pending.length === 0) return
      const batch = pending
      pending = []
      setNowMs(Date.now())
      setTrades((prev) => {
        const seenHashes = new Set(prev.map((t) => t.txHash).filter(Boolean))
        const uniqueNew: PoolTrade[] = []
        for (const item of batch) {
          if (item.txHash && seenHashes.has(item.txHash)) continue
          if (item.txHash) seenHashes.add(item.txHash)
          freshIdsRef.current.add(item.id)
          uniqueNew.push(item)
        }
        if (uniqueNew.length === 0) return prev
        return [...uniqueNew.reverse(), ...prev].slice(0, MAX_TRADES)
      })
      setLoading(false)
    }

    const unsubscribe = wsClient.subscribe((event) => {
      if (event.type !== 'trade' || event.poolAddress.toLowerCase() !== target) return
      pending.push(event.trade)
      if (flushTimer === null) {
        flushTimer = window.setTimeout(flushPending, 400)
      }
    })

    return () => {
      active = false
      if (flushTimer !== null) window.clearTimeout(flushTimer)
      unsubscribe()
    }
  }, [pool.poolAddress])

  const filteredTrades = useMemo(() => {
    if (filter === 'all') return trades
    if (filter === 'whale') return trades.filter(isWhaleTrade)
    return trades.filter((t) => t.side === filter)
  }, [trades, filter])

  const whaleCount = useMemo(() => trades.filter(isWhaleTrade).length, [trades])

  const maxTradeSol = useMemo(
    () => Math.max(...filteredTrades.map((t) => t.sol), 0.01),
    [filteredTrades],
  )

  const tapeBuySol = useMemo(
    () => trades.filter((t) => t.side === 'buy').reduce((sum, t) => sum + t.sol, 0),
    [trades],
  )
  const tapeSellSol = useMemo(
    () => trades.filter((t) => t.side === 'sell').reduce((sum, t) => sum + t.sol, 0),
    [trades],
  )

  const toggleTimeMode = () => setTimeMode((m) => (m === 'age' ? 'clock' : 'age'))

  return (
    <div className="flex min-w-0 flex-col bg-paper text-ink">
      {!hideHeader && (
        <div className="flex h-[42px] shrink-0 items-center justify-between gap-2 border-b border-line px-4">
          <span className="relative flex h-full items-center text-[12.5px] font-semibold text-ink">
            Transactions
            <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-ink" />
          </span>
        </div>
      )}

      {/* Filter bar + recent buy/sell volume summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 px-4 py-2">
        <div className="flex items-center gap-0.5 rounded-lg bg-[var(--t-well-alt)] p-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'buy', label: 'Buys' },
              { id: 'sell', label: 'Sells' },
              { id: 'whale', label: whaleCount > 0 ? `Whales (${whaleCount})` : 'Whales' },
            ] as const
          ).map((f) => {
            const active = filter === f.id
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-md px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? f.id === 'buy'
                      ? 'bg-paper text-up shadow-xs'
                      : f.id === 'sell'
                        ? 'bg-paper text-down shadow-xs'
                        : 'bg-paper text-ink shadow-xs'
                    : 'text-[var(--t-muted)] hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-3 font-mono text-[10.5px] tabular">
          <span className="font-medium text-up">Buys {tapeBuySol.toFixed(1)} SOL</span>
          <span aria-hidden="true" className="text-[var(--t-subtle)]">·</span>
          <span className="font-medium text-down">Sells {tapeSellSol.toFixed(1)} SOL</span>
          <span aria-hidden="true" className="hidden text-[var(--t-subtle)] sm:inline">·</span>
          <span className="hidden text-[var(--t-muted)] sm:inline">{filteredTrades.length} txns</span>
        </div>
      </div>

      {/* Desktop column headers */}
      <div className="hidden shrink-0 grid-cols-[106px_minmax(0,1fr)_88px_88px_112px_84px] gap-2 border-b border-line/60 px-4 py-1.5 font-mono text-[10px] text-[var(--t-muted)] md:grid">
        <span>Type</span>
        <span>Price (USD)</span>
        <span className="text-right">SOL</span>
        <span className="text-right">USD</span>
        <span className="text-right">Wallet</span>
        <button
          type="button"
          onClick={toggleTimeMode}
          title="Toggle between relative Age and clock Time"
          className="text-right transition-colors hover:text-ink"
        >
          <span className={timeMode === 'age' ? 'font-semibold text-ink' : ''}>Age</span>
          <span className="mx-0.5 text-[var(--t-subtle)]">/</span>
          <span className={timeMode === 'clock' ? 'font-semibold text-ink' : ''}>Time</span>
        </button>
      </div>

      {/* Mobile column headers */}
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_64px_64px_62px] gap-1.5 border-b border-line/60 px-3.5 py-1.5 font-mono text-[10px] text-[var(--t-muted)] md:hidden">
        <span>Price (USD)</span>
        <span className="text-right">SOL</span>
        <span className="text-right">USD</span>
        <button
          type="button"
          onClick={toggleTimeMode}
          className="text-right transition-colors hover:text-ink"
        >
          {timeMode === 'age' ? 'Age' : 'Time'}
        </button>
      </div>

      {/* Scrollable transaction list (scrollbar hidden) */}
      <div className="max-h-[360px] min-h-[240px] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {loading && filteredTrades.length === 0 ? (
          <div className="flex min-h-[240px] items-center justify-center px-3">
            <TrenchLoader size="sm" label="Loading transactions" />
          </div>
        ) : filteredTrades.length === 0 ? (
          <div className="flex min-h-[240px] items-center justify-center px-3 text-center font-mono text-[11px] text-mute">
            {filter === 'whale'
              ? `No whale swaps (>= ${WHALE_SOL_THRESHOLD} SOL) in recent feed yet.`
              : `Waiting for next ${filter === 'all' ? 'txn' : filter} on ${pool.symbol}...`}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--t-border-soft)]">
            {filteredTrades.map((t) => {
                const isBuy = t.side === 'buy'
                const whale = isWhaleTrade(t)
                const barPct = Math.min(100, Math.max(3, (t.sol / maxTradeSol) * 100))
                const timeLabel = timeMode === 'age' ? fmtTradeAge(t.timestamp, nowMs) : fmtTradeClock(t.timestamp)

                const desktopCells = (
                  <>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-0 left-0 ${
                        whale
                          ? isBuy
                            ? 'bg-up/[0.11]'
                            : 'bg-down/[0.11]'
                          : isBuy
                            ? 'bg-up/[0.055]'
                            : 'bg-down/[0.055]'
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                    <span className="relative flex items-center gap-1.5">
                      <span
                        className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          isBuy ? 'bg-up/10 text-up' : 'bg-down/10 text-down'
                        }`}
                      >
                        {isBuy ? 'Buy' : 'Sell'}
                      </span>
                      {whale && (
                        <span
                          title={`Whale swap (${t.sol.toFixed(2)} SOL)`}
                          className="inline-flex rounded bg-ink px-1 py-0.5 text-[8.5px] leading-none font-semibold tracking-wider text-paper uppercase"
                        >
                          Whale
                        </span>
                      )}
                    </span>
                    <span className={`relative truncate font-medium tabular ${isBuy ? 'text-up' : 'text-down'}`}>
                      {fmtPrice(t.price)}
                    </span>
                    <span
                      className={`relative text-right tabular ${
                        whale ? 'font-semibold text-ink' : 'font-medium text-ink'
                      }`}
                    >
                      {fmtSolCell(t.sol)}
                    </span>
                    <span className={`relative text-right tabular ${whale ? 'font-medium text-ink' : 'text-[var(--t-muted)]'}`}>
                      {fmtCompactUsd(t.usd)}
                    </span>
                    <span className="relative truncate text-right text-[10.5px] text-[var(--t-muted)]">
                      {t.wallet}
                    </span>
                    <span className="relative flex items-center justify-end gap-1 text-[10.5px] text-[var(--t-muted)] tabular">
                      <span>{timeLabel}</span>
                      {t.txHash && <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-70" />}
                    </span>
                  </>
                )

                const mobileCells = (
                  <>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-0 right-0 ${
                        whale
                          ? isBuy
                            ? 'bg-up/[0.12]'
                            : 'bg-down/[0.12]'
                          : isBuy
                            ? 'bg-up/[0.07]'
                            : 'bg-down/[0.07]'
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                    <span className="relative flex min-w-0 items-center gap-1">
                      <span className={`truncate font-medium tabular ${isBuy ? 'text-up' : 'text-down'}`}>
                        {fmtPrice(t.price)}
                      </span>
                      {whale && (
                        <span className="shrink-0 rounded bg-ink px-1 py-[1px] text-[8px] leading-none font-semibold text-paper uppercase">
                          W
                        </span>
                      )}
                    </span>
                    <span className={`relative text-right tabular ${whale ? 'font-semibold text-ink' : 'font-medium text-ink'}`}>
                      {fmtSolCell(t.sol)}
                    </span>
                    <span className="relative text-right text-[10.5px] text-[var(--t-muted)] tabular">
                      {fmtCompactUsd(t.usd)}
                    </span>
                    <span className="relative text-right text-[10px] text-[var(--t-muted)] tabular">
                      {timeLabel}
                    </span>
                  </>
                )

                const whaleEdge = whale ? (isBuy ? 'border-l-2 border-l-up' : 'border-l-2 border-l-down') : ''
                const flashCls = freshIdsRef.current.has(t.id)
                  ? isBuy
                    ? 'animate-trade-buy'
                    : 'animate-trade-sell'
                  : ''

                return (
                  <li key={t.id} className={`${whaleEdge} ${flashCls}`}>
                    {t.txHash ? (
                      <a
                        href={`https://solscan.io/tx/${t.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group block transition-colors hover:bg-[var(--t-hover)]"
                      >
                        <div className="relative hidden grid-cols-[106px_minmax(0,1fr)_88px_88px_112px_84px] items-center gap-2 px-4 py-[7px] font-mono text-[11.5px] md:grid">
                          {desktopCells}
                        </div>
                        <div className="relative grid grid-cols-[minmax(0,1fr)_64px_64px_62px] items-center gap-1.5 px-3.5 py-[6px] font-mono text-[11px] md:hidden">
                          {mobileCells}
                        </div>
                      </a>
                    ) : (
                      <div>
                        <div className="relative hidden grid-cols-[106px_minmax(0,1fr)_88px_88px_112px_84px] items-center gap-2 px-4 py-[7px] font-mono text-[11.5px] md:grid">
                          {desktopCells}
                        </div>
                        <div className="relative grid grid-cols-[minmax(0,1fr)_64px_64px_62px] items-center gap-1.5 px-3.5 py-[6px] font-mono text-[11px] md:hidden">
                          {mobileCells}
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
          </ul>
        )}
      </div>
    </div>
  )
}
