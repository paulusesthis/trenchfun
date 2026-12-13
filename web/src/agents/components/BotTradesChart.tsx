import React, { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, CandlestickChart } from 'lucide-react'

import { CoinGeckoAttribution } from '../../shared/components/CoinGeckoAttribution'
import { AgentLogo } from '../../shared/components/Logos'
import { TrenchLoader } from '../../shared/components/TrenchLoader'
import {
  trenchApi,
  type AgentTradeFill,
  type ContestedPool,
  type LiveAgentId,
  type LiveAgentSnapshot,
  type OhlcvCandle,
} from '../../shared/api/trenchApi'
import { fmtChange, fmtPrice } from '../../shared/data/tokens'
import { ProChart, type ProChartMarker } from '../../terminal/components/ProChart'

const AGENT_META: Record<LiveAgentId, { name: string; short: string; glyph: string; color: string; dot: string }> = {
  quant: { name: 'The Quant', short: 'Quant', glyph: 'Q', color: '#0284c7', dot: 'bg-[#0284c7]' },
  degen: { name: 'The Momentum Degen', short: 'Degen', glyph: 'M', color: '#d97706', dot: 'bg-[#d97706]' },
  whale: { name: 'The Whale Shadower', short: 'Whale', glyph: 'W', color: '#9333ea', dot: 'bg-[#9333ea]' },
}

/**
 * Live interactive candlestick chart inside the Agents Arena showing real CoinGecko candles
 * with each autonomous bot's exact Buy / Exit trade markers pinned on the chart.
 */
export function BotTradesChart({
  contestedPools,
  agents,
  fills,
  selectedPoolAddress,
  onSelectPool,
  onChallenge,
}: {
  contestedPools: ContestedPool[]
  agents: LiveAgentSnapshot[]
  fills: AgentTradeFill[]
  selectedPoolAddress: string | null
  onSelectPool: (poolAddress: string) => void
  onChallenge?: (poolAddress: string) => void
}) {
  const [tf, setTf] = useState<'1m' | '5m' | '15m'>('5m')
  const [candles, setCandles] = useState<OhlcvCandle[]>([])
  const [chartLoading, setChartLoading] = useState(false)
  const [visibleBots, setVisibleBots] = useState<Record<LiveAgentId, boolean>>({
    quant: true,
    degen: true,
    whale: true,
  })

  // Build selectable pool list from contested/held pools + any recently filled pools
  const poolOptions = useMemo(() => {
    const map = new Map<
      string,
      {
        poolAddress: string
        symbol: string
        price: number
        change: number
        liq: string
        imageUrl: string | null
        agents: LiveAgentId[]
      }
    >()

    for (const p of contestedPools) {
      map.set(p.poolAddress.toLowerCase(), { ...p })
    }
    for (const f of fills) {
      const k = f.poolAddress.toLowerCase()
      const existing = map.get(k)
      if (existing) {
        if (!existing.agents.includes(f.agent)) existing.agents = [...existing.agents, f.agent]
      } else {
        map.set(k, {
          poolAddress: f.poolAddress,
          symbol: f.symbol,
          price: f.price,
          change: 0,
          liq: 'Live',
          imageUrl: null,
          agents: [f.agent],
        })
      }
    }
    return Array.from(map.values()).slice(0, 8)
  }, [contestedPools, fills])

  const activePool =
    poolOptions.find((p) => p.poolAddress.toLowerCase() === selectedPoolAddress?.toLowerCase()) ??
    poolOptions[0] ??
    null

  useEffect(() => {
    const addr = activePool?.poolAddress
    if (!addr) {
      setCandles([])
      return
    }
    let active = true
    setCandles([])
    setChartLoading(true)

    trenchApi
      .getOhlcv(addr, tf, { limit: 180 })
      .then((res) => {
        if (!active) return
        setCandles(res.candles)
        setChartLoading(false)
      })
      .catch(() => {
        if (active) setChartLoading(false)
      })

    return () => {
      active = false
    }
  }, [activePool?.poolAddress, tf])

  const poolFills = useMemo(() => {
    if (!activePool) return []
    const target = activePool.poolAddress.toLowerCase()
    return fills.filter((f) => f.poolAddress.toLowerCase() === target && visibleBots[f.agent])
  }, [fills, activePool, visibleBots])

  const poolPositions = useMemo(() => {
    if (!activePool) return []
    const target = activePool.poolAddress.toLowerCase()
    const list: Array<{ agent: LiveAgentId; entryPrice: number; sizeSol: number; pnlPct: number; pnlSol: number }> = []
    for (const a of agents) {
      if (!visibleBots[a.id]) continue
      const pos = a.positions.find((p) => p.poolAddress.toLowerCase() === target)
      if (pos) {
        list.push({
          agent: a.id,
          entryPrice: pos.entryPrice,
          sizeSol: pos.sizeSol,
          pnlPct: pos.pnlPct,
          pnlSol: pos.pnlSol,
        })
      }
    }
    return list
  }, [agents, activePool, visibleBots])

  const markers: ProChartMarker[] = useMemo(() => {
    return poolFills.map((f) => {
      const m = AGENT_META[f.agent]
      return {
        id: f.id,
        time: f.timestamp,
        side: f.side,
        color: m.color,
        label:
          f.side === 'buy'
            ? `${m.glyph} Buy ${f.sol}`
            : `${m.glyph} Exit${f.pnlPct != null ? ` ${f.pnlPct >= 0 ? '+' : ''}${f.pnlPct.toFixed(0)}%` : ''}`,
      }
    })
  }, [poolFills])

  if (poolOptions.length === 0 || !activePool) {
    return null
  }

  return (
    <section className="mt-6 overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)]">
      {/* Header: title, timeframe switcher, bot filter toggles, open in terminal */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <CandlestickChart className="h-4 w-4 text-ink" />
          <div>
            <h2 className="text-sm font-semibold">Bot trades on live chart</h2>
            <p className="text-[11px] text-mute">
              Exact autonomous bot entries and exits plotted directly on CoinGecko candles
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Bot legend / visibility toggles */}
          <div className="flex items-center gap-1 rounded-lg border border-line bg-wash/60 p-0.5">
            {(['quant', 'degen', 'whale'] as LiveAgentId[]).map((id) => {
              const on = visibleBots[id]
              const m = AGENT_META[id]
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setVisibleBots((prev) => ({ ...prev, [id]: !prev[id] }))}
                  aria-pressed={on}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    on ? 'bg-paper text-ink shadow-xs' : 'text-mute opacity-55 hover:opacity-85'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${m.dot}`} />
                  <span>{m.short}</span>
                </button>
              )
            })}
          </div>

          {/* Timeframe toggle */}
          <div className="flex items-center gap-0.5 rounded-lg border border-line bg-wash/60 p-0.5">
            {(['1m', '5m', '15m'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTf(item)}
                className={`rounded-md px-2 py-1 font-mono text-[11px] transition-colors ${
                  tf === item ? 'bg-paper font-semibold text-ink shadow-xs' : 'text-mute hover:text-ink'
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onChallenge?.(activePool.poolAddress)}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3.5 text-xs font-medium whitespace-nowrap text-paper transition-opacity hover:opacity-90"
          >
            <span>Trade {activePool.symbol}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-signal" />
          </button>
        </div>
      </header>

      {/* Pool selector tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-line/70 bg-wash/30 px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {poolOptions.map((p) => {
          const active = p.poolAddress.toLowerCase() === activePool.poolAddress.toLowerCase()
          return (
            <button
              key={p.poolAddress}
              type="button"
              onClick={() => onSelectPool(p.poolAddress)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                active
                  ? 'border-ink bg-ink text-paper'
                  : 'border-line bg-paper text-ink hover:border-ink/40'
              }`}
            >
              {p.imageUrl ? (
                <img src={p.imageUrl} alt={p.symbol} className="h-4 w-4 rounded-full object-cover" />
              ) : (
                <span
                  className={`grid h-4 w-4 place-items-center rounded-full font-mono text-[8px] font-semibold ${
                    active ? 'bg-white/15 text-paper' : 'bg-wash text-ink'
                  }`}
                >
                  {p.symbol.slice(0, 2)}
                </span>
              )}
              <span className="font-mono font-semibold">{p.symbol}</span>
              {p.change !== 0 && (
                <span
                  className={`font-mono text-[10.5px] tabular ${
                    active
                      ? p.change >= 0
                        ? 'text-signal'
                        : 'text-[#ff7b82]'
                      : p.change >= 0
                        ? 'text-up'
                        : 'text-down'
                  }`}
                >
                  {fmtChange(p.change)}
                </span>
              )}
              <span className="flex -space-x-1">
                {p.agents.map((id) => (
                  <span key={id} className="rounded-full ring-1 ring-black/15">
                    <AgentLogo id={id} className="h-4 w-4 rounded-full" />
                  </span>
                ))}
              </span>
            </button>
          )
        })}
      </div>

      {/* Live ProChart with bot markers */}
      <div className="relative h-[340px]">
        <ProChart
          candles={candles}
          tf={tf}
          metric="price"
          supplyMultiplier={0}
          height={340}
          dark={false}
          markers={markers}
          entryPrice={poolPositions[0]?.entryPrice ?? null}
          showPnlOverlay={false}
          seriesKey={`agents:${activePool.poolAddress}:${tf}`}
        />
        {chartLoading && candles.length === 0 && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-paper/90">
            <TrenchLoader size="sm" label={`Loading ${activePool.symbol} candles`} />
          </div>
        )}
      </div>

      {/* Active bot positions & recent fills strip for this pool */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-wash/35 px-5 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {poolPositions.length > 0 ? (
            poolPositions.map((pos) => {
              const m = AGENT_META[pos.agent]
              const up = pos.pnlPct >= 0
              return (
                <span
                  key={pos.agent}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 text-[11px]"
                >
                  <span className={`h-2 w-2 rounded-full ${m.dot}`} />
                  <span className="font-semibold text-ink">{m.short}</span>
                  <span className="font-mono text-mute tabular">
                    {pos.sizeSol.toFixed(1)} SOL @ {fmtPrice(pos.entryPrice)}
                  </span>
                  <span className={`font-mono font-semibold tabular ${up ? 'text-up' : 'text-down'}`}>
                    {up ? '+' : ''}
                    {pos.pnlPct.toFixed(1)}%
                  </span>
                </span>
              )
            })
          ) : (
            <span className="font-mono text-[11px] text-mute">
              {poolFills.length > 0
                ? `${poolFills.length} recent bot ${poolFills.length === 1 ? 'fill' : 'fills'} plotted on ${activePool.symbol}`
                : `No active bot fills on ${activePool.symbol} in this window yet`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[10.5px] text-mute">
            {markers.length} {markers.length === 1 ? 'marker' : 'markers'} on chart · {activePool.liq} liq
          </span>
          <CoinGeckoAttribution variant="logo" prefix="On-chain data provided by" />
        </div>
      </div>
    </section>
  )
}
