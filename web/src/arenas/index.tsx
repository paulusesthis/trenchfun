import React, { startTransition, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Check, Loader2, ShieldAlert, ShieldCheck, ShieldQuestion, Search, RefreshCw } from 'lucide-react'

import { CoinGeckoAttribution } from '../shared/components/CoinGeckoAttribution'
import { Sparkline } from '../shared/components/Sparkline'
import { TokenTicker } from '../shared/components/TokenTicker'
import { getRiskReasons } from '../shared/components/RiskBadge'
import { useMarket } from '../shared/context/MarketContext'
import { trenchApi, type LivePool } from '../shared/api/trenchApi'
import { fmtPrice, fmtChange } from '../shared/data/tokens'

const SOLANA_CA_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

type ArenaId = 'fresh' | 'longtail' | 'rwa'

type Props = {
  arena?: ArenaId
  scrollToPools?: boolean
  onTrade?: (poolAddress: string) => void
  onNavigate?: (page: 'landing' | 'arenas' | 'terminal' | 'agents') => void
}

function medianUsd(pools: LivePool[]): string {
  if (!pools.length) return '-'
  const sorted = [...pools].map((p) => p.reserveUsd).sort((a, b) => a - b)
  const mid = sorted[Math.floor(sorted.length / 2)]
  if (mid >= 1_000_000) return `$${(mid / 1_000_000).toFixed(1)}M`
  if (mid >= 1_000) return `$${(mid / 1_000).toFixed(0)}K`
  return `$${mid.toFixed(0)}`
}

export default function Arenas(props: Props) {
  const { arena: initialArena = 'fresh', scrollToPools = false, onTrade } = props
  const { arenas, loading, error, refresh, registerPool } = useMarket()
  const [arena, setArena] = useState<ArenaId>(initialArena)
  useEffect(() => {
    setArena(initialArena)
  }, [initialArena])
  const [hideTraps, setHideTraps] = useState(false)
  const [query, setQuery] = useState('')
  const [remoteRows, setRemoteRows] = useState<LivePool[]>([])
  const [searchingRemote, setSearchingRemote] = useState(false)
  const poolsRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<Record<ArenaId, HTMLDivElement | null>>({
    fresh: null,
    longtail: null,
    rwa: null,
  })

  // When arriving from a specific landing-page market card, auto-scroll straight to its coin list
  useEffect(() => {
    if (!scrollToPools) return
    const timer = window.setTimeout(() => {
      poolsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 120)
    return () => window.clearTimeout(timer)
  }, [scrollToPools, initialArena])

  const focusArenaCard = (id: ArenaId) => {
    startTransition(() => setArena(id))
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
      window.requestAnimationFrame(() => {
        cardRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }

  const selectArena = (id: ArenaId) => {
    startTransition(() => setArena(id))
    poolsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const arenaCards = useMemo(() => {
    return ARENA_META.map((meta) => {
      const list = arenas?.[meta.id] ?? []
      const trapPct = list.length
        ? `${Math.round((list.filter((p) => p.risk === 'trap').length / list.length) * 100)}%`
        : '0%'
      return {
        ...meta,
        pools: list,
        poolCount: list.length ? String(list.length) : '-',
        medianLiq: medianUsd(list),
        flaggedPct: trapPct,
      }
    })
  }, [arenas])

  const current = arenaCards.find((a) => a.id === arena) ?? arenaCards[0]

  const trimmedQuery = query.trim()
  const isCaQuery = SOLANA_CA_RE.test(trimmedQuery)

  const rows = useMemo(() => {
    const q = trimmedQuery.toLowerCase()
    return current.pools.filter(
      (t) =>
        (!hideTraps || t.risk !== 'trap') &&
        (q === '' ||
          t.symbol.toLowerCase().includes(q) ||
          t.name.toLowerCase().includes(q) ||
          t.dex.toLowerCase().includes(q) ||
          t.baseTokenAddress.toLowerCase() === q ||
          t.poolAddress.toLowerCase() === q),
    )
  }, [current.pools, hideTraps, trimmedQuery])

  // Query all of Solana via CoinGecko when user pastes a CA or searches outside the active arena
  useEffect(() => {
    if (trimmedQuery.length < 2 || (!isCaQuery && rows.length > 0)) {
      setRemoteRows([])
      setSearchingRemote(false)
      return
    }
    let active = true
    setSearchingRemote(true)
    const timer = window.setTimeout(() => {
      trenchApi
        .searchPools(trimmedQuery)
        .then((res) => {
          if (!active) return
          const existing = new Set(rows.map((r) => r.poolAddress.toLowerCase()))
          setRemoteRows(res.pools.filter((p) => !existing.has(p.poolAddress.toLowerCase())))
        })
        .catch(() => {
          if (active) setRemoteRows([])
        })
        .finally(() => {
          if (active) setSearchingRemote(false)
        })
    }, isCaQuery ? 80 : 320)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [trimmedQuery, isCaQuery, rows])

  const openPool = (pool: LivePool) => {
    registerPool(pool)
    onTrade?.(pool.poolAddress)
  }

  return (
    <div className="min-h-full bg-paper text-ink">
      <div className="[&>div]:border-t-0 border-b border-line">
        <TokenTicker onSelect={onTrade} />
      </div>

      <div className="mx-auto max-w-6xl px-5 pt-8 pb-12 sm:pt-10">
        {/* Header */}
        <div>
          <div className="inline-flex items-center gap-2 font-mono text-[10px] font-medium tracking-[0.14em] text-mute uppercase">
            <span className="h-1.5 w-1.5 rounded-[2px] bg-signal" aria-hidden="true" />
            Live Solana markets
          </div>
          <h1 className="mt-1.5 text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">
            Choose your trading arena
          </h1>
        </div>

        {/* Arena picker */}
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
          {arenaCards.map((a) => {
            const on = a.id === arena
            const barHeights = ['h-1.5', 'h-2', 'h-2.5', 'h-3', 'h-3.5']
            return (
              <div
                key={a.id}
                ref={(el) => {
                  cardRefs.current[a.id] = el
                }}
                role="button"
                tabIndex={0}
                onClick={() => focusArenaCard(a.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    focusArenaCard(a.id)
                  }
                }}
                aria-pressed={on}
                className={`group flex scroll-mt-20 cursor-pointer flex-col rounded-2xl border bg-paper p-5 text-left transition-[border-color,box-shadow] duration-150 ease-out ${
                  on
                    ? 'border-ink shadow-[0_14px_34px_-16px_rgba(0,0,0,0.16)]'
                    : 'border-line shadow-[0_2px_10px_-6px_rgba(0,0,0,0.05)] hover:border-ink/35'
                }`}
              >
                {/* Top row: ascending risk bars + radio/check circle */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="flex items-end gap-[2px]" aria-hidden="true">
                      {barHeights.map((h, i) => (
                        <span
                          key={i}
                          style={{ backgroundColor: i < a.level ? a.accent : '#e2e5e9' }}
                          className={`w-[3px] rounded-[1px] ${h}`}
                        />
                      ))}
                    </span>
                    <span className="text-[11px] font-medium text-mute">{a.risk}</span>
                  </div>

                  {on ? (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-signal">
                      <Check className="h-3 w-3 stroke-[2.5]" />
                    </span>
                  ) : (
                    <span className="h-5 w-5 shrink-0 rounded-full border border-line transition-colors group-hover:border-ink/40" />
                  )}
                </div>

                {/* Title & blurb */}
                <h2 className="mt-4 text-xl font-semibold tracking-tight text-ink">{a.name}</h2>
                <p className="mt-1.5 min-h-[3.6rem] text-[13px] leading-relaxed text-mute">{a.blurb}</p>

                {/* Median liquidity hero stat */}
                <div className="mt-5">
                  <div className="text-[11px] text-mute">Median liquidity</div>
                  <div className="mt-0.5 font-mono text-2xl font-semibold tracking-tight text-ink tabular">
                    {a.medianLiq}
                  </div>
                </div>

                {/* Pools & Flagged inline row */}
                <div className="mt-4 flex items-center gap-5 border-t border-line/70 pt-3 text-xs">
                  <span className="text-mute">
                    Pools <span className="ml-1 font-mono font-semibold text-ink tabular">{a.poolCount}</span>
                  </span>
                  <span className="text-mute">
                    Flagged <span className="ml-1 font-mono font-semibold text-ink tabular">{a.flaggedPct}</span>
                  </span>
                </div>

                {/* Action button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    selectArena(a.id)
                  }}
                  className={`mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-[opacity,background-color] duration-150 ${
                    on
                      ? 'bg-ink text-paper hover:opacity-92'
                      : 'bg-wash text-ink hover:bg-line/70'
                  }`}
                >
                  {on ? (
                    <>
                      Trade {a.name}
                      <ArrowRight className="h-3.5 w-3.5 text-signal" />
                    </>
                  ) : (
                    'Select market'
                  )}
                </button>
              </div>
            )
          })}
        </div>

        {/* Toolbar */}
        <div
          id="arena-pools"
          ref={poolsRef}
          className="mt-8 flex scroll-mt-20 flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-baseline gap-3">
            <h2 className="text-lg font-semibold tracking-tight">{current.name}</h2>
            <span className="flex items-center gap-1.5 font-mono text-xs text-mute">
              <span className={`h-1.5 w-1.5 rounded-full ${error ? 'bg-down' : 'animate-blink bg-up'}`} />
              {loading ? 'Loading live pools…' : error ? 'Temporarily unavailable' : `${rows.length} live pools`}
            </span>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-full border border-line px-3 focus-within:border-ink sm:w-72 sm:flex-none">
              {searchingRemote ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-mute" />
              ) : (
                <Search className="h-3.5 w-3.5 shrink-0 text-mute" />
              )}
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  const first = remoteRows[0] ?? rows[0]
                  if (first) {
                    e.preventDefault()
                    openPool(first)
                  } else if (isCaQuery) {
                    e.preventDefault()
                    onTrade?.(trimmedQuery)
                  }
                }}
                placeholder="Search ticker or paste any Solana CA"
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-faint sm:text-sm"
              />
            </label>
            <button
              onClick={() => setHideTraps(!hideTraps)}
              className="flex h-9 items-center gap-2 rounded-full border border-line px-3 text-sm whitespace-nowrap"
              aria-pressed={hideTraps}
            >
              <span className={`relative h-4 w-7 rounded-full transition-colors duration-150 ease-out ${hideTraps ? 'bg-ink' : 'bg-line'}`}>
                <span
                  className={`absolute top-0.5 h-3 w-3 rounded-full bg-paper transition-transform duration-150 ease-out ${hideTraps ? 'translate-x-3.5' : 'translate-x-0.5'}`}
                />
              </span>
              Hide flagged
            </button>
          </div>
        </div>

        {/* Bounded scrollable table card */}
        <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_2px_10px_-6px_rgba(0,0,0,0.06)]">
          <div className="max-h-[540px] overflow-y-auto">
            <div className="sticky top-0 z-10 hidden grid-cols-[1.6fr_1fr_0.8fr_0.9fr_0.9fr_0.6fr_0.9fr_96px] gap-4 border-b border-line bg-paper/95 px-4 py-2.5 font-mono text-[11px] text-mute backdrop-blur lg:grid">
              <span>Pair</span>
              <span className="text-right">Price</span>
              <span className="text-right">24h</span>
              <span className="text-right">Liquidity</span>
              <span className="text-right">Volume</span>
              <span className="text-right">Age</span>
              <span>Safety</span>
              <span />
            </div>

            {loading &&
              Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 border-b border-line px-4 py-3.5">
                  <div className="h-8 w-8 animate-pulse rounded-full bg-wash" />
                  <div className="h-3 w-32 animate-pulse rounded bg-wash" />
                  <div className="ml-auto h-3 w-20 animate-pulse rounded bg-wash" />
                </div>
              ))}

            {!loading && error && (
              <div className="px-4 py-16 text-center">
                <p className="text-[15px] font-medium text-down">Unable to load live CoinGecko pools</p>
                <p className="mt-1 text-xs text-mute">
              {error || 'Live market data is temporarily unavailable. Please try again in a moment.'}
            </p>
                <button
                  onClick={() => refresh()}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-xs font-medium hover:border-ink"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Retry
                </button>
              </div>
            )}

            {!loading && !error && remoteRows.length > 0 && (
              <>
                <div className="flex items-center justify-between border-b border-line bg-wash/60 px-4 py-2 font-mono text-[10px] tracking-wider text-mute uppercase">
                  <span>{isCaQuery ? 'Matched Solana contract · CoinGecko' : 'All Solana pools · CoinGecko'}</span>
                  <span>{remoteRows.length} live {remoteRows.length === 1 ? 'pool' : 'pools'}</span>
                </div>
                {remoteRows.map((t) => (
                  <Row key={t.poolAddress} t={t} onTrade={() => openPool(t)} />
                ))}
              </>
            )}

            {!loading && !error && rows.length === 0 && remoteRows.length === 0 && (
              <div className="px-4 py-20 text-center">
                <p className="text-[15px] font-medium">
                  {searchingRemote ? 'Searching all live Solana pools on CoinGecko…' : 'No pools match right now'}
                </p>
                <p className="mt-1 text-sm text-mute">
                  {searchingRemote
                    ? 'Looking up contract address and liquidity pools…'
                    : 'Check the Solana contract address, clear the search filter, or show flagged pools.'}
                </p>
              </div>
            )}

            {!loading &&
              !error &&
              rows.map((t, idx) => (
                <Row key={t.poolAddress} t={t} isFirst={idx === 0} onTrade={() => openPool(t)} />
              ))}
          </div>

          <div className="flex flex-col items-center justify-between gap-1.5 border-t border-line bg-wash/35 px-4 py-2.5 text-center sm:flex-row sm:gap-2 sm:text-left">
            <span className="text-[11px] text-mute">
              Live Solana DEX pools across Raydium, Orca, Meteora &amp; Pump
            </span>
            <CoinGeckoAttribution variant="logo" prefix="On-chain data provided by" />
          </div>
        </div>
      </div>
    </div>
  )
}

function Row({ t, onTrade }: { t: LivePool; isFirst?: boolean; onTrade?: (poolAddress: string) => void }) {
  const up = t.change >= 0
  return (
    <div
      onClick={() => onTrade?.(t.poolAddress)}
      className="group grid cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 transition-colors duration-150 ease-out last:border-b-0 hover:bg-wash/70 lg:grid-cols-[1.6fr_1fr_0.8fr_0.9fr_0.9fr_0.6fr_0.9fr_96px]"
    >
      <div className="flex min-w-0 items-center gap-3">
        {t.imageUrl ? (
          <img
            src={t.imageUrl}
            alt={t.symbol}
            className="h-8 w-8 shrink-0 rounded-full border border-line object-cover"
            loading="lazy"
          />
        ) : (
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line font-mono text-[10px] font-semibold">
            {t.symbol.slice(0, 2)}
          </span>
        )}
        <div className="min-w-0">
          <div className="text-sm font-semibold">
            {t.symbol}
            <span className="font-normal text-mute">/SOL</span>
          </div>
          <div className="truncate text-xs text-mute">
            {t.name} · {t.dex}
          </div>
        </div>
      </div>
      <div className="text-right font-mono text-sm tabular lg:order-none">
        {fmtPrice(t.price)}
        <div className={`text-xs lg:hidden ${up ? 'text-up' : 'text-down'}`}>{fmtChange(t.change)}</div>
      </div>
      <div className="hidden items-center justify-end gap-2 lg:flex">
        <Sparkline values={t.spark} up={up} className="h-5 w-12" />
        <span className={`font-mono text-sm tabular ${up ? 'text-up' : 'text-down'}`}>{fmtChange(t.change)}</span>
      </div>
      <div className="hidden flex-col items-end gap-1 lg:flex">
        <span className="font-mono text-sm tabular">{t.liq}</span>
        <span className="h-1 w-16 rounded-full bg-wash">
          <span
            className={`block h-1 rounded-full ${liqDepth(t.reserveUsd) < 25 ? 'bg-down' : 'bg-ink'}`}
            style={{ width: `${Math.max(6, liqDepth(t.reserveUsd))}%` }}
          />
        </span>
      </div>
      <div className="hidden text-right font-mono text-sm tabular lg:block">{t.vol}</div>
      <div className="hidden text-right font-mono text-sm text-mute lg:block">{t.age}</div>
      <div className="col-span-2 flex items-center justify-between lg:col-span-1">
        <Safety pool={t} />
        <span className="font-mono text-xs text-mute lg:hidden">
          Liq {t.liq} · {t.age}
        </span>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation()
          onTrade?.(t.poolAddress)
        }}
        className="hidden items-center justify-center gap-1 rounded-full border border-line px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-[transform,background-color,color,border-color] duration-150 ease-out group-hover:border-ink group-hover:bg-ink group-hover:text-paper active:scale-[0.97] lg:inline-flex"
      >
        Trade <ArrowUpRight className="h-3 w-3" />
      </button>
    </div>
  )
}

function liqDepth(reserveUsd: number) {
  if (!Number.isFinite(reserveUsd) || reserveUsd <= 0) return 0
  return Math.min(100, Math.max(0, ((Math.log10(reserveUsd) - 3) / 4) * 100))
}

function Safety({ pool }: { pool: LivePool }) {
  const tip = getRiskReasons(pool).reasons.join(' · ')
  if (pool.risk === 'trap')
    return (
      <span title={tip} className="inline-flex cursor-help items-center gap-1.5 text-xs font-medium text-down">
        <ShieldAlert className="h-3.5 w-3.5" /> High risk
      </span>
    )
  if (pool.risk === 'caution')
    return (
      <span title={tip} className="inline-flex cursor-help items-center gap-1.5 text-xs font-medium text-ink">
        <ShieldQuestion className="h-3.5 w-3.5 text-warn" /> {pool.reserveUsd < 10_000 ? 'Thin / Caution' : 'Caution'}
      </span>
    )
  return (
    <span title={tip} className="inline-flex cursor-help items-center gap-1.5 text-xs text-mute">
      <ShieldCheck className="h-3.5 w-3.5 text-up" /> Clean
    </span>
  )
}

const ARENA_META: {
  id: ArenaId
  name: string
  risk: string
  blurb: string
  level: number
  accent: string
}[] = [
  {
    id: 'fresh',
    name: 'Fresh Mints',
    risk: 'Extreme risk',
    level: 5,
    accent: '#e5383b',
    blurb: 'Brand-new Solana DEX pools. Snipe launches, dodge thin rugs, and learn to read contracts fast.',
  },
  {
    id: 'longtail',
    name: 'Long Tail',
    risk: 'High risk',
    level: 3,
    accent: '#f5a524',
    blurb: 'Trending Solana micro-caps with real volume. Thin books where your order size moves price.',
  },
  {
    id: 'rwa',
    name: 'Real Yield',
    risk: 'Lower risk',
    level: 1,
    accent: '#0a9a58',
    blurb: 'Tokenized stocks, RWAs, and high-liquidity pools. Deeper reserves and tighter execution.',
  },
]
