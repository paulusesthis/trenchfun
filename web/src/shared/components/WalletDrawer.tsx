import React, { useEffect, useLayoutEffect, useState } from 'react'
import { LayoutGroup, motion } from 'framer-motion'
import {
  ArrowUpRight,
  Award,
  Clock,
  Lock,
  Wallet as WalletIcon,
  X,
} from 'lucide-react'

import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { useAuth } from '../context/AuthContext'
import { useMarket } from '../context/MarketContext'
import { TraderAvatar } from '../data/avatars'
import { fmtPrice } from '../data/tokens'

const WALLET_CURRENCY_KEY = 'trenchsim:wallet_currency'

type BottomView = 'wallet' | 'history'
type AssetTab = 'tokens' | 'positions'
type WalletCurrency = 'SOL' | 'USD'

function loadSavedCurrency(): WalletCurrency {
  try {
    const saved = window.localStorage.getItem(WALLET_CURRENCY_KEY)
    return saved === 'USD' ? 'USD' : 'SOL'
  } catch {
    return 'SOL'
  }
}

/** Official Solana 3-bar gradient mark on a sleek black disc. */
function SolanaOfficialIcon({ size = 'md', idSuffix = 'a' }: { size?: 'sm' | 'md'; idSuffix?: string }) {
  const gradId = `sol-official-${idSuffix}`
  const outer = size === 'sm' ? 'h-7 w-7' : 'h-9 w-9'
  const inner = size === 'sm' ? 'h-3.5 w-3.5' : 'h-[18px] w-[18px]'
  return (
    <span className={`grid ${outer} shrink-0 place-items-center rounded-xl bg-[#000000] ring-1 ring-white/10`}>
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
        className={`h-9 w-9 shrink-0 rounded-xl border object-cover ${
          dark ? 'border-white/[0.08] bg-[#161a24]' : 'border-black/[0.06] bg-white'
        }`}
      />
    )
  }
  return (
    <span
      style={{ fontFamily: 'var(--font-wallet-mono)' }}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[11.5px] font-bold text-white ${
        dark ? 'bg-[#222836] ring-1 ring-white/[0.08]' : 'bg-[#0a0a0a]'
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
  onTrade,
  onSelectSymbol,
  onOpenLevels,
}: {
  open: boolean
  dark?: boolean
  anchorRef?: React.RefObject<HTMLElement | null>
  onClose: () => void
  onTrade?: () => void
  onSelectSymbol: (symbol: string) => void
  onOpenLevels?: () => void
}) {
  const { user } = useAuth()
  const { portfolio, allPools, solPriceUsd } = useMarket()
  const [view, setView] = useState<BottomView>('wallet')
  const [assetTab, setAssetTab] = useState<AssetTab>('tokens')
  const [currency, setCurrencyState] = useState<WalletCurrency>(() => loadSavedCurrency())
  const [anchorPos, setAnchorPos] = useState<{ top: number; right: number; originX: number }>({
    top: 62,
    right: 16,
    originX: 300,
  })

  useEffect(() => {
    if (open) setView('wallet')
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    const measure = () => {
      const vw = window.innerWidth
      const panelW = Math.min(362, vw - 24)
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
    window.addEventListener('scroll', measure, { passive: true })
    window.visualViewport?.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure)
      window.visualViewport?.removeEventListener('resize', measure)
    }
  }, [open, anchorRef])

  const setCurrency = (next: WalletCurrency | ((prev: WalletCurrency) => WalletCurrency)) => {
    setCurrencyState((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next
      try {
        window.localStorage.setItem(WALLET_CURRENCY_KEY, resolved)
      } catch {
        // Ignore storage errors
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
  const totalSol = portfolio?.totalEquitySol ?? availableSol
  const totalFundedSol = portfolio?.totalFundedSol ?? 100
  const totalPnlSol = portfolioReady ? totalSol - totalFundedSol : 0
  const totalPnlPct = portfolioReady && totalFundedSol > 0 ? (totalPnlSol / totalFundedSol) * 100 : 0
  const isUp = totalPnlSol >= 0
  const totalUsd = solPriceUsd > 0 ? totalSol * solPriceUsd : 0
  const availUsd = solPriceUsd > 0 ? availableSol * solPriceUsd : 0

  const positions = portfolio?.positions ?? []
  const history = portfolio?.history ?? []
  const levelClaims = portfolio?.levelClaims ?? []
  const levelInfo = portfolio?.level
  const claimableSol = levelInfo?.claimableSol ?? 0

  type WalletActivityItem =
    | { kind: 'trade'; ts: number; trade: (typeof history)[number] }
    | { kind: 'claim'; ts: number; claim: (typeof levelClaims)[number] }

  const activityItems: WalletActivityItem[] = [
    ...history.map((trade) => ({
      kind: 'trade' as const,
      ts: Date.parse(trade.closedAt) || 0,
      trade,
    })),
    ...levelClaims.map((claim) => ({
      kind: 'claim' as const,
      ts: Date.parse(claim.claimedAt) || 0,
      claim,
    })),
  ].sort((a, b) => b.ts - a.ts)

  const s = dark
    ? {
        shell: 'border-white/[0.11] bg-[#0e1015] text-[#f4f6fa] shadow-[0_30px_72px_-16px_rgba(0,0,0,0.85)]',
        caret: 'border-white/[0.11] bg-[#0e1015]',
        border: 'border-white/[0.08]',
        divide: 'divide-white/[0.06]',
        heroCard: 'border-white/[0.08] bg-gradient-to-b from-[#171b24] to-[#12151d]',
        listBox: 'border-white/[0.08] bg-[#141821]',
        rowHover: 'hover:bg-white/[0.04]',
        track: 'bg-[#151922] border border-white/[0.07]',
        activePill: 'bg-[#232938] text-white shadow-[0_2px_6px_rgba(0,0,0,0.35)]',
        secBtn: 'border-white/[0.1] bg-white/[0.04] text-[#dce2ee] hover:bg-white/[0.08]',
        text: 'text-[#f4f6fa]',
        sub: 'text-[#8b94a7]',
        dim: 'text-[#626b7e]',
        up: 'text-[#2fe3a0]',
        upPill: 'bg-[#14f195]/14 text-[#2fe3a0]',
        down: 'text-[#f24957]',
        downPill: 'bg-[#f24957]/14 text-[#f24957]',
        dock: 'border-white/[0.08] bg-[#0b0d11]/95',
        dockTrack: 'bg-[#151922] border border-white/[0.07]',
        dockActive: 'bg-white text-[#0a0a0a] shadow-xs',
        dockIdle: 'text-[#8b94a7] hover:text-white',
      }
    : {
        shell: 'border-black/[0.08] bg-[#ffffff] text-[#0a0a0a] shadow-[0_30px_72px_-20px_rgba(0,0,0,0.28)]',
        caret: 'border-black/[0.08] bg-white',
        border: 'border-black/[0.07]',
        divide: 'divide-black/[0.06]',
        heroCard: 'border-black/[0.07] bg-[#f7f8fa]',
        listBox: 'border-black/[0.07] bg-white',
        rowHover: 'hover:bg-[#f7f8fa]',
        track: 'bg-[#f2f3f6] border border-black/[0.05]',
        activePill: 'bg-white text-[#0a0a0a] shadow-[0_1px_4px_rgba(0,0,0,0.08)]',
        secBtn: 'border-black/[0.09] bg-white text-[#18181b] hover:bg-[#f4f5f7]',
        text: 'text-[#0a0a0a]',
        sub: 'text-[#6b7280]',
        dim: 'text-[#9ca3af]',
        up: 'text-[#0a9a58]',
        upPill: 'bg-[#0ecb81]/14 text-[#0a9a58]',
        down: 'text-[#e02d46]',
        downPill: 'bg-[#f6465d]/12 text-[#e02d46]',
        dock: 'border-black/[0.06] bg-white/95',
        dockTrack: 'bg-[#f2f3f6] border border-black/[0.05]',
        dockActive: 'bg-[#0a0a0a] text-white shadow-xs',
        dockIdle: 'text-[#6b7280] hover:text-[#0a0a0a]',
      }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="Paper wallet"
    >
      <div onClick={onClose} className="fixed inset-0 bg-black/28 backdrop-blur-[2px]" />

      <LayoutGroup id="wallet-drawer">
        <aside
          style={{
            fontFamily: 'var(--font-wallet)',
            top: anchorPos.top,
            right: anchorPos.right,
            maxHeight: `calc(100dvh - ${anchorPos.top + 12}px)`,
            transformOrigin: `${anchorPos.originX}px -6px`,
          }}
          className={`animate-modal-snap fixed z-10 flex h-[548px] w-[min(362px,calc(100vw-1.5rem))] flex-col rounded-[22px] border ${s.shell}`}
        >
              {/* Anchor caret */}
              <span
                aria-hidden="true"
                style={{ left: anchorPos.originX - 6 }}
                className={`pointer-events-none absolute -top-[6px] h-3 w-3 rotate-45 rounded-[2px] border-t border-l ${s.caret}`}
              />

              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px]">
                {/* Crisp TrenchFun Header */}
                <div className="flex shrink-0 items-center justify-between px-4 pt-3.5 pb-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {user ? (
                      <TraderAvatar
                        avatarId={user.avatar}
                        className={`h-7 w-7 shrink-0 rounded-lg ring-1 ring-inset ${
                          dark ? 'ring-white/15' : 'ring-black/10'
                        }`}
                      />
                    ) : (
                      <SolanaOfficialIcon size="sm" idSuffix="header" />
                    )}
                    <span className={`truncate text-[14px] leading-none font-bold tracking-[-0.015em] ${s.text}`}>
                      {user ? `@${user.username}` : 'Paper Wallet'}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close wallet"
                    className={`grid h-7 w-7 cursor-pointer place-items-center rounded-full transition-colors ${
                      dark
                        ? 'text-[#8b94a7] hover:bg-white/[0.08] hover:text-white'
                        : 'text-[#6b7280] hover:bg-black/[0.05] hover:text-[#0a0a0a]'
                    }`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Main Scrollable Content with soft bottom edge fade (no harsh clip cut) */}
                <div className="relative min-h-0 flex-1">
                  <div className="h-full overflow-y-auto px-4 pb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {view === 'wallet' ? (
                      <div key="wallet-view-home" className="animate-wallet-fade">
                      {/* TrenchFun Signature Left-Aligned Balance Card */}
                      <div className={`rounded-[18px] border p-4 ${s.heroCard}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.08em] uppercase ${s.sub}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-[#14f195]" aria-hidden="true" />
                            Total balance
                          </span>

                          {canShowUsd && (
                            <div
                              role="group"
                              aria-label="Display currency"
                              className={`inline-flex rounded-lg p-0.5 font-mono text-[10px] font-semibold ${
                                dark ? 'bg-[#0e1015]' : 'bg-black/[0.05]'
                              }`}
                            >
                              {(['SOL', 'USD'] as const).map((unit) => {
                                const active = currency === unit
                                return (
                                  <button
                                    key={unit}
                                    type="button"
                                    onClick={() => setCurrency(unit)}
                                    className={`relative cursor-pointer rounded-md px-2 py-0.5 transition-colors ${
                                      active ? s.text : s.sub
                                    }`}
                                  >
                                    {active && (
                                      <motion.span
                                        layoutId="wallet-currency-pill"
                                        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                                        className={`absolute inset-0 rounded-md ${
                                          dark ? 'bg-[#252b3b]' : 'bg-white shadow-2xs'
                                        }`}
                                      />
                                    )}
                                    <span className="relative z-10">{unit === 'USD' ? '$' : 'SOL'}</span>
                                  </button>
                                )
                              })}
                            </div>
                          )}
                        </div>

                        {/* Bold Left-Aligned Figure */}
                        <div className="mt-2.5 flex items-baseline justify-between gap-2">
                          {portfolioReady ? (
                            <button
                              type="button"
                              onClick={() => canShowUsd && setCurrency((c) => (c === 'SOL' ? 'USD' : 'SOL'))}
                              title={canShowUsd ? `Switch to ${isUsd ? 'SOL' : 'USD'}` : undefined}
                              className={`inline-flex cursor-pointer items-baseline gap-1.5 text-[36px] leading-none font-bold tracking-[-0.04em] tabular transition-opacity hover:opacity-85 ${s.text}`}
                            >
                              {isUsd ? (
                                <span>{fmtUsd(totalUsd)}</span>
                              ) : (
                                <>
                                  <span>{totalSol.toFixed(2)}</span>
                                  <span className={`text-[16px] font-semibold tracking-tight ${s.sub}`}>SOL</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <span
                              aria-label="Loading balance"
                              className={`inline-block h-9 w-36 animate-pulse rounded-lg ${
                                dark ? 'bg-white/10' : 'bg-black/[0.07]'
                              }`}
                            />
                          )}
                        </div>

                        <div className="mt-2 flex items-center gap-2 text-[12.5px]">
                          {portfolioReady ? (
                            <>
                              <span className={`font-semibold tabular ${isUp ? s.up : s.down}`}>
                                {fmtSignedVal(totalPnlSol, 2)}
                              </span>
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular ${
                                  isUp ? s.upPill : s.downPill
                                }`}
                              >
                                {isUp ? '+' : ''}
                                {totalPnlPct.toFixed(2)}%
                              </span>
                              {canShowUsd && (
                                <span className={`ml-auto font-mono text-[11.5px] font-medium tabular ${s.sub}`}>
                                  {isUsd ? `${totalSol.toFixed(2)} SOL` : fmtUsd(totalUsd)}
                                </span>
                              )}
                            </>
                          ) : (
                            <span
                              className={`inline-block h-4 w-28 animate-pulse rounded ${
                                dark ? 'bg-white/[0.08]' : 'bg-black/[0.06]'
                              }`}
                            />
                          )}
                        </div>

                        {/* Slim Inline TrenchFun Action Bar */}
                        <div className="mt-4 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onClose()
                              onTrade?.()
                            }}
                            className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[11px] bg-[#14f195] px-3.5 text-[13px] font-bold text-[#0a0a0a] transition-[filter,transform] duration-150 hover:brightness-95 active:scale-[0.98]"
                          >
                            <span>Trade</span>
                            <ArrowUpRight className="h-3.5 w-3.5 stroke-[2.5]" />
                          </button>

                          {user && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose()
                                onOpenLevels?.()
                              }}
                              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[11px] border px-3.5 text-[12.5px] font-semibold transition-colors active:scale-[0.98] ${
                                claimableSol > 0
                                  ? dark
                                    ? 'border-[#14f195]/40 bg-[#14f195]/12 text-[#2fe3a0] hover:bg-[#14f195]/18'
                                    : 'border-[#0ecb81]/40 bg-[#0ecb81]/12 text-[#0a9a58] hover:bg-[#0ecb81]/18'
                                  : s.secBtn
                              }`}
                            >
                              {claimableSol > 0 ? (
                                <>
                                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#14f195]" aria-hidden="true" />
                                  <span>+{claimableSol} SOL</span>
                                </>
                              ) : (
                                <>
                                  <Award className="h-3.5 w-3.5" />
                                  <span>Lv {levelInfo?.currentLevel ?? 1}</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Segmented Pill Switch: Tokens | Positions */}
                      <div className={`mt-4 grid grid-cols-2 rounded-[12px] p-1 ${s.track}`}>
                        {(
                          [
                            { id: 'tokens', label: 'Tokens' },
                            { id: 'positions', label: 'Positions', count: positions.length },
                          ] as const
                        ).map((item) => {
                          const active = assetTab === item.id
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setAssetTab(item.id)}
                              className={`relative flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] text-[13px] font-bold transition-colors ${
                                active ? s.text : s.sub
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="wallet-asset-tab"
                                  transition={{ type: 'spring', stiffness: 480, damping: 35 }}
                                  className={`absolute inset-0 rounded-[9px] ${s.activePill}`}
                                />
                              )}
                              <span className="relative z-10">{item.label}</span>
                              {'count' in item && item.count > 0 && (
                                <span
                                  className={`relative z-10 rounded-full px-1.5 py-[1px] font-mono text-[10px] font-semibold ${
                                    active
                                      ? dark
                                        ? 'bg-white/15 text-white'
                                        : 'bg-black/[0.07] text-[#0a0a0a]'
                                      : dark
                                        ? 'bg-white/[0.06] text-[#8b94a7]'
                                        : 'bg-black/[0.05] text-[#6b7280]'
                                  }`}
                                >
                                  {item.count}
                                </span>
                              )}
                            </button>
                          )
                        })}
                      </div>

                      {/* Clean Grouped List Card with smooth CSS fade */}
                      {assetTab === 'tokens' ? (
                        <ul
                          key="wallet-asset-tokens"
                          className={`animate-wallet-fade mt-3 divide-y overflow-hidden rounded-[16px] border ${s.listBox} ${s.divide}`}
                        >
                          {/* Native SOL Row */}
                          <li>
                            <div className="flex items-center justify-between gap-3 px-3.5 py-3">
                              <div className="flex min-w-0 items-center gap-3">
                                <SolanaOfficialIcon size="md" idSuffix="row" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className={`text-[14px] font-bold tracking-[-0.015em] ${s.text}`}>
                                      Solana
                                    </span>
                                    <span
                                      className={`rounded px-1.5 py-[1px] font-mono text-[9.5px] font-semibold uppercase ${
                                        dark ? 'bg-white/[0.07] text-[#8b94a7]' : 'bg-black/[0.05] text-[#6b7280]'
                                      }`}
                                    >
                                      Paper
                                    </span>
                                  </div>
                                  <div className={`mt-0.5 text-[12px] font-medium tabular ${s.sub}`}>
                                    {portfolioReady ? (
                                      `${availableSol.toFixed(2)} SOL`
                                    ) : (
                                      <span
                                        className={`inline-block h-3 w-14 animate-pulse rounded align-middle ${
                                          dark ? 'bg-white/[0.08]' : 'bg-black/[0.06]'
                                        }`}
                                      />
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="shrink-0 text-right leading-tight">
                                {portfolioReady ? (
                                  <>
                                    <div className={`text-[14px] font-bold tabular ${s.text}`}>
                                      {fmtVal(availableSol, 2)}
                                    </div>
                                    <div className={`mt-0.5 text-[11.5px] font-medium tabular ${s.sub}`}>
                                      {isUsd ? `${availableSol.toFixed(2)} SOL` : canShowUsd ? fmtUsd(availUsd) : 'Available'}
                                    </div>
                                  </>
                                ) : (
                                  <span
                                    className={`inline-block h-4 w-16 animate-pulse rounded ${
                                      dark ? 'bg-white/[0.08]' : 'bg-black/[0.06]'
                                    }`}
                                  />
                                )}
                              </div>
                            </div>
                          </li>

                          {/* Held Tokens */}
                          {positions.map((p) => {
                            const up = p.pnlSol >= 0
                            const poolMeta = allPools.find((x) => x.poolAddress === p.poolAddress)
                            const logo = p.imageUrl ?? poolMeta?.imageUrl ?? null
                            return (
                              <li key={p.poolAddress}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectSymbol(p.poolAddress)
                                    onClose()
                                  }}
                                  className={`flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors ${s.rowHover}`}
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <TokenIcon src={logo} symbol={p.symbol} dark={dark} />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className={`truncate text-[14px] font-bold tracking-[-0.015em] ${s.text}`}>
                                          {p.symbol}
                                        </span>
                                        {p.locked && <Lock className={`h-3 w-3 shrink-0 ${s.down}`} />}
                                      </div>
                                      <div className={`mt-0.5 truncate text-[12px] font-medium tabular ${s.sub}`}>
                                        {fmtTokenQty(p.tokens)} {p.symbol}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="shrink-0 text-right leading-tight">
                                    <div className={`text-[14px] font-bold tabular ${s.text}`}>
                                      {fmtVal(p.valueSol, 2)}
                                    </div>
                                    <div className={`mt-0.5 text-[11.5px] font-semibold tabular ${up ? s.up : s.down}`}>
                                      {fmtSignedVal(p.pnlSol, 2)}
                                    </div>
                                  </div>
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      ) : positions.length === 0 ? (
                        <div
                          key="wallet-asset-pos-empty"
                          className={`animate-wallet-fade mt-3 rounded-[16px] border px-4 py-8 text-center ${s.listBox}`}
                        >
                          <p className={`text-[13.5px] font-bold ${s.text}`}>No open positions</p>
                          <p className={`mt-1 text-[12px] ${s.sub}`}>
                            Buy any token in the terminal to open a live paper position.
                          </p>
                        </div>
                      ) : (
                        <ul
                          key="wallet-asset-positions"
                          className={`animate-wallet-fade mt-3 divide-y overflow-hidden rounded-[16px] border ${s.listBox} ${s.divide}`}
                        >
                          {positions.map((p) => {
                            const up = p.pnlSol >= 0
                            const poolMeta = allPools.find((x) => x.poolAddress === p.poolAddress)
                            const logo = p.imageUrl ?? poolMeta?.imageUrl ?? null
                            return (
                              <li key={p.poolAddress}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectSymbol(p.poolAddress)
                                    onClose()
                                  }}
                                  className={`flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors ${s.rowHover}`}
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <TokenIcon src={logo} symbol={p.symbol} dark={dark} />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className={`truncate text-[14px] font-bold tracking-[-0.015em] ${s.text}`}>
                                          {p.symbol}
                                        </span>
                                        {p.locked ? (
                                          <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-[1px] text-[10px] font-semibold ${s.downPill}`}>
                                            <Lock className="h-2.5 w-2.5" />
                                            Trap
                                          </span>
                                        ) : (
                                          <span className={`rounded px-1.5 py-[1px] text-[10px] font-semibold tabular ${up ? s.upPill : s.downPill}`}>
                                            {up ? '+' : ''}
                                            {p.pnlPct.toFixed(1)}%
                                          </span>
                                        )}
                                      </div>
                                      <div className={`mt-0.5 truncate text-[11.5px] font-medium tabular ${s.sub}`}>
                                        {fmtPrice(p.entryPrice)} → {fmtPrice(p.markPrice)}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="shrink-0 text-right leading-tight">
                                    <div className={`text-[14px] font-bold tabular ${s.text}`}>
                                      {fmtVal(p.valueSol, 2)}
                                    </div>
                                    <div className={`mt-0.5 text-[11.5px] font-semibold tabular ${up ? s.up : s.down}`}>
                                      {fmtSignedVal(p.pnlSol, 2)}
                                    </div>
                                  </div>
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      )}

                      {(canShowUsd || positions.length > 0) && (
                        <div className="mt-3 flex justify-center">
                          <CoinGeckoAttribution variant="text" textPreset="price" dark={dark} />
                        </div>
                      )}
                      </div>
                    ) : (
                      /* Dedicated History View with smooth fade + gentle staggered row reveal */
                      <div key="wallet-view-history" className="animate-wallet-fade pt-1">
                      <div className="flex items-center justify-between px-0.5">
                        <h2 className={`text-[15.5px] font-bold tracking-[-0.02em] ${s.text}`}>
                          Activity
                        </h2>
                        <span className={`font-mono text-[11px] font-semibold tabular ${s.sub}`}>
                          {activityItems.length} {activityItems.length === 1 ? 'entry' : 'entries'}
                        </span>
                      </div>

                      {activityItems.length === 0 ? (
                        <div className={`mt-3 rounded-[16px] border px-4 py-12 text-center ${s.listBox}`}>
                          <p className={`text-[13.5px] font-bold ${s.text}`}>No activity yet</p>
                          <p className={`mt-1 text-[12px] ${s.sub}`}>
                            Your paper trades and claimed level SOL will show up here.
                          </p>
                        </div>
                      ) : (
                        <ul className={`mt-3 divide-y overflow-hidden rounded-[16px] border ${s.listBox} ${s.divide}`}>
                          {activityItems.map((entry, idx) => {
                            if (entry.kind === 'claim') {
                              const c = entry.claim
                              return (
                                <li
                                  key={c.id}
                                  style={{ animationDelay: `${Math.min(idx, 8) * 24}ms` }}
                                  className="animate-wallet-fade"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClose()
                                      onOpenLevels?.()
                                    }}
                                    className={`flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors ${s.rowHover}`}
                                  >
                                    <div className="flex min-w-0 items-center gap-3">
                                      <SolanaOfficialIcon size="md" idSuffix={`claim-${c.id}`} />
                                      <div className="min-w-0">
                                        <div className={`truncate text-[13.5px] font-bold tracking-[-0.015em] ${s.text}`}>
                                          Received SOL
                                        </div>
                                        <div className={`mt-0.5 truncate text-[11.5px] font-medium ${s.sub}`}>
                                          {c.level === 0 ? `Bot Duel · ${c.title}` : `Level ${c.level} · ${c.title}`}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="shrink-0 text-right leading-tight">
                                      <div className={`text-[13.5px] font-bold tabular ${s.up}`}>
                                        {fmtSignedVal(c.rewardSol, 2)}
                                      </div>
                                      <div className={`mt-0.5 text-[11px] font-semibold ${s.sub}`}>
                                        Reward
                                      </div>
                                    </div>
                                  </button>
                                </li>
                              )
                            }

                            const h = entry.trade
                            const isBuy = h.side === 'buy'
                            const up = h.pnlSol >= 0
                            const poolMeta =
                              allPools.find((x) => x.poolAddress === h.poolAddress) ||
                              allPools.find((x) => x.symbol === h.symbol)
                            const logo = h.imageUrl ?? poolMeta?.imageUrl ?? null
                            return (
                              <li
                                key={h.id}
                                style={{ animationDelay: `${Math.min(idx, 8) * 24}ms` }}
                                className="animate-wallet-fade"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectSymbol(h.poolAddress)
                                    onClose()
                                  }}
                                  className={`flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors ${s.rowHover}`}
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <TokenIcon src={logo} symbol={h.symbol} dark={dark} />
                                    <div className="min-w-0">
                                      <div className={`truncate text-[13.5px] font-bold tracking-[-0.015em] ${s.text}`}>
                                        {isBuy ? 'Bought' : 'Sold'} {h.symbol}
                                      </div>
                                      <div className={`mt-0.5 truncate text-[11.5px] font-medium tabular ${s.sub}`}>
                                        {isBuy
                                          ? `at ${fmtPrice(h.entryPrice)}`
                                          : `${fmtPrice(h.entryPrice)} → ${fmtPrice(h.exitPrice)}`}
                                      </div>
                                    </div>
                                  </div>

                                  {isBuy ? (
                                    <div className="shrink-0 text-right leading-tight">
                                      <div className={`text-[13.5px] font-bold tabular ${s.text}`}>
                                        {fmtVal(h.sizeSol, 2)}
                                      </div>
                                      <div className={`mt-0.5 text-[11px] font-semibold ${s.up}`}>
                                        Buy
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="shrink-0 text-right leading-tight">
                                      <div className={`text-[13.5px] font-bold tabular ${up ? s.up : s.down}`}>
                                        {fmtSignedVal(h.pnlSol, 3)}
                                      </div>
                                      <div className={`mt-0.5 text-[11px] font-semibold tabular ${s.sub}`}>
                                        {up ? '+' : ''}
                                        {h.pnlPct.toFixed(1)}%
                                      </div>
                                    </div>
                                  )}
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      )}

                      {(canShowUsd || positions.length > 0) && (
                        <div className="mt-3 flex justify-center">
                          <CoinGeckoAttribution variant="text" textPreset="price" dark={dark} />
                        </div>
                      )}
                      </div>
                    )}
                  </div>

                  {/* Soft bottom edge fade so overflowing items dissolve gently into the dock */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t ${
                      dark ? 'from-[#0e1015] via-[#0e1015]/70 to-transparent' : 'from-white via-white/75 to-transparent'
                    }`}
                  />
                </div>

                {/* TrenchFun Floating Bottom Dock Switch (Wallet | History) */}
                <div className={`shrink-0 border-t px-4 py-2.5 ${s.dock}`}>
                  <nav
                    aria-label="Wallet sections"
                    className={`grid grid-cols-2 rounded-[12px] p-1 ${s.dockTrack}`}
                  >
                    {(
                      [
                        { id: 'wallet', label: 'Wallet', icon: WalletIcon },
                        { id: 'history', label: 'History', icon: Clock },
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon
                      const active = view === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setView(item.id)}
                          aria-current={active ? 'page' : undefined}
                          className={`relative inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] text-[12.5px] font-bold transition-colors ${
                            active ? (dark ? 'text-[#0a0a0a]' : 'text-white') : s.dockIdle
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="wallet-dock-pill"
                              transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                              className={`absolute inset-0 rounded-[9px] ${
                                dark ? 'bg-white shadow-xs' : 'bg-[#0a0a0a] shadow-xs'
                              }`}
                            />
                          )}
                          <Icon className="relative z-10 h-3.5 w-3.5" />
                          <span className="relative z-10">{item.label}</span>
                        </button>
                      )
                    })}
                  </nav>
                </div>
              </div>
        </aside>
      </LayoutGroup>
    </div>
  )
}
