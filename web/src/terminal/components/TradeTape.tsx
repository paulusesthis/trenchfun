import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

import { trenchApi, type PoolTrade } from '../../shared/api/trenchApi'
import { wsClient } from '../../shared/api/wsClient'
import { fmtPrice } from '../../shared/data/tokens'

const MAX_PER_SIDE = 25

/** Side-by-side live Solana pool swaps: Buys (green) on left, Sells (red) on right. */
export function TradeTape({ poolAddress, symbol }: { poolAddress: string; symbol: string }) {
  const [buys, setBuys] = useState<PoolTrade[]>([])
  const [sells, setSells] = useState<PoolTrade[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    setBuys([])
    setSells([])

    trenchApi
      .getTrades(poolAddress)
      .then((res) => {
        if (!active) return
        setBuys(res.trades.filter((t) => t.side === 'buy').slice(0, MAX_PER_SIDE))
        setSells(res.trades.filter((t) => t.side === 'sell').slice(0, MAX_PER_SIDE))
        setLoading(false)
      })
      .catch(() => {
        if (active) setLoading(false)
      })

    const target = poolAddress.toLowerCase()
    const unsubscribe = wsClient.subscribe((event) => {
      if (event.type !== 'trade' || event.poolAddress.toLowerCase() !== target) return
      const incoming = event.trade
      const updater = (prev: PoolTrade[]) => {
        if (incoming.txHash && prev.some((t) => t.txHash === incoming.txHash)) return prev
        return [incoming, ...prev].slice(0, MAX_PER_SIDE)
      }
      if (incoming.side === 'buy') {
        setBuys(updater)
      } else {
        setSells(updater)
      }
      setLoading(false)
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [poolAddress])

  const maxBuySol = Math.max(...buys.map((t) => t.sol), 0.01)
  const maxSellSol = Math.max(...sells.map((t) => t.sol), 0.01)
  const buyVolSol = buys.reduce((sum, t) => sum + t.sol, 0)
  const sellVolSol = sells.reduce((sum, t) => sum + t.sol, 0)

  if (loading && buys.length === 0 && sells.length === 0) {
    return (
      <div className="flex min-h-[240px] items-center justify-center font-mono text-[11px] text-mute">
        Loading live on-chain swaps for {symbol}…
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0">
      <SideColumn
        side="buy"
        symbol={symbol}
        trades={buys}
        maxSol={maxBuySol}
        totalSol={buyVolSol}
      />
      <SideColumn
        side="sell"
        symbol={symbol}
        trades={sells}
        maxSol={maxSellSol}
        totalSol={sellVolSol}
      />
    </div>
  )
}

function SideColumn({
  side,
  symbol,
  trades,
  maxSol,
  totalSol,
}: {
  side: 'buy' | 'sell'
  symbol: string
  trades: PoolTrade[]
  maxSol: number
  totalSol: number
}) {
  const isBuy = side === 'buy'

  return (
    <div className="flex min-w-0 flex-col">
      {/* Side summary header */}
      <div
        className={`flex items-center justify-between border-b border-line px-3.5 py-2 font-mono text-[10px] ${
          isBuy ? 'bg-up/[0.06]' : 'bg-down/[0.06]'
        }`}
      >
        <span className={`inline-flex items-center gap-1.5 font-semibold tracking-wide uppercase ${isBuy ? 'text-up' : 'text-down'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${isBuy ? 'bg-up' : 'bg-down'}`} />
          {isBuy ? 'Buys' : 'Sells'} · {trades.length}
        </span>
        <span className="text-mute tabular">{totalSol.toFixed(2)} SOL</span>
      </div>

      {/* Column headers */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_56px] gap-2 border-b border-line/70 px-3.5 py-1.5 font-mono text-[9px] tracking-wider text-mute uppercase">
        <span>Price</span>
        <span>Wallet</span>
        <span className="text-right">SOL</span>
      </div>

      {/* Scrollable trade rows */}
      {trades.length === 0 ? (
        <div className="flex min-h-[190px] items-center justify-center px-3 font-mono text-[11px] text-mute">
          Waiting for next {isBuy ? 'buy' : 'sell'} on {symbol}…
        </div>
      ) : (
        <ul className="max-h-[280px] overflow-y-auto divide-y divide-line/40 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <AnimatePresence initial={false}>
            {trades.map((t) => {
              const barPct = Math.min(100, Math.max(6, (t.sol / maxSol) * 100))
              return (
                <motion.li
                  key={t.id}
                  layout="position"
                  initial={{
                    opacity: 0,
                    backgroundColor: isBuy ? 'rgba(20,241,149,0.24)' : 'rgba(229,56,59,0.18)',
                  }}
                  animate={{ opacity: 1, backgroundColor: 'rgba(0,0,0,0)' }}
                  transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="relative grid grid-cols-[minmax(0,1fr)_auto_56px] items-center gap-2 px-3.5 py-1.5 font-mono text-[11px]"
                >
                  {/* Proportional depth bar */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-y-0 ${
                      isBuy ? 'right-0 bg-up/[0.07]' : 'left-0 bg-down/[0.07]'
                    }`}
                    style={{ width: `${barPct}%` }}
                  />
                  <span className={`relative truncate font-medium tabular ${isBuy ? 'text-up' : 'text-down'}`}>
                    {fmtPrice(t.price)}
                  </span>
                  <span className="relative text-[10px] text-mute">{t.wallet}</span>
                  <span className="relative text-right font-medium text-ink tabular">{t.sol.toFixed(2)}</span>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  )
}
