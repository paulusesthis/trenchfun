import React, { useEffect, useRef, useState } from 'react'
import { Trophy } from 'lucide-react'

import type { Page } from '../shared/components/TopNav'
import { AgentLogo } from '../shared/components/Logos'
import { useAuth } from '../shared/context/AuthContext'
import { useMarket } from '../shared/context/MarketContext'
import { TraderAvatar } from '../shared/data/avatars'
import { AgentCard } from './components/AgentCard'
import { ReasoningFeed } from './components/ReasoningFeed'
import { ContestedPools } from './components/ContestedPools'
import { BotTradesChart } from './components/BotTradesChart'
import { EquityRaceChart } from './components/EquityRaceChart'
import { trenchApi, type AgentsResponse, type BotDuelSnapshot, type LiveAgentId } from '../shared/api/trenchApi'

type Props = {
  onNavigate?: (page: Page) => void
  onChallenge?: (poolAddress: string) => void
}

export default function Agents({ onChallenge }: Props) {
  const { user } = useAuth()
  const { refresh: refreshMarket } = useMarket()
  const [data, setData] = useState<AgentsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedPoolAddr, setSelectedPoolAddr] = useState<string | null>(null)
  const [duel, setDuel] = useState<BotDuelSnapshot | null>(null)
  const [duelBusy, setDuelBusy] = useState(false)
  const [duelFeedback, setDuelFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)
  const chartSectionRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    const load = () => {
      trenchApi
        .getAgents()
        .then((res) => {
          if (active) {
            setData(res)
            setDuel(res.activeDuel ?? null)
            setLoading(false)
          }
        })
        .catch(() => {
          if (active) setLoading(false)
        })
    }
    load()
    const id = window.setInterval(() => {
      if (!document.hidden) load()
    }, 6000)
    return () => {
      active = false
      window.clearInterval(id)
    }
  }, [user?.id])

  const agents = data?.agents ?? []
  const leaderboard = data?.leaderboard ?? []
  const fills = data?.fills ?? []
  const yourPnl = data?.userPnlSol ?? 0
  const youUp = yourPnl >= 0

  const handleStartDuel = async (rivalId: LiveAgentId) => {
    if (duelBusy) return
    setDuelBusy(true)
    setDuelFeedback(null)
    try {
      const res = await trenchApi.startDuel(rivalId)
      setDuel(res.duel)
      setData((prev) =>
        prev
          ? { ...prev, activeDuel: res.duel, duelWins: res.duelWins, duelCooldowns: res.duelCooldowns }
          : prev,
      )
      void refreshMarket()
    } catch (err) {
      setDuelFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Could not start duel.' })
    } finally {
      setDuelBusy(false)
    }
  }

  const handleClaimDuel = async () => {
    if (duelBusy) return
    setDuelBusy(true)
    setDuelFeedback(null)
    try {
      const res = await trenchApi.claimDuel()
      setDuel(null)
      setDuelFeedback({
        kind: 'ok',
        text:
          res.rewardSol > 0
            ? `Victory! +${res.rewardSol} SOL credited to your wallet.`
            : `Victory recorded against ${res.rivalName}!`,
      })
      const fresh = await trenchApi.getAgents().catch(() => null)
      if (fresh) setData(fresh)
      void refreshMarket()
    } catch (err) {
      setDuelFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Could not claim duel reward.' })
    } finally {
      setDuelBusy(false)
    }
  }

  const handleClearDuel = async () => {
    if (duelBusy) return
    setDuelBusy(true)
    setDuelFeedback(null)
    try {
      await trenchApi.clearDuel()
      setDuel(null)
      setData((prev) => (prev ? { ...prev, activeDuel: null } : prev))
      void refreshMarket()
    } catch {
      setDuel(null)
    } finally {
      setDuelBusy(false)
    }
  }

  const handleInspectPool = (poolAddress: string) => {
    setSelectedPoolAddr(poolAddress)
    chartSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div style={{ fontFamily: 'var(--font-wallet)' }} className="min-h-full bg-wash/40 text-ink">
      <div className="mx-auto max-w-6xl px-4 pt-8 pb-24 sm:px-5 sm:pt-14">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:gap-6 lg:flex-row lg:items-end">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold tracking-[0.14em] text-mute uppercase">
              <span className="h-1.5 w-1.5 rounded-[2px] bg-signal" aria-hidden="true" />
              Live autonomous arena
            </div>
            <h1 className="mt-2 text-[28px] leading-[1.06] font-bold tracking-[-0.03em] sm:mt-2.5 sm:text-[40px]">
              Beat the bots
            </h1>
            <p className="mt-2 max-w-lg text-[13.5px] leading-relaxed text-mute sm:mt-2.5 sm:text-[15px]">
              Three trained AI agents trade live Solana DEX pools with 100 virtual SOL. Inspect their entries on the
              chart, read every decision live, and duel them head-to-head.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start rounded-full border border-line bg-paper py-1.5 pr-3.5 pl-2 text-xs shadow-[0_2px_8px_-6px_rgba(0,0,0,0.08)] lg:self-auto">
            {user ? (
              <>
                <TraderAvatar
                  avatarId={user.avatar}
                  className="h-5 w-5 shrink-0 rounded-full ring-1 ring-inset ring-black/10"
                />
                <span className="max-w-[120px] truncate font-medium text-ink">@{user.username}</span>
              </>
            ) : (
              <span className="pl-1.5 text-mute">You</span>
            )}
            <span className={`font-mono font-semibold tabular ${youUp ? 'text-up' : 'text-down'}`}>
              {youUp ? '+' : ''}
              {yourPnl.toFixed(2)} SOL
            </span>
          </div>
        </div>

        {/* Live Session Leaderboard: You vs 3 Autonomous AI Agents */}
        {leaderboard.length > 0 && (
          <section className="mt-6 overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)] sm:mt-8">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <Trophy className="h-4 w-4 shrink-0 text-ink" />
                <h2 className="truncate text-[13.5px] font-bold tracking-[-0.015em] sm:text-sm">
                  Live session leaderboard
                </h2>
              </div>
              <span className="shrink-0 font-mono text-[10px] font-medium tracking-[0.06em] whitespace-nowrap text-mute uppercase">
                <span className="sm:hidden">Session P&amp;L</span>
                <span className="hidden sm:inline">Ranked by Session P&amp;L</span>
              </span>
            </div>
            <div className="divide-y divide-line">
              {leaderboard.map((row, i) => {
                const up = row.pnlSol >= 0
                return (
                  <div
                    key={row.id}
                    className={`grid grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-2.5 px-4 py-3 sm:grid-cols-[36px_minmax(0,1fr)_120px_110px] sm:gap-4 sm:px-5 ${
                      row.isUser ? 'bg-signal/[0.08]' : ''
                    }`}
                  >
                    <span
                      className={`grid h-6 w-6 place-items-center rounded-full font-mono text-[11px] font-semibold ${
                        i === 0 ? 'bg-ink text-signal' : 'bg-wash text-mute'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <div className="flex min-w-0 items-center gap-2.5">
                      {row.isUser ? (
                        user ? (
                          <TraderAvatar
                            avatarId={user.avatar}
                            className="h-7 w-7 shrink-0 rounded-xl ring-1 ring-inset ring-black/10"
                          />
                        ) : (
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-ink font-mono text-[10px] font-bold text-signal">
                            YOU
                          </span>
                        )
                      ) : (
                        <AgentLogo id={row.id as 'quant' | 'degen' | 'whale'} className="h-7 w-7 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 truncate text-[13px] font-bold tracking-[-0.01em] sm:text-[13.5px]">
                          <span className="truncate">{row.isUser && user ? `@${user.username}` : row.name}</span>
                          {row.isUser && (
                            <span className="shrink-0 rounded-full bg-ink px-1.5 py-0.5 font-mono text-[9px] font-semibold text-signal">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] font-normal text-mute">{row.dnaTitle}</div>
                      </div>
                    </div>
                    <div className="hidden text-right font-mono text-xs text-mute tabular sm:block">
                      {row.trades} trades · {row.winRate}%
                    </div>
                    <div className={`text-right font-mono text-[13px] font-bold whitespace-nowrap tabular sm:text-sm ${up ? 'text-up' : 'text-down'}`}>
                      {up ? '+' : ''}
                      {row.pnlSol.toFixed(2)} SOL
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* Live P&L Race Chart + Server-Backed 5-Minute 1v1 Rival Duel */}
        {agents.length > 0 && (
          <EquityRaceChart
            agents={agents}
            userPnlSol={yourPnl}
            userAvatarId={user?.avatar}
            userName={user?.username}
            duel={duel}
            duelWins={data?.duelWins ?? 0}
            duelCooldowns={data?.duelCooldowns}
            duelBounties={data?.duelBounties}
            duelBusy={duelBusy}
            duelFeedback={duelFeedback}
            onStartDuel={handleStartDuel}
            onClaimDuel={handleClaimDuel}
            onClearDuel={handleClearDuel}
            onChallenge={onChallenge}
          />
        )}

        {/* Agent cards */}
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
          {loading && agents.length === 0
            ? [0, 1, 2].map((i) => (
                <div key={i} className="h-[410px] animate-pulse rounded-2xl border border-line bg-paper p-6" />
              ))
            : agents.map((a, i) => (
                <AgentCard
                  key={a.id}
                  agent={a}
                  rank={i + 1}
                  loading={loading}
                  isRival={duel?.rivalId === a.id}
                  hasActiveDuel={Boolean(duel && !duel.claimed && Date.now() < duel.endsAt)}
                  duelBusy={duelBusy}
                  onStartDuel={handleStartDuel}
                  onInspectPool={handleInspectPool}
                  onChallenge={onChallenge}
                />
              ))}
        </div>

        {/* Interactive Live Bot Trades on Candlestick Chart */}
        <div ref={chartSectionRef}>
          <BotTradesChart
            contestedPools={data?.contestedPools ?? []}
            agents={agents}
            fills={fills}
            selectedPoolAddress={selectedPoolAddr}
            onSelectPool={setSelectedPoolAddr}
            onChallenge={onChallenge}
          />
        </div>

        {/* Live reasoning feed + contested pools */}
        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] lg:items-start">
          <ReasoningFeed
            entries={data?.feed ?? []}
            loading={loading}
            onInspectPool={handleInspectPool}
            onChallenge={onChallenge}
          />
          <ContestedPools
            pools={data?.contestedPools ?? []}
            selectedPoolAddress={selectedPoolAddr}
            onInspectPool={handleInspectPool}
            onChallenge={onChallenge}
          />
        </div>
      </div>
    </div>
  )
}
