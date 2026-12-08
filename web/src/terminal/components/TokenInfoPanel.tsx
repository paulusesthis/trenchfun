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
      style={{ height, maxHeight: height }}
      className="subtle-scroll overflow-y-auto bg-paper p-5 lg:p-6"
    >
      {/* Token Identity Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
        <div className="flex min-w-0 items-center gap-3">
          {pool.imageUrl ? (
            <img
              src={pool.imageUrl}
              alt={pool.symbol}
              className="h-9 w-9 shrink-0 rounded-full border border-[var(--t-border)] object-cover"
            />
          ) : (
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink font-mono text-[11px] font-semibold text-paper">
              {pool.symbol.slice(0, 2).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[17px] leading-tight font-semibold tracking-tight text-ink">{pool.symbol}</h2>
              <RiskBadge pool={pool} />
            </div>
            <div className="mt-0.5 truncate text-[12.5px] text-[var(--t-muted)]">{pool.name}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <a
            href={getDexTradeUrl(pool)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--t-border)] bg-[var(--t-well)] px-2.5 py-1 text-[11.5px] font-medium text-ink transition-colors hover:border-[var(--t-border-strong)] hover:bg-[var(--t-hover)]"
          >
            <span>Open on {pool.dex}</span>
            <ArrowUpRight className="h-3 w-3 text-[var(--t-muted)]" />
          </a>
          {pool.baseTokenAddress && (
            <a
              href={`https://solscan.io/token/${pool.baseTokenAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--t-border)] bg-[var(--t-well)] px-2.5 py-1 text-[11.5px] font-medium text-ink transition-colors hover:border-[var(--t-border-strong)] hover:bg-[var(--t-hover)]"
            >
              <span>Solscan</span>
              <ArrowUpRight className="h-3 w-3 text-[var(--t-muted)]" />
            </a>
          )}
        </div>
      </div>

      {/* MEXC-style clean 2-column Info body */}
      <div className="mt-5 grid grid-cols-1 gap-8 md:grid-cols-2">
        {/* Left column: Pool Fundamentals */}
        <div>
          <h3 className="text-[14px] font-semibold tracking-tight text-ink">Pool Fundamentals</h3>
          <dl className="mt-3.5 space-y-3">
            {fundamentals.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-4 text-[13px]">
                <dt className="text-[var(--t-muted)]">{row.label}</dt>
                <dd className="font-mono font-medium text-ink tabular">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Right column: On-Chain Contracts & Execution Notes */}
        <div className="space-y-5">
          <div>
            <h3 className="text-[14px] font-semibold tracking-tight text-ink">On-Chain Addresses</h3>
            <div className="mt-3 space-y-2.5">
              {pool.baseTokenAddress && (
                <button
                  type="button"
                  onClick={() => copyText('ca', pool.baseTokenAddress)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--t-border)] bg-[var(--t-well)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--t-border-strong)] hover:bg-[var(--t-hover)]"
                >
                  <div className="min-w-0">
                    <div className="text-[10.5px] text-[var(--t-muted)]">Token Contract (CA)</div>
                    <div className="mt-0.5 truncate font-mono text-[12px] font-medium text-ink">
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
                  <div className="text-[10.5px] text-[var(--t-muted)]">DEX Pool Address</div>
                  <div className="mt-0.5 truncate font-mono text-[12px] font-medium text-ink">
                    {shortAddr(pool.poolAddress)}
                  </div>
                </div>
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-[var(--t-muted)]">
                  {copiedKey === 'pool' ? <Check className="h-3.5 w-3.5 text-up" /> : <Copy className="h-3.5 w-3.5" />}
                </span>
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--t-border-soft)] bg-[var(--t-well)] px-3.5 py-3 text-[12px] leading-relaxed text-[var(--t-muted)]">
            Simulated swaps on <span className="font-medium text-ink">{pool.symbol}/SOL</span> model constant-product AMM
            slippage against live {pool.dex} liquidity ({reserveSol.toFixed(1)} SOL depth) with a 0.25% LP fee.
          </div>
        </div>
      </div>
    </div>
  )
}
