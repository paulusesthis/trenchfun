import React, { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

import { trenchApi, type LivePool, type PoolTrade } from '../../shared/api/trenchApi'
import { wsClient } from '../../shared/api/wsClient'
import { fmtPrice } from '../../shared/data/tokens'

type TradeFilter = 'all' | 'buy' | 'sell'

const MAX_TRADES = 50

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
 * Live chronological on-chain Solana swap tape with All / Buys / Sells filters
 * and proportional emerald/coral depth bars.
 */
export function MarketTradesPanel({
  pool,
  hideHeader = false,
}: {
  pool: LivePool
  hideHeader?: boolean
}) {
  const [filter, setFilter] = useState<TradeFilter>('all')
  const [trades, setTrades] = useState<PoolTrade[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    setTrades([])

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
    const unsubscribe = wsClient.subscribe((event) => {
      if (event.type !== 'trade' || event.poolAddress.toLowerCase() !== target) return
      const incoming = event.trade
      setTrades((prev) => {
        if (incoming.txHash && prev.some((t) => t.txHash === incoming.txHash)) return prev
        return [incoming, ...prev].slice(0, MAX_TRADES)
      })
      setLoading(false)
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [pool.poolAddress])

  const filteredTrades = useMemo(() => {
    if (filter === 'all') return trades
    return trades.filter((t) => t.side === filter)
  }, [trades, filter])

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

  return (
    <div className="flex h-full min-w-0 flex-col bg-paper text-ink">
      {/* Top tab header matching the left Chart/Info/Depth bar height (hidden when parent controls tab on mobile) */}
      {!hideHeader && (
        <div className="flex h-[42px] shrink-0 items-center justify-between gap-2 border-b border-line px-3">
          <div className="flex h-full items-stretch">
            <span className="relative flex items-center text-[12.5px] font-semibold text-ink">
              Trades
              <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-ink" />
            </span>
          </div>
        </div>
      )}

      {/* Filter sub-bar aligned with the Chart timeframe toolbar */}
      <div className="flex h-[38px] shrink-0 items-center justify-between gap-2 border-b border-line/80 px-3">
        <div className="flex items-center gap-0.5 rounded-lg bg-[#f3f3f4] p-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'buy', label: 'Buys' },
              { id: 'sell', label: 'Sells' },
            ] as const
          ).map((f) => {
            const active = filter === f.id
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-md px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                  active
                    ? f.id === 'buy'
                      ? 'bg-white text-up shadow-xs'
                      : f.id === 'sell'
                        ? 'bg-white text-down shadow-xs'
                        : 'bg-white text-ink shadow-xs'
                    : 'text-black/45 hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            )
          })}
        </div>

        <span className="font-mono text-[10px] text-black/45 tabular">
          {filteredTrades.length} swaps
        </span>
      </div>

      {/* Column headers */}
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_64px_58px] gap-1.5 border-b border-line/60 px-3 py-1.5 font-mono text-[10px] text-black/45">
        <span>Price (USD)</span>
        <span className="text-right">Amount</span>
        <span className="text-right">Time</span>
      </div>

      {/* Scrollable trade tape (scrollbar hidden) */}
      <div className="min-h-[260px] flex-1 overflow-y-auto lg:h-[408px] lg:max-h-[408px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {loading && filteredTrades.length === 0 ? (
          <div className="flex h-full min-h-[240px] items-center justify-center px-3 font-mono text-[11px] text-mute">
            Streaming swaps for {pool.symbol}...
          </div>
        ) : filteredTrades.length === 0 ? (
          <div className="flex h-full min-h-[240px] items-center justify-center px-3 text-center font-mono text-[11px] text-mute">
            Waiting for next {filter === 'all' ? 'swap' : filter} on {pool.symbol}...
          </div>
        ) : (
          <ul className="divide-y divide-black/[0.035]">
            <AnimatePresence initial={false}>
              {filteredTrades.map((t) => {
                const isBuy = t.side === 'buy'
                const barPct = Math.min(100, Math.max(4, (t.sol / maxTradeSol) * 100))
                const rowContent = (
                  <>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-y-0 right-0 ${
                        isBuy ? 'bg-up/[0.08]' : 'bg-down/[0.08]'
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                    <span className={`relative truncate font-medium tabular ${isBuy ? 'text-up' : 'text-down'}`}>
                      {fmtPrice(t.price)}
                    </span>
                    <span className="relative text-right font-medium text-ink tabular">
                      {fmtSolCell(t.sol)}
                    </span>
                    <span className="relative text-right text-[10px] text-black/45 tabular">
                      {fmtTradeClock(t.timestamp)}
                    </span>
                  </>
                )

                return (
                  <motion.li
                    key={t.id}
                    layout="position"
                    initial={{
                      opacity: 0,
                      backgroundColor: isBuy ? 'rgba(20, 241, 149, 0.22)' : 'rgba(229, 56, 59, 0.16)',
                    }}
                    animate={{ opacity: 1, backgroundColor: 'rgba(0, 0, 0, 0)' }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {t.txHash ? (
                      <a
                        href={`https://solscan.io/tx/${t.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`${isBuy ? 'Buy' : 'Sell'} ${t.sol.toFixed(3)} SOL (${fmtCompactUsd(t.usd)}) by ${t.wallet}`}
                        className="relative grid grid-cols-[minmax(0,1fr)_64px_58px] items-center gap-1.5 px-3 py-[5px] font-mono text-[11px] transition-colors hover:bg-black/[0.03]"
                      >
                        {rowContent}
                      </a>
                    ) : (
                      <div
                        title={`${isBuy ? 'Buy' : 'Sell'} ${t.sol.toFixed(3)} SOL (${fmtCompactUsd(t.usd)}) by ${t.wallet}`}
                        className="relative grid grid-cols-[minmax(0,1fr)_64px_58px] items-center gap-1.5 px-3 py-[5px] font-mono text-[11px]"
                      >
                        {rowContent}
                      </div>
                    )}
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {/* Compact tape footer aligned with FlowBar */}
      <div className="flex shrink-0 items-center justify-between border-t border-line px-3 py-2.5 font-mono text-[10px] tabular">
        <span className="font-semibold text-up">B {tapeBuySol.toFixed(1)} SOL</span>
        <span className="text-black/40">Recent tape</span>
        <span className="font-semibold text-down">S {tapeSellSol.toFixed(1)} SOL</span>
      </div>
    </div>
  )
}
