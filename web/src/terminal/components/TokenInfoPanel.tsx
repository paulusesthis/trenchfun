import React, { useState } from 'react'
import { ArrowUpRight, Check, Copy } from 'lucide-react'

import type { LivePool } from '../../shared/api/trenchApi'
import { RiskBadge } from '../../shared/components/RiskBadge'
import { getDexTradeUrl } from '../../shared/utils/dexLinks'

function shortAddr(addr: string): string {
  if (!addr || addr.length <= 16) return addr
  return `${addr.slice(0, 8)}...${addr.slice(-8)}`
}

function fmtDateShort(iso: string | null): string {
  if (!iso) return 'Unknown'
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return 'Unknown'
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/**
 * MEXC-style "Info" tab inside the left chart column: non-redundant pool fundamentals,
 * on-chain addresses, and external explorer links (without repeating top-bar stats or Pool Health).
 */
export function TokenInfoPanel({
  pool,
  solPriceUsd,
  buysH1,
  sellsH1,
  height = 520,
}: {
  pool: LivePool
  solPriceUsd: number
  buysH1: number
  sellsH1: number
  height?: number
}) {
  const [copiedKey, setCopiedKey] = useState<'ca' | 'pool' | null>(null)
  const solPx = solPriceUsd > 0 ? solPriceUsd : 100
  const reserveSol = Math.max(0, pool.reserveUsd / 2 / solPx)
  const volToLiq = pool.reserveUsd > 0 ? pool.vol24h / pool.reserveUsd : 0
  const totalTx1h = buysH1 + sellsH1
  const buyShare = totalTx1h > 0 ? Math.round((buysH1 / totalTx1h) * 100) : 50
  const arenaLabel =
    pool.arena === 'fresh' ? 'Fresh Mints' : pool.arena === 'rwa' ? 'Deep Liquidity' : 'Long Tail'

  const copyText = (key: 'ca' | 'pool', value: string) => {
    if (!value) return
    navigator.clipboard?.writeText(value).catch(() => {})
    setCopiedKey(key)
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1500)
  }

  const fundamentals: { label: string; value: string }[] = [
    { label: 'DEX Venue', value: pool.dex },
    { label: 'Arena', value: arenaLabel },
    { label: 'Pool SOL Depth', value: `${reserveSol.toFixed(1)} SOL` },
    { label: '24H Vol / Liq', value: `${volToLiq.toFixed(2)}x` },
    { label: '1H Buy Share', value: `${buyShare}% (${totalTx1h} tx)` },
    { label: 'Pool Created', value: pool.createdAt ? `${fmtDateShort(pool.createdAt)} (${pool.age})` : pool.age },
    ...(pool.holders > 0 ? [{ label: 'Holders', value: pool.holders.toLocaleString('en-US') }] : []),
    ...(pool.gtScore != null ? [{ label: 'GT Security Score', value: `${Math.round(pool.gtScore)} / 100` }] : []),
  ]

  return (
    <div
      style={{ '--info-h': `${height}px` } as React.CSSProperties}
      className="subtle-scroll w-full max-w-full overflow-x-hidden bg-paper p-4 sm:p-5 lg:h-[var(--info-h)] lg:max-h-[var(--info-h)] lg:overflow-y-auto lg:p-6"
    >
      {/* Token Identity Header */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
        <div className="flex min-w-0 items-center gap-3">
          {pool.imageUrl ? (
            <img
              src={pool.imageUrl}
              alt={pool.symbol}
              className="h-10 w-10 shrink-0 rounded-xl border border-[var(--t-border)] object-cover"
            />
          ) : (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink text-[12px] font-bold text-paper">
              {pool.symbol.slice(0, 2).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] leading-tight font-bold tracking-[-0.025em] text-ink">{pool.symbol}</h2>
              <RiskBadge pool={pool} />
            </div>
            <div className="mt-0.5 truncate text-[12.5px] font-normal text-[var(--t-muted)]">{pool.name}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <a
            href={getDexTradeUrl(pool)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--t-border)] bg-[var(--t-well)] px-2.5 py-1 text-[12px] font-medium text-ink transition-colors hover:border-[var(--t-border-strong)] hover:bg-[var(--t-hover)]"
          >
            <span>{pool.dex}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[var(--t-muted)]" />
          </a>
          {pool.baseTokenAddress && (
            <a
              href={`https://solscan.io/token/${pool.baseTokenAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--t-border)] bg-[var(--t-well)] px-2.5 py-1 text-[12px] font-medium text-ink transition-colors hover:border-[var(--t-border-strong)] hover:bg-[var(--t-hover)]"
            >
              <span>Solscan</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--t-muted)]" />
            </a>
          )}
        </div>
      </div>

      {/* Clean 2-column Info body */}
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-2">
        {/* Left column: Pool Fundamentals */}
        <div className="min-w-0">
          <h3 className="text-[14.5px] font-bold tracking-[-0.02em] text-ink">Fundamentals</h3>
          <dl className="mt-3.5 space-y-3">
            {fundamentals.map((row) => (
              <div key={row.label} className="flex min-w-0 items-center justify-between gap-4 text-[13px]">
                <dt className="shrink-0 font-normal text-[var(--t-muted)]">{row.label}</dt>
                <dd className="min-w-0 truncate text-right font-semibold text-ink tabular">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Right column: On-Chain Contracts */}
        <div className="min-w-0">
          <h3 className="text-[14.5px] font-bold tracking-[-0.02em] text-ink">Addresses</h3>
          <div className="mt-3 space-y-2.5">
            {pool.baseTokenAddress && (
              <button
                type="button"
                onClick={() => copyText('ca', pool.baseTokenAddress)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--t-border)] bg-[var(--t-well)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--t-border-strong)] hover:bg-[var(--t-hover)]"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-normal text-[var(--t-muted)]">Token Contract (CA)</div>
                  <div className="mt-0.5 truncate text-[12.5px] font-semibold text-ink">
                    {shortAddr(pool.baseTokenAddress)}
                  </div>
                </div>
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-[var(--t-muted)]">
                  {copiedKey === 'ca' ? <Check className="h-3.5 w-3.5 text-up" /> : <Copy className="h-3.5 w-3.5" />}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => copyText('pool', pool.poolAddress)}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--t-border)] bg-[var(--t-well)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--t-border-strong)] hover:bg-[var(--t-hover)]"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-normal text-[var(--t-muted)]">DEX Pool</div>
                <div className="mt-0.5 truncate text-[12.5px] font-semibold text-ink">
                  {shortAddr(pool.poolAddress)}
                </div>
              </div>
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-[var(--t-muted)]">
                {copiedKey === 'pool' ? <Check className="h-3.5 w-3.5 text-up" /> : <Copy className="h-3.5 w-3.5" />}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
