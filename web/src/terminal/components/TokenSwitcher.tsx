import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Loader2, Search } from 'lucide-react'

import { useMarket } from '../../shared/context/MarketContext'
import { trenchApi, type LivePool } from '../../shared/api/trenchApi'
import { fmtPrice, fmtChange } from '../../shared/data/tokens'

const SOLANA_CA_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

/** Switch between curated Solana pools or paste ANY Solana contract address / ticker. */
export function TokenSwitcher({
  current,
  onPick,
}: {
  current: LivePool
  onPick: (poolAddress: string) => void
}) {
  const { allPools, registerPool } = useMarket()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [remotePools, setRemotePools] = useState<LivePool[]>([])
  const [searching, setSearching] = useState(false)
  const [searchDone, setSearchDone] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    // Only auto-focus search on desktop pointers; prevents mobile keyboard pop & viewport zoom
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches) {
      window.requestAnimationFrame(() => inputRef.current?.focus())
    }
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const trimmed = q.trim()
  const isCa = SOLANA_CA_RE.test(trimmed)

  const localMatches = useMemo(() => {
    if (!trimmed) return allPools
    const lower = trimmed.toLowerCase()
    if (isCa) {
      const exact = allPools
        .filter(
          (t) =>
            t.baseTokenAddress.toLowerCase() === lower || t.poolAddress.toLowerCase() === lower,
        )
        .sort((a, b) => b.reserveUsd + b.vol24h - (a.reserveUsd + a.vol24h))
      return exact.length > 0 ? [exact[0]] : []
    }
    return allPools.filter(
      (t) =>
        t.symbol.toLowerCase().includes(lower) ||
        t.name.toLowerCase().includes(lower) ||
        t.dex.toLowerCase().includes(lower) ||
        t.baseTokenAddress.toLowerCase() === lower ||
        t.poolAddress.toLowerCase() === lower,
    )
  }, [allPools, trimmed, isCa])

  // Live CoinGecko search whenever user pastes a Solana CA or searches beyond curated arenas
  useEffect(() => {
    if (!open || trimmed.length < 2) {
      setRemotePools([])
      setSearching(false)
      setSearchDone(false)
      return
    }

    let active = true
    setSearching(true)
    setSearchDone(false)

    const delay = isCa ? 80 : 320
    const timer = window.setTimeout(() => {
      trenchApi
        .searchPools(trimmed)
        .then((res) => {
          if (!active) return
          const lower = trimmed.toLowerCase()
          if (isCa) {
            // Strictly keep only the single best pool belonging to this exact CA
            const exact = res.pools
              .filter(
                (p) =>
                  p.baseTokenAddress.toLowerCase() === lower ||
                  p.poolAddress.toLowerCase() === lower,
              )
              .sort((a, b) => b.reserveUsd + b.vol24h - (a.reserveUsd + a.vol24h))
            setRemotePools(exact.length > 0 ? [exact[0]] : [])
          } else {
            const localAddrs = new Set(localMatches.map((p) => p.poolAddress.toLowerCase()))
            const extra = res.pools.filter((p) => !localAddrs.has(p.poolAddress.toLowerCase()))
            setRemotePools(extra)
          }
          setSearchDone(true)
        })
        .catch(() => {
          if (!active) return
          setRemotePools([])
          setSearchDone(true)
        })
        .finally(() => {
          if (active) setSearching(false)
        })
    }, delay)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [open, trimmed, isCa, localMatches])

  // When a CA is pasted, display only the single best matching token (never duplicate across sections)
  const displayRemote = isCa ? (remotePools.length > 0 ? [remotePools[0]] : []) : remotePools
  const displayLocal = isCa
    ? displayRemote.length > 0
      ? []
      : localMatches.slice(0, 1)
    : localMatches

  const selectPool = (pool: LivePool) => {
    registerPool(pool)
    onPick(pool.poolAddress)
    setOpen(false)
    setQ('')
    setRemotePools([])
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    const first = displayRemote[0] ?? displayLocal[0]
    if (first) {
      e.preventDefault()
      selectPool(first)
    } else if (isCa) {
      e.preventDefault()
      onPick(trimmed)
      setOpen(false)
      setQ('')
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="-ml-1.5 flex items-center gap-2.5 rounded-xl px-2 py-1 text-left transition-colors duration-150 hover:bg-[var(--t-hover)]"
        aria-expanded={open}
      >
        {current.imageUrl ? (
          <img
            src={current.imageUrl}
            alt={current.symbol}
            className="h-9 w-9 shrink-0 rounded-xl border border-[var(--t-border)] bg-paper object-cover"
          />
        ) : (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink text-[12px] font-bold text-paper">
            {current.symbol.slice(0, 2).toUpperCase()}
          </span>
        )}
        <span className="flex min-w-0 flex-col justify-center">
          <span className="text-[17.5px] leading-tight font-bold tracking-[-0.03em] whitespace-nowrap text-ink lg:text-[18.5px]">
            {current.symbol}
            <span className="text-[13.5px] font-medium text-[var(--t-muted)]">/SOL</span>
          </span>
          <span className="max-w-[140px] truncate text-[12px] leading-tight font-normal text-[var(--t-muted)]">
            {current.name}
          </span>
        </span>
        <ChevronDown
          className={`ml-0.5 h-4 w-4 shrink-0 text-ink/70 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: 'top left' }}
            className="absolute top-full left-0 z-40 mt-2 w-[min(390px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[var(--t-elevated-border)] bg-[var(--t-elevated)] text-ink shadow-[0_28px_70px_-16px_rgba(0,0,0,0.6)]"
          >
            <label className="flex items-center gap-2 border-b border-line px-3">
              {searching ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-mute" />
              ) : (
                <Search className="h-3.5 w-3.5 shrink-0 text-mute" />
              )}
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Paste any Solana CA or search token…"
                className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-faint sm:text-[13px]"
              />
            </label>

            <div className="max-h-80 overflow-y-auto py-1">
              {displayRemote.length > 0 && (
                <div>
                  <div className="flex items-center justify-between px-3 py-1.5 font-mono text-[10px] tracking-wider text-mute uppercase">
                    <span>{isCa ? 'Matched Solana contract' : 'All Solana pools · CoinGecko'}</span>
                    <span>Liq / 24h</span>
                  </div>
                  <ul>
                    {displayRemote.map((t) => (
                      <PoolRow
                        key={t.poolAddress}
                        pool={t}
                        active={t.poolAddress === current.poolAddress}
                        showLiq
                        onClick={() => selectPool(t)}
                      />
                    ))}
                  </ul>
                </div>
              )}

              {displayLocal.length > 0 && (
                <div>
                  {displayRemote.length > 0 && (
                    <div className="border-t border-line px-3 py-1.5 font-mono text-[10px] tracking-wider text-mute uppercase">
                      Curated arenas
                    </div>
                  )}
                  <ul>
                    {displayLocal.map((t) => (
                      <PoolRow
                        key={t.poolAddress}
                        pool={t}
                        active={t.poolAddress === current.poolAddress}
                        onClick={() => selectPool(t)}
                      />
                    ))}
                  </ul>
                </div>
              )}

              {displayLocal.length === 0 && displayRemote.length === 0 && (
                <div className="px-4 py-6 text-center text-xs text-mute">
                  {searching ? (
                    'Searching all live Solana pools on CoinGecko…'
                  ) : searchDone ? (
                    'No active Solana DEX pool found for that address or symbol.'
                  ) : (
                    'Type a token ticker or paste any Solana contract address.'
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function PoolRow({
  pool,
  active,
  showLiq = false,
  onClick,
}: {
  pool: LivePool
  active: boolean
  showLiq?: boolean
  onClick: () => void
}) {
  return (
    <li>
      <button
        onClick={onClick}
        className={`grid w-full grid-cols-[minmax(0,1fr)_auto_64px] items-center gap-3 px-3 py-2 text-left transition-colors duration-150 hover:bg-[var(--t-elevated-well)] ${
          active ? 'bg-[var(--t-elevated-well)]' : ''
        }`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {pool.imageUrl ? (
            <img
              src={pool.imageUrl}
              alt={pool.symbol}
              className="h-8 w-8 shrink-0 rounded-xl border border-[var(--t-border)] object-cover"
            />
          ) : (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-ink text-[11px] font-bold text-paper">
              {pool.symbol.slice(0, 2).toUpperCase()}
            </span>
          )}
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[14px] font-bold tracking-[-0.015em]">
              <span className="truncate">{pool.symbol}</span>
              {pool.risk === 'trap' && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-down" aria-label="High risk" />}
            </span>
            <span className="block truncate text-[11.5px] font-normal text-mute">
              {pool.dex}
              {showLiq ? ` · ${pool.liq}` : ` · ${pool.name}`}
            </span>
          </span>
        </span>
        <span className="text-[12.5px] font-semibold tabular">{fmtPrice(pool.price)}</span>
        <span className={`text-right text-[12px] font-semibold tabular ${pool.change >= 0 ? 'text-up' : 'text-down'}`}>
          {fmtChange(pool.change)}
        </span>
      </button>
    </li>
  )
}
