import React, { useCallback, useEffect, useId, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Loader2, ShieldAlert, SlidersHorizontal } from 'lucide-react'

import { useMarket } from '../../shared/context/MarketContext'
import type { ClosedTrade, EnrichedPosition, LivePool } from '../../shared/api/trenchApi'
import { fmtPrice } from '../../shared/data/tokens'
import type { HoneypotEvent } from './HoneypotModal'

export type TradePanelCommand = {
  seq: number
  kind: 'set_size' | 'quick_sell'
  value: number
  side?: 'buy' | 'sell'
}

const EASE = [0.22, 1, 0.36, 1] as const

/**
 * Light-native trade ticket wired to the live paper-trading engine and AI Coach actions.
 */
export function TradePanel({
  pool,
  livePosition,
  externalCommand,
  embedded = false,
  sheetMode = false,
  initialSide = 'buy',
  onOrderChange,
  onFill,
  onTrap,
  onHoneypot,
  onAutopsy,
}: {
  pool: LivePool
  livePosition?: EnrichedPosition
  externalCommand?: TradePanelCommand | null
  embedded?: boolean
  sheetMode?: boolean
  initialSide?: 'buy' | 'sell'
  onOrderChange?: (state: { sol: number; impact: number }) => void
  onFill?: (
    text: string,
    fill: { side: 'buy' | 'sell'; sol: number; market: boolean; impactPct: number; pnlSol?: number; pnlPct?: number },
  ) => void
  onTrap?: (text: string) => void
  onHoneypot?: (event: HoneypotEvent) => void
  onAutopsy?: (trade: ClosedTrade) => void
}) {
  const { portfolio, solPriceUsd, executeTrade } = useMarket()
  const position = livePosition ?? portfolio?.positions.find((p) => p.poolAddress === pool.poolAddress)
  const [side, setSide] = useState<'buy' | 'sell'>(initialSide)
  const [amount, setAmount] = useState(() =>
    initialSide === 'sell' ? (position ? position.valueSol.toFixed(2) : '0') : '1',
  )
  const [slip, setSlip] = useState(5)
  const [details, setDetails] = useState(false)
  const [busy, setBusy] = useState(false)

  const solPx = solPriceUsd > 0 ? solPriceUsd : 100
  const sol = Math.max(0, parseFloat(amount) || 0)
  const reserveSol = Math.max(1, pool.reserveUsd / 2 / solPx)
  const impact = sol > 0 ? (sol / (reserveSol + sol)) * 100 : 0
  const priceInSol = pool.price / solPx
  const avg = pool.price * (1 + impact / 100)
  const tokens = sol > 0 && priceInSol > 0 ? (sol / priceInSol) * (1 - impact / 100) : 0
  const solOut = sol * (1 - impact / 100) * (1 - 0.0025)
  const blocked = impact > slip
  const impactTone =
    impact > 10
      ? { text: 'text-down', bar: 'bg-down', dot: 'bg-down' }
      : impact > 2
        ? { text: 'text-caution', bar: 'bg-warn', dot: 'bg-warn' }
        : { text: 'text-up', bar: 'bg-up', dot: 'bg-up' }
  const isBuy = side === 'buy'
  const maxSol = isBuy ? (portfolio?.balanceSol ?? 100) : (position?.valueSol ?? 0)
  const sliderPct = maxSol > 0 ? Math.min(100, Math.max(0, Math.round((sol / maxSol) * 100))) : 0

  const applyPct = useCallback(
    (pct: number) => {
      if (maxSol <= 0 || pct <= 0) {
        setAmount('0')
        return
      }
      const raw = (maxSol * pct) / 100
      const decimals = raw < 1 ? 3 : 2
      setAmount(String(Number(raw.toFixed(decimals))))
    },
    [maxSol],
  )

  useEffect(() => {
    onOrderChange?.({ sol, impact })
  }, [sol, impact, onOrderChange])

  const pickSide = (s: 'buy' | 'sell') => {
    setSide(s)
    setAmount(s === 'buy' ? '1' : position ? position.valueSol.toFixed(2) : '0')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'b') pickSide('buy')
      else if (k === 's') pickSide('sell')
      else if (k === '1') applyPct(25)
      else if (k === '2') applyPct(50)
      else if (k === '3') applyPct(75)
      else if (k === '4') applyPct(100)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const runOrder = useCallback(
    async (execSide: 'buy' | 'sell', execSol: number, maxSlip = slip) => {
      if (busy || execSol <= 0) return
      setBusy(true)
      try {
        const res = await executeTrade({ pool, side: execSide, amountSol: execSol, slippagePct: maxSlip })
        if (!res.ok) {
          if (res.trapped) {
            onHoneypot?.({
              symbol: res.symbol || pool.symbol,
              lockedSol: res.lockedSol ?? position?.costSol ?? execSol,
              solPriceUsd: solPx,
              gtScore: res.gtScore ?? pool.gtScore,
              buysH1: res.buysH1 ?? pool.buysH1,
              sellsH1: res.sellsH1 ?? pool.sellsH1,
              liq: res.liq ?? pool.liq,
              message: res.error || 'Honeypot triggered.',
            })
          } else {
            onTrap?.(res.error || 'Order reverted.')
          }
        } else {
          onFill?.(res.message || `${execSide === 'buy' ? 'Bought' : 'Sold'} ${pool.symbol}.`, {
            side: execSide,
            sol: execSol,
            market: true,
            impactPct: res.impactPct ?? impact,
            pnlSol: res.pnlSol,
            pnlPct: res.pnlPct,
          })
          if (execSide === 'sell' && res.closedTrade?.autopsy) {
            onAutopsy?.(res.closedTrade)
          }
        }
      } catch (err) {
        onTrap?.(err instanceof Error ? err.message : 'Trade execution failed.')
      } finally {
        setBusy(false)
      }
    },
    [busy, executeTrade, onAutopsy, onFill, onHoneypot, onTrap, pool, position?.costSol, slip, solPx],
  )

  const submit = () => {
    if (blocked || sol === 0) return
    void runOrder(side, sol)
  }

  const quickSellPct = useCallback(
    (pct: number) => {
      if (!position) return
      const sellVal = Math.max(0.01, Number(((position.valueSol * pct) / 100).toFixed(3)))
      void runOrder('sell', sellVal, Math.max(slip, 15))
    },
    [position, runOrder, slip],
  )

  // Execute one-click AI Coach or AMM Book commands (apply size/side or instant profit/stop exit)
  useEffect(() => {
    if (!externalCommand) return
    if (externalCommand.kind === 'set_size') {
      setSide(externalCommand.side ?? 'buy')
      setAmount(String(externalCommand.value))
    } else if (externalCommand.kind === 'quick_sell') {
      quickSellPct(externalCommand.value)
    }
  }, [externalCommand?.seq])

  const solGradId = useId()
  const usdEquivalent = sol * solPx

  return (
    <div
      className={
        embedded || sheetMode
          ? 'flex h-full flex-col bg-paper text-ink'
          : 'overflow-hidden rounded-2xl border border-black/[0.08] bg-paper text-ink shadow-[0_6px_24px_-14px_rgba(0,0,0,0.09)]'
      }
    >
      {/* Header: omitted in mobile bottom sheet, DEX Trade tab bar when embedded, or standalone coin header */}
      {sheetMode ? null : embedded ? (
        <div className="flex h-[42px] shrink-0 items-center justify-between gap-2 border-b border-line px-3.5">
          <div className="flex h-full items-stretch gap-4">
            <span className="relative flex items-center text-[12.5px] font-semibold text-ink">
              Trade
              <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-ink" />
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-md bg-black/[0.045] px-2 py-0.5 font-mono text-[10px] font-medium text-black/55 uppercase">
              Market
            </span>
            <button
              type="button"
              onClick={() => setDetails((d) => !d)}
              title="Adjust max slippage and fill settings"
              className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                blocked
                  ? 'border-amber-400/60 bg-amber-50 text-amber-700'
                  : details
                    ? 'border-black/20 bg-black/[0.06] text-ink'
                    : 'border-black/[0.08] bg-white text-black/55 hover:border-black/25 hover:text-ink'
              }`}
            >
              <SlidersHorizontal className="h-2.5 w-2.5" />
              {slip}%
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            {pool.imageUrl ? (
              <img
                src={pool.imageUrl}
                alt={pool.symbol}
                className="h-5 w-5 shrink-0 rounded-full border border-black/10 object-cover"
              />
            ) : (
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink font-mono text-[9px] font-bold text-paper">
                {pool.symbol.slice(0, 2).toUpperCase()}
              </span>
            )}
            <span className="truncate text-[13.5px] font-semibold tracking-tight">Trade {pool.symbol}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-md bg-black/[0.045] px-2 py-0.5 font-mono text-[10px] font-medium text-black/55 uppercase">
              Market
            </span>
            <button
              type="button"
              onClick={() => setDetails((d) => !d)}
              title="Adjust max slippage and fill settings"
              className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                blocked
                  ? 'border-amber-400/60 bg-amber-50 text-amber-700'
                  : details
                    ? 'border-black/20 bg-black/[0.06] text-ink'
                    : 'border-black/[0.07] bg-white text-black/55 hover:border-black/20 hover:text-ink'
              }`}
            >
              <SlidersHorizontal className="h-2.5 w-2.5" />
              {slip}%
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 flex-col justify-between p-3.5 lg:p-4">
        <div>
          {/* MEXC-inspired emerald/coral segmented Buy / Sell pill */}
          <div
            role="tablist"
            aria-label="Order side"
            className="relative grid grid-cols-2 rounded-full bg-[#f3f3f4] p-1 text-[13px] font-semibold"
          >
            {(['buy', 'sell'] as const).map((s) => {
              const active = side === s
              const activeBg = s === 'buy' ? 'bg-up' : 'bg-down'
              return (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => pickSide(s)}
                  className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full py-2 capitalize transition-colors duration-150 ${
                    active ? 'text-white' : 'text-black/50 hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="trade-side-pill"
                      transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                      className={`absolute inset-0 -z-10 rounded-full shadow-xs ${activeBg}`}
                    />
                  )}
                  <span>{s}</span>
                  <kbd
                    className={`hidden rounded border px-1 font-sans text-[9px] leading-tight font-medium lg:inline ${
                      active ? 'border-white/25 text-white/75' : 'border-current/15 opacity-50'
                    }`}
                  >
                    {s === 'buy' ? 'B' : 'S'}
                  </kbd>
                </button>
              )
            })}
          </div>

          {/* Sheet mode compact Market + Slippage row right below the Buy/Sell pill */}
          {sheetMode && (
            <div className="mt-3 flex items-center justify-between gap-2 border-b border-line/70 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="relative pb-0.5 text-[12.5px] font-semibold text-ink">
                  Market
                  <span className="absolute inset-x-0 -bottom-[11px] h-[2px] rounded-full bg-ink" />
                </span>
                <span className="font-mono text-[11px] text-black/45">
                  {pool.symbol}/SOL
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetails((d) => !d)}
                title="Adjust max slippage and fill settings"
                className={`flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-medium transition-colors ${
                  blocked
                    ? 'border-amber-400/60 bg-amber-50 text-amber-700'
                    : details
                      ? 'border-black/20 bg-black/[0.06] text-ink'
                      : 'border-black/[0.08] bg-white text-black/55 hover:border-black/25 hover:text-ink'
                }`}
              >
                <SlidersHorizontal className="h-2.5 w-2.5" />
                {slip}% slip
              </button>
            </div>
          )}

          {/* Amount input well with live USD readout + Max button + Solana badge */}
          <div className="mt-3.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <label htmlFor="trade-amount-input" className="font-medium text-black/50">
                {isBuy ? 'Amount (SOL)' : 'Sell value (SOL)'}
              </label>
              <div className="flex items-center gap-1.5 font-mono text-black/50 tabular">
                <span>
                  {isBuy
                    ? `Avail ${(portfolio?.balanceSol ?? 100).toFixed(2)} SOL`
                    : `Hold ${position ? `${position.valueSol.toFixed(2)} SOL` : '0 SOL'}`}
                </span>
                <button
                  type="button"
                  disabled={maxSol <= 0}
                  onClick={() => applyPct(100)}
                  className="rounded-md bg-black/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-ink transition-colors hover:bg-black/10 disabled:opacity-35"
                >
                  Max
                </button>
              </div>
            </div>

            <div className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-black/[0.08] bg-[#fafafa] px-3 py-2 transition-all focus-within:border-[#0a0a0a]/35 focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(10,10,10,0.04)]">
              <div className="min-w-0 flex-1">
                <input
                  id="trade-amount-input"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                  inputMode="decimal"
                  placeholder="0"
                  className="w-full bg-transparent font-mono text-[20px] leading-tight font-semibold tracking-tight text-ink tabular outline-none placeholder:text-black/25"
                />
                <div className="mt-0.5 font-mono text-[10.5px] text-black/45 tabular">
                  {sol > 0
                    ? `≈ $${usdEquivalent.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : '$0.00'}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-black/[0.07] bg-white py-1 pr-2.5 pl-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <SolanaBadgeIcon gradId={solGradId} />
                <span className="font-mono text-[11.5px] font-semibold text-ink">SOL</span>
              </div>
            </div>
          </div>

          {/* Interactive 0% - 100% sizing slider */}
          <div className="mt-3 px-0.5">
            <div className="relative flex h-5 items-center">
              <div className="h-1 w-full rounded-full bg-black/[0.08]" />
              <div
                className="pointer-events-none absolute left-0 h-1 rounded-full bg-ink transition-[width] duration-75"
                style={{ width: `${sliderPct}%` }}
              />
              {[0, 25, 50, 75, 100].map((stop) => (
                <span
                  key={stop}
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border transition-colors ${
                    sliderPct >= stop ? 'border-ink bg-ink' : 'border-black/15 bg-white'
                  }`}
                  style={{ left: `${stop}%` }}
                />
              ))}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-ink shadow-[0_1px_4px_rgba(0,0,0,0.28)] transition-[left] duration-75"
                style={{ left: `${sliderPct}%` }}
              />
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={sliderPct}
                disabled={maxSol <= 0}
                onChange={(e) => applyPct(Number(e.target.value))}
                aria-label={`${isBuy ? 'Buy' : 'Sell'} percentage of balance`}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
              />
            </div>
            <div className="mt-1 flex items-center justify-between font-mono text-[10px] tabular">
              {[0, 25, 50, 75, 100].map((stop) => (
                <button
                  key={stop}
                  type="button"
                  disabled={maxSol <= 0}
                  onClick={() => applyPct(stop)}
                  className={`transition-colors disabled:opacity-40 ${
                    sliderPct === stop ? 'font-semibold text-ink' : 'text-black/45 hover:text-ink'
                  }`}
                >
                  {stop}%
                </button>
              ))}
            </div>
          </div>

          {/* Clean output estimate row */}
          <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl border border-black/[0.06] bg-[#fafafa] px-3 py-2.5">
            <span className="text-[11px] font-medium text-black/50">Est. receive</span>
            <span className="font-mono text-[13.5px] font-semibold text-ink tabular">
              {isBuy ? `${fmtQty(tokens)} ${pool.symbol}` : `${solOut.toFixed(3)} SOL`}
            </span>
          </div>

          {pool.risk === 'trap' && (
            <p className="mt-2.5 flex gap-2 rounded-xl border border-down/25 bg-down/[0.07] px-3 py-2 text-[11px] leading-snug text-down">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              High-risk / honeypot signature detected. Buys fill, but sells will lock on chain.
            </p>
          )}
          {blocked && sol > 0 && (
            <p className="mt-2.5 rounded-xl border border-amber-400/40 bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-700">
              Impact exceeds your {slip}% slippage limit. Trade smaller or raise slippage in Details.
            </p>
          )}

          {/* Primary execute CTA: minimalistic obsidian button with subtle emerald/coral touch */}
          <button
            type="button"
            onClick={submit}
            disabled={busy || sol === 0 || blocked || (!isBuy && !position)}
            className="group relative mt-3.5 flex h-11 w-full items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#0b0b0d] px-4 text-[13px] font-semibold tracking-tight text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_1px_2px_rgba(0,0,0,0.12)] transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#151518] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_8px_18px_-12px_rgba(0,0,0,0.5)] active:translate-y-0 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 disabled:hover:bg-[#0b0b0d] disabled:hover:shadow-none"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/[0.09] to-transparent opacity-0 transition-all duration-500 ease-out group-hover:left-[120%] group-hover:opacity-100 group-disabled:hidden"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 bottom-0 h-px opacity-75"
              style={{
                background: isBuy
                  ? 'linear-gradient(90deg, transparent, rgba(20, 241, 149, 0.75), transparent)'
                  : 'linear-gradient(90deg, transparent, rgba(229, 56, 59, 0.8), transparent)',
              }}
            />

            <span className="relative z-10 flex items-center gap-2">
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-white/80" />
                  <span>Executing fill...</span>
                </>
              ) : !isBuy && !position ? (
                <span className="text-white/75">No {pool.symbol} to sell</span>
              ) : sol > 0 ? (
                <>
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isBuy
                        ? 'bg-[#14f195] shadow-[0_0_6px_rgba(20,241,149,0.85)]'
                        : 'bg-[#ff5a5f] shadow-[0_0_6px_rgba(229,56,59,0.85)]'
                    }`}
                  />
                  <span>
                    {isBuy ? 'Buy' : 'Sell'} {pool.symbol}
                  </span>
                  <span
                    className={`rounded-md bg-white/[0.08] px-2 py-0.5 font-mono text-[11px] font-medium tabular ${
                      isBuy ? 'text-[#14f195]' : 'text-[#ff7b7e]'
                    }`}
                  >
                    {fmtSolShort(sol)} SOL
                  </span>
                </>
              ) : (
                <span className="text-white/70">Enter amount</span>
              )}
            </span>
          </button>

          {/* Price impact & fill details strip */}
          <button
            type="button"
            onClick={() => setDetails(!details)}
            className="mt-2.5 flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1 text-[11px] transition-colors duration-150 hover:bg-black/[0.03]"
            aria-expanded={details}
          >
            <span className="flex items-center gap-1.5">
              <span className={`h-1.5 w-1.5 rounded-full ${impactTone.dot}`} />
              <span className="text-black/50">Price impact</span>
              <span className={`font-mono font-semibold tabular ${impactTone.text}`}>{impact.toFixed(2)}%</span>
            </span>
            <span className="flex items-center gap-1 font-medium text-black/45">
              Details
              <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-150 ${details ? 'rotate-180' : ''}`} />
            </span>
          </button>

          {(details || impact > 2) && (
            <div className="mt-1 px-1">
              <div className="h-1 overflow-hidden rounded-full bg-black/[0.07]">
                <div
                  className={`h-full rounded-full transition-[width] duration-200 ease-out ${impactTone.bar}`}
                  style={{ width: `${Math.max(sol > 0 ? 5 : 0, Math.min(100, impact * 4))}%` }}
                />
              </div>
            </div>
          )}

          <AnimatePresence initial={false}>
            {details && (
              <motion.dl
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE }}
                className="overflow-hidden"
              >
                <div className="mt-2 space-y-2 border-t border-black/[0.06] pt-2 text-[11px]">
                  <Row k="Avg fill price" v={fmtPrice(avg)} />
                  <Row k="Pool fee" v="0.25%" />
                  <div className="flex items-center justify-between">
                    <dt className="text-mute">Max slippage</dt>
                    <dd className="flex gap-1">
                      {[1, 5, 15, 30].map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSlip(s)}
                          className={`rounded-md px-2 py-0.5 font-mono transition-colors duration-150 ${
                            slip === s ? 'bg-ink text-paper' : 'text-mute hover:text-ink'
                          }`}
                        >
                          {s}%
                        </button>
                      ))}
                    </dd>
                  </div>
                </div>
              </motion.dl>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-mute">{k}</dt>
      <dd className="font-mono text-ink tabular">{v}</dd>
    </div>
  )
}

function fmtQty(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return Math.round(n).toLocaleString('en-US')
  return n.toFixed(n >= 1 ? 2 : 4)
}

function fmtSolShort(n: number) {
  if (n >= 100) return n.toFixed(1)
  if (n >= 1) return String(Number(n.toFixed(2)))
  return String(Number(n.toFixed(3)))
}

function SolanaBadgeIcon({ gradId }: { gradId: string }) {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0a0a0a]">
      <svg viewBox="0 0 397.7 311.7" className="h-2.5 w-2.5" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="360.88" y1="351.46" x2="141.21" y2="-69.29" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#00FFA3" />
            <stop offset="0.5" stopColor="#03E1FF" />
            <stop offset="1" stopColor="#DC1FFF" />
          </linearGradient>
        </defs>
        <path
          fill={`url(#${gradId})`}
          d="M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7z"
        />
        <path
          fill={`url(#${gradId})`}
          d="M64.6 3.8C67.1 1.4 70.4 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8z"
        />
        <path
          fill={`url(#${gradId})`}
          d="M333.1 120.1c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-62.7-62.7z"
        />
      </svg>
    </span>
  )
}
