import React, { useEffect, useLayoutEffect, useState } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { ArrowUpRight, Check, Copy, Lock, RotateCcw, Share2, X } from 'lucide-react'

import { useMarket } from '../context/MarketContext'
import { fmtPrice } from '../data/tokens'

const EASE = [0.16, 1, 0.3, 1] as const
const PAPER_PUBKEY = '7xK4mN9vR2qT8wLp5sDf3jHz6cVb1nYu9pQm'
const WALLET_CURRENCY_KEY = 'trenchsim:wallet_currency'

function loadSavedCurrency(): WalletCurrency {
  try {
    const saved = window.localStorage.getItem(WALLET_CURRENCY_KEY)
    return saved === 'USD' ? 'USD' : 'SOL'
  } catch {
    return 'SOL'
  }
}

/** Official Solana 3-bar gradient mark (#00FFA3 -> #03E1FF -> #DC1FFF) on a sleek black disc. */
function SolanaOfficialIcon({ size = 'md', idSuffix = 'a' }: { size?: 'sm' | 'md'; idSuffix?: string }) {
  const gradId = `sol-official-${idSuffix}`
  const outer = size === 'sm' ? 'h-5 w-5' : 'h-9 w-9'
  const inner = size === 'sm' ? 'h-2.5 w-2.5' : 'h-[18px] w-[18px]'
  return (
    <span className={`grid ${outer} shrink-0 place-items-center rounded-full bg-[#000000] ring-1 ring-black/10`}>
      <svg viewBox="0 0 397.7 311.7" className={inner} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="360.88" y1="351.46" x2="141.21" y2="-69.29" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00FFA3" />
            <stop offset="48%" stopColor="#03E1FF" />
            <stop offset="100%" stopColor="#DC1FFF" />
          </linearGradient>
        </defs>
        <path
          d="M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7z"
          fill={`url(#${gradId})`}
        />
        <path
          d="M64.6 3.8C67.1 1.4 70.4 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8z"
          fill={`url(#${gradId})`}
        />
        <path
          d="M333.1 120.1c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-62.7-62.7z"
          fill={`url(#${gradId})`}
        />
      </svg>
    </span>
  )
}

type WalletTab = 'positions' | 'history'
type WalletCurrency = 'SOL' | 'USD'

function fmtTokenQty(n: number) {
  if (!Number.isFinite(n) || n <= 0) return '0'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return Math.round(n).toLocaleString('en-US')
  return n.toFixed(n >= 10 ? 1 : 2)
}

function TokenIcon({ src, symbol, dark = false }: { src?: string | null; symbol: string; dark?: boolean }) {
  const [failed, setFailed] = useState(false)
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={symbol}
        onError={() => setFailed(true)}
        className={`h-9 w-9 shrink-0 rounded-full border object-cover ${
          dark ? 'border-white/[0.08] bg-[#161a24]' : 'border-black/[0.06] bg-white'
        }`}
      />
    )
  }
  return (
    <span
      style={{ fontFamily: 'var(--font-wallet-mono)' }}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white ${
        dark ? 'bg-[#1c2230] ring-1 ring-white/[0.08]' : 'bg-[#111317]'
      }`}
    >
      {symbol.slice(0, 2).toUpperCase()}
    </span>
  )
}

export function WalletDrawer({
  open,
  dark = false,
  anchorRef,
  onClose,
  onSelectSymbol,
}: {
  open: boolean
  dark?: boolean
  anchorRef?: React.RefObject<HTMLElement | null>
  onClose: () => void
  onSelectSymbol: (symbol: string) => void
}) {
  const { portfolio, allPools, solPriceUsd, resetPortfolio } = useMarket()
  const [tab, setTab] = useState<WalletTab>('positions')
  const [currency, setCurrencyState] = useState<WalletCurrency>(() => loadSavedCurrency())
  const [justReset, setJustReset] = useState(false)
  const [shared, setShared] = useState(false)
  const [copiedAddr, setCopiedAddr] = useState(false)
  const [anchorPos, setAnchorPos] = useState<{ top: number; right: number; originX: number }>({
    top: 62,
    right: 16,
    originX: 300,
  })

  // Measure the exact Wallet button position so the popup blooms directly out of it and folds back into it
  useLayoutEffect(() => {
    if (!open) return
    const measure = () => {
      const vw = window.innerWidth
      const panelW = Math.min(352, vw - 24)
      const rect = anchorRef?.current?.getBoundingClientRect()
      if (!rect) {
        setAnchorPos({ top: 62, right: 12, originX: panelW - 40 })
        return
      }
      const right = Math.max(12, Math.round(vw - rect.right))
      const top = Math.max(54, Math.round(rect.bottom + 10))
      const panelLeft = vw - right - panelW
      const btnCenterX = rect.left + rect.width / 2
      const originX = Math.max(36, Math.min(panelW - 28, Math.round(btnCenterX - panelLeft)))
      setAnchorPos({ top, right, originX })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [open, anchorRef])

  const setCurrency = (next: WalletCurrency | ((prev: WalletCurrency) => WalletCurrency)) => {
    setCurrencyState((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next
      try {
        window.localStorage.setItem(WALLET_CURRENCY_KEY, resolved)
      } catch {
        // Ignore storage errors in private browsing
      }
      return resolved
    })
  }

  const canShowUsd = solPriceUsd > 0
  const isUsd = currency === 'USD' && canShowUsd
  const fmtUsd = (usd: number) =>
    `$${Math.abs(usd).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const fmtVal = (solAmt: number, decimals = 2) =>
    isUsd ? fmtUsd(solAmt * solPriceUsd) : `${solAmt.toFixed(decimals)} SOL`
  const fmtSignedVal = (solAmt: number, decimals = 2) => {
    const sign = solAmt >= 0 ? '+' : '-'
    return isUsd ? `${sign}${fmtUsd(solAmt * solPriceUsd)}` : `${sign}${Math.abs(solAmt).toFixed(decimals)} SOL`
  }

  const handleCopyAddr = () => {
    navigator.clipboard?.writeText(PAPER_PUBKEY).catch(() => {})
    setCopiedAddr(true)
    setTimeout(() => setCopiedAddr(false), 1400)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const portfolioReady = portfolio !== null
  const availableSol = portfolio?.balanceSol ?? 0
  const inPositionsSol = portfolio?.inPositionsSol ?? 0
  const totalSol = portfolio?.totalEquitySol ?? availableSol
  const totalPnlSol = portfolioReady ? totalSol - 100 : 0
  const totalPnlPct = portfolioReady ? (totalPnlSol / 100) * 100 : 0
  const isUp = totalPnlSol >= 0
  const totalUsd = solPriceUsd > 0 ? totalSol * solPriceUsd : 0
  const availUsd = solPriceUsd > 0 ? availableSol * solPriceUsd : 0

  const positions = portfolio?.positions ?? []
  const history = portfolio?.history ?? []

  const availPct = totalSol > 0 ? Math.min(100, Math.max(0, (availableSol / totalSol) * 100)) : 100
  const inPosPct = Math.max(0, 100 - availPct)

  const handleReset = async () => {
    await resetPortfolio()
    setJustReset(true)
    setTimeout(() => setJustReset(false), 1600)
  }

  const handleShare = () => {
    const summary = `TrenchFun Wallet · ${totalSol.toFixed(2)} SOL (${totalPnlSol >= 0 ? '+' : ''}${totalPnlSol.toFixed(2)} SOL / ${totalPnlPct >= 0 ? '+' : ''}${totalPnlPct.toFixed(2)}%)`
    navigator.clipboard?.writeText(summary).catch(() => {})
    setShared(true)
    setTimeout(() => setShared(false), 1600)
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="wallet-drawer-root"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, pointerEvents: 'auto', transition: { duration: 0.2, ease: EASE } }}
          exit={{ opacity: 0, pointerEvents: 'none', transition: { duration: 0.22, ease: EASE } }}
          className="fixed inset-0 z-50"
          role="dialog"
          aria-modal="true"
          aria-label="Wallet"
        >
          {/* Soft frosted backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.22, ease: EASE } }}
            exit={{ opacity: 0, transition: { duration: 0.18, ease: EASE } }}
            onClick={onClose}
            className="fixed inset-0 bg-black/22 backdrop-blur-[3px]"
          />

          {/* Compact fixed-height Phantom-style wallet anchored directly to the Wallet button */}
          <LayoutGroup id="wallet-drawer">
            <motion.aside
              initial={{ opacity: 0, scale: 0.72, y: -14 }}
              animate={{
                opacity: 1,
                scale: 1,
                y: 0,
                transition: {
                  type: 'spring',
                  stiffness: 460,
                  damping: 33,
                  mass: 0.68,
                  opacity: { duration: 0.16, ease: EASE },
                },
              }}
              exit={{
                opacity: 0,
                scale: 0.74,
                y: -12,
                transition: {
                  duration: 0.19,
                  ease: [0.32, 0, 0.67, 0],
                },
              }}
              style={{
                fontFamily: 'var(--font-wallet)',
                top: anchorPos.top,
                right: anchorPos.right,
                transformOrigin: `${anchorPos.originX}px -6px`,
              }}
              className={`fixed z-10 flex h-[520px] max-h-[calc(100dvh-76px)] w-[min(352px,calc(100vw-1.5rem))] flex-col rounded-[26px] border ${
                dark
                  ? 'border-white/[0.13] bg-[#151923] text-[#f2f4f8] shadow-[0_32px_70px_-16px_rgba(0,0,0,0.78),0_0_0_1px_rgba(255,255,255,0.04)]'
                  : 'border-black/[0.08] bg-[#ffffff] text-[#0f172a] shadow-[0_32px_70px_-20px_rgba(0,0,0,0.34),0_0_0_1px_rgba(0,0,0,0.04)]'
              }`}
            >
              {/* Subtle top caret anchored directly beneath the Wallet button */}
              <span
                aria-hidden="true"
                style={{ left: anchorPos.originX - 6 }}
                className={`pointer-events-none absolute -top-[6px] h-3 w-3 rotate-45 rounded-[2px] border-t border-l ${
                  dark ? 'border-white/[0.13] bg-[#151923]' : 'border-black/[0.08] bg-white'
                }`}
              />

              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[26px]">
              {/* Minimal Phantom-style top bar with clickable address copy */}
              <div className="flex items-center justify-between px-4 pt-3.5 pb-1">
                <button
                  type="button"
                  onClick={handleCopyAddr}
                  title="Copy simulated Solana address"
                  className={`group inline-flex items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1 transition-colors ${
                    dark ? 'bg-[#161a24] hover:bg-[#1e2433]' : 'bg-[#f4f4f5] hover:bg-[#eaeaec]'
                  }`}
                >
                  <SolanaOfficialIcon size="sm" idSuffix="header" />
                  <span className={`text-[11.5px] font-semibold ${dark ? 'text-[#f2f4f8]' : 'text-[#18181b]'}`}>Account 1</span>
                  <span
                    style={{ fontFamily: 'var(--font-wallet-mono)' }}
                    className={`text-[10px] ${dark ? 'text-[#8a93a6]' : 'text-[#71717a]'}`}
                  >
                    {PAPER_PUBKEY.slice(0, 4)}…{PAPER_PUBKEY.slice(-4)}
                  </span>
                  {copiedAddr ? (
                    <Check className={`h-3 w-3 ${dark ? 'text-[#2fe3a0]' : 'text-[#0b9e63]'}`} />
                  ) : (
                    <Copy
                      className={`h-3 w-3 transition-colors ${
                        dark ? 'text-[#6c7588] group-hover:text-[#f2f4f8]' : 'text-[#a1a1aa] group-hover:text-[#18181b]'
                      }`}
                    />
                  )}
                </button>

                <div className="flex items-center gap-1.5">
                  {canShowUsd && (
                    <div
                      role="group"
                      aria-label="Display currency"
                      className={`inline-flex rounded-full p-0.5 font-mono text-[10px] font-semibold ${
                        dark ? 'bg-[#161a24]' : 'bg-[#f4f4f5]'
                      }`}
                    >
                      {(['SOL', 'USD'] as const).map((unit) => {
                        const active = currency === unit
                        return (
                          <button
                            key={unit}
                            type="button"
                            onClick={() => setCurrency(unit)}
                            className={`relative rounded-full px-2 py-0.5 transition-colors ${
                              active
                                ? dark
                                  ? 'text-[#f2f4f8]'
                                  : 'text-[#0a0a0a]'
                                : dark
                                  ? 'text-[#8a93a6] hover:text-[#f2f4f8]'
                                  : 'text-[#71717a] hover:text-[#0a0a0a]'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="wallet-currency-pill"
                                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                                className={`absolute inset-0 rounded-full ${
                                  dark ? 'bg-[#242b3c] shadow-[0_1px_3px_rgba(0,0,0,0.4)]' : 'bg-white shadow-[0_1px_3px_rgba(0,0,0,0.1)]'
                                }`}
                              />
                            )}
                            <span className="relative z-10">{unit === 'USD' ? '$' : 'SOL'}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  <button
                    onClick={onClose}
                    aria-label="Close wallet"
                    className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
                      dark
                        ? 'text-[#8a93a6] hover:bg-[#161a24] hover:text-[#f2f4f8]'
                        : 'text-[#71717a] hover:bg-[#f4f4f5] hover:text-[#0a0a0a]'
                    }`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Centered Phantom-style Hero Balance (click to toggle SOL / USD) */}
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: 0.04, ease: EASE }}
                className="px-5 pt-3 pb-4 text-center"
              >
                <button
                  type="button"
                  onClick={() => canShowUsd && setCurrency((c) => (c === 'SOL' ? 'USD' : 'SOL'))}
                  title={canShowUsd ? `Switch to ${isUsd ? 'SOL' : 'USD'}` : undefined}
                  style={{ fontFamily: 'var(--font-wallet-mono)' }}
                  className={`inline-flex items-baseline gap-1 text-[34px] leading-none font-bold tracking-[-0.03em] tabular transition-opacity hover:opacity-80 ${
                    dark ? 'text-[#f2f4f8]' : 'text-[#0a0a0a]'
                  }`}
                >
                  {isUsd ? (
                    <span>{fmtUsd(totalUsd)}</span>
                  ) : (
                    <>
                      <span>{totalSol.toFixed(2)}</span>
                      <span className={`text-base font-semibold tracking-normal ${dark ? 'text-[#8a93a6]' : 'text-[#71717a]'}`}>SOL</span>
                    </>
                  )}
                </button>

                <div className="mt-2 flex items-center justify-center gap-2 text-xs">
                  {canShowUsd && (
                    <span
                      style={{ fontFamily: 'var(--font-wallet-mono)' }}
                      className={`font-medium tabular ${dark ? 'text-[#8a93a6]' : 'text-[#71717a]'}`}
                    >
                      {isUsd ? `${totalSol.toFixed(2)} SOL` : fmtUsd(totalUsd)}
                    </span>
                  )}
                  <span
                    style={{ fontFamily: 'var(--font-wallet-mono)' }}
                    className={`font-semibold tabular ${
                      isUp ? (dark ? 'text-[#2fe3a0]' : 'text-[#0b9e63]') : dark ? 'text-[#f24957]' : 'text-[#e02d46]'
                    }`}
                  >
                    {fmtSignedVal(totalPnlSol, 2)}
                  </span>
                  <span
                    style={{ fontFamily: 'var(--font-wallet-mono)' }}
                    className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold tabular ${
                      isUp
                        ? dark
                          ? 'bg-[#2fe3a0]/14 text-[#2fe3a0]'
                          : 'bg-[#0ecb81]/12 text-[#0b9e63]'
                        : dark
                          ? 'bg-[#f24957]/14 text-[#f24957]'
                          : 'bg-[#f6465d]/12 text-[#e02d46]'
                    }`}
                  >
                    {isUp ? '+' : ''}
                    {totalPnlPct.toFixed(2)}%
                  </span>
                </div>

                {/* Compact Phantom-style action tiles */}
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <button
                    onClick={onClose}
                    className={`group flex flex-col items-center justify-center gap-1 rounded-2xl py-2.5 transition-all active:scale-[0.97] ${
                      dark
                        ? 'bg-[#1c2333] text-[#f2f4f8] ring-1 ring-white/[0.08] hover:bg-[#242d41]'
                        : 'bg-[#0a0a0a] text-white hover:opacity-92'
                    }`}
                  >
                    <ArrowUpRight className="h-4 w-4 text-[#14f195] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    <span className="text-[11px] font-medium">Trade</span>
                  </button>
                  <button
                    onClick={handleReset}
                    className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2.5 transition-colors active:scale-[0.97] ${
                      dark
                        ? 'bg-[#161a24] text-[#d9dfe9] hover:bg-[#1e2432]'
                        : 'bg-[#f4f4f5] text-[#18181b] hover:bg-[#e4e4e7]'
                    }`}
                  >
                    {justReset ? (
                      <Check className={`h-4 w-4 ${dark ? 'text-[#2fe3a0]' : 'text-[#0b9e63]'}`} />
                    ) : (
                      <RotateCcw className={`h-4 w-4 ${dark ? 'text-[#9aa3b5]' : 'text-[#3f3f46]'}`} />
                    )}
                    <span className="text-[11px] font-medium">{justReset ? 'Reset!' : 'Reset'}</span>
                  </button>
                  <button
                    onClick={handleShare}
                    className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2.5 transition-colors active:scale-[0.97] ${
                      dark
                        ? 'bg-[#161a24] text-[#d9dfe9] hover:bg-[#1e2432]'
                        : 'bg-[#f4f4f5] text-[#18181b] hover:bg-[#e4e4e7]'
                    }`}
                  >
                    {shared ? (
                      <Check className={`h-4 w-4 ${dark ? 'text-[#2fe3a0]' : 'text-[#0b9e63]'}`} />
                    ) : (
                      <Share2 className={`h-4 w-4 ${dark ? 'text-[#9aa3b5]' : 'text-[#3f3f46]'}`} />
                    )}
                    <span className="text-[11px] font-medium">{shared ? 'Copied' : 'Share'}</span>
                  </button>
                </div>

                {/* Clean 1-line allocation strip */}
                <div className={`mt-4 rounded-2xl px-3 py-2.5 text-left ${dark ? 'bg-[#141821]' : 'bg-[#f7f7f8]'}`}>
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className={`inline-flex items-center gap-1.5 ${dark ? 'text-[#8a93a6]' : 'text-[#52525b]'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${dark ? 'bg-[#f2f4f8]' : 'bg-[#0a0a0a]'}`} />
                      Available{' '}
                      <strong
                        style={{ fontFamily: 'var(--font-wallet-mono)' }}
                        className={`font-semibold tabular ${dark ? 'text-[#f2f4f8]' : 'text-[#0a0a0a]'}`}
                      >
                        {fmtVal(availableSol, 2)}
                      </strong>
                    </span>
                    <span className={`inline-flex items-center gap-1.5 ${dark ? 'text-[#8a93a6]' : 'text-[#52525b]'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${dark ? 'bg-[#2fe3a0]' : 'bg-[#0ecb81]'}`} />
                      In pools{' '}
                      <strong
                        style={{ fontFamily: 'var(--font-wallet-mono)' }}
                        className={`font-semibold tabular ${dark ? 'text-[#f2f4f8]' : 'text-[#0a0a0a]'}`}
                      >
                        {fmtVal(inPositionsSol, 2)}
                      </strong>
                    </span>
                  </div>
                  <div className={`mt-2 flex h-1.5 gap-[2px] overflow-hidden rounded-full ${dark ? 'bg-white/[0.08]' : 'bg-black/[0.06]'}`}>
                    <span
                      className={`h-full rounded-l-full transition-[width] duration-300 ${dark ? 'bg-[#f2f4f8]' : 'bg-[#0a0a0a]'}`}
                      style={{ width: `${availPct}%` }}
                    />
                    {inPosPct > 0 && (
                      <span
                        className={`h-full rounded-r-full transition-[width] duration-300 ${dark ? 'bg-[#2fe3a0]' : 'bg-[#0ecb81]'}`}
                        style={{ width: `${inPosPct}%` }}
                      />
                    )}
                  </div>
                </div>
              </motion.div>

              {/* Compact segmented tabs */}
              <div className={`flex items-center gap-5 border-b px-5 ${dark ? 'border-white/[0.07]' : 'border-black/[0.06]'}`}>
                {(['positions', 'history'] as const).map((t) => {
                  const active = tab === t
                  const count = t === 'positions' ? positions.length : history.length
                  return (
                    <button
                      key={t}
                      onClick={() => setTab(t)}
                      className={`relative pb-2.5 text-[12.5px] transition-colors ${
                        active
                          ? dark
                            ? 'font-semibold text-[#f2f4f8]'
                            : 'font-semibold text-[#0a0a0a]'
                          : dark
                            ? 'font-medium text-[#8a93a6] hover:text-[#f2f4f8]'
                            : 'font-medium text-[#71717a] hover:text-[#0a0a0a]'
                      }`}
                    >
                      <span>{t === 'positions' ? 'Tokens' : 'Activity'}</span>
                      <span
                        style={{ fontFamily: 'var(--font-wallet-mono)' }}
                        className={`ml-1.5 text-[10.5px] ${dark ? 'text-[#6c7588]' : 'text-[#a1a1aa]'}`}
                      >
                        {count}
                      </span>
                      {active && (
                        <motion.span
                          layoutId="wallet-list-tab"
                          transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                          className={`absolute inset-x-0 -bottom-px h-[2px] ${dark ? 'bg-[#f2f4f8]' : 'bg-[#0a0a0a]'}`}
                        />
                      )}
                    </button>
                  )
                })}
              </div>

              {/* Clean scrollable token / activity rows with smooth tab crossfade */}
              <div className="min-h-[160px] flex-1 overflow-y-auto px-3 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <AnimatePresence mode="wait" initial={false}>
                  {tab === 'positions' ? (
                    <motion.ul
                      key="wallet-tab-tokens"
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -6 }}
                      transition={{ duration: 0.16, ease: EASE }}
                      className="space-y-1"
                    >
                    {/* Native SOL cash row at top, Phantom-style */}
                    <li>
                      <div className="flex items-center justify-between gap-3 rounded-2xl px-2.5 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <SolanaOfficialIcon size="md" idSuffix="row" />
                          <div className="min-w-0">
                            <div className={`text-[13px] font-semibold ${dark ? 'text-[#f2f4f8]' : 'text-[#0a0a0a]'}`}>Solana</div>
                            <div
                              style={{ fontFamily: 'var(--font-wallet-mono)' }}
                              className={`text-[11px] tabular ${dark ? 'text-[#8a93a6]' : 'text-[#71717a]'}`}
                            >
                              {availableSol.toFixed(2)} SOL
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right leading-tight">
                          <div
                            style={{ fontFamily: 'var(--font-wallet-mono)' }}
                            className={`text-[13px] font-semibold tabular ${dark ? 'text-[#f2f4f8]' : 'text-[#0a0a0a]'}`}
                          >
                            {fmtVal(availableSol, 2)}
                          </div>
                          <div className={`mt-0.5 text-[10.5px] ${dark ? 'text-[#6c7588]' : 'text-[#a1a1aa]'}`}>
                            {isUsd ? `${availableSol.toFixed(2)} SOL` : canShowUsd ? fmtUsd(availUsd) : 'Available'}
                          </div>
                        </div>
                      </div>
                    </li>

                    {positions.map((p) => {
                      const up = p.pnlSol >= 0
                      const poolMeta = allPools.find((x) => x.poolAddress === p.poolAddress)
                      const logo = p.imageUrl ?? poolMeta?.imageUrl ?? null
                      return (
                        <li key={p.poolAddress}>
                          <button
                            onClick={() => {
                              onSelectSymbol(p.poolAddress)
                              onClose()
                            }}
                            className={`group flex w-full items-center justify-between gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-colors ${
                              dark ? 'hover:bg-[#161a24]' : 'hover:bg-[#f4f4f5]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <TokenIcon src={logo} symbol={p.symbol} dark={dark} />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className={`truncate text-[13px] font-semibold ${dark ? 'text-[#f2f4f8]' : 'text-[#0a0a0a]'}`}>
                                    {p.symbol}
                                  </span>
                                  {p.locked && <Lock className={`h-3 w-3 shrink-0 ${dark ? 'text-[#f24957]' : 'text-[#e02d46]'}`} />}
                                </div>
                                <div
                                  style={{ fontFamily: 'var(--font-wallet-mono)' }}
                                  className={`truncate text-[11px] tabular ${dark ? 'text-[#8a93a6]' : 'text-[#71717a]'}`}
                                >
                                  {fmtTokenQty(p.tokens)} {p.symbol}
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0 text-right leading-tight">
                              <div
                                style={{ fontFamily: 'var(--font-wallet-mono)' }}
                                className={`text-[13px] font-semibold tabular ${dark ? 'text-[#f2f4f8]' : 'text-[#0a0a0a]'}`}
                              >
                                {fmtVal(p.valueSol, 2)}
                              </div>
                              <div
                                style={{ fontFamily: 'var(--font-wallet-mono)' }}
                                className={`mt-0.5 text-[11px] font-medium tabular ${
                                  up ? (dark ? 'text-[#2fe3a0]' : 'text-[#0b9e63]') : dark ? 'text-[#f24957]' : 'text-[#e02d46]'
                                }`}
                              >
                                {up ? '+' : ''}
                                {p.pnlPct.toFixed(1)}%
                              </div>
                            </div>
                          </button>
                        </li>
                      )
                    })}
                    </motion.ul>
                  ) : history.length === 0 ? (
                    <motion.div
                      key="wallet-tab-empty"
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 6 }}
                      transition={{ duration: 0.16, ease: EASE }}
                      className="flex min-h-[140px] flex-col items-center justify-center px-4 text-center"
                    >
                      <p className={`text-xs font-semibold ${dark ? 'text-[#f2f4f8]' : 'text-[#0a0a0a]'}`}>No activity yet</p>
                      <p className={`mt-1 text-[11px] ${dark ? 'text-[#8a93a6]' : 'text-[#71717a]'}`}>
                        Closed positions will show up here.
                      </p>
                    </motion.div>
                  ) : (
                    <motion.ul
                      key="wallet-tab-activity"
                      initial={{ opacity: 0, x: 8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 6 }}
                      transition={{ duration: 0.16, ease: EASE }}
                      className="space-y-1"
                    >
                    {history.map((h) => {
                      const isBuy = h.side === 'buy'
                      const up = h.pnlSol >= 0
                      const poolMeta =
                        allPools.find((x) => x.poolAddress === h.poolAddress) ||
                        allPools.find((x) => x.symbol === h.symbol)
                      const logo = h.imageUrl ?? poolMeta?.imageUrl ?? null
                      return (
                        <li key={h.id}>
                          <button
                            onClick={() => {
                              onSelectSymbol(h.poolAddress)
                              onClose()
                            }}
                            className={`group flex w-full items-center justify-between gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-colors ${
                              dark ? 'hover:bg-[#161a24]' : 'hover:bg-[#f4f4f5]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <TokenIcon src={logo} symbol={h.symbol} dark={dark} />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className={`truncate text-[13px] font-semibold ${dark ? 'text-[#f2f4f8]' : 'text-[#0a0a0a]'}`}>
                                    {isBuy ? 'Bought' : 'Sold'} {h.symbol}
                                  </span>
                                </div>
                                <div
                                  style={{ fontFamily: 'var(--font-wallet-mono)' }}
                                  className={`truncate text-[11px] tabular ${dark ? 'text-[#8a93a6]' : 'text-[#71717a]'}`}
                                >
                                  {isBuy ? `at ${fmtPrice(h.entryPrice)}` : `${fmtPrice(h.entryPrice)} → ${fmtPrice(h.exitPrice)}`}
                                </div>
                              </div>
                            </div>

                            {isBuy ? (
                              <div className="shrink-0 text-right leading-tight">
                                <div
                                  style={{ fontFamily: 'var(--font-wallet-mono)' }}
                                  className={`text-[13px] font-semibold tabular ${dark ? 'text-[#f2f4f8]' : 'text-[#0a0a0a]'}`}
                                >
                                  {fmtVal(h.sizeSol, 2)}
                                </div>
                                <div
                                  style={{ fontFamily: 'var(--font-wallet-mono)' }}
                                  className={`mt-0.5 text-[10.5px] font-medium ${dark ? 'text-[#2fe3a0]' : 'text-[#0b9e63]'}`}
                                >
                                  Buy
                                </div>
                              </div>
                            ) : (
                              <div className="shrink-0 text-right leading-tight">
                                <div
                                  style={{ fontFamily: 'var(--font-wallet-mono)' }}
                                  className={`text-[13px] font-semibold tabular ${
                                    up ? (dark ? 'text-[#2fe3a0]' : 'text-[#0b9e63]') : dark ? 'text-[#f24957]' : 'text-[#e02d46]'
                                  }`}
                                >
                                  {fmtSignedVal(h.pnlSol, 3)}
                                </div>
                                <div
                                  style={{ fontFamily: 'var(--font-wallet-mono)' }}
                                  className={`mt-0.5 text-[10.5px] tabular ${dark ? 'text-[#8a93a6]' : 'text-[#71717a]'}`}
                                >
                                  {up ? '+' : ''}
                                  {h.pnlPct.toFixed(1)}%
                                </div>
                              </div>
                            )}
                          </button>
                        </li>
                      )
                    })}
                    </motion.ul>
                  )}
                </AnimatePresence>
              </div>
              </div>
            </motion.aside>
          </LayoutGroup>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
