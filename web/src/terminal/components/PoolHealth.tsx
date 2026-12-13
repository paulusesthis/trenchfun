import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, ArrowUpRight, Check, ChevronDown, Copy, Loader2, X } from 'lucide-react'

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

/** Live CoinGecko GT Security Score & expandable Top 10 holder distribution. */
export function PoolHealth({
  pool,
  onTop10Change,
}: {
  pool: LivePool
  onTop10Change?: (pct: number | null) => void
}) {
  const [health, setHealth] = useState<TokenHealth | null>(null)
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

    if (!pool.baseTokenAddress) return
    trenchApi
      .getTokenHealth(pool.baseTokenAddress, pool.risk)
      .then((data) => {
        if (active) setHealth(data)
      })
      .catch(() => {})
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
    { label: 'On-chain rug check', ok: !isDrained && pool.risk !== 'trap', note: isDrained ? 'Drained' : 'Scanning…' },
    { label: 'GT Security Score', ok: pool.risk === 'clean', note: pool.gtScore != null ? `${Math.round(pool.gtScore)}/100` : 'Scanning…' },
    { label: 'Pool liquidity & depth', ok: pool.reserveUsd >= 15_000, note: pool.liq },
    { label: 'Sell activity (1h)', ok: pool.sellsH1 > 0 || pool.buysH1 < 10, note: `${pool.sellsH1} sells` },
    { label: 'Holder spread', ok: pool.risk === 'clean', note: 'Checking…' },
  ]
  const checks = rawChecks.map((c) =>
    isDrained && c.label.toLowerCase().includes('liquidity')
      ? { ...c, ok: false, note: `Drained (${pool.liq})` }
      : c,
  )
  const passed = checks.filter((c) => c.ok).length
  const effectiveRisk = isDrained ? 'trap' : (health?.risk ?? pool.risk)
  const tone =
    effectiveRisk === 'trap'
      ? 'text-down'
      : effectiveRisk === 'caution'
        ? 'text-caution'
        : 'text-up'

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

  return (
    <div className="overflow-hidden rounded-[6px] border border-[var(--t-border-soft)] bg-paper text-ink">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="text-[14px] font-bold tracking-[-0.015em]">Pool health</span>
        <span className={`text-[12px] font-semibold tabular ${tone}`}>
          {passed}/{checks.length} passed
        </span>
      </div>
      <ul className="px-4 py-2">
        {checks.map((c) => (
          <li key={c.label} className="flex items-center justify-between py-1.5 text-[12.5px]">
            <span className="flex items-center gap-2 font-medium">
              {c.ok ? <Check className="h-3.5 w-3.5 text-up" /> : <X className="h-3.5 w-3.5 text-down" />}
              {c.label}
            </span>
            {c.note && <span className={`text-[12px] tabular ${c.ok ? 'font-normal text-mute' : 'font-semibold text-down'}`}>{c.note}</span>}
          </li>
        ))}
      </ul>

      {pool.baseTokenAddress && (
        <div className="border-t border-line">
          <button
            type="button"
            onClick={() => setHoldersOpen((v) => !v)}
            aria-expanded={holdersOpen}
            className="w-full px-4 py-3 text-left transition-colors duration-150 hover:bg-wash/50"
          >
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="flex items-center gap-1.5 font-semibold text-ink">
                <span>Top 10 holders</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-mute transition-transform duration-150 ${holdersOpen ? 'rotate-180' : ''}`}
                />
              </span>
              <span className={`font-semibold tabular ${top10 != null && top10 > 50 ? 'text-down' : 'text-ink'}`}>
                {top10 !== null && top10 !== undefined ? `${top10}%` : 'View'}
              </span>
            </div>
            {top10 !== null && top10 !== undefined && (
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-wash">
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${top10 > 50 ? 'bg-down' : 'bg-ink'}`}
                  style={{ width: `${Math.min(100, top10)}%` }}
                />
              </div>
            )}
            {top10 !== null && top10 !== undefined && top10 > 50 && (
              <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-down/25 bg-down/10 px-2.5 py-2 text-[11.5px] leading-snug font-medium text-down">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Top 10 wallets hold {top10}% of supply.</span>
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
                className="overflow-hidden border-t border-line bg-wash/35"
              >
                {holdersLoading ? (
                  <div className="flex items-center justify-center gap-2 px-4 py-5 text-[12px] font-normal text-mute">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading holders…
                  </div>
                ) : holders.length === 0 ? (
                  <div className="px-4 py-5 text-center text-[12px] font-normal text-mute">
                    Holder list unavailable.
                  </div>
                ) : (
                  <div className="subtle-scroll max-h-64 overflow-y-auto divide-y divide-line/60">
                    {holders.map((h) => (
                      <div key={h.address} className="flex items-center justify-between gap-2 px-4 py-2 text-[12px]">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="w-5 shrink-0 text-[11px] font-normal text-mute tabular">#{h.rank}</span>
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
                          <div className={`text-[12px] font-semibold ${h.percentage >= 15 ? 'text-down' : 'text-ink'}`}>
                            {h.percentage.toFixed(2)}%
                          </div>
                          <div className="text-[10.5px] font-normal text-mute">{fmtUsdCompact(h.valueUsd)}</div>
                        </div>
                      </div>
                    ))}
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
