import React, { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'

import { LiveCandles } from '../../shared/components/LiveCandles'
import { CoinGeckoLogo } from '../../shared/components/Logos'
import { RiskBadge } from '../../shared/components/RiskBadge'
import { useMarket } from '../../shared/context/MarketContext'
import { trenchApi, type LivePool, type OhlcvCandle } from '../../shared/api/trenchApi'
import { fmtPrice, fmtChange } from '../../shared/data/tokens'
import { getDexTradeUrl } from '../../shared/utils/dexLinks'

const EASE = [0.16, 1, 0.3, 1] as const
const TIMEFRAMES = ['1m', '5m', '1h', '1d'] as const

/** Clean light-mode terminal preview backed by live CoinGecko data. */
export function TerminalPreview({ onTrade }: { onTrade?: (poolAddress: string) => void }) {
  const reduced = useReducedMotion()
  const { arenas, allPools, loading } = useMarket()
  const [selectedTag, setSelectedTag] = useState<string>('Long Tail')
  const [tf, setTf] = useState<(typeof TIMEFRAMES)[number]>('5m')
  const [candles, setCandles] = useState<OhlcvCandle[]>([])

  // Curate 3 contrasting live Solana pools: 1 Fresh Mint, 1 Long Tail, 1 Deep / Real Yield
  const samples = useMemo(() => {
    const freshList = arenas?.fresh ?? []
    const longtailList = arenas?.longtail ?? []
    const rwaList = arenas?.rwa ?? []

    const pickFresh =
      freshList.find((p) => p.reserveUsd >= 3_000 && p.reserveUsd <= 40_000) || freshList[0]
    const pickLongtail =
      longtailList.find((p) => p.poolAddress !== pickFresh?.poolAddress && p.reserveUsd >= 25_000) ||
      longtailList[0]
    const pickDeep =
      [...rwaList]
        .filter((p) => p.poolAddress !== pickFresh?.poolAddress && p.poolAddress !== pickLongtail?.poolAddress)
        .sort((a, b) => b.reserveUsd - a.reserveUsd)[0] || rwaList[0]

    const list: { tag: string; pool: LivePool }[] = []
    if (pickFresh) list.push({ tag: 'Fresh Mint', pool: pickFresh })
    if (pickLongtail) list.push({ tag: 'Long Tail', pool: pickLongtail })
    if (pickDeep) list.push({ tag: 'Deep Pool', pool: pickDeep })
    if (list.length === 0 && allPools[0]) list.push({ tag: 'Live Pool', pool: allPools[0] })
    return list
  }, [arenas, allPools])

  const activeSample = samples.find((s) => s.tag === selectedTag) ?? samples[0]
  const pool = activeSample?.pool

  useEffect(() => {
    if (!pool?.poolAddress) return
    let active = true
    setCandles([])
    trenchApi
      .getOhlcv(pool.poolAddress, tf)
      .then((res) => {
        if (active) setCandles(res.candles)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [pool?.poolAddress, tf])

  if (!pool) {
    return (
      <div className="flex h-[420px] items-center justify-center rounded-3xl border border-line bg-wash/60 font-mono text-xs text-mute">
        {loading ? 'Streaming live CoinGecko terminal preview…' : 'Start API server to preview live Solana pools.'}
      </div>
    )
  }

  const up = pool.change >= 0
  const lastCandle = candles[candles.length - 1]
  const totalTx = pool.buysH1 + pool.sellsH1
  const buysPct = totalTx > 0 ? Math.round((pool.buysH1 / totalTx) * 100) : 50
  const sellsPct = 100 - buysPct

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 24, filter: 'blur(4px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.65, ease: EASE }}
      className="rounded-3xl border border-line bg-wash/70 p-2.5 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.14)] sm:p-3.5"
    >
      {/* Top quick 3-pool switcher */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {samples.map((s) => {
            const active = s.tag === activeSample?.tag
            return (
              <button
                key={s.pool.poolAddress}
                onClick={() => setSelectedTag(s.tag)}
                className={`relative flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors duration-200 ${
                  active
                    ? 'border-transparent text-paper'
                    : 'border-line bg-paper text-mute hover:border-ink/40 hover:text-ink'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="preview-pool-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-ink shadow-xs"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  {s.pool.imageUrl ? (
                    <img src={s.pool.imageUrl} alt={s.pool.symbol} className="h-4 w-4 rounded-full object-cover" />
                  ) : (
                    <span
                      className={`grid h-4 w-4 place-items-center rounded-full font-mono text-[8px] font-semibold ${
                        active ? 'bg-signal text-ink' : 'bg-wash text-ink'
                      }`}
                    >
                      {s.pool.symbol.slice(0, 2)}
                    </span>
                  )}
                  <span className="font-semibold">{s.pool.symbol}</span>
                  <span className={`font-mono text-[10px] ${active ? 'text-paper/65' : 'text-mute'}`}>{s.tag}</span>
                </span>
              </button>
            )
          })}
        </div>

        <span className="hidden items-center gap-1.5 font-mono text-[10px] font-medium text-mute sm:inline-flex">
          <span className="animate-blink h-1.5 w-1.5 rounded-full bg-up" />
          <CoinGeckoLogo className="h-3.5 w-3.5 opacity-55" />
          <span>Live · CoinGecko</span>
        </span>
      </div>

      {/* Single clean white terminal card */}
      <div className="overflow-hidden rounded-2xl border border-line bg-paper">
        {/* Pair header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            {pool.imageUrl ? (
              <img
                src={pool.imageUrl}
                alt={pool.symbol}
                className="h-8 w-8 rounded-full border border-line object-cover"
              />
            ) : (
              <span className="grid h-8 w-8 place-items-center rounded-full bg-ink font-mono text-[10px] font-semibold text-paper">
                {pool.symbol.slice(0, 2)}
              </span>
            )}
            <div className="flex flex-col justify-center gap-1">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="text-sm font-semibold text-ink">{pool.symbol}/SOL</span>
                <RiskBadge pool={pool} />
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] leading-none text-mute">
                <a
                  href={getDexTradeUrl(pool)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`Trade ${pool.symbol} live on ${pool.dex}`}
                  className="inline-flex items-center gap-0.5 rounded bg-wash px-1.5 py-[2px] font-medium text-ink transition-colors duration-150 hover:bg-line/70"
                >
                  <span>{pool.dex}</span>
                  <ArrowUpRight className="h-3 w-3 text-mute" />
                </a>
                <span>· {pool.age} old · Liq {pool.liq} · 24h Vol {pool.vol}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-baseline gap-2 font-mono">
              <span className="text-base font-semibold text-ink tabular">{fmtPrice(pool.price)}</span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular ${
                  up ? 'bg-up/10 text-up' : 'bg-down/10 text-down'
                }`}
              >
                {fmtChange(pool.change)}
              </span>
            </div>

            <button
              onClick={() => onTrade?.(pool.poolAddress)}
              className="group inline-flex items-center gap-1.5 rounded-full bg-ink py-1.5 pr-1.5 pl-3.5 text-xs font-medium text-paper transition-[opacity,transform] duration-200 hover:opacity-92 active:scale-[0.98]"
            >
              <span>Trade {pool.symbol}</span>
              <span className="grid h-5 w-5 place-items-center rounded-full bg-signal text-ink">
                <ArrowUpRight className="h-3 w-3 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </button>
          </div>
        </div>

        {/* Timeframe + OHLC */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 sm:px-5">
          <div className="flex rounded-lg bg-wash p-0.5">
            {TIMEFRAMES.map((t) => (
              <button
                key={t}
                onClick={() => setTf(t)}
                className={`relative rounded-md px-2.5 py-1 font-mono text-[11px] transition-colors duration-200 ${
                  tf === t ? 'font-medium text-ink' : 'text-mute hover:text-ink'
                }`}
              >
                {tf === t && (
                  <motion.span
                    layoutId="preview-tf-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-md bg-paper shadow-xs"
                  />
                )}
                <span className="relative z-10">{t}</span>
              </button>
            ))}
          </div>

          {lastCandle && (
            <div className="hidden gap-x-3.5 font-mono text-[10px] text-mute tabular sm:flex">
              <span>O <span className="text-ink">{fmtPrice(lastCandle.o)}</span></span>
              <span>H <span className="text-ink">{fmtPrice(lastCandle.h)}</span></span>
              <span>L <span className="text-ink">{fmtPrice(lastCandle.l)}</span></span>
              <span>C <span className={lastCandle.c >= lastCandle.o ? 'text-up' : 'text-down'}>{fmtPrice(lastCandle.c)}</span></span>
            </div>
          )}
        </div>

        {/* Light-mode live candles */}
        <div className="px-3 pt-3 pb-1 sm:px-4">
          {candles.length > 0 ? (
            <LiveCandles
              key={pool.poolAddress + tf}
              height={280}
              count={64}
              tone="light"
              price={pool.price}
              data={candles}
            />
          ) : (
            <div className="flex h-[280px] items-center justify-center font-mono text-xs text-mute">
              Loading live CoinGecko candles…
            </div>
          )}
        </div>

        {/* Live 1h Buy/Sell flow bar */}
        <div className="border-t border-line px-4 py-3 sm:px-5">
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span className="font-semibold text-[#0b9e63] tabular">Buys {buysPct}%</span>
            <span className="text-mute">{totalTx.toLocaleString('en-US')} swaps (1h)</span>
            <span className="font-semibold text-[#e02d46] tabular">Sells {sellsPct}%</span>
          </div>
          <div className="mt-2 flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-wash">
            <span
              className="h-full rounded-l-full bg-[#0ecb81] transition-[width] duration-300"
              style={{ width: `${buysPct}%` }}
            />
            <span className="h-full flex-1 rounded-r-full bg-[#f6465d]" />
          </div>
        </div>
      </div>
    </motion.div>
  )
}
