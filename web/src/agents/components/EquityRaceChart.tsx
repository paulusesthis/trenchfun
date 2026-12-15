import React, { useEffect, useState } from 'react'
import { ArrowUpRight, CheckCircle2, Flame, Loader2, Swords, Timer, Trophy, X } from 'lucide-react'

import { AgentLogo } from '../../shared/components/Logos'
import { TrenchLoader } from '../../shared/components/TrenchLoader'
import { TraderAvatar } from '../../shared/data/avatars'
import type { BotDuelSnapshot, DuelBountyInfo, LiveAgentId, LiveAgentSnapshot } from '../../shared/api/trenchApi'

const DUEL_DURATION_MS = 5 * 60_000
const DUEL_COOLDOWN_MS = 24 * 60 * 60_000

const DEFAULT_BOUNTIES: Record<LiveAgentId, DuelBountyInfo> = {
  degen: { name: 'The Degen', rewardSol: 10, difficulty: 'Easy' },
  whale: { name: 'The Whale', rewardSol: 15, difficulty: 'Medium' },
  quant: { name: 'The Quant', rewardSol: 25, difficulty: 'Hard' },
}

const BOT_COLORS: Record<LiveAgentId, { stroke: string; dot: string; label: string }> = {
  quant: { stroke: '#0284c7', dot: 'bg-[#0284c7]', label: 'Quant' },
  degen: { stroke: '#d97706', dot: 'bg-[#d97706]', label: 'Degen' },
  whale: { stroke: '#9333ea', dot: 'bg-[#9333ea]', label: 'Whale' },
}

function fmtCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * Multi-agent live P&L race chart + server-backed 5-minute 1v1 Rival Duel with SOL bounties.
 */
export function EquityRaceChart({
  agents,
  userPnlSol,
  userAvatarId,
  userName,
  duel,
  duelWins = 0,
  duelCooldowns = {},
  duelBounties = DEFAULT_BOUNTIES,
  duelBusy = false,
  duelFeedback = null,
  onStartDuel,
  onClaimDuel,
  onClearDuel,
  onChallenge,
}: {
  agents: LiveAgentSnapshot[]
  userPnlSol: number
  userAvatarId?: string
  userName?: string
  duel: BotDuelSnapshot | null
  duelWins?: number
  duelCooldowns?: Partial<Record<LiveAgentId, number>>
  duelBounties?: Record<LiveAgentId, DuelBountyInfo>
  duelBusy?: boolean
  duelFeedback?: { kind: 'ok' | 'err'; text: string } | null
  onStartDuel: (rivalId: LiveAgentId) => void
  onClaimDuel: () => void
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

  const botValues = [
    0,
    ...orderedIds.flatMap((id) => {
      const c = byId[id]?.curve ?? [0]
      return c.length >= 2 ? c : [0, byId[id]?.pnlSol ?? 0]
    }),
  ]
  const botMax = Math.max(...botValues, 0.25)
  const botMin = Math.min(...botValues, -0.25)
  const botSpan = Math.max(0.5, botMax - botMin)
  const userInScale = userPnlSol <= botMax + botSpan * 2 && userPnlSol >= botMin - botSpan * 2
  const scaledValues = userInScale ? [...botValues, userPnlSol] : botValues
  const rawMax = Math.max(...scaledValues, 0.25)
  const rawMin = Math.min(...scaledValues, -0.25)
  const padVal = Math.max(0.08, (rawMax - rawMin) * 0.12)
  const maxVal = rawMax + padVal
  const minVal = rawMin - padVal
  const span = Math.max(0.2, maxVal - minVal)
  const W = 520
  const H = 148
  const padY = 14
  const plotRight = W - 62
  const mapY = (v: number) => H - padY - ((v - minVal) / span) * (H - padY * 2)
  const zeroY = mapY(0)
  const userColor = userPnlSol >= 0 ? '#0a9a58' : '#e5383b'

  const rivalAgent = duel ? byId[duel.rivalId] : undefined
  const remainingMs = duel ? Math.max(0, duel.endsAt - nowMs) : 0
  const duelEnded = Boolean(duel && remainingMs <= 0)
  const userDuelDelta = duel ? Number((userPnlSol - duel.userStartPnl).toFixed(3)) : 0
  const rivalDuelDelta =
    duel && rivalAgent ? Number((rivalAgent.pnlSol - duel.rivalStartPnl).toFixed(3)) : (duel?.rivalDelta ?? 0)
  const qualified = Boolean(duel && duel.qualifyingTrades >= 1)
  const userAhead = userDuelDelta > rivalDuelDelta
  const canClaimWin = Boolean(duel && duelEnded && userAhead && qualified && !duel.claimed)
  const rivalPool = rivalAgent?.positions[0]?.poolAddress ?? agents[0]?.positions[0]?.poolAddress
  const pickerOrder: LiveAgentId[] = ['degen', 'whale', 'quant']

  return (
    <section className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      {/* Multi-bot live PnL race chart */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-line bg-paper p-4 shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[13.5px] font-bold tracking-[-0.015em] sm:text-sm">Live P&amp;L race</h2>
            <p className="text-[11px] text-mute">Live session P&amp;L vs. autonomous bots</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[11px]">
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
          <svg viewBox={`0 0 ${W} ${H}`} className="h-[152px] w-full overflow-visible" role="img" aria-label="Live bot equity race chart">
            {/* Subtle top & bottom horizontal guides with right-side SOL axis ticks */}
            <line x1="0" x2={plotRight} y1={padY} y2={padY} stroke="#e4e4e7" strokeWidth="0.75" />
            <text x={W - 2} y={padY + 3} textAnchor="end" className="fill-[#8a93a6] font-mono text-[9px]">
              {`${maxVal >= 0 ? '+' : ''}${maxVal.toFixed(2)}`}
            </text>

            <line x1="0" x2={plotRight} y1={H - padY} y2={H - padY} stroke="#e4e4e7" strokeWidth="0.75" />
            <text x={W - 2} y={H - padY + 3} textAnchor="end" className="fill-[#8a93a6] font-mono text-[9px]">
              {`${minVal >= 0 ? '+' : ''}${minVal.toFixed(2)}`}
            </text>

            {/* Baseline 0.00 SOL */}
            <line x1="0" x2={plotRight} y1={zeroY} y2={zeroY} stroke="#a1a1aa" strokeDasharray="3 4" strokeWidth="1" />
            {Math.abs(zeroY - padY) > 14 && Math.abs(zeroY - (H - padY)) > 14 && (
              <text x={W - 2} y={zeroY + 3} textAnchor="end" className="fill-[#64748b] font-mono text-[9px] font-semibold">
                0.00
              </text>
            )}

            {/* User live session reference line (only plotted inside chart when in scale) */}
            {userInScale && (
              <g>
                <line
                  x1="0"
                  x2={plotRight}
                  y1={mapY(userPnlSol)}
                  y2={mapY(userPnlSol)}
                  stroke={userColor}
                  strokeDasharray="4 4"
                  strokeWidth="1.4"
                  opacity="0.8"
                />
                <text
                  x={plotRight - 4}
                  y={Math.max(padY + 9, mapY(userPnlSol) - 4)}
                  textAnchor="end"
                  fill={userColor}
                  className="font-mono text-[9px] font-semibold"
                >
                  {`${userName ? `@${userName}` : 'You'} ${userPnlSol >= 0 ? '+' : ''}${userPnlSol.toFixed(2)} SOL`}
                </text>
              </g>
            )}

            {/* 3 Bot equity curves */}
            {orderedIds.map((id) => {
              const raw = byId[id]?.curve ?? [0, 0]
              const pts = raw.length >= 2 ? raw : [0, byId[id]?.pnlSol ?? 0]
              const path = pts
                .map((v, idx) => {
                  const x = (idx / Math.max(1, pts.length - 1)) * plotRight
                  return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${mapY(v).toFixed(1)}`
                })
                .join(' ')
              const lastX = plotRight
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

          {!userInScale && (
            <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-wash/50 px-2.5 py-1 text-[11px]">
              <span className="text-mute">
                {userPnlSol < botMin ? '↓ Below bot scale:' : '↑ Above bot scale:'}{' '}
                <strong className="font-semibold text-ink">{userName ? `@${userName}` : 'You'}</strong>
              </span>
              <span className={`font-mono font-semibold tabular ${userPnlSol >= 0 ? 'text-up' : 'text-down'}`}>
                {userPnlSol >= 0 ? '+' : ''}
                {userPnlSol.toFixed(2)} SOL
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Server-Backed 5-Minute 1v1 Rival Duel with SOL Bounties */}
      <div className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-line bg-paper p-4 shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)] sm:p-5">
        {duelBusy && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-paper/85 backdrop-blur-[2px]">
            <TrenchLoader size="sm" label={duel ? 'Updating duel…' : 'Starting duel…'} />
          </div>
        )}
        {duel && rivalAgent ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-ink px-2.5 py-0.5 font-mono text-[10px] font-semibold text-signal uppercase">
                    {duelEnded ? <Trophy className="h-3 w-3" /> : <Timer className="h-3 w-3" />}
                    {duelEnded ? 'Duel Complete' : `5m Duel · ${fmtCountdown(remainingMs)}`}
                  </div>
                  {duel.rewardSol > 0 ? (
                    <span className="inline-flex items-center rounded-full border border-up/30 bg-up/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-up">
                      +{duel.rewardSol} SOL bounty
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-line bg-wash px-2 py-0.5 font-mono text-[10px] font-medium text-mute">
                      Practice
                    </span>
                  )}
                </div>
                <h3 className="mt-2 text-sm font-semibold">
                  {userName ? `@${userName}` : 'You'} vs {rivalAgent.name}
                </h3>
              </div>
              <button
                type="button"
                disabled={duelBusy}
                onClick={onClearDuel}
                aria-label="Cancel duel"
                className="grid h-7 w-7 place-items-center rounded-full text-mute transition-colors hover:bg-wash hover:text-ink disabled:opacity-40"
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
                  <span className="truncate">{userName ? `${userName} Δ` : 'Your 5m Δ'}</span>
                </div>
                <div className={`mt-1 font-mono text-[15px] font-bold whitespace-nowrap tabular sm:text-lg ${userDuelDelta >= 0 ? 'text-up' : 'text-down'}`}>
                  {userDuelDelta >= 0 ? '+' : ''}
                  {userDuelDelta.toFixed(3)} SOL
                </div>
              </div>
              <div className={`rounded-xl border p-3 ${!userAhead ? 'border-down/35 bg-down/[0.05]' : 'border-line bg-wash/40'}`}>
                <div className="flex items-center gap-1.5 font-mono text-[10px] text-mute uppercase">
                  <AgentLogo id={rivalAgent.id} className="h-3.5 w-3.5 rounded" />
                  <span>{BOT_COLORS[rivalAgent.id].label} 5m Δ</span>
                </div>
                <div className={`mt-1 font-mono text-[15px] font-bold whitespace-nowrap tabular sm:text-lg ${rivalDuelDelta >= 0 ? 'text-up' : 'text-down'}`}>
                  {rivalDuelDelta >= 0 ? '+' : ''}
                  {rivalDuelDelta.toFixed(3)} SOL
                </div>
              </div>
            </div>

            {/* Qualifying trade status bar */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-line bg-wash/45 px-3 py-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                <CheckCircle2 className={`h-3.5 w-3.5 ${qualified ? 'text-up' : 'text-mute/50'}`} />
                {qualified
                  ? `Qualified (${duel.qualifyingTrades} trade${duel.qualifyingTrades === 1 ? '' : 's'})`
                  : `Place 1 trade (>= ${duel.minTradeSol} SOL) to qualify`}
              </span>
              <span className={`font-mono text-[10.5px] font-semibold ${userAhead ? 'text-up' : 'text-down'}`}>
                {userAhead
                  ? `+${Math.abs(userDuelDelta - rivalDuelDelta).toFixed(3)} ahead`
                  : `-${Math.abs(rivalDuelDelta - userDuelDelta).toFixed(3)} behind`}
              </span>
            </div>

            {duelFeedback && (
              <p
                className={`mt-2 text-[11px] font-medium ${
                  duelFeedback.kind === 'ok' ? 'text-up' : 'text-down'
                }`}
              >
                {duelFeedback.text}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-mute">
                {duelEnded
                  ? canClaimWin
                    ? `You beat ${rivalAgent.name}!`
                    : !qualified
                      ? 'No qualifying trade placed.'
                      : `${rivalAgent.name} won this round.`
                  : 'Trade in the terminal before time runs out.'}
              </span>

              {canClaimWin ? (
                <button
                  type="button"
                  disabled={duelBusy}
                  onClick={onClaimDuel}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#2fe3a0] px-4 text-xs font-bold text-[#0a0a0a] transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {duelBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trophy className="h-3.5 w-3.5" />
                  )}
                  <span>{duel.rewardSol > 0 ? `Claim +${duel.rewardSol} SOL` : 'Record Win'}</span>
                </button>
              ) : duelEnded ? (
                <button
                  type="button"
                  disabled={duelBusy}
                  onClick={() => onStartDuel(rivalAgent.id)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3.5 text-xs font-semibold text-paper hover:opacity-90 disabled:opacity-50"
                >
                  Rematch
                </button>
              ) : rivalPool ? (
                <button
                  type="button"
                  onClick={() => onChallenge?.(rivalPool)}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3.5 text-xs font-semibold text-paper hover:opacity-90"
                >
                  <span>Trade now</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-signal" />
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-wash px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink uppercase">
                  <Flame className="h-3 w-3 text-up" />
                  5-Minute Bot Duel
                </div>
                {duelWins > 0 && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold text-ink tabular">
                    <Trophy className="h-3 w-3 text-up" />
                    {duelWins} win{duelWins === 1 ? '' : 's'}
                  </span>
                )}
              </div>
              <h3 className="mt-2 text-sm font-semibold">Beat a bot, win Paper SOL</h3>
              <p className="mt-1 text-xs leading-relaxed text-mute">
                Out-trade your chosen bot over 5 minutes (min 1 trade &ge; 0.5 SOL) to claim its SOL bounty.
              </p>
              {duelFeedback && (
                <p
                  className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                    duelFeedback.kind === 'ok'
                      ? 'border-up/25 bg-up/10 text-up'
                      : 'border-down/25 bg-down/10 text-down'
                  }`}
                >
                  {duelFeedback.text}
                </p>
              )}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {pickerOrder.map((id) => {
                const bounty = duelBounties[id] ?? DEFAULT_BOUNTIES[id]
                const lastClaim = duelCooldowns[id] ?? 0
                const onCooldown = lastClaim > 0 && nowMs - lastClaim < DUEL_COOLDOWN_MS
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={duelBusy}
                    onClick={() => onStartDuel(id)}
                    className="group flex flex-col items-center gap-1 rounded-xl border border-line bg-wash/40 px-2 py-2.5 text-center transition-colors hover:border-ink hover:bg-paper disabled:opacity-50"
                  >
                    <AgentLogo id={id} className="h-8 w-8" />
                    <span className="mt-0.5 text-[11.5px] font-semibold text-ink">{BOT_COLORS[id].label}</span>
                    <span className="text-[10px] font-medium text-mute">{bounty.difficulty}</span>
                    <span
                      className={`mt-0.5 inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular ${
                        onCooldown
                          ? 'bg-wash text-mute'
                          : 'bg-up/12 text-up group-hover:bg-ink group-hover:text-signal'
                      }`}
                    >
                      {onCooldown ? (
                        'Claimed'
                      ) : (
                        <>
                          <Swords className="h-2.5 w-2.5" />+{bounty.rewardSol} SOL
                        </>
                      )}
                    </span>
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
