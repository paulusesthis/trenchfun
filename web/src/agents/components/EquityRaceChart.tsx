import React, { useEffect, useState } from 'react'
import { ArrowUpRight, Flame, Swords, Timer, Trophy, X } from 'lucide-react'

import { AgentLogo } from '../../shared/components/Logos'
import { TraderAvatar } from '../../shared/data/avatars'
import type { LiveAgentId, LiveAgentSnapshot } from '../../shared/api/trenchApi'

const DUEL_STORAGE_KEY = 'trenchfun:bot_duel_v1'
const DUEL_DURATION_MS = 5 * 60_000

export type ActiveBotDuel = {
  rivalId: LiveAgentId
  startedAt: number
  endsAt: number
  userStartPnl: number
  rivalStartPnl: number
}

const BOT_COLORS: Record<LiveAgentId, { stroke: string; dot: string; label: string }> = {
  quant: { stroke: '#0284c7', dot: 'bg-[#0284c7]', label: 'Quant' },
  degen: { stroke: '#d97706', dot: 'bg-[#d97706]', label: 'Degen' },
  whale: { stroke: '#9333ea', dot: 'bg-[#9333ea]', label: 'Whale' },
}

export function readActiveDuel(): ActiveBotDuel | null {
  try {
    const raw = window.sessionStorage.getItem(DUEL_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ActiveBotDuel
    if (!parsed?.rivalId || !parsed?.endsAt) return null
    return parsed
  } catch {
    return null
  }
}

export function saveActiveDuel(duel: ActiveBotDuel | null) {
  try {
    if (!duel) window.sessionStorage.removeItem(DUEL_STORAGE_KEY)
    else window.sessionStorage.setItem(DUEL_STORAGE_KEY, JSON.stringify(duel))
  } catch {
    // Ignore storage errors
  }
}

function fmtCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * Multi-agent live P&L race chart + interactive 5-minute 1v1 Head-to-Head Rival Duel.
 */
export function EquityRaceChart({
  agents,
  userPnlSol,
  userAvatarId,
  userName,
  duel,
  onStartDuel,
  onClearDuel,
  onChallenge,
}: {
  agents: LiveAgentSnapshot[]
  userPnlSol: number
  userAvatarId?: string
  userName?: string
  duel: ActiveBotDuel | null
  onStartDuel: (rivalId: LiveAgentId) => void
  onClearDuel: () => void
  onChallenge?: (poolAddress: string) => void
}) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  useEffect(() => {
    if (!duel) return
    setNowMs(Date.now())
    const id = window.setInterval(() => {
      if (!document.hidden) setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(id)
  }, [duel])

  const orderedIds: LiveAgentId[] = ['quant', 'degen', 'whale']
  const byId = Object.fromEntries(agents.map((a) => [a.id, a])) as Partial<Record<LiveAgentId, LiveAgentSnapshot>>

  const allValues = [
    0,
    userPnlSol,
    ...orderedIds.flatMap((id) => {
      const c = byId[id]?.curve ?? [0]
      return c.length >= 2 ? c : [0, byId[id]?.pnlSol ?? 0]
    }),
  ]
  const maxVal = Math.max(...allValues, 0.5)
  const minVal = Math.min(...allValues, -0.5)
  const span = Math.max(0.2, maxVal - minVal)
  const W = 520
  const H = 136
  const padY = 14
  const mapY = (v: number) => H - padY - ((v - minVal) / span) * (H - padY * 2)
  const zeroY = mapY(0)

  const rivalAgent = duel ? byId[duel.rivalId] : undefined
  const remainingMs = duel ? Math.max(0, duel.endsAt - nowMs) : 0
  const duelEnded = Boolean(duel && remainingMs <= 0)
  const userDuelDelta = duel ? Number((userPnlSol - duel.userStartPnl).toFixed(3)) : 0
  const rivalDuelDelta =
    duel && rivalAgent ? Number((rivalAgent.pnlSol - duel.rivalStartPnl).toFixed(3)) : 0
  const userAhead = userDuelDelta >= rivalDuelDelta
  const rivalPool = rivalAgent?.positions[0]?.poolAddress

  return (
    <section className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      {/* Multi-bot live PnL race chart */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-paper p-5 shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Live P&amp;L race</h2>
            <p className="text-[11px] text-mute">Session performance from 100 virtual SOL baseline</p>
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            {orderedIds.map((id) => {
              const a = byId[id]
              const c = BOT_COLORS[id]
              const pnl = a?.pnlSol ?? 0
              return (
                <span key={id} className="inline-flex items-center gap-1.5 tabular">
                  <span className={`h-2 w-2 rounded-full ${c.dot}`} />
                  <span className="text-mute">{c.label}</span>
                  <span className={`font-semibold ${pnl >= 0 ? 'text-up' : 'text-down'}`}>
                    {pnl >= 0 ? '+' : ''}
                    {pnl.toFixed(2)}
                  </span>
                </span>
              )
            })}
            <span className="inline-flex items-center gap-1.5 tabular">
              <span className="h-2 w-2 rounded-full bg-[#0a9a58]" />
              {userAvatarId && (
                <TraderAvatar
                  avatarId={userAvatarId}
                  className="h-3.5 w-3.5 shrink-0 rounded-[4px] ring-1 ring-inset ring-black/10"
                />
              )}
              <span className="text-mute">{userName ? `@${userName}` : 'You'}</span>
              <span className={`font-semibold ${userPnlSol >= 0 ? 'text-up' : 'text-down'}`}>
                {userPnlSol >= 0 ? '+' : ''}
                {userPnlSol.toFixed(2)}
              </span>
            </span>
          </div>
        </div>

        <div className="relative mt-4 flex-1">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-[144px] w-full overflow-visible" role="img" aria-label="Live bot equity race chart">
            {/* Baseline 0.00 SOL */}
            <line x1="0" x2={W} y1={zeroY} y2={zeroY} stroke="#d4d4d8" strokeDasharray="3 4" strokeWidth="1" />
            <text x={W - 4} y={zeroY - 4} textAnchor="end" className="fill-[#8a93a6] font-mono text-[9px]">
              0.00 SOL
            </text>

            {/* User live session reference line */}
            <line
              x1="0"
              x2={W}
              y1={mapY(userPnlSol)}
              y2={mapY(userPnlSol)}
              stroke="#0a9a58"
              strokeDasharray="5 4"
              strokeWidth="1.5"
              opacity="0.7"
            />

            {/* 3 Bot equity curves */}
            {orderedIds.map((id) => {
              const raw = byId[id]?.curve ?? [0, 0]
              const pts = raw.length >= 2 ? raw : [0, byId[id]?.pnlSol ?? 0]
              const path = pts
                .map((v, idx) => {
                  const x = (idx / Math.max(1, pts.length - 1)) * (W - 10)
                  return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${mapY(v).toFixed(1)}`
                })
                .join(' ')
              const lastX = W - 10
              const lastY = mapY(pts[pts.length - 1])
              return (
                <g key={id}>
                  <path
                    d={path}
                    fill="none"
                    stroke={BOT_COLORS[id].stroke}
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx={lastX} cy={lastY} r="3.5" fill={BOT_COLORS[id].stroke} stroke="#ffffff" strokeWidth="1.4" />
                </g>
              )
            })}
          </svg>
        </div>
      </div>

      {/* Interactive 5-Minute 1v1 Head-to-Head Rival Duel */}
      <div className="flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-paper p-5 shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)]">
        {duel && rivalAgent ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-ink px-2.5 py-0.5 font-mono text-[10px] font-semibold text-signal uppercase">
                  {duelEnded ? <Trophy className="h-3 w-3" /> : <Timer className="h-3 w-3" />}
                  {duelEnded ? 'Duel Complete' : `5m Duel · ${fmtCountdown(remainingMs)}`}
                </div>
                <h3 className="mt-2 text-sm font-semibold">
                  {userName ? `@${userName}` : 'You'} vs {rivalAgent.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClearDuel}
                aria-label="Cancel duel"
                className="grid h-7 w-7 place-items-center rounded-full text-mute transition-colors hover:bg-wash hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <div className={`rounded-xl border p-3 ${userAhead ? 'border-up/40 bg-up/[0.06]' : 'border-line bg-wash/40'}`}>
                <div className="flex items-center gap-1.5 font-mono text-[10px] text-mute uppercase">
                  {userAvatarId && (
                    <TraderAvatar
                      avatarId={userAvatarId}
                      className="h-3.5 w-3.5 shrink-0 rounded ring-1 ring-inset ring-black/10"
                    />
                  )}
                  <span className="truncate">{userName ? `${userName} Δ` : 'Your Duel Δ'}</span>
                </div>
                <div className={`mt-1 font-mono text-lg font-semibold tabular ${userDuelDelta >= 0 ? 'text-up' : 'text-down'}`}>
                  {userDuelDelta >= 0 ? '+' : ''}
                  {userDuelDelta.toFixed(3)} SOL
                </div>
              </div>
              <div className={`rounded-xl border p-3 ${!userAhead ? 'border-down/35 bg-down/[0.05]' : 'border-line bg-wash/40'}`}>
                <div className="flex items-center gap-1.5 font-mono text-[10px] text-mute uppercase">
                  <AgentLogo id={rivalAgent.id} className="h-3.5 w-3.5 rounded" />
                  <span>{BOT_COLORS[rivalAgent.id].label} Δ</span>
                </div>
                <div className={`mt-1 font-mono text-lg font-semibold tabular ${rivalDuelDelta >= 0 ? 'text-up' : 'text-down'}`}>
                  {rivalDuelDelta >= 0 ? '+' : ''}
                  {rivalDuelDelta.toFixed(3)} SOL
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className={`font-mono text-[11px] font-semibold ${userAhead ? 'text-up' : 'text-down'}`}>
                {duelEnded
                  ? userAhead
                    ? `You beat ${rivalAgent.name} by +${Math.abs(userDuelDelta - rivalDuelDelta).toFixed(3)} SOL!`
                    : `${rivalAgent.name} won by +${Math.abs(rivalDuelDelta - userDuelDelta).toFixed(3)} SOL.`
                  : userAhead
                    ? `Leading by +${Math.abs(userDuelDelta - rivalDuelDelta).toFixed(3)} SOL`
                    : `Trailing by ${Math.abs(rivalDuelDelta - userDuelDelta).toFixed(3)} SOL`}
              </span>
              {duelEnded ? (
                <button
                  type="button"
                  onClick={() => onStartDuel(rivalAgent.id)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3.5 text-xs font-medium text-paper hover:opacity-90"
                >
                  Rematch
                </button>
              ) : rivalPool ? (
                <button
                  type="button"
                  onClick={() => onChallenge?.(rivalPool)}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3.5 text-xs font-medium text-paper hover:opacity-90"
                >
                  <span>Trade rival&apos;s pool</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-signal" />
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-wash px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink uppercase">
                <Flame className="h-3 w-3 text-up" />
                5-Minute 1v1 Duel
              </div>
              <h3 className="mt-2 text-sm font-semibold">Pick a rival bot to race</h3>
              <p className="mt-1 text-xs leading-relaxed text-mute">
                Lock in a 5-minute head-to-head sprint. Your live P&amp;L delta in the terminal races directly against your chosen bot.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {orderedIds.map((id) => {
                const a = byId[id]
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onStartDuel(id)}
                    className="group flex flex-col items-center gap-1.5 rounded-xl border border-line bg-wash/40 px-2 py-2.5 text-center transition-colors hover:border-ink hover:bg-paper"
                  >
                    <AgentLogo id={id} className="h-8 w-8" />
                    <span className="text-[11.5px] font-semibold text-ink">{BOT_COLORS[id].label}</span>
                    <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-mute group-hover:text-ink">
                      <Swords className="h-2.5 w-2.5" />
                      Duel
                    </span>
                    {a && (
                      <span className={`font-mono text-[10px] font-medium tabular ${a.pnlSol >= 0 ? 'text-up' : 'text-down'}`}>
                        {a.pnlSol >= 0 ? '+' : ''}
                        {a.pnlSol.toFixed(2)}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </>
        )}
      </div>
    </section>
  )
}

export { DUEL_DURATION_MS }
