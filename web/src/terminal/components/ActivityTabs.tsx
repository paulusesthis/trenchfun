import React, { useLayoutEffect, useRef, useState } from 'react'
import { LayoutGroup, motion } from 'framer-motion'
import { Loader2, Lock, Share2 } from 'lucide-react'

import { useMarket } from '../../shared/context/MarketContext'
import type { ClosedTrade, EnrichedPosition, LivePool } from '../../shared/api/trenchApi'
import { fmtPrice } from '../../shared/data/tokens'
import { AgentsInPool } from './AgentsInPool'
import { MarketTradesPanel } from './MarketTradesPanel'

type Tab = 'transactions' | 'positions' | 'history' | 'bots'

function TokenAvatar({ src, symbol }: { src?: string | null; symbol: string }) {
  const [failed, setFailed] = useState(false)
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={symbol}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-9 w-9 shrink-0 rounded-xl border border-[var(--t-border)] bg-paper object-cover"
      />
    )
  }
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--t-border)] bg-ink text-[11.5px] font-bold text-paper">
      {symbol.slice(0, 2).toUpperCase()}
    </span>
  )
}

function fmtRelativeAge(iso?: string): string {
  if (!iso) return ''
  const ms = Date.now() - Date.parse(iso)
  if (!Number.isFinite(ms) || ms < 0) return 'now'
  const sec = Math.floor(ms / 1000)
  if (sec < 60) return `${sec}s`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h`
  return `${Math.floor(hr / 24)}d`
}

function fmtQty(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return n.toFixed(n >= 1 ? 2 : 4)
}

function fmtUsdShort(usd: number): string {
  const abs = Math.abs(usd)
  if (abs >= 1000) return `$${abs.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
  return `$${abs.toFixed(2)}`
}

/**
 * Bottom exchange ledger dock: Open Positions, closed Trade History with
 * shareable PnL cards, and Bots active in the current pool.
 */
export function ActivityTabs({
  pool,
  onPick,
  onOpenAgents,
  onSharePnl,
  onPositionClosed,
}: {
  pool: LivePool
  onPick?: (poolAddress: string) => void
  onOpenAgents?: () => void
  onSharePnl?: (trade: ClosedTrade) => void
  onPositionClosed?: (kind: 'fill' | 'trap', text: string) => void
}) {
  const { portfolio, allPools, solPriceUsd, executeTrade } = useMarket()
  const rawPositions = portfolio?.positions ?? []
  const closedTrades = portfolio?.history ?? []
  const solPx = solPriceUsd > 0 ? solPriceUsd : 100

  // Keep the currently viewed token's position synced to live WebSocket price ticks
  const positions: EnrichedPosition[] = rawPositions.map((p) => {
    if (p.poolAddress !== pool.poolAddress || pool.price <= 0) return p
    const drained = pool.reserveUsd < 500
    const markPrice = drained ? 0 : pool.price
    const valueSol = drained ? 0 : (p.tokens * markPrice) / solPx
    const pnlSol = valueSol - p.costSol
    const pnlPct = p.costSol > 0 ? (pnlSol / p.costSol) * 100 : 0
    return {
      ...p,
      markPrice,
      valueSol: Number(valueSol.toFixed(4)),
      pnlSol: Number(pnlSol.toFixed(3)),
      pnlPct: Number(pnlPct.toFixed(1)),
    }
  })

  const unrealizedSol = positions.reduce((acc, p) => acc + p.pnlSol, 0)
  const unrealizedUsd = unrealizedSol * solPx

  const [tab, setTab] = useState<Tab>('transactions')
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const savedScrollYRef = useRef<number | null>(null)

  const selectTab = (next: Tab) => {
    if (next === tab) return
    if (typeof window !== 'undefined') {
      savedScrollYRef.current = window.scrollY
    }
    setTab(next)
  }

  useLayoutEffect(() => {
    if (savedScrollYRef.current === null || typeof window === 'undefined') return
    const targetY = savedScrollYRef.current
    savedScrollYRef.current = null
    if (Math.abs(window.scrollY - targetY) > 1) {
      window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior })
    }
    const raf = window.requestAnimationFrame(() => {
      if (Math.abs(window.scrollY - targetY) > 1) {
        window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior })
      }
    })
    return () => window.cancelAnimationFrame(raf)
  }, [tab])

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'transactions', label: 'Transactions' },
    { id: 'positions', label: 'Holdings', count: positions.length },
    { id: 'history', label: 'History' },
    { id: 'bots', label: 'Bots' },
  ]

  const resolveMeta = (poolAddress: string, symbol: string) =>
    allPools.find((x) => x.poolAddress === poolAddress) || allPools.find((x) => x.symbol === symbol)

  const handleExitPosition = async (e: React.MouseEvent, pos: EnrichedPosition, pct: 50 | 100) => {
    e.stopPropagation()
    if (busyKey) return
    if (pos.locked) {
      onPick?.(pos.poolAddress)
      return
    }
    const targetPool =
      pos.poolAddress === pool.poolAddress
        ? pool
        : allPools.find((x) => x.poolAddress === pos.poolAddress)

    if (!targetPool) {
      onPick?.(pos.poolAddress)
      return
    }

    const actionKey = `${pos.poolAddress}:${pct}`
    setBusyKey(actionKey)
    try {
      const drained = targetPool.reserveUsd < 500
      const sellSol = drained
        ? Math.max(0.01, pos.costSol)
        : Math.max(0.01, Number(((pos.valueSol * (pct === 100 ? 100.5 : pct)) / 100).toFixed(4)))
      const res = await executeTrade({
        pool: targetPool,
        side: 'sell',
        amountSol: sellSol,
        slippagePct: drained ? 100 : 15,
        forceExit: true,
      })
      if (res.ok) {
        onPositionClosed?.('fill', res.message || (pct === 100 ? `Closed ${pos.symbol}.` : `Sold 50% of ${pos.symbol}.`))
        if (res.closedTrade) {
          onSharePnl?.(res.closedTrade)
        }
      } else {
        onPositionClosed?.('trap', res.error || `Could not sell ${pos.symbol}.`)
      }
    } catch (err) {
      onPositionClosed?.('trap', err instanceof Error ? err.message : 'Sell failed.')
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-[6px] border border-[var(--t-border-soft)] bg-paper text-ink">
      {/* Header tabs */}
      <LayoutGroup id="terminal-activity-tabs">
        <div className="flex items-center justify-between gap-4 overflow-x-auto overflow-y-hidden border-b border-line pr-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex">
            {tabs.map((t) => {
              const active = tab === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTab(t.id)}
                  className={`relative flex items-center gap-1.5 px-4 py-3 text-[13.5px] tracking-[-0.015em] whitespace-nowrap transition-colors duration-150 ${
                    active ? 'font-bold text-ink' : 'font-medium text-mute hover:text-ink'
                  }`}
                >
                  <span>{t.label}</span>
                  {t.count != null && t.count > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10.5px] leading-none font-semibold tabular ${
                        active ? 'bg-[var(--t-well-alt)] text-ink' : 'bg-[var(--t-well)] text-mute'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                  {active && (
                    <motion.span
                      layoutId="terminal-activity-tab-line"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-ink"
                    />
                  )}
                </button>
              )
            })}
          </div>

          {tab === 'positions' && positions.length > 0 && (
            <div className="hidden shrink-0 items-baseline gap-1.5 text-[12px] tabular sm:flex">
              <span className="font-normal text-[var(--t-muted)]">Unrealized</span>
              <span className={`font-semibold ${unrealizedSol >= 0 ? 'text-up' : 'text-down'}`}>
                {unrealizedSol >= 0 ? '+' : ''}
                {unrealizedSol.toFixed(3)} SOL
              </span>
              <span className="text-[11px] font-normal text-[var(--t-muted)]">
                {unrealizedUsd >= 0 ? '+' : '-'}
                {fmtUsdShort(unrealizedUsd)}
              </span>
            </div>
          )}
        </div>
      </LayoutGroup>

      <div key={tab} className="animate-wallet-fade min-h-[470px] [overflow-anchor:none] sm:min-h-0">
      {tab === 'transactions' ? (
        <MarketTradesPanel pool={pool} hideHeader />
      ) : tab === 'positions' ? (
        positions.length === 0 ? (
          <div className="px-4 py-11 text-center">
            <div className="text-[14px] font-bold text-ink">No open positions</div>
            <p className="mt-1 text-[12.5px] text-[var(--t-muted)]">
              Buy {pool.symbol} to track your entry and live P&amp;L.
            </p>
          </div>
        ) : (
          <div className="bg-paper">
            {/* Minimal column header on desktop */}
            <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,1.05fr)_minmax(0,1fr)_auto] items-center gap-3 border-b border-[var(--t-border-soft)] px-4 py-2 text-[11px] font-medium text-[var(--t-muted)] md:grid">
              <span>Asset</span>
              <span className="text-right">Value</span>
              <span className="text-right">Entry / Mark</span>
              <span className="text-right">Unrealized P&amp;L</span>
              <span className="w-[104px] text-right">Exit</span>
            </div>

            <div className="divide-y divide-[var(--t-border-soft)]">
              {positions.map((p, idx) => {
                const up = p.pnlSol >= 0
                const active = p.poolAddress === pool.poolAddress
                const meta = resolveMeta(p.poolAddress, p.symbol)
                const logoUrl = p.imageUrl ?? meta?.imageUrl ?? null
                const valUsd = p.valueSol * solPx
                const pnlUsd = p.pnlSol * solPx
                const age = fmtRelativeAge(p.openedAt)
                const closing50 = busyKey === `${p.poolAddress}:50`
                const closing100 = busyKey === `${p.poolAddress}:100`
                const anyBusy = busyKey !== null

                return (
                  <div
                    key={p.poolAddress}
                    style={{ animationDelay: `${Math.min(idx, 8) * 24}ms` }}
                    onClick={() => onPick?.(p.poolAddress)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onPick?.(p.poolAddress)
                      }
                    }}
                    className={`animate-wallet-fade cursor-pointer px-4 py-3 transition-colors duration-150 ${
                      active ? 'bg-[var(--t-hover)]' : 'hover:bg-[var(--t-hover)]'
                    }`}
                  >
                    {/* Desktop flat institutional ledger row */}
                    <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,1.05fr)_minmax(0,1fr)_auto] items-center gap-3 md:grid">
                      {/* Asset */}
                      <div className="flex min-w-0 items-center gap-3">
                        <TokenAvatar src={logoUrl} symbol={p.symbol} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[14px] font-bold tracking-[-0.015em] text-ink">
                              {p.symbol}
                            </span>
                            {active && (
                              <span
                                title="Currently viewing"
                                className="h-1.5 w-1.5 shrink-0 rounded-full bg-ink"
                              />
                            )}
                            {p.locked && (
                              <span className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-down">
                                <Lock className="h-2.5 w-2.5" /> Locked
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-[11.5px] font-normal text-[var(--t-muted)] tabular">
                            {fmtQty(p.tokens)} {p.symbol}
                            {age ? ` · ${age}` : ''}
                          </div>
                        </div>
                      </div>

                      {/* Value */}
                      <div className="text-right tabular">
                        <div className="text-[13.5px] font-bold text-ink">{p.valueSol.toFixed(3)} SOL</div>
                        <div className="mt-0.5 text-[11.5px] font-normal text-[var(--t-muted)]">{fmtUsdShort(valUsd)}</div>
                      </div>

                      {/* Entry / Mark */}
                      <div className="text-right tabular">
                        <div className="text-[12.5px] font-medium text-ink">{fmtPrice(p.entryPrice)}</div>
                        <div className="mt-0.5 text-[11.5px] font-normal text-[var(--t-muted)]">{fmtPrice(p.markPrice)}</div>
                      </div>

                      {/* Unrealized P&L */}
                      <div className="text-right tabular">
                        <div className={`text-[13.5px] font-semibold ${up ? 'text-up' : 'text-down'}`}>
                          {up ? '+' : ''}
                          {p.pnlSol.toFixed(3)} SOL
                        </div>
                        <div className={`mt-0.5 text-[11.5px] font-normal ${up ? 'text-up/85' : 'text-down/85'}`}>
                          {up ? '+' : ''}
                          {p.pnlPct.toFixed(1)}% · {up ? '+' : '-'}
                          {fmtUsdShort(pnlUsd)}
                        </div>
                      </div>

                      {/* Quiet hairline Exit actions */}
                      <div className="flex w-[104px] items-center justify-end gap-1.5">
                        {!p.locked && (
                          <button
                            type="button"
                            disabled={anyBusy}
                            onClick={(e) => void handleExitPosition(e, p, 50)}
                            className="inline-flex h-7 items-center justify-center rounded-lg border border-[var(--t-border)] bg-paper px-2 text-[11.5px] font-medium text-[var(--t-muted)] transition-colors hover:border-[var(--t-border-strong)] hover:text-ink disabled:opacity-40"
                          >
                            {closing50 ? <Loader2 className="h-3 w-3 animate-spin" /> : '50%'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={anyBusy}
                          onClick={(e) => void handleExitPosition(e, p, 100)}
                          className={`inline-flex h-7 items-center justify-center rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors disabled:opacity-40 ${
                            p.locked
                              ? 'border-down/30 text-down hover:bg-down hover:text-white'
                              : 'border-[var(--t-border-strong)] bg-paper text-ink hover:border-down hover:bg-down hover:text-white'
                          }`}
                        >
                          {closing100 ? <Loader2 className="h-3 w-3 animate-spin" /> : p.locked ? 'Inspect' : 'Close'}
                        </button>
                      </div>
                    </div>

                    {/* Mobile minimal flat row */}
                    <div className="md:hidden">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <TokenAvatar src={logoUrl} symbol={p.symbol} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-[14px] font-bold tracking-[-0.015em] text-ink">{p.symbol}</span>
                              {active && <span className="h-1.5 w-1.5 rounded-full bg-ink" />}
                              {p.locked && (
                                <span className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-down">
                                  <Lock className="h-2.5 w-2.5" /> Locked
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11.5px] font-normal text-[var(--t-muted)] tabular">
                              {fmtQty(p.tokens)} {p.symbol}
                              {age ? ` · ${age}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right tabular">
                          <div className="text-[13.5px] font-bold text-ink">
                            {p.valueSol.toFixed(3)} SOL{' '}
                            <span className="text-[11px] font-normal text-[var(--t-muted)]">{fmtUsdShort(valUsd)}</span>
                          </div>
                          <div className={`mt-0.5 text-[12px] font-semibold ${up ? 'text-up' : 'text-down'}`}>
                            {up ? '+' : ''}
                            {p.pnlSol.toFixed(3)} SOL ({up ? '+' : ''}
                            {p.pnlPct.toFixed(1)}%)
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2 pl-[48px]">
                        <span className="truncate text-[11.5px] font-normal text-[var(--t-muted)] tabular">
                          {fmtPrice(p.entryPrice)} → {fmtPrice(p.markPrice)}
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {!p.locked && (
                            <button
                              type="button"
                              disabled={anyBusy}
                              onClick={(e) => void handleExitPosition(e, p, 50)}
                              className="inline-flex h-7 items-center justify-center rounded-lg border border-[var(--t-border)] bg-paper px-2 text-[11.5px] font-medium text-[var(--t-muted)] transition-colors hover:border-[var(--t-border-strong)] hover:text-ink disabled:opacity-40"
                            >
                              {closing50 ? <Loader2 className="h-3 w-3 animate-spin" /> : '50%'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={anyBusy}
                            onClick={(e) => void handleExitPosition(e, p, 100)}
                            className={`inline-flex h-7 items-center justify-center rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors disabled:opacity-40 ${
                              p.locked
                                ? 'border-down/30 text-down hover:bg-down hover:text-white'
                                : 'border-[var(--t-border-strong)] bg-paper text-ink hover:border-down hover:bg-down hover:text-white'
                            }`}
                          >
                            {closing100 ? <Loader2 className="h-3 w-3 animate-spin" /> : p.locked ? 'Inspect' : 'Close'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      ) : tab === 'history' ? (
        closedTrades.length === 0 ? (
          <div className="px-4 py-11 text-center">
            <div className="text-[14px] font-bold text-ink">No history yet</div>
            <p className="mt-1 text-[12.5px] text-[var(--t-muted)]">
              Your paper trades and PnL cards will appear here.
            </p>
          </div>
        ) : (
          <div className="bg-paper">
            <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,0.9fr)_auto] items-center gap-3 border-b border-[var(--t-border-soft)] px-4 py-2 text-[11px] font-medium text-[var(--t-muted)] md:grid">
              <span>Asset</span>
              <span className="text-right">Size</span>
              <span className="text-right">Entry → Exit</span>
              <span className="text-right">P&amp;L</span>
              <span className="w-[88px] text-right">Share</span>
            </div>

            <div className="subtle-scroll max-h-[320px] divide-y divide-[var(--t-border-soft)] overflow-y-auto">
              {closedTrades.slice(0, 25).map((trade, idx) => {
                const isBuy = trade.side === 'buy'
                const up = trade.pnlSol >= 0
                const meta = resolveMeta(trade.poolAddress, trade.symbol)
                const logoUrl = trade.imageUrl ?? meta?.imageUrl ?? null
                const age = fmtRelativeAge(trade.closedAt)
                return (
                  <div
                    key={trade.id}
                    style={{ animationDelay: `${Math.min(idx, 8) * 24}ms` }}
                    onClick={() => onPick?.(trade.poolAddress)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onPick?.(trade.poolAddress)
                      }
                    }}
                    className="animate-wallet-fade cursor-pointer px-4 py-3 transition-colors hover:bg-[var(--t-hover)]"
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,0.9fr)_auto]">
                      <div className="flex min-w-0 items-center gap-3">
                        <TokenAvatar src={logoUrl} symbol={trade.symbol} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[14px] font-bold tracking-[-0.015em] text-ink">
                              {isBuy ? 'Bought' : 'Sold'} {trade.symbol}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11.5px] font-normal text-[var(--t-muted)] tabular">
                            {age ? `${age} ago` : 'Just now'}
                          </div>
                        </div>
                      </div>

                      <div className="hidden text-right text-[13px] font-semibold text-ink tabular md:block">
                        {trade.sizeSol.toFixed(2)} SOL
                      </div>

                      <div className="hidden text-right text-[12px] font-normal text-[var(--t-muted)] tabular md:block">
                        {isBuy ? fmtPrice(trade.entryPrice) : `${fmtPrice(trade.entryPrice)} → ${fmtPrice(trade.exitPrice)}`}
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        {isBuy ? (
                          <div className="text-right tabular">
                            <div className="text-[13.5px] font-bold text-ink">{trade.sizeSol.toFixed(2)} SOL</div>
                            <div className="text-[11px] font-medium text-up">Buy</div>
                          </div>
                        ) : (
                          <>
                            <div className="text-right tabular">
                              <div className={`text-[13.5px] font-bold ${up ? 'text-up' : 'text-down'}`}>
                                {up ? '+' : ''}
                                {trade.pnlSol.toFixed(3)} SOL
                              </div>
                              <div className={`text-[11.5px] font-medium ${up ? 'text-up/85' : 'text-down/85'}`}>
                                {up ? '+' : ''}
                                {trade.pnlPct.toFixed(1)}%
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                onSharePnl?.(trade)
                              }}
                              title={`Share ${trade.symbol} PnL card`}
                              aria-label={`Share ${trade.symbol} PnL card`}
                              className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-[var(--t-border)] bg-[var(--t-well)] px-2.5 text-[11.5px] font-medium whitespace-nowrap text-ink transition-colors hover:border-[var(--t-border-strong)] hover:bg-[var(--t-hover)] active:scale-[0.98] md:hidden"
                            >
                              <Share2 className="h-3 w-3 text-[var(--t-muted)]" />
                              <span>Share</span>
                            </button>
                          </>
                        )}
                      </div>

                      <div className="hidden w-[88px] items-center justify-end md:flex">
                        {!isBuy && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onSharePnl?.(trade)
                            }}
                            title={`Share ${trade.symbol} PnL card`}
                            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--t-border)] bg-[var(--t-well)] px-2.5 text-[11.5px] font-medium whitespace-nowrap text-ink transition-colors hover:border-[var(--t-border-strong)] hover:bg-[var(--t-hover)] active:scale-[0.98]"
                          >
                            <Share2 className="h-3 w-3 text-[var(--t-muted)]" />
                            <span>Share</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      ) : (
        <AgentsInPool pool={pool} onOpenAgents={onOpenAgents} embedded />
      )}
      </div>
    </div>
  )
}
