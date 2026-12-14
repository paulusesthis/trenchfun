import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, Loader2, Pencil, ShieldAlert, SlidersHorizontal, Wallet } from 'lucide-react'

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
const DEFAULT_BUY_PRESETS: [number, number, number, number] = [0.1, 0.5, 1, 5]
const BUY_PRESETS_KEY = 'trenchfun:buy_presets_v1'
const SELL_PCT_PRESETS = [25, 50, 75, 100] as const

function loadBuyPresets(): [number, number, number, number] {
  try {
    const raw = window.localStorage.getItem(BUY_PRESETS_KEY)
    if (!raw) return DEFAULT_BUY_PRESETS
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length === 4) {
      const nums = parsed.map((v, idx) => {
        const n = Number(v)
        return Number.isFinite(n) && n > 0 && n <= 1000 ? Number(n.toFixed(3)) : DEFAULT_BUY_PRESETS[idx]
      })
      return [nums[0], nums[1], nums[2], nums[3]]
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_BUY_PRESETS
}

function saveBuyPresets(presets: [number, number, number, number]) {
  try {
    window.localStorage.setItem(BUY_PRESETS_KEY, JSON.stringify(presets))
  } catch {
    // Ignore storage errors
  }
}

/**
 * Axiom-inspired quick-swap panel wired to the live paper-trading engine and AI Coach.
 * Buy is denominated in SOL with quick SOL presets; Sell is denominated in token quantity with % presets.
 */
export function TradePanel({
  pool,
  livePosition,
  externalCommand,
  onCommandConsumed,
  embedded = false,
  sheetMode = false,
  initialSide = 'buy',
  onOrderChange,
  onFill,
  onTrap,
  onHoneypot,
  onCloseTrade,
}: {
  pool: LivePool
  livePosition?: EnrichedPosition
  externalCommand?: TradePanelCommand | null
  onCommandConsumed?: (seq: number) => void
  embedded?: boolean
  sheetMode?: boolean
  initialSide?: 'buy' | 'sell'
  onOrderChange?: (state: { sol: number; impact: number; userEdited: boolean }) => void
  onFill?: (
    text: string,
    fill: { side: 'buy' | 'sell'; sol: number; market: boolean; impactPct: number; pnlSol?: number; pnlPct?: number },
  ) => void
  onTrap?: (text: string) => void
  onHoneypot?: (event: HoneypotEvent) => void
  onCloseTrade?: (trade: ClosedTrade) => void
}) {
  const { portfolio, solPriceUsd, executeTrade } = useMarket()
  const position = livePosition ?? portfolio?.positions.find((p) => p.poolAddress === pool.poolAddress)
  const [side, setSide] = useState<'buy' | 'sell'>(initialSide)
  const [amount, setAmount] = useState(() =>
    initialSide === 'sell' ? (position ? fmtTokenInput(position.tokens) : '0') : '1',
  )
  const [orderEdited, setOrderEdited] = useState(false)
  const [slip, setSlip] = useState(5)
  const [slipDraft, setSlipDraft] = useState('5')
  const [details, setDetails] = useState(false)
  const [busy, setBusy] = useState(false)
  const [buyPresets, setBuyPresets] = useState<[number, number, number, number]>(() => loadBuyPresets())
  const [editingPresets, setEditingPresets] = useState(false)
  const [presetDrafts, setPresetDrafts] = useState<[string, string, string, string]>(() => [
    String(DEFAULT_BUY_PRESETS[0]),
    String(DEFAULT_BUY_PRESETS[1]),
    String(DEFAULT_BUY_PRESETS[2]),
    String(DEFAULT_BUY_PRESETS[3]),
  ])

  const openPresetEditor = () => {
    setPresetDrafts([
      String(buyPresets[0]),
      String(buyPresets[1]),
      String(buyPresets[2]),
      String(buyPresets[3]),
    ])
    setEditingPresets(true)
  }

  const commitPresetEditor = () => {
    const next = presetDrafts.map((raw, idx) => {
      const n = parseFloat(raw)
      if (!Number.isFinite(n) || n <= 0) return buyPresets[idx]
      const clamped = Math.min(1000, Math.max(0.001, n))
      return Number(clamped.toFixed(3))
    }) as [number, number, number, number]
    setBuyPresets(next)
    saveBuyPresets(next)
    setEditingPresets(false)
  }

  const isBuy = side === 'buy'
  const isDrainedPool = pool.reserveUsd < 500
  const solPx = solPriceUsd > 0 ? solPriceUsd : 100
  const priceInSol = pool.price / solPx
  const inputVal = Math.max(0, parseFloat(amount) || 0)
  // Buy input is denominated in SOL; Sell input is denominated in token quantity
  const sellTokens = isBuy ? 0 : inputVal
  const sol = isBuy ? inputVal : sellTokens * priceInSol
  const reserveSol = pool.reserveUsd > 0 ? Math.max(0.05, pool.reserveUsd / 2 / solPx) : 0
  const impact = sol > 0 ? (reserveSol > 0 ? (sol / (reserveSol + sol)) * 100 : 100) : 0
  const avg = isBuy
    ? pool.price * (1 + impact / 100)
    : isDrainedPool
      ? 0
      : pool.price * (1 - Math.min(0.995, impact / 100))
  const tokensOut = sol > 0 && priceInSol > 0 ? (sol / priceInSol) * (1 - impact / 100) * (1 - 0.0025) : 0
  const solOut = isDrainedPool ? 0 : sol * (1 - Math.min(0.995, impact / 100)) * (1 - 0.0025)
  const slippageExceeded = impact > slip
  const buyBlocked = isBuy && (isDrainedPool || slippageExceeded)
  const highImpactSell = !isBuy && (isDrainedPool || slippageExceeded)
  const blocked = buyBlocked
  const impactTone =
    impact > 10
      ? { text: 'text-down', dot: 'bg-down' }
      : impact > 2
        ? { text: 'text-caution', dot: 'bg-warn' }
        : { text: 'text-up', dot: 'bg-up' }
  const portfolioReady = portfolio !== null
  const maxBuySol = portfolio?.balanceSol ?? 0
  const maxSellTokens = position?.tokens ?? 0
  const overBalance =
    portfolioReady && (isBuy ? sol > maxBuySol + 0.0001 : position ? sellTokens > position.tokens * 1.0005 : false)

  const applyBuyPreset = useCallback((val: number) => {
    setOrderEdited(true)
    setAmount(String(val))
  }, [])

  const applySellPct = useCallback(
    (pct: number) => {
      setOrderEdited(true)
      if (maxSellTokens <= 0 || pct <= 0) {
        setAmount('0')
        return
      }
      setAmount(fmtTokenInput((maxSellTokens * pct) / 100))
    },
    [maxSellTokens],
  )

  useEffect(() => {
    setOrderEdited(false)
  }, [pool.poolAddress])

  useEffect(() => {
    onOrderChange?.({ sol, impact, userEdited: orderEdited })
  }, [sol, impact, orderEdited, onOrderChange])

  const pickSide = (s: 'buy' | 'sell') => {
    setSide(s)
    setEditingPresets(false)
    setOrderEdited(false)
    setAmount(s === 'buy' ? String(buyPresets[2] ?? 1) : position ? fmtTokenInput(position.tokens) : '0')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'b') pickSide('buy')
      else if (k === 's') pickSide('sell')
      else if (k === '1') (isBuy ? applyBuyPreset(buyPresets[0]) : applySellPct(SELL_PCT_PRESETS[0]))
      else if (k === '2') (isBuy ? applyBuyPreset(buyPresets[1]) : applySellPct(SELL_PCT_PRESETS[1]))
      else if (k === '3') (isBuy ? applyBuyPreset(buyPresets[2]) : applySellPct(SELL_PCT_PRESETS[2]))
      else if (k === '4') (isBuy ? applyBuyPreset(buyPresets[3]) : applySellPct(SELL_PCT_PRESETS[3]))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const runOrder = useCallback(
    async (execSide: 'buy' | 'sell', execSol: number, maxSlip = slip, forceExit = false) => {
      if (busy || execSol <= 0) return
      setBusy(true)
      try {
        const res = await executeTrade({ pool, side: execSide, amountSol: execSol, slippagePct: maxSlip, forceExit })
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
            onTrap?.(res.error || 'Swap reverted.')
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
          if (execSide === 'sell') {
            setAmount('0')
            if (res.closedTrade) {
              onCloseTrade?.(res.closedTrade)
            }
          }
        }
      } catch (err) {
        onTrap?.(err instanceof Error ? err.message : 'Swap execution failed.')
      } finally {
        setBusy(false)
      }
    },
    [busy, executeTrade, impact, onCloseTrade, onFill, onHoneypot, onTrap, pool, position?.costSol, slip, solPx],
  )

  const submit = () => {
    if (blocked || overBalance) return
    if (isBuy) {
      if (inputVal <= 0) return
      void runOrder('buy', sol)
    } else if (position && position.tokens > 0) {
      if (isDrainedPool) {
        const execSol = Math.max(0.01, position.costSol)
        void runOrder('sell', execSol, 100, true)
        return
      }
      if (inputVal <= 0) return
      const sellRatio = Math.min(1, sellTokens / position.tokens)
      // When selling >= 99.9% of holdings, pad slightly so live price ticks never leave dust
      const execSol = sellRatio >= 0.999 ? Math.max(sol, position.valueSol * 1.005) : sol
      void runOrder('sell', execSol, slip, highImpactSell)
    }
  }

  const quickSellPct = useCallback(
    (pct: number) => {
      if (!position) return
      const sellVal = isDrainedPool
        ? Math.max(0.01, position.costSol)
        : pct >= 100
          ? Math.max(0.01, Number((position.valueSol * 1.005).toFixed(4)))
          : Math.max(0.01, Number(((position.valueSol * pct) / 100).toFixed(4)))
      void runOrder('sell', sellVal, isDrainedPool ? 100 : Math.max(slip, 15), true)
    },
    [isDrainedPool, position, runOrder, slip],
  )

  // Execute one-click AI Coach commands once, then immediately mark consumed so remounts never replay them
  const consumedSeqRef = useRef<number | null>(null)
  useEffect(() => {
    if (!externalCommand || consumedSeqRef.current === externalCommand.seq) return
    consumedSeqRef.current = externalCommand.seq
    onCommandConsumed?.(externalCommand.seq)
    if (externalCommand.kind === 'set_size') {
      const nextSide = externalCommand.side ?? 'buy'
      setSide(nextSide)
      setOrderEdited(false)
      if (nextSide === 'sell' && priceInSol > 0) {
        setAmount(fmtTokenInput(externalCommand.value / priceInSol))
      } else {
        setAmount(String(externalCommand.value))
      }
    } else if (externalCommand.kind === 'quick_sell') {
      quickSellPct(externalCommand.value)
    }
  }, [externalCommand?.seq])

  const solGradId = useId()
  const usdEquivalent = isBuy ? sol * solPx : sellTokens * pool.price

  const activeSellPct =
    !isBuy && maxSellTokens > 0
      ? SELL_PCT_PRESETS.find((pct) => Math.abs((sellTokens / maxSellTokens) * 100 - pct) < 1.2) ?? null
      : null

  return (
    <div
      className={
        embedded || sheetMode
          ? 'flex h-full flex-col bg-paper text-ink'
          : 'overflow-hidden rounded-[10px] border border-[var(--t-border)] bg-paper text-ink'
      }
    >
      <div className="flex flex-1 flex-col p-4">
        {/* Axiom-style Buy / Sell segmented box */}
        <div
          role="tablist"
          aria-label="Swap side"
          className="grid grid-cols-2 rounded-[10px] border border-[var(--t-border)] bg-[var(--t-well-alt)] p-[3px] text-[14.5px] font-bold"
        >
          {(['buy', 'sell'] as const).map((s) => {
            const active = side === s
            const activeStyle =
              s === 'buy'
                ? 'bg-[#2fe3a0] text-[#0a0a0a] shadow-[0_1px_2px_rgba(0,0,0,0.12)]'
                : 'bg-[#f24957] text-white shadow-[0_1px_2px_rgba(0,0,0,0.14)]'
            return (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => pickSide(s)}
                className={`flex h-10 items-center justify-center rounded-[7px] capitalize tracking-[-0.015em] transition-colors duration-150 ${
                  active ? activeStyle : 'font-medium text-ink/65 hover:text-ink'
                }`}
              >
                {s}
              </button>
            )
          })}
        </div>

        {/* Balance pill strip (matching Axiom's crisp balance pill on the right) */}
        <div className="mt-3.5 flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-normal text-[var(--t-muted)] tabular">
            {usdEquivalent > 0
              ? `≈ $${usdEquivalent.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              : '$0.00'}
          </span>

          <button
            type="button"
            disabled={isBuy ? maxBuySol <= 0 : maxSellTokens <= 0}
            onClick={() => (isBuy ? applyBuyPreset(Number(maxBuySol.toFixed(2))) : applySellPct(100))}
            title={isBuy ? 'Use max available SOL' : `Use max ${pool.symbol} balance`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--t-border)] bg-[var(--t-well)] px-2.5 py-1 text-[12.5px] font-semibold text-ink transition-colors hover:border-[var(--t-border-strong)] hover:bg-paper disabled:opacity-40 tabular"
          >
            <Wallet className="h-3.5 w-3.5 text-[var(--t-muted)]" />
            {isBuy ? (
              <>
                <SolanaOfficialIcon gradId={`${solGradId}-bal`} size="xs" />
                <span>{portfolioReady ? maxBuySol.toFixed(2) : '--'}</span>
              </>
            ) : (
              <span className="max-w-[120px] truncate">
                {position ? fmtQty(position.tokens) : '0'} {pool.symbol}
              </span>
            )}
          </button>
        </div>

        {/* Axiom unified AMOUNT input box + attached 4-button quick preset row */}
        <div className="mt-3 overflow-hidden rounded-[8px] border border-[var(--t-border-strong)] bg-[var(--t-well)] transition-colors focus-within:border-ink/40 focus-within:bg-paper">
          <div className="flex items-center gap-3 px-3.5 py-2.5">
            <label
              htmlFor="trade-amount-input"
              className="shrink-0 text-[11px] font-medium tracking-[0.06em] text-[var(--t-muted)] uppercase"
            >
              Amount
            </label>
            <input
              id="trade-amount-input"
              value={amount}
              onChange={(e) => {
                setOrderEdited(true)
                setAmount(e.target.value.replace(/[^0-9.]/g, ''))
              }}
              inputMode="decimal"
              placeholder="0.0"
              className="min-w-0 flex-1 bg-transparent text-[19px] leading-tight font-bold tracking-[-0.025em] text-ink tabular outline-none placeholder:text-[var(--t-subtle)]"
            />
            {isBuy ? (
              <span className="flex shrink-0 items-center" title="SOL">
                <SolanaOfficialIcon gradId={solGradId} size="sm" />
              </span>
            ) : (
              <span className="flex shrink-0 items-center gap-1.5" title={pool.symbol}>
                {pool.imageUrl ? (
                  <img
                    src={pool.imageUrl}
                    alt={pool.symbol}
                    className="h-5 w-5 shrink-0 rounded-md border border-[var(--t-border)] object-cover"
                  />
                ) : (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-ink text-[9px] font-bold text-paper">
                    {pool.symbol.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <span className="max-w-[68px] truncate text-[13px] font-semibold tracking-[-0.01em] text-ink">
                  {pool.symbol}
                </span>
              </span>
            )}
          </div>

          {/* Attached quick-buy (with inline pencil editor) / quick-sell preset buttons */}
          {isBuy ? (
            <div className="grid grid-cols-[1fr_1fr_1fr_1fr_36px] divide-x divide-[var(--t-border)] border-t border-[var(--t-border)] bg-paper">
              {editingPresets
                ? presetDrafts.map((draft, idx) => (
                    <input
                      key={idx}
                      value={draft}
                      inputMode="decimal"
                      aria-label={`Quick buy preset ${idx + 1}`}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/[^0-9.]/g, '')
                        setPresetDrafts((prev) => {
                          const next = [...prev] as [string, string, string, string]
                          next[idx] = clean
                          return next
                        })
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          commitPresetEditor()
                        } else if (e.key === 'Escape') {
                          setEditingPresets(false)
                        }
                      }}
                      className="min-w-0 bg-[var(--t-well)] py-2.5 text-center text-[13px] font-semibold text-ink tabular outline-none focus:bg-[#2fe3a0]/15"
                    />
                  ))
                : buyPresets.map((preset, idx) => {
                    const active = Math.abs(inputVal - preset) < 0.0001
                    return (
                      <button
                        key={`${idx}-${preset}`}
                        type="button"
                        onClick={() => applyBuyPreset(preset)}
                        className={`py-2.5 text-[13px] transition-colors tabular ${
                          active
                            ? 'bg-[#2fe3a0]/22 font-semibold text-ink'
                            : 'font-medium text-ink/80 hover:bg-[var(--t-hover)] hover:text-ink'
                        }`}
                      >
                        {preset}
                      </button>
                    )
                  })}
              <button
                type="button"
                onClick={() => (editingPresets ? commitPresetEditor() : openPresetEditor())}
                title={editingPresets ? 'Save quick-buy presets' : 'Edit quick-buy presets'}
                aria-label={editingPresets ? 'Save quick-buy presets' : 'Edit quick-buy presets'}
                className={`grid place-items-center transition-colors ${
                  editingPresets
                    ? 'bg-[#2fe3a0]/25 text-ink hover:bg-[#2fe3a0]/40'
                    : 'text-[var(--t-muted)] hover:bg-[var(--t-hover)] hover:text-ink'
                }`}
              >
                {editingPresets ? <Check className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-4 divide-x divide-[var(--t-border)] border-t border-[var(--t-border)] bg-paper">
              {SELL_PCT_PRESETS.map((pct) => {
                const active = activeSellPct === pct
                return (
                  <button
                    key={pct}
                    type="button"
                    disabled={maxSellTokens <= 0}
                    onClick={() => applySellPct(pct)}
                    className={`py-2.5 text-[13px] transition-colors tabular disabled:opacity-35 ${
                      active
                        ? 'bg-[#f24957]/16 font-semibold text-down'
                        : 'font-medium text-ink/80 hover:bg-[var(--t-hover)] hover:text-ink'
                    }`}
                  >
                    {pct}%
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Compact inline slippage & impact strip (Axiom-style single-line row) */}
        <div className="mt-3.5 flex items-center justify-between gap-2 text-[12.5px] tabular">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDetails((d) => !d)}
              aria-expanded={details}
              title="Adjust slippage and swap details"
              className={`inline-flex items-center gap-1 rounded-md px-1 py-0.5 font-medium transition-colors ${
                blocked
                  ? 'bg-warn/15 text-caution'
                  : 'text-ink/75 hover:bg-[var(--t-hover)] hover:text-ink'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{slip}%</span>
            </button>
            <span aria-hidden="true" className="text-[var(--t-subtle)]">|</span>
            <button
              type="button"
              onClick={() => setDetails((d) => !d)}
              className="inline-flex items-center gap-1.5 font-medium text-ink/75 transition-colors hover:text-ink"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${impactTone.dot}`} />
              <span className={impactTone.text}>{impact.toFixed(2)}%</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-[var(--t-muted)] transition-transform duration-150 ${details ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          <span className="truncate font-normal text-[var(--t-muted)]">
            Est.{' '}
            <span className="font-semibold text-ink">
              {isBuy ? `${fmtQty(tokensOut)} ${pool.symbol}` : `${solOut.toFixed(3)} SOL`}
            </span>
          </span>
        </div>

        {/* Expandable slippage presets & execution details */}
        <AnimatePresence initial={false}>
          {details && (
            <motion.dl
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE }}
              className="overflow-hidden"
            >
              <div className="mt-2.5 space-y-2 rounded-[8px] border border-[var(--t-border)] bg-[var(--t-well)] px-3 py-2.5 text-[12.5px]">
                <Row k="Exec price" v={fmtPrice(avg)} />
                <Row k="LP fee" v="0.25%" />
                <div className="flex items-center justify-between gap-2">
                  <dt className="font-normal text-[var(--t-muted)]">Max slippage</dt>
                  <dd className="flex items-center gap-1">
                    {[1, 5, 15, 50].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setSlip(s)
                          setSlipDraft(String(s))
                        }}
                        className={`rounded-md px-2 py-0.5 text-[12px] transition-colors duration-150 tabular ${
                          slip === s ? 'bg-ink font-semibold text-paper' : 'font-normal text-[var(--t-muted)] hover:text-ink'
                        }`}
                      >
                        {s}%
                      </button>
                    ))}
                    <label className="inline-flex items-center rounded-md border border-[var(--t-border)] bg-paper px-1.5 py-0.5 text-[12px] tabular focus-within:border-ink">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Custom slippage percent"
                        value={slipDraft}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^0-9.]/g, '')
                          setSlipDraft(raw)
                          const v = parseFloat(raw)
                          if (Number.isFinite(v) && v > 0) {
                            setSlip(Math.min(99, Math.max(0.5, v)))
                          }
                        }}
                        onBlur={() => {
                          const v = parseFloat(slipDraft)
                          const clamped = Number.isFinite(v) && v > 0 ? Math.min(99, Math.max(0.5, v)) : slip
                          setSlip(clamped)
                          setSlipDraft(String(clamped))
                        }}
                        className="w-8 bg-transparent text-right font-semibold text-ink focus:outline-none"
                      />
                      <span className="ml-0.5 text-[11px] text-[var(--t-muted)]">%</span>
                    </label>
                  </dd>
                </div>
              </div>
            </motion.dl>
          )}
        </AnimatePresence>

        {/* Safety / validation callouts */}
        {isDrainedPool && (
          <p className="mt-3 flex gap-2 rounded-[8px] border border-down/25 bg-down/10 px-3 py-2 text-[12px] leading-snug font-medium text-down">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {isBuy
              ? `Pool liquidity is drained (${pool.liq}). Buying into a rugged pool is disabled.`
              : `Pool liquidity is drained (${pool.liq}). You can close this rugged position at ~${solOut.toFixed(3)} SOL.`}
          </p>
        )}
        {!isDrainedPool && pool.risk === 'trap' && (
          <p className="mt-3 flex gap-2 rounded-[8px] border border-down/25 bg-down/10 px-3 py-2 text-[12px] leading-snug font-medium text-down">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Honeypot risk detected. Sells may lock on chain.
          </p>
        )}
        {overBalance && (
          <p className="mt-3 rounded-[8px] border border-down/25 bg-down/10 px-3 py-2 text-[12px] leading-snug font-medium text-down">
            {isBuy
              ? `Exceeds your ${maxBuySol.toFixed(2)} SOL balance.`
              : `Exceeds your ${position ? fmtQty(position.tokens) : '0'} ${pool.symbol} balance.`}
          </p>
        )}
        {!isDrainedPool && slippageExceeded && sol > 0 && (
          <p className="mt-3 rounded-[8px] border border-warn/40 bg-warn/12 px-3 py-2 text-[12px] leading-snug font-medium text-caution">
            {isBuy
              ? `Impact (${impact.toFixed(1)}%) exceeds ${slip}% slippage. Lower size or raise slippage.`
              : `High impact (${impact.toFixed(1)}%) exceeds ${slip}% slippage. You can still force-exit at ~${solOut.toFixed(3)} SOL.`}
          </p>
        )}

        {/* Axiom-style full-pill primary CTA */}
        <button
          type="button"
          onClick={submit}
          disabled={
            busy ||
            overBalance ||
            (isBuy ? inputVal <= 0 || blocked : !position || (!isDrainedPool && inputVal <= 0))
          }
          className={`mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full px-4 text-[15.5px] font-bold tracking-[-0.015em] transition-all duration-150 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40 ${
            isBuy
              ? 'bg-[#2fe3a0] text-[#0a0a0a] hover:bg-[#22d693]'
              : 'bg-[#f24957] text-white hover:bg-[#e13847]'
          }`}
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Confirming swap...</span>
            </>
          ) : !isBuy && !position ? (
            <span>No {pool.symbol} to sell</span>
          ) : !isBuy && isDrainedPool ? (
            <span>Close rugged {pool.symbol}</span>
          ) : isBuy && isDrainedPool ? (
            <span>Liquidity drained</span>
          ) : !isBuy && slippageExceeded && inputVal > 0 ? (
            <span>Sell anyway ({impact.toFixed(0)}% impact)</span>
          ) : inputVal > 0 ? (
            <span>
              {isBuy ? 'Buy' : 'Sell'} {pool.symbol}
            </span>
          ) : (
            <span>Enter amount</span>
          )}
        </button>
      </div>
    </div>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="font-normal text-[var(--t-muted)]">{k}</dt>
      <dd className="font-semibold text-ink tabular">{v}</dd>
    </div>
  )
}

function fmtQty(n: number) {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return Math.round(n).toLocaleString('en-US')
  return n.toFixed(n >= 1 ? 2 : 4)
}

function fmtTokenInput(n: number) {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n >= 1_000) return String(Math.floor(n))
  if (n >= 1) return String(Number(n.toFixed(2)))
  if (n >= 0.001) return String(Number(n.toFixed(4)))
  return String(Number(n.toFixed(6)))
}

/** Official Solana 3-bar gradient mark on a sleek black tile (matching WalletDrawer). */
function SolanaOfficialIcon({ gradId, size = 'sm' }: { gradId: string; size?: 'xs' | 'sm' }) {
  const outer = size === 'xs' ? 'h-4 w-4 rounded-[5px]' : 'h-6 w-6 rounded-lg'
  const inner = size === 'xs' ? 'h-2 w-2' : 'h-3 w-3'
  return (
    <span className={`grid ${outer} shrink-0 place-items-center bg-[#000000] ring-1 ring-white/10`}>
      <svg viewBox="0 0 397.7 311.7" className={inner} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="360.88" y1="351.46" x2="141.21" y2="-69.29" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00FFA3" />
            <stop offset="48%" stopColor="#03E1FF" />
            <stop offset="100%" stopColor="#DC1FFF" />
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
