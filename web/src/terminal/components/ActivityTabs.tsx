import React, { useState } from 'react'
import { Loader2, Lock } from 'lucide-react'

import { TradeTape } from './TradeTape'
import { useMarket } from '../../shared/context/MarketContext'
import type { EnrichedPosition, LivePool } from '../../shared/api/trenchApi'
import { fmtPrice } from '../../shared/data/tokens'

type Tab = 'trades' | 'positions'

function TokenAvatar({ src, symbol }: { src?: string | null; symbol: string }) {
  const [failed, setFailed] = useState(false)
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={symbol}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-8 w-8 shrink-0 rounded-full border border-black/[0.08] bg-paper object-cover"
      />
    )
  }
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-black/[0.08] bg-[#0a0a0a] font-mono text-[10px] font-semibold text-white">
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

/** Live CoinGecko swap tape and minimal institutional Open Positions ledger. */
export function ActivityTabs({
  pool,
  onPick,
  onPositionClosed,
}: {
  pool: LivePool
  onPick?: (poolAddress: string) => void
  onPositionClosed?: (kind: 'fill' | 'trap', text: string) => void
}) {
  const { portfolio, allPools, solPriceUsd, executeTrade } = useMarket()
  const rawPositions = portfolio?.positions ?? []
  const solPx = solPriceUsd > 0 ? solPriceUsd : 100

  // Keep the currently viewed token's position synced to live WebSocket price ticks
  const positions: EnrichedPosition[] = rawPositions.map((p) => {
    if (p.poolAddress !== pool.poolAddress || pool.price <= 0) return p
    const valueSol = (p.tokens * pool.price) / solPx
    const pnlSol = valueSol - p.costSol
    const pnlPct = p.costSol > 0 ? (pnlSol / p.costSol) * 100 : 0
    return {
      ...p,
      markPrice: pool.price,
      valueSol: Number(valueSol.toFixed(4)),
      pnlSol: Number(pnlSol.toFixed(3)),
      pnlPct: Number(pnlPct.toFixed(1)),
    }
  })

  const unrealizedSol = positions.reduce((acc, p) => acc + p.pnlSol, 0)
  const unrealizedUsd = unrealizedSol * solPx

  const [tab, setTab] = useState<Tab>('trades')
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'trades', label: 'Live trades' },
    { id: 'positions', label: 'Open positions', count: positions.length },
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
      const sellSol = Math.max(0.01, Number(((pos.valueSol * pct) / 100).toFixed(4)))
      const res = await executeTrade({ pool: targetPool, side: 'sell', amountSol: sellSol, slippagePct: 15 })
      if (res.ok) {
        onPositionClosed?.('fill', res.message || (pct === 100 ? `Closed ${pos.symbol}.` : `Sold 50% of ${pos.symbol}.`))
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
    <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-paper text-ink shadow-[0_2px_10px_-6px_rgba(0,0,0,0.06)]">
      {/* Header tabs */}
      <div className="flex items-center justify-between gap-4 border-b border-line pr-4">
        <div className="flex">
          {tabs.map((t) => {
            const active = tab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`-mb-px flex items-center gap-1.5 border-b-2 px-4 py-3 text-[13px] whitespace-nowrap transition-colors duration-150 ${
                  active ? 'border-ink font-semibold text-ink' : 'border-transparent text-mute hover:text-ink'
                }`}
              >
                <span>{t.label}</span>
                {t.count != null && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium tabular ${
                      active ? 'bg-black/[0.08] text-ink' : 'bg-black/[0.045] text-mute'
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {tab === 'positions' && positions.length > 0 && (
          <div className="hidden items-baseline gap-1.5 font-mono text-[11px] tabular sm:flex">
            <span className="text-black/45">Unrealized</span>
            <span className={`font-semibold ${unrealizedSol >= 0 ? 'text-up' : 'text-down'}`}>
              {unrealizedSol >= 0 ? '+' : ''}
              {unrealizedSol.toFixed(3)} SOL
            </span>
            <span className="text-[10.5px] text-black/40">
              {unrealizedUsd >= 0 ? '+' : '-'}
              {fmtUsdShort(unrealizedUsd)}
            </span>
          </div>
        )}
      </div>

      {tab === 'trades' ? (
        <TradeTape poolAddress={pool.poolAddress} symbol={pool.symbol} />
      ) : positions.length === 0 ? (
        <div className="px-4 py-12 text-center">
          <div className="text-[13px] font-medium text-ink">No open positions</div>
          <p className="mt-1 text-xs text-black/45">
            Buy {pool.symbol} to track your live entry, value, and gain or loss here.
          </p>
        </div>
      ) : (
        <div className="bg-white">
          {/* Minimal column header on desktop */}
          <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,1.05fr)_minmax(0,1fr)_auto] items-center gap-3 border-b border-black/[0.06] px-4 py-2 text-[10.5px] font-medium text-black/40 md:grid">
            <span>Asset</span>
            <span className="text-right">Value</span>
            <span className="text-right">Entry / Mark</span>
            <span className="text-right">Unrealized P&amp;L</span>
            <span className="w-[104px] text-right">Exit</span>
          </div>

          <div className="divide-y divide-black/[0.06]">
            {positions.map((p) => {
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
                  onClick={() => onPick?.(p.poolAddress)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onPick?.(p.poolAddress)
                    }
                  }}
                  className={`cursor-pointer px-4 py-3.5 transition-colors duration-150 ${
                    active ? 'bg-black/[0.018]' : 'hover:bg-black/[0.018]'
                  }`}
                >
                  {/* Desktop flat institutional ledger row */}
                  <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,1.05fr)_minmax(0,1fr)_auto] items-center gap-3 md:grid">
                    {/* Asset */}
                    <div className="flex min-w-0 items-center gap-2.5">
                      <TokenAvatar src={logoUrl} symbol={p.symbol} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[13px] font-semibold tracking-tight text-ink">
                            {p.symbol}
                          </span>
                          {active && (
                            <span
                              title="Currently viewing"
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-ink"
                            />
                          )}
                          {p.locked && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-down">
                              <Lock className="h-2.5 w-2.5" /> Locked
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[10.5px] text-black/45 tabular">
                          {fmtQty(p.tokens)} {p.symbol}
                          {age ? ` · ${age}` : ''}
                        </div>
                      </div>
                    </div>

                    {/* Value */}
                    <div className="text-right font-mono tabular">
                      <div className="text-[12.5px] font-semibold text-ink">{p.valueSol.toFixed(3)} SOL</div>
                      <div className="mt-0.5 text-[10.5px] text-black/45">{fmtUsdShort(valUsd)}</div>
                    </div>

                    {/* Entry / Mark */}
                    <div className="text-right font-mono tabular">
                      <div className="text-[12px] text-ink">{fmtPrice(p.entryPrice)}</div>
                      <div className="mt-0.5 text-[10.5px] text-black/45">{fmtPrice(p.markPrice)}</div>
                    </div>

                    {/* Unrealized P&L */}
                    <div className="text-right font-mono tabular">
                      <div className={`text-[12.5px] font-semibold ${up ? 'text-up' : 'text-down'}`}>
                        {up ? '+' : ''}
                        {p.pnlSol.toFixed(3)} SOL
                      </div>
                      <div className={`mt-0.5 text-[10.5px] ${up ? 'text-up/85' : 'text-down/85'}`}>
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
                          className="inline-flex h-7 items-center justify-center rounded-lg border border-black/[0.1] bg-white px-2 font-mono text-[10.5px] font-medium text-black/65 transition-colors hover:border-black/30 hover:text-ink disabled:opacity-40"
                        >
                          {closing50 ? <Loader2 className="h-3 w-3 animate-spin" /> : '50%'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={anyBusy}
                        onClick={(e) => void handleExitPosition(e, p, 100)}
                        className={`inline-flex h-7 items-center justify-center rounded-lg border px-2.5 font-mono text-[10.5px] font-medium transition-colors disabled:opacity-40 ${
                          p.locked
                            ? 'border-down/30 text-down hover:bg-down hover:text-white'
                            : 'border-black/[0.12] bg-white text-ink hover:border-down hover:bg-down hover:text-white'
                        }`}
                      >
                        {closing100 ? <Loader2 className="h-3 w-3 animate-spin" /> : p.locked ? 'Inspect' : 'Close'}
                      </button>
                    </div>
                  </div>

                  {/* Mobile minimal flat row */}
                  <div className="md:hidden">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <TokenAvatar src={logoUrl} symbol={p.symbol} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[13px] font-semibold text-ink">{p.symbol}</span>
                            {active && <span className="h-1.5 w-1.5 rounded-full bg-ink" />}
                            {p.locked && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-down">
                                <Lock className="h-2.5 w-2.5" /> Locked
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 font-mono text-[10.5px] text-black/45 tabular">
                            {fmtQty(p.tokens)} {p.symbol}
                            {age ? ` · ${age}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right font-mono tabular">
                        <div className="text-[13px] font-semibold text-ink">
                          {p.valueSol.toFixed(3)} SOL{' '}
                          <span className="text-[10.5px] font-normal text-black/45">{fmtUsdShort(valUsd)}</span>
                        </div>
                        <div className={`mt-0.5 text-[11px] font-semibold ${up ? 'text-up' : 'text-down'}`}>
                          {up ? '+' : ''}
                          {p.pnlSol.toFixed(3)} SOL ({up ? '+' : ''}
                          {p.pnlPct.toFixed(1)}%)
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2 pl-[42px]">
                      <span className="truncate font-mono text-[10.5px] text-black/45 tabular">
                        {fmtPrice(p.entryPrice)} → {fmtPrice(p.markPrice)}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {!p.locked && (
                          <button
                            type="button"
                            disabled={anyBusy}
                            onClick={(e) => void handleExitPosition(e, p, 50)}
                            className="inline-flex h-7 items-center justify-center rounded-lg border border-black/[0.1] bg-white px-2 font-mono text-[10.5px] font-medium text-black/65 transition-colors hover:border-black/30 hover:text-ink disabled:opacity-40"
                          >
                            {closing50 ? <Loader2 className="h-3 w-3 animate-spin" /> : '50%'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={anyBusy}
                          onClick={(e) => void handleExitPosition(e, p, 100)}
                          className={`inline-flex h-7 items-center justify-center rounded-lg border px-2.5 font-mono text-[10.5px] font-medium transition-colors disabled:opacity-40 ${
                            p.locked
                              ? 'border-down/30 text-down hover:bg-down hover:text-white'
                              : 'border-black/[0.12] bg-white text-ink hover:border-down hover:bg-down hover:text-white'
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
      )}
    </div>
  )
}
