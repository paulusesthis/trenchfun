import React, { useEffect, useState } from 'react'
import { Check, Flag, Play, Timer, Trophy, X } from 'lucide-react'

import { useMarket } from '../../shared/context/MarketContext'
import { trenchApi } from '../../shared/api/trenchApi'

const SPRINT_SECONDS = 5 * 60 // Crisp 5-minute Trench Sprint simulation

function fmtCountdown(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/**
 * Interactive 5-Minute Trench Sprint simulation bar:
 * Tracks live countdown, session PnL delta, Rank vs the 3 AI bots, and 3 live coaching missions.
 */
export function TrenchSprintBar({ onOpenAgents }: { onOpenAgents?: () => void }) {
  const { portfolio } = useMarket()
  const [active, setActive] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(SPRINT_SECONDS)
  const [startEquity, setStartEquity] = useState(100)
  const [startTradesCount, setStartTradesCount] = useState(0)
  const [userRank, setUserRank] = useState<number | null>(null)
  const [finishedReport, setFinishedReport] = useState<{
    deltaSol: number
    tradesDone: number
    riskIq: number
    rank: number | null
  } | null>(null)

  const currentEquity = portfolio?.totalEquitySol ?? 100
  const totalTrades = (portfolio?.history.length ?? 0) + (portfolio?.positions.length ?? 0)
  const riskIq = portfolio?.coachSummary?.riskIq ?? 74
  const avgImpact = portfolio?.coachSummary?.avgImpactPct ?? 0
  const trapsTriggered = portfolio?.coachSummary?.trapsTriggered ?? 0

  // Countdown tick
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setActive(false)
          setFinishedReport({
            deltaSol: Number((currentEquity - startEquity).toFixed(3)),
            tradesDone: Math.max(0, totalTrades - startTradesCount),
            riskIq,
            rank: userRank,
          })
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [active, currentEquity, startEquity, totalTrades, startTradesCount, riskIq, userRank])

  // Poll live rank vs the 3 bots during an active sprint
  useEffect(() => {
    if (!active) return
    let mounted = true
    const loadRank = () => {
      trenchApi
        .getAgents()
        .then((res) => {
          if (!mounted) return
          const idx = res.leaderboard.findIndex((r) => r.isUser)
          if (idx >= 0) setUserRank(idx + 1)
        })
        .catch(() => {})
    }
    loadRank()
    const id = window.setInterval(loadRank, 8000)
    return () => {
      mounted = false
      window.clearInterval(id)
    }
  }, [active])

  const startSprint = () => {
    setFinishedReport(null)
    setStartEquity(currentEquity)
    setStartTradesCount(totalTrades)
    setSecondsLeft(SPRINT_SECONDS)
    setActive(true)
  }

  const finishEarly = () => {
    setActive(false)
    setFinishedReport({
      deltaSol: Number((currentEquity - startEquity).toFixed(3)),
      tradesDone: Math.max(0, totalTrades - startTradesCount),
      riskIq,
      rank: userRank,
    })
  }

  const sprintDelta = currentEquity - startEquity
  const sprintTrades = Math.max(0, totalTrades - startTradesCount)
  const missions = [
    { label: 'Execute a live trade', done: sprintTrades >= 1 },
    { label: 'Avg impact < 2%', done: sprintTrades >= 1 && avgImpact < 2 },
    { label: 'Zero honeypot locks', done: trapsTriggered === 0 },
  ]

  if (finishedReport) {
    const up = finishedReport.deltaSol >= 0
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink bg-ink px-4 py-3 text-paper shadow-[0_12px_30px_-14px_rgba(0,0,0,0.35)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-signal px-2.5 py-1 font-mono text-[10px] font-bold text-ink uppercase">
            <Flag className="h-3 w-3" /> Sprint Complete
          </span>
          <span className="text-xs">
            Sprint P&amp;L:{' '}
            <strong className={`font-mono ${up ? 'text-signal' : 'text-[#ff6b6b]'}`}>
              {up ? '+' : ''}
              {finishedReport.deltaSol.toFixed(3)} SOL
            </strong>
          </span>
          <span className="text-xs text-paper/70">
            · {finishedReport.tradesDone} {finishedReport.tradesDone === 1 ? 'trade' : 'trades'} · Risk IQ{' '}
            <strong className="font-mono text-paper">{finishedReport.riskIq}/100</strong>
            {finishedReport.rank ? ` · Rank #${finishedReport.rank} vs Bots` : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={startSprint}
            className="rounded-full bg-paper px-3 py-1.5 text-[11px] font-semibold text-ink transition-opacity hover:opacity-90"
          >
            Run again
          </button>
          <button
            onClick={() => setFinishedReport(null)}
            aria-label="Dismiss sprint report"
            className="grid h-7 w-7 place-items-center rounded-full bg-paper/10 text-paper/75 hover:bg-paper/20 hover:text-paper"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    )
  }

  if (!active) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-4 py-2.5 shadow-[0_2px_10px_-6px_rgba(0,0,0,0.05)]">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-wash px-2.5 py-1 font-mono text-[10px] font-semibold text-ink">
            <Timer className="h-3 w-3 text-up" />
            TRENCH SPRINT
          </span>
          <span className="text-mute">
            Challenge the 3 AI bots in a timed 5-minute live Solana session with live coaching missions.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden rounded-full border border-line bg-wash/50 px-2.5 py-1 font-mono text-[10px] font-semibold text-ink sm:inline-flex">
            Risk IQ {riskIq}/100
          </span>
          <button
            onClick={startSprint}
            className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-xs font-semibold text-paper transition-opacity hover:opacity-90"
          >
            <Play className="h-3 w-3 fill-signal text-signal" />
            Start 5m Sprint
          </button>
        </div>
      </div>
    )
  }

  const up = sprintDelta >= 0

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink bg-paper px-4 py-2.5 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.16)]">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-2.5 py-1 font-mono text-xs font-semibold text-signal tabular">
          <span className="h-1.5 w-1.5 animate-blink rounded-full bg-signal" />
          {fmtCountdown(secondsLeft)}
        </span>

        <span className="font-mono text-xs font-semibold tabular">
          <span className="text-mute">Sprint </span>
          <span className={up ? 'text-up' : 'text-down'}>
            {up ? '+' : ''}
            {sprintDelta.toFixed(3)} SOL
          </span>
        </span>

        {userRank && (
          <button
            onClick={onOpenAgents}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-wash/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-ink hover:border-ink"
          >
            <Trophy className="h-3 w-3 text-up" />#{userRank} vs Bots
          </button>
        )}

        <div className="hidden items-center gap-2 xl:flex">
          {missions.map((m) => (
            <span
              key={m.label}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                m.done ? 'bg-up/10 text-up' : 'bg-wash text-mute'
              }`}
            >
              <Check className={`h-3 w-3 ${m.done ? 'opacity-100' : 'opacity-30'}`} />
              {m.label}
            </span>
          ))}
        </div>
      </div>

      <button
        onClick={finishEarly}
        className="rounded-full border border-line px-3 py-1 text-[11px] font-medium text-mute transition-colors hover:border-ink hover:text-ink"
      >
        Finish sprint
      </button>
    </div>
  )
}
