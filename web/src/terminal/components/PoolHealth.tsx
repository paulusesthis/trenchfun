import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react'

import { trenchApi, type LivePool, type TokenHealth, type TokenHolder } from '../../shared/api/trenchApi'

const EASE = [0.22, 1, 0.36, 1] as const

function shortAddr(addr: string): string {
  if (addr.length <= 10) return addr
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`
}

function fmtUsdCompact(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '-'
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`
  return `$${v.toFixed(0)}`
}

function fmtTokensCompact(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '0'
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return v.toFixed(v >= 1 ? 1 : 3)
}

function shortMetricLabel(label: string): string {
  const lower = label.toLowerCase()
  if (lower.includes('gt security')) return 'Security Score'
  if (lower.includes('liquidity')) return 'Liquidity'
  if (lower.includes('swap') || lower.includes('tax')) return 'Swap Integrity'
  if (lower.includes('holder')) return 'Top 10 Share'
  if (lower.includes('sell')) return '1h Sells'
  return label
}

function splitMetricValue(label: string, note?: string, ok?: boolean): { main: string; suffix?: string } {
  if (!note) return { main: ok ? 'Pass' : 'Flag' }
  const cleaned = label.toLowerCase().includes('holder') ? note.replace(/^Top 10:\s*/i, '') : note
  const slashIdx = cleaned.indexOf('/100')
  if (slashIdx > 0) {
    return { main: cleaned.slice(0, slashIdx), suffix: '/100' }
  }
  return { main: cleaned }
}

/** Minimalist, flat Pool Health & expandable Top 10 holder distribution. */
export function PoolHealth({
  pool,
  onTop10Change,
  embedded = false,
}: {
  pool: LivePool
  onTop10Change?: (pct: number | null) => void
  embedded?: boolean
}) {
  const [health, setHealth] = useState<TokenHealth | null>(null)
  const [healthLoading, setHealthLoading] = useState(false)
  const [holdersOpen, setHoldersOpen] = useState(false)
  const [holders, setHolders] = useState<TokenHolder[]>([])
  const [holdersLoading, setHoldersLoading] = useState(false)
  const [holdersLoaded, setHoldersLoaded] = useState(false)
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setHealth(null)
    setHoldersOpen(false)
    setHolders([])
    setHoldersLoaded(false)
    setHoldersLoading(false)
    setCopiedAddr(null)

    if (!pool.baseTokenAddress) {
      setHealthLoading(false)
      return
    }
    setHealthLoading(true)
    trenchApi
      .getTokenHealth(pool.baseTokenAddress, pool.risk)
      .then((data) => {
        if (active) setHealth(data)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHealthLoading(false)
      })
    return () => {
      active = false
    }
  }, [pool.baseTokenAddress, pool.risk])

  // Lazy-fetch actual Top 10 holder addresses & balances when user expands the dropdown
  useEffect(() => {
    if (!holdersOpen || holdersLoaded || !pool.baseTokenAddress) return
    let active = true
    setHoldersLoading(true)

    trenchApi
      .getTokenHolders(pool.baseTokenAddress, 10)
      .then((res) => {
        if (!active) return
        setHolders(res.holders)
        setHoldersLoaded(true)
      })
      .catch(() => {
        if (active) setHoldersLoaded(true)
      })
      .finally(() => {
        if (active) setHoldersLoading(false)
      })

    return () => {
      active = false
    }
  }, [holdersOpen, holdersLoaded, pool.baseTokenAddress])

  const isDrained = pool.reserveUsd < 500
  const rawChecks = health?.checks ?? [
    { label: 'On-chain rug check', ok: !isDrained && pool.risk !== 'trap', note: isDrained ? 'Drained' : 'Verified' },
    { label: 'GT Security Score', ok: pool.risk === 'clean', note: pool.gtScore != null ? `${Math.round(pool.gtScore)}/100` : 'Pending' },
    { label: 'Pool liquidity & depth', ok: pool.reserveUsd >= 15_000, note: pool.liq },
    { label: 'Swap & tax integrity', ok: pool.sellsH1 > 0 || pool.buysH1 < 10, note: `${pool.sellsH1} sells` },
    { label: 'Holder concentration', ok: pool.risk === 'clean', note: 'Pending' },
  ]
  const checks = rawChecks.map((c) =>
    isDrained && c.label.toLowerCase().includes('liquidity')
      ? { ...c, ok: false, note: `Drained (${pool.liq})` }
      : c,
  )

  const rugCheck = checks.find((c) => c.label.toLowerCase().includes('rug')) ?? checks[0]
  const metricChecks = checks.filter((c) => c !== rugCheck).slice(0, 4)

  const passed = checks.filter((c) => c.ok).length
  const effectiveRisk = isDrained || health?.rugged ? 'trap' : (health?.risk ?? pool.risk)
  const rugSafe = Boolean(rugCheck?.ok) && !isDrained

  const summaryLabel =
    isDrained || health?.rugged
      ? 'Rugged'
      : effectiveRisk === 'trap'
        ? 'High risk'
        : `${passed}/${checks.length} passed`

  const summaryDot =
    effectiveRisk === 'trap' ? 'bg-down' : effectiveRisk === 'caution' ? 'bg-caution' : 'bg-up'

  const summaryText =
    effectiveRisk === 'trap' ? 'text-down' : 'text-ink'

  const computedTop10 =
    holders.length > 0 ? Math.min(100, Math.round(holders.reduce((s, h) => s + h.percentage, 0))) : null
  const top10 = health?.top10Pct ?? computedTop10

  useEffect(() => {
    onTop10Change?.(top10 ?? null)
  }, [top10, onTop10Change])

  const copyAddress = (addr: string) => {
    navigator.clipboard?.writeText(addr).catch(() => {})
    setCopiedAddr(addr)
    window.setTimeout(() => setCopiedAddr((cur) => (cur === addr ? null : cur)), 1400)
  }

  const onChainFlags = (health?.onChainFlags ?? []).filter(Boolean).slice(0, 3)

  return (
    <div
      className={
        embedded
          ? 'relative overflow-hidden bg-paper text-ink'
          : 'relative overflow-hidden rounded-[6px] border border-[var(--t-border-soft)] bg-paper text-ink'
      }
    >
      {/* Crisp solid monochrome scan progress bar (no gradients) */}
      {healthLoading && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden bg-[var(--t-well-alt)]">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '260%' }}
            transition={{ duration: 1.05, repeat: Infinity, ease: 'easeInOut' }}
            className="h-full w-2/5 bg-ink"
          />
        </div>
      )}

      {/* Minimal Header */}
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink">Pool health</span>

        {healthLoading ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-normal text-mute">
            <Loader2 className="h-3 w-3 animate-spin text-ink" />
            Scanning
          </span>
        ) : (
          <span className={`inline-flex items-center gap-1.5 text-[11.5px] tabular ${summaryText}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${summaryDot}`} />
            {effectiveRisk === 'trap' ? (
              <span className="font-semibold">{summaryLabel}</span>
            ) : (
              <span>
                <span className="font-semibold text-ink">{passed}</span>
                <span className="font-normal text-mute">/{checks.length} passed</span>
              </span>
            )}
          </span>
        )}
      </div>

      {/* Body */}
      <AnimatePresence mode="wait" initial={false}>
        {healthLoading ? (
          <motion.div
            key="health-scanning"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
          >
            {/* Clean flat scanning band */}
            <div className="border-b border-line px-4 py-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[10.5px] font-semibold tracking-[0.08em] text-mute uppercase">
                  On-chain rug check
                </span>
                <div className="flex items-center gap-1">
                  {[0, 1, 2].map((dot) => (
                    <motion.span
                      key={dot}
                      animate={{ opacity: [0.2, 1, 0.2] }}
                      transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.18 }}
                      className="h-1 w-1 rounded-full bg-ink"
                    />
                  ))}
                </div>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ink opacity-40" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-ink" />
                </span>
                <span className="text-[16px] font-bold tracking-[-0.02em] text-ink">Running scan…</span>
              </div>
              <p className="mt-0.5 text-[11.5px] text-mute">Checking contract authorities &amp; liquidity</p>
            </div>

            {/* Flat hairline 2x2 skeleton */}
            <div className="grid grid-cols-2 gap-px bg-line">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="bg-paper px-4 py-3.5">
                  <div className="h-2.5 w-16 animate-pulse rounded bg-[var(--t-well-alt)]" />
                  <div className="mt-2.5 h-5 w-14 animate-pulse rounded bg-[var(--t-well-alt)]" />
                </div>
              ))}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="health-ready"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: EASE }}
          >
            {/* Editorial On-Chain Rug Check Hero Band */}
            {rugCheck && (
              <div className="border-b border-line px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-medium tracking-[0.09em] text-mute/80 uppercase">
                    On-chain rug check
                  </span>
                  {rugSafe ? (
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-mute/80" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-down" />
                  )}
                </div>

                <div className="mt-1.5 flex items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${rugSafe ? 'bg-up' : 'bg-down'}`} />
                  <span
                    className={`text-[20px] leading-none font-bold tracking-[-0.03em] ${
                      rugSafe ? 'text-ink' : 'text-down'
                    }`}
                  >
                    {isDrained
                      ? 'Drained'
                      : rugCheck.note && rugCheck.note.toLowerCase() !== 'scanning'
                        ? rugCheck.note
                        : rugSafe
                          ? 'Verified'
                          : 'Flagged'}
                  </span>
                </div>

                <p className="mt-1.5 text-[12px] leading-snug font-normal text-mute">
                  {isDrained
                    ? 'Pool liquidity is drained; sells exit near 0 SOL.'
                    : rugSafe
                      ? 'No critical contract traps detected.'
                      : 'Contract risk flags detected on chain.'}
                </p>

                {onChainFlags.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {onChainFlags.map((flag) => (
                      <span
                        key={flag}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[var(--t-border)] bg-[var(--t-well)] px-2 py-0.5 text-[11px] font-medium text-ink/85"
                      >
                        <span className="h-1 w-1 shrink-0 rounded-full bg-down" />
                        {flag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Typography-Led Hairline 2x2 Metric Grid */}
            <div className="grid grid-cols-2 gap-px bg-line">
              {metricChecks.map((c) => {
                const label = shortMetricLabel(c.label)
                const { main, suffix } = splitMetricValue(c.label, c.note, c.ok)
                return (
                  <div key={c.label} className="bg-paper px-4 py-3">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-[11px] font-normal text-mute">{label}</span>
                      <span
                        aria-label={c.ok ? 'Passed' : 'Flagged'}
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${c.ok ? 'bg-up' : 'bg-down'}`}
                      />
                    </div>
                    <div className="mt-1 flex items-baseline gap-0.5 tabular">
                      <span className="truncate text-[15px] leading-none font-semibold tracking-[-0.02em] text-ink">
                        {main}
                      </span>
                      {suffix && <span className="text-[11px] font-normal text-mute/75">{suffix}</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expandable Top 10 Holders */}
      {pool.baseTokenAddress && (
        <div className="border-t border-line">
          <button
            type="button"
            onClick={() => setHoldersOpen((v) => !v)}
            aria-expanded={holdersOpen}
            className="w-full px-4 py-3 text-left transition-colors duration-150 hover:bg-wash/50"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink/85">
                <Users className="h-3.5 w-3.5 text-mute" />
                <span>Top 10 holders</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-mute transition-transform duration-150 ${holdersOpen ? 'rotate-180' : ''}`}
                />
              </span>
              <span className="text-[14px] leading-none font-semibold tracking-[-0.015em] text-ink tabular">
                {top10 !== null && top10 !== undefined ? `${top10}%` : 'View'}
              </span>
            </div>

            {top10 !== null && top10 !== undefined && (
              <div className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-[var(--t-well-alt)]">
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${top10 > 50 ? 'bg-down' : 'bg-ink'}`}
                  style={{ width: `${Math.min(100, top10)}%` }}
                />
              </div>
            )}

            {top10 !== null && top10 !== undefined && top10 > 50 && (
              <div className="mt-2.5 flex items-center gap-2 text-[11.5px] leading-snug text-mute">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-down" />
                <span>
                  Top 10 wallets hold <strong className="font-semibold text-ink">{top10}%</strong> of supply.
                </span>
              </div>
            )}
          </button>

          <AnimatePresence initial={false}>
            {holdersOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE }}
                className="overflow-hidden border-t border-line bg-[var(--t-well)]/40"
              >
                {holdersLoading ? (
                  <div className="flex items-center justify-center gap-2 px-4 py-5 text-[12px] font-medium text-mute">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-ink" />
                    Loading top holders…
                  </div>
                ) : holders.length === 0 ? (
                  <div className="px-4 py-5 text-center text-[12px] font-normal text-mute">
                    Holder list unavailable.
                  </div>
                ) : (
                  <div className="subtle-scroll max-h-64 overflow-y-auto divide-y divide-line/60">
                    {holders.map((h) => {
                      const highShare = h.percentage >= 15
                      return (
                        <div
                          key={h.address}
                          className="flex items-center justify-between gap-2 px-4 py-2.5 text-[12px]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="w-5 shrink-0 text-[11px] font-medium text-mute tabular">
                              #{h.rank}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <a
                                  href={h.explorerUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={h.address}
                                  className="inline-flex items-center gap-0.5 truncate text-[12px] font-semibold text-ink transition-colors hover:text-up"
                                >
                                  <span className="truncate">{h.label || shortAddr(h.address)}</span>
                                  <ArrowUpRight className="h-3 w-3 shrink-0 text-mute" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => copyAddress(h.address)}
                                  title={copiedAddr === h.address ? 'Copied!' : `Copy ${h.address}`}
                                  aria-label={`Copy address ${h.address}`}
                                  className="grid h-4 w-4 shrink-0 place-items-center rounded text-mute transition-colors hover:bg-wash hover:text-ink"
                                >
                                  {copiedAddr === h.address ? (
                                    <Check className="h-2.5 w-2.5 text-up" />
                                  ) : (
                                    <Copy className="h-2.5 w-2.5" />
                                  )}
                                </button>
                              </div>
                              <div className="text-[10.5px] font-normal text-mute tabular">
                                {fmtTokensCompact(h.amount)} {pool.symbol}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 text-right tabular">
                            <div className={`text-[12.5px] font-bold ${highShare ? 'text-down' : 'text-ink'}`}>
                              {h.percentage.toFixed(2)}%
                            </div>
                            <div className="text-[10.5px] font-normal text-mute">{fmtUsdCompact(h.valueUsd)}</div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
