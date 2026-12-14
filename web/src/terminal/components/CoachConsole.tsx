import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, MessageCircle, RotateCcw, Send, Square, TrendingDown, TrendingUp, Volume2, VolumeX, X } from 'lucide-react'

import type { EnrichedPosition, LivePool, PoolTrade } from '../../shared/api/trenchApi'
import { trenchApi } from '../../shared/api/trenchApi'
import { TrenchMascot } from '../../shared/components/TrenchMascot'

export type CoachAction =
  | { label: string; kind: 'set_size'; sol: number }
  | { label: string; kind: 'quick_sell'; pct: number }
  | { label: string; kind: 'open_agents' }

export type CoachTradeEvent = {
  seq: number
  side: 'buy' | 'sell'
  sol: number
  symbol: string
  impactPct: number
  pnlSol?: number
  pnlPct?: number
}

export type CoachMessage = {
  id: string
  role: 'coach' | 'user'
  tone?: 'neutral' | 'good' | 'warn' | 'danger'
  time: string
  text: string
  action?: CoachAction
}

const EASE = [0.22, 1, 0.36, 1] as const

function nowTime() {
  return new Date().toTimeString().slice(0, 8)
}

function safeSolForImpact(reserveUsd: number, solPx: number, targetPct: number): number {
  if (!Number.isFinite(reserveUsd) || reserveUsd < 500) return 0
  const reserveSol = reserveUsd / 2 / Math.max(1, solPx)
  const ratio = targetPct / 100
  const raw = (reserveSol * ratio) / Math.max(0.01, 1 - ratio)
  return Math.max(0.05, Number(Math.min(25, raw).toFixed(2)))
}

const DEFAULT_QUICK_PROMPTS = [
  { id: 'enter', label: 'Should I buy?' },
  { id: 'size', label: 'Safe size?' },
  { id: 'rug', label: 'Rug check' },
  { id: 'bots', label: 'Bots view' },
] as const

const POSITION_QUICK_PROMPTS = [
  { id: 'tp', label: 'Take profit?' },
  { id: 'hold', label: 'Should I hold?' },
  { id: 'rug', label: 'Rug check' },
  { id: 'bots', label: 'Bots view' },
] as const

const RISKY_QUICK_PROMPTS = [
  { id: 'why-risky', label: 'Why is it risky?' },
  { id: 'better-pool', label: 'Better pool?' },
  { id: 'rug', label: 'Rug check' },
  { id: 'bots', label: 'Bots view' },
] as const

/**
 * Animated TrenchFun AI Coach peeping from the screen edge of the terminal:
 * - Reacts with a live speech bubble written beside its head on trades, slippage spikes, whale swaps & PnL milestones
 * - Clicking the coach (or bubble) opens the interactive NVIDIA NIM chat panel
 */
const PIP_CHATS_STORAGE_KEY = 'trenchsim:pip_chats_v1'
const PIP_MUTED_STORAGE_KEY = 'trenchsim:pip_muted_v1'
const PIP_DOCK_STORAGE_KEY = 'trenchsim:pip_dock_v1'
const MAX_SAVED_POOLS = 25
const MAX_SAVED_MSGS_PER_POOL = 24
const PIP_SIZE = 60
const PIP_MIN_TOP = 58
const PIP_DRAG_THRESHOLD = 6

type PipEdge = 'left' | 'right'
type PipDock = { edge: PipEdge; topPct: number }

function readPipDock(): PipDock {
  try {
    const raw = window.localStorage.getItem(PIP_DOCK_STORAGE_KEY)
    if (!raw) return { edge: 'right', topPct: 0 }
    const parsed = JSON.parse(raw) as Partial<PipDock>
    const edge: PipEdge = parsed.edge === 'left' ? 'left' : 'right'
    const topPct =
      typeof parsed.topPct === 'number' && Number.isFinite(parsed.topPct)
        ? Math.max(0, Math.min(1, parsed.topPct))
        : 0
    return { edge, topPct }
  } catch {
    return { edge: 'right', topPct: 0 }
  }
}

function persistPipDock(dock: PipDock) {
  try {
    window.localStorage.setItem(PIP_DOCK_STORAGE_KEY, JSON.stringify(dock))
  } catch {
    // Ignore storage errors
  }
}

function readPipMuted(): boolean {
  try {
    return window.localStorage.getItem(PIP_MUTED_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function persistPipMuted(muted: boolean) {
  try {
    window.localStorage.setItem(PIP_MUTED_STORAGE_KEY, muted ? '1' : '0')
  } catch {
    // Ignore storage errors
  }
}

function readSavedChats(): Record<string, CoachMessage[]> {
  try {
    const raw = window.localStorage.getItem(PIP_CHATS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, CoachMessage[]>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function loadPoolChat(poolAddress: string): CoachMessage[] {
  const key = poolAddress.toLowerCase()
  const all = readSavedChats()
  return Array.isArray(all[key]) ? all[key] : []
}

function persistPoolChat(poolAddress: string, list: CoachMessage[]) {
  if (!poolAddress || list.length === 0) return
  try {
    const key = poolAddress.toLowerCase()
    const all = readSavedChats()
    delete all[key]
    all[key] = list.slice(-MAX_SAVED_MSGS_PER_POOL)
    // Trim oldest pools so localStorage stays compact
    const keys = Object.keys(all)
    while (keys.length > MAX_SAVED_POOLS) {
      const oldest = keys.shift()
      if (oldest) delete all[oldest]
    }
    window.localStorage.setItem(PIP_CHATS_STORAGE_KEY, JSON.stringify(all))
  } catch {
    // Ignore storage quota errors
  }
}

function clearPoolChat(poolAddress: string) {
  if (!poolAddress) return
  try {
    const key = poolAddress.toLowerCase()
    const all = readSavedChats()
    delete all[key]
    window.localStorage.setItem(PIP_CHATS_STORAGE_KEY, JSON.stringify(all))
  } catch {
    // Ignore storage errors
  }
}

/** Renders inline **bold**, `code`, and highlighted active token symbol cleanly. */
function renderInlineTokens(text: string, symbol: string, keyPrefix: string) {
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`)/g
  const segments = text.split(tokenRe)
  const escapedSym = symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const symRe = escapedSym ? new RegExp(`(\\b${escapedSym}\\b)`, 'g') : null

  return segments.map((seg, i) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-ink">
          {seg.slice(2, -2)}
        </strong>
      )
    }
    if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${i}`}
          className="rounded bg-[var(--t-hover)] px-1 py-[1px] font-mono text-[11px] font-medium text-ink"
        >
          {seg.slice(1, -1)}
        </code>
      )
    }
    if (!symRe) return <React.Fragment key={`${keyPrefix}-t-${i}`}>{seg}</React.Fragment>
    const parts = seg.split(symRe)
    return (
      <React.Fragment key={`${keyPrefix}-t-${i}`}>
        {parts.map((part, j) =>
          part === symbol ? (
            <strong key={j} className="font-semibold text-ink">
              {part}
            </strong>
          ) : (
            <React.Fragment key={j}>{part}</React.Fragment>
          ),
        )}
      </React.Fragment>
    )
  })
}

/** Renders structured LLM responses (paragraphs, bullet lists, numbered lists, bold, inline code). */
function renderCoachMarkdown(text: string, symbol: string) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim().length > 0)
  return (
    <div className="space-y-2">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').filter((l) => l.trim().length > 0)
        const isBulletList = lines.length > 0 && lines.every((l) => /^\s*[-*•]\s+/.test(l))
        const isNumberList = lines.length > 0 && lines.every((l) => /^\s*\d+[.)]\s+/.test(l))

        if (isBulletList) {
          return (
            <ul key={`b-${bIdx}`} className="space-y-1 pl-3.5 list-disc marker:text-[var(--t-subtle)]">
              {lines.map((line, lIdx) => (
                <li key={`li-${bIdx}-${lIdx}`} className="pl-0.5">
                  {renderInlineTokens(line.replace(/^\s*[-*•]\s+/, ''), symbol, `bl-${bIdx}-${lIdx}`)}
                </li>
              ))}
            </ul>
          )
        }

        if (isNumberList) {
          return (
            <ol key={`b-${bIdx}`} className="space-y-1 pl-4 list-decimal marker:font-mono marker:text-[11px] marker:text-[var(--t-muted)]">
              {lines.map((line, lIdx) => (
                <li key={`ol-${bIdx}-${lIdx}`} className="pl-0.5">
                  {renderInlineTokens(line.replace(/^\s*\d+[.)]\s+/, ''), symbol, `nl-${bIdx}-${lIdx}`)}
                </li>
              ))}
            </ol>
          )
        }

        // Mixed block (e.g. a lead-in line followed immediately by bullet lines)
        const elements: React.ReactNode[] = []
        let pendingBullets: string[] = []
        const flushBullets = (suffix: number) => {
          if (pendingBullets.length === 0) return
          elements.push(
            <ul key={`mb-${bIdx}-${suffix}`} className="mt-1 space-y-1 pl-3.5 list-disc marker:text-[var(--t-subtle)]">
              {pendingBullets.map((item, j) => (
                <li key={j} className="pl-0.5">
                  {renderInlineTokens(item, symbol, `mbi-${bIdx}-${suffix}-${j}`)}
                </li>
              ))}
            </ul>,
          )
          pendingBullets = []
        }

        lines.forEach((line, lIdx) => {
          if (/^\s*[-*•]\s+/.test(line)) {
            pendingBullets.push(line.replace(/^\s*[-*•]\s+/, ''))
          } else {
            flushBullets(lIdx)
            elements.push(
              <p key={`p-${bIdx}-${lIdx}`}>
                {renderInlineTokens(line, symbol, `p-${bIdx}-${lIdx}`)}
              </p>,
            )
          }
        })
        flushBullets(lines.length)

        return (
          <div key={`b-${bIdx}`} className="space-y-1">
            {elements}
          </div>
        )
      })}
    </div>
  )
}

export function CoachConsole({
  pool,
  solPriceUsd,
  orderSol,
  orderImpact,
  orderUserEdited = false,
  top10Pct,
  position,
  latestTrade,
  lastTradeEvent,
  suppressed = false,
  onAction,
}: {
  pool: LivePool
  solPriceUsd: number
  orderSol: number
  orderImpact: number
  orderUserEdited?: boolean
  top10Pct: number | null
  position?: EnrichedPosition
  latestTrade: PoolTrade | null
  lastTradeEvent?: CoachTradeEvent | null
  suppressed?: boolean
  onAction: (action: CoachAction) => void
}) {
  const reduced = useReducedMotion()
  const poolKey = pool.poolAddress.toLowerCase()
  const [chatOpen, setChatOpen] = useState(false)
  const [muted, setMuted] = useState<boolean>(() => readPipMuted())
  const [messages, setMessagesState] = useState<CoachMessage[]>(() => loadPoolChat(pool.poolAddress))
  const [bubble, setBubble] = useState<CoachMessage | null>(null)
  const [unread, setUnread] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [providerLabel, setProviderLabel] = useState<string | null>(null)
  const [dock, setDock] = useState<PipDock>(() => readPipDock())
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }))
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null)
  const dragStateRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    lastX: number
    lastT: number
    vx: number
    moved: boolean
  } | null>(null)
  const suppressClickRef = useRef(false)

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight })
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const bottomMargin = viewport.w < 1024 ? 86 : 16
  const maxTop = Math.max(PIP_MIN_TOP, viewport.h - PIP_SIZE - bottomMargin)
  const dockedTop = Math.round(PIP_MIN_TOP + dock.topPct * (maxTop - PIP_MIN_TOP))
  const dockedLeft = dock.edge === 'left' ? -8 : Math.max(0, viewport.w - PIP_SIZE + 8)
  const currentLeft = dragPos ? dragPos.x : dockedLeft
  const currentTop = dragPos ? dragPos.y : dockedTop
  const isDragging = dragPos !== null
  const previewEdge: PipEdge = dragPos
    ? dragPos.x + PIP_SIZE / 2 < viewport.w / 2
      ? 'left'
      : 'right'
    : dock.edge
  const isLowerHalf = dockedTop > viewport.h * 0.56

  const handlePipPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (suppressed || e.button > 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: dockedLeft,
      originY: dockedTop,
      lastX: e.clientX,
      lastT: performance.now(),
      vx: 0,
      moved: false,
    }
  }

  const handlePipPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current
    if (!st || st.pointerId !== e.pointerId) return
    const dx = e.clientX - st.startX
    const dy = e.clientY - st.startY
    if (!st.moved) {
      if (Math.hypot(dx, dy) < PIP_DRAG_THRESHOLD) return
      st.moved = true
    }
    const now = performance.now()
    const dt = Math.max(8, now - st.lastT)
    st.vx = (e.clientX - st.lastX) / dt
    st.lastX = e.clientX
    st.lastT = now

    const nextX = Math.max(-8, Math.min(viewport.w - PIP_SIZE + 8, st.originX + dx))
    const nextY = Math.max(PIP_MIN_TOP, Math.min(maxTop, st.originY + dy))
    setDragPos({ x: nextX, y: nextY })
  }

  const finishPipDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current
    if (!st || st.pointerId !== e.pointerId) return
    dragStateRef.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (!st.moved) return

    suppressClickRef.current = true
    window.setTimeout(() => {
      suppressClickRef.current = false
    }, 60)

    const dx = e.clientX - st.startX
    const dy = e.clientY - st.startY
    const rawX = Math.max(-8, Math.min(viewport.w - PIP_SIZE + 8, st.originX + dx))
    const clampedY = Math.max(PIP_MIN_TOP, Math.min(maxTop, st.originY + dy))
    const projectedCenterX = rawX + PIP_SIZE / 2 + st.vx * 90
    const nextEdge: PipEdge = projectedCenterX < viewport.w / 2 ? 'left' : 'right'
    const range = Math.max(1, maxTop - PIP_MIN_TOP)
    const nextDock: PipDock = {
      edge: nextEdge,
      topPct: Number(((clampedY - PIP_MIN_TOP) / range).toFixed(4)),
    }
    setDock(nextDock)
    persistPipDock(nextDock)
    setDragPos(null)
  }

  const activePoolKeyRef = useRef(poolKey)
  activePoolKeyRef.current = poolKey

  const setMessages = (updater: CoachMessage[] | ((prev: CoachMessage[]) => CoachMessage[])) => {
    const targetPool = activePoolKeyRef.current
    setMessagesState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      if (next.length > 0) {
        persistPoolChat(targetPool, next)
      }
      return next
    })
  }

  const listRef = useRef<HTMLDivElement>(null)
  const streamAbortRef = useRef<AbortController | null>(null)
  const alertedRef = useRef<Set<string>>(new Set())
  const readOrderKeyRef = useRef<string | null>(null)
  const bubbleTimerRef = useRef<number | null>(null)
  const nextGapTimerRef = useRef<number | null>(null)
  const bubbleQueueRef = useRef<Array<{ msg: CoachMessage; durationMs: number }>>([])
  const bubbleShowingRef = useRef(false)
  const lastAmbientAtRef = useRef(0)
  const poolOpenedAtRef = useRef(Date.now())
  const chatOpenRef = useRef(chatOpen)
  chatOpenRef.current = chatOpen
  const mutedRef = useRef(muted)
  mutedRef.current = muted
  const suppressedRef = useRef(suppressed)
  suppressedRef.current = suppressed

  const solPx = solPriceUsd > 0 ? solPriceUsd : 80
  const safe1Pct = safeSolForImpact(pool.reserveUsd, solPx, 1)
  const safe2Pct = safeSolForImpact(pool.reserveUsd, solPx, 2)

  const clearBubbleTimers = () => {
    if (bubbleTimerRef.current) {
      window.clearTimeout(bubbleTimerRef.current)
      bubbleTimerRef.current = null
    }
    if (nextGapTimerRef.current) {
      window.clearTimeout(nextGapTimerRef.current)
      nextGapTimerRef.current = null
    }
  }

  const silenceBubbles = () => {
    clearBubbleTimers()
    bubbleQueueRef.current = []
    bubbleShowingRef.current = false
    setBubble(null)
    setUnread(false)
  }

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev
      mutedRef.current = next
      persistPipMuted(next)
      if (next) silenceBubbles()
      return next
    })
  }

  // Immediately silence Pip whenever walkthrough is active or Pip is muted
  useEffect(() => {
    if (suppressed || muted) {
      silenceBubbles()
      if (suppressed) setChatOpen(false)
    }
  }, [suppressed, muted])

  const flushNextBubble = () => {
    if (chatOpenRef.current || suppressedRef.current || mutedRef.current) {
      bubbleQueueRef.current = []
      bubbleShowingRef.current = false
      return
    }
    const next = bubbleQueueRef.current.shift()
    if (!next) {
      bubbleShowingRef.current = false
      return
    }
    bubbleShowingRef.current = true
    setBubble(next.msg)
    setUnread(true)

    bubbleTimerRef.current = window.setTimeout(() => {
      setBubble((cur) => (cur?.id === next.msg.id ? null : cur))
      bubbleTimerRef.current = null
      // Calm breathing pause between consecutive bubbles so Pip never jumps rapidly
      nextGapTimerRef.current = window.setTimeout(() => {
        nextGapTimerRef.current = null
        flushNextBubble()
      }, 2600)
    }, next.durationMs)
  }

  const pushCoachNote = (
    msg: CoachMessage,
    showBubbleMs = 6800,
    opts?: { priority?: 'high' | 'ambient' },
  ) => {
    if (suppressedRef.current || mutedRef.current) return
    const isHigh = opts?.priority === 'high'
    setMessages((prev) => [...prev.slice(-18), msg])
    if (chatOpenRef.current) return

    // Space out ambient alerts (whale swaps, milestones, slippage) so they never pile up
    const now = Date.now()
    if (!isHigh && now - lastAmbientAtRef.current < 12_000) {
      return
    }
    if (!isHigh) {
      lastAmbientAtRef.current = now
    }

    if (isHigh) {
      // High-priority events (e.g. a trade you just executed) replace stale queued items
      bubbleQueueRef.current = [{ msg, durationMs: showBubbleMs }]
      if (!bubbleShowingRef.current) {
        clearBubbleTimers()
        flushNextBubble()
      }
      return
    }

    // Keep at most 1 queued ambient bubble waiting behind the current one
    if (bubbleQueueRef.current.length >= 1) {
      bubbleQueueRef.current[0] = { msg, durationMs: showBubbleMs }
    } else {
      bubbleQueueRef.current.push({ msg, durationMs: showBubbleMs })
    }
    if (!bubbleShowingRef.current) {
      flushNextBubble()
    }
  }

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      clearBubbleTimers()
    }
  }, [])

  // Check if NVIDIA NIM is active on the server
  useEffect(() => {
    trenchApi
      .getHealth()
      .then((d) => {
        if (d.nvidiaConfigured) setProviderLabel('NVIDIA NIM')
      })
      .catch(() => {})
  }, [])

  // Auto-scroll chat feed when open
  useEffect(() => {
    if (chatOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages.length, busy, chatOpen])

  const positionPayload = position
    ? {
        costSol: position.costSol,
        valueSol: position.valueSol,
        pnlSol: position.pnlSol,
        pnlPct: position.pnlPct,
        entryPrice: position.entryPrice,
        locked: position.locked,
      }
    : null

  // Restore saved Pip chat for this pool, or brief the trader on first visit
  useEffect(() => {
    alertedRef.current.clear()
    readOrderKeyRef.current = null
    bubbleQueueRef.current = []
    bubbleShowingRef.current = false
    clearBubbleTimers()
    setBubble(null)
    poolOpenedAtRef.current = Date.now()
    lastAmbientAtRef.current = Date.now()
    let active = true

    const saved = loadPoolChat(pool.poolAddress)
    setMessagesState(saved)
    if (saved.length > 0 || suppressedRef.current || mutedRef.current) {
      return () => {
        active = false
      }
    }

    if (document.hidden || suppressedRef.current || mutedRef.current || chatOpenRef.current) {
      return
    }

    trenchApi
      .reactCoach({
        poolAddress: pool.poolAddress,
        symbol: pool.symbol,
        event: { kind: 'pool_open' },
        top10Pct,
        position: positionPayload,
      })
      .then((res) => {
        if (!active || suppressedRef.current || mutedRef.current) return
        if (res.provider === 'nvidia') setProviderLabel('NVIDIA NIM')
        const intro: CoachMessage = {
          id: `intro-${pool.poolAddress}`,
          role: 'coach',
          tone: res.tone,
          time: nowTime(),
          text: res.text,
          action: res.action,
        }
        setMessages((prev) => (prev.length > 0 ? prev : [intro]))
        if (!chatOpenRef.current && !suppressedRef.current && !mutedRef.current) {
          bubbleQueueRef.current = [{ msg: intro, durationMs: 6500 }]
          flushNextBubble()
        }
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [pool.poolAddress])

  // React cleanly with a live NVIDIA-reasoned speech bubble whenever a Buy or Sell trade executes
  useEffect(() => {
    if (!lastTradeEvent || document.hidden || suppressedRef.current || mutedRef.current) return
    let active = true
    const ev = lastTradeEvent

    trenchApi
      .reactCoach({
        poolAddress: pool.poolAddress,
        symbol: ev.symbol,
        event: {
          kind: 'trade_fill',
          side: ev.side,
          sol: ev.sol,
          impactPct: ev.impactPct,
          pnlSol: ev.pnlSol,
          pnlPct: ev.pnlPct,
        },
        top10Pct,
        position: positionPayload,
      })
      .then((res) => {
        if (!active || suppressedRef.current || mutedRef.current) return
        if (res.provider === 'nvidia') setProviderLabel('NVIDIA NIM')
        pushCoachNote(
          {
            id: `fill-${ev.seq}`,
            role: 'coach',
            tone: res.tone,
            time: nowTime(),
            text: res.text,
            action: res.action,
          },
          7200,
          { priority: 'high' },
        )
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [lastTradeEvent?.seq])

  // Debounced reactive speech bubble when user explicitly stages a heavy slippage order
  useEffect(() => {
    const orderKey = `${pool.poolAddress}:${Number(orderSol.toFixed(3))}`
    if (
      !orderUserEdited ||
      suppressedRef.current ||
      mutedRef.current ||
      orderImpact < 4 ||
      orderSol <= safe2Pct ||
      readOrderKeyRef.current === orderKey ||
      alertedRef.current.has(`slip-${pool.poolAddress}`)
    ) {
      return
    }
    const timer = window.setTimeout(() => {
      if (
        !orderUserEdited ||
        suppressedRef.current ||
        mutedRef.current ||
        readOrderKeyRef.current === orderKey ||
        alertedRef.current.has(`slip-${pool.poolAddress}`)
      ) {
        return
      }
      alertedRef.current.add(`slip-${pool.poolAddress}`)
      readOrderKeyRef.current = orderKey
      pushCoachNote(
        {
          id: `slip-${Date.now()}`,
          role: 'coach',
          tone: 'warn',
          time: nowTime(),
          text: `Whoa, ${orderSol} SOL into ${pool.liq} costs ${orderImpact.toFixed(1)}% impact! Cap to ${safe2Pct} SOL?`,
          action: { label: `Apply ${safe2Pct} SOL`, kind: 'set_size', sol: safe2Pct },
        },
        7000,
        { priority: 'ambient' },
      )
    }, 900)
    return () => window.clearTimeout(timer)
  }, [orderUserEdited, orderImpact, orderSol, safe2Pct, pool.poolAddress, pool.liq])

  // Live NVIDIA-reasoned speech bubble on open position PnL milestones (after initial pool greeting settles)
  useEffect(() => {
    if (document.hidden || suppressedRef.current || mutedRef.current || chatOpenRef.current) return
    if (!position || position.locked) return
    if (Date.now() - poolOpenedAtRef.current < 10_000) return
    let milestoneKey: string | null = null
    if (position.pnlPct >= 5 && !alertedRef.current.has(`tp5-${position.poolAddress}`)) {
      milestoneKey = `tp5-${position.poolAddress}`
    } else if (position.pnlPct <= -4 && !alertedRef.current.has(`sl4-${position.poolAddress}`)) {
      milestoneKey = `sl4-${position.poolAddress}`
    }
    if (!milestoneKey) return
    alertedRef.current.add(milestoneKey)

    trenchApi
      .reactCoach({
        poolAddress: pool.poolAddress,
        symbol: pool.symbol,
        event: { kind: 'pnl_milestone', pnlSol: position.pnlSol, pnlPct: position.pnlPct },
        top10Pct,
        position: positionPayload,
      })
      .then((res) => {
        if (suppressedRef.current || mutedRef.current) return
        if (res.provider === 'nvidia') setProviderLabel('NVIDIA NIM')
        pushCoachNote(
          {
            id: `ms-${Date.now()}`,
            role: 'coach',
            tone: res.tone,
            time: nowTime(),
            text: res.text,
            action: res.action,
          },
          7500,
          { priority: 'ambient' },
        )
      })
      .catch(() => {})
  }, [position?.pnlPct, position?.poolAddress, position?.locked, position?.symbol])

  // React to live G2 WebSocket whale swaps via NVIDIA NIM (paced after pool open)
  useEffect(() => {
    if (document.hidden || suppressedRef.current || mutedRef.current || chatOpenRef.current) return
    if (!latestTrade) return
    if (Date.now() - poolOpenedAtRef.current < 10_000) return
    const shouldReact =
      (latestTrade.side === 'sell' && latestTrade.sol >= 10 && Boolean(position && !position.locked)) ||
      (latestTrade.side === 'buy' && latestTrade.sol >= 15)
    if (!shouldReact) return

    const key = `whale-${latestTrade.txHash || latestTrade.id}`
    if (alertedRef.current.has(key)) return
    alertedRef.current.add(key)

    trenchApi
      .reactCoach({
        poolAddress: pool.poolAddress,
        symbol: pool.symbol,
        event: {
          kind: 'whale_swap',
          side: latestTrade.side,
          sol: latestTrade.sol,
          wallet: latestTrade.wallet,
          price: latestTrade.price,
        },
        top10Pct,
        position: positionPayload,
      })
      .then((res) => {
        if (suppressedRef.current || mutedRef.current) return
        if (res.provider === 'nvidia') setProviderLabel('NVIDIA NIM')
        pushCoachNote(
          {
            id: `ws-${Date.now()}`,
            role: 'coach',
            tone: res.tone,
            time: nowTime(),
            text: res.text,
            action: res.action,
          },
          7000,
          { priority: 'ambient' },
        )
      })
      .catch(() => {})
  }, [latestTrade?.id])

  const openChat = () => {
    clearBubbleTimers()
    bubbleQueueRef.current = []
    bubbleShowingRef.current = false
    setChatOpen(true)
    setBubble(null)
    setUnread(false)
  }

  const toggleChat = () => {
    if (chatOpen) {
      setChatOpen(false)
    } else {
      openChat()
    }
  }

  const stopStreaming = () => {
    streamAbortRef.current?.abort()
    streamAbortRef.current = null
    setBusy(false)
  }

  const clearCurrentChat = () => {
    stopStreaming()
    clearPoolChat(pool.poolAddress)
    readOrderKeyRef.current = null
    setMessagesState([])
  }

  const answerQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim()
    if (!q || busy) return
    setBusy(true)

    const recentHistory = messages.slice(-12).map((m) => ({
      role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: m.text,
    }))

    const userMsgId = `u-${Date.now()}`
    const coachMsgId = `c-${Date.now() + 1}`

    setMessages((prev) => [
      ...prev.slice(-18),
      { id: userMsgId, role: 'user', time: nowTime(), text: q },
    ])

    // Only pass the staged order size once per unique size (or when the user explicitly asks about sizing)
    // so Pip does not keep re-reading the same initial order size across follow-up turns
    const orderKey = `${pool.poolAddress}:${Number(orderSol.toFixed(3))}`
    const asksSizing = /\b(size|sizing|slip|slippage|order|amount|how much)\b/i.test(q)
    const alreadyReadOrder = readOrderKeyRef.current === orderKey
    const includeStagedOrder =
      orderSol > 0 && (asksSizing || (!alreadyReadOrder && (orderUserEdited || recentHistory.length === 0)))
    if (includeStagedOrder) {
      readOrderKeyRef.current = orderKey
    }

    const payload = {
      poolAddress: pool.poolAddress,
      symbol: pool.symbol,
      question: q,
      orderSol: includeStagedOrder ? orderSol : 0,
      orderImpactPct: includeStagedOrder ? orderImpact : 0,
      top10Pct,
      position: position
        ? {
            costSol: position.costSol,
            valueSol: position.valueSol,
            pnlSol: position.pnlSol,
            pnlPct: position.pnlPct,
            entryPrice: position.entryPrice,
            locked: position.locked,
          }
        : null,
      recentHistory,
    }

    const controller = new AbortController()
    streamAbortRef.current = controller
    let streamedAny = false

    const upsertCoachMsg = (patch: Partial<CoachMessage> & { text: string }) => {
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === coachMsgId)
        if (exists) {
          return prev.map((m) => (m.id === coachMsgId ? { ...m, ...patch } : m))
        }
        return [
          ...prev.slice(-18),
          {
            id: coachMsgId,
            role: 'coach',
            tone: patch.tone ?? 'neutral',
            time: nowTime(),
            text: patch.text,
            action: patch.action,
          },
        ]
      })
    }

    try {
      const res = await trenchApi.streamCoach(
        payload,
        (visibleText) => {
          streamedAny = true
          upsertCoachMsg({ text: visibleText })
        },
        controller.signal,
      )

      if (res.provider === 'nvidia') setProviderLabel('NVIDIA NIM')
      upsertCoachMsg({
        text: res.text,
        tone: res.tone,
        action: res.action,
      })
    } catch (err) {
      if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        // User stopped generation cleanly: keep any partial text already streamed
        return
      }

      // If SSE stream failed before emitting any tokens, fall back cleanly to standard JSON chat
      if (!streamedAny) {
        try {
          const fallbackRes = await trenchApi.askCoach(payload)
          if (fallbackRes.provider === 'nvidia') setProviderLabel('NVIDIA NIM')
          upsertCoachMsg({
            text: fallbackRes.text,
            tone: fallbackRes.tone,
            action: fallbackRes.action,
          })
          return
        } catch {
          // Fall through to offline notice
        }
      }

      if (!streamedAny) {
        upsertCoachMsg({
          tone: pool.reserveUsd < 500 ? 'danger' : 'warn',
          text:
            pool.reserveUsd < 500
              ? `Pip is briefly offline, but **${pool.symbol}** has drained liquidity (${pool.liq}). Safe size is **0 SOL**, stay away.`
              : `Pip is briefly offline. With **${pool.liq}** in liquidity, keeping buys near \`${safe1Pct} SOL\` avoids heavy slippage.`,
        })
      }
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null
      }
      setBusy(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const q = input
    setInput('')
    void answerQuestion(q)
  }

  return (
    <>
      {/* Expandable Floating Chat Popover (anchors cleanly to whichever screen edge Pip is docked on) */}
      <AnimatePresence>
        {chatOpen && (
          <motion.div
            key="coach-chat-popover"
            initial={
              reduced
                ? { opacity: 0 }
                : { opacity: 0, x: dock.edge === 'left' ? -18 : 18, y: isLowerHalf ? 10 : -10, scale: 0.96 }
            }
            animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
            exit={
              reduced
                ? { opacity: 0, pointerEvents: 'none' }
                : { opacity: 0, x: dock.edge === 'left' ? -14 : 14, y: isLowerHalf ? 8 : -8, scale: 0.97, pointerEvents: 'none' }
            }
            transition={{ duration: 0.22, ease: EASE }}
            style={
              isLowerHalf
                ? {
                    bottom: Math.min(viewport.h - dockedTop + 8, Math.max(bottomMargin, viewport.h - 380)),
                    maxHeight: Math.min(540, Math.max(260, dockedTop - 72)),
                  }
                : {
                    top: Math.min(dockedTop + 62, Math.max(72, viewport.h - 380)),
                    maxHeight: Math.min(540, Math.max(260, viewport.h - Math.min(dockedTop + 62, Math.max(72, viewport.h - 380)) - 16)),
                  }
            }
            className={`fixed z-40 flex w-[min(392px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-[var(--t-elevated-border)] bg-[var(--t-elevated)] text-ink shadow-[0_32px_80px_-14px_rgba(0,0,0,0.62)] ${
              dock.edge === 'left' ? 'left-4 sm:left-6' : 'right-4 sm:right-6'
            }`}
          >
            {/* Chat Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--t-border)] bg-[var(--t-elevated)] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className="relative shrink-0">
                  <TrenchMascot variant="coach" className="h-9 w-9" />
                  <span
                    className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--t-elevated)] ${
                      muted ? 'bg-[var(--t-subtle)]' : 'bg-up'
                    }`}
                  />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 text-[13px] leading-none font-semibold text-ink">
                    <span>Pip</span>
                    {providerLabel && (
                      <span className="rounded bg-[var(--t-elevated-well)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--t-muted)] ring-1 ring-[var(--t-border)]">
                        {providerLabel}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[10px] leading-none text-mute">
                    {muted ? 'Muted' : `Your live ${pool.symbol} co-pilot`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {position && !position.locked && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular ${
                      position.pnlPct >= 0 ? 'bg-up/10 text-up' : 'bg-down/10 text-down'
                    }`}
                  >
                    {position.pnlPct >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                    {position.pnlPct >= 0 ? '+' : ''}
                    {position.pnlPct.toFixed(1)}%
                  </span>
                )}
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-pressed={muted}
                  aria-label={muted ? 'Unmute Pip' : 'Mute Pip'}
                  title={muted ? 'Unmute Pip proactive tips' : 'Mute Pip proactive tips'}
                  className={`inline-flex h-7 items-center gap-1 rounded-full border px-2 text-[10.5px] font-medium transition-colors ${
                    muted
                      ? 'border-ink bg-ink text-paper hover:opacity-85'
                      : 'border-[var(--t-border)] bg-[var(--t-elevated-well)] text-[var(--t-muted)] hover:border-[var(--t-border-strong)] hover:text-ink'
                  }`}
                >
                  {muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                  <span>{muted ? 'Muted' : 'Mute'}</span>
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCurrentChat}
                    aria-label="Clear chat"
                    title="Clear chat"
                    className="grid h-7 w-7 place-items-center rounded-full text-mute transition-colors hover:bg-wash hover:text-ink"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  aria-label="Minimize Pip chat"
                  className="grid h-7 w-7 place-items-center rounded-full text-mute transition-colors hover:bg-wash hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Chat Message Stream */}
            <div
              ref={listRef}
              className="min-h-[180px] flex-1 space-y-3 overflow-y-auto bg-[var(--t-elevated)] px-4 py-3.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <AnimatePresence initial={false}>
                {messages.map((m, idx) => {
                  const isLastUser =
                    m.role === 'user' &&
                    !messages.slice(idx + 1).some((later) => later.role === 'user')
                  const showRead = isLastUser && (!busy || idx < messages.length - 1)
                  return (
                    <motion.div
                      key={m.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, ease: EASE }}
                      className={m.role === 'user' ? 'flex flex-col items-end' : 'flex flex-col items-start'}
                    >
                      {m.role === 'user' ? (
                        <>
                          <div className="max-w-[82%] rounded-[20px] rounded-tr-[6px] bg-ink px-3.5 py-2 text-[12.5px] leading-[1.4] text-paper shadow-[0_2px_8px_-4px_rgba(0,0,0,0.35)]">
                            {m.text}
                          </div>
                          {showRead && (
                            <span className="mt-1 mr-1 inline-flex items-center gap-1 text-[10px] text-[var(--t-subtle)]">
                              <Check className="h-3 w-3 stroke-[2.2]" />
                              Read
                            </span>
                          )}
                        </>
                      ) : (
                        <div className="max-w-[90%]">
                          <div className="rounded-[20px] rounded-tl-[6px] border border-[var(--t-border)] bg-[var(--t-elevated-well)] px-3.5 py-2.5 text-[12.5px] leading-[1.5] text-ink">
                            {renderCoachMarkdown(m.text, pool.symbol)}
                          </div>
                          {m.action && (
                            <button
                              type="button"
                              onClick={() => onAction(m.action!)}
                              className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--t-border-strong)] bg-[var(--t-elevated-well)] px-3 py-1 font-mono text-[10px] font-semibold text-ink shadow-[0_2px_6px_-3px_rgba(0,0,0,0.12)] transition-colors hover:border-ink hover:bg-ink hover:text-paper"
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-up" />
                              {m.action.label}
                            </button>
                          )}
                        </div>
                      )}
                    </motion.div>
                  )
                })}
              </AnimatePresence>

              {busy && messages[messages.length - 1]?.role !== 'coach' && (
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="inline-flex items-center gap-1.5 rounded-[20px] rounded-tl-[6px] border border-[var(--t-border)] bg-[var(--t-elevated-well)] px-3.5 py-3"
                  aria-label="Pip is typing"
                >
                  {[0, 1, 2].map((dot) => (
                    <motion.span
                      key={dot}
                      animate={{ opacity: [0.3, 0.95, 0.3], y: [0, -2, 0] }}
                      transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.16, ease: 'easeInOut' }}
                      className="h-1.5 w-1.5 rounded-full bg-[var(--t-muted)]"
                    />
                  ))}
                </motion.div>
              )}
            </div>

            {/* Context-aware quick ask chips */}
            <div className="flex shrink-0 flex-wrap gap-1.5 border-t border-[var(--t-border)] bg-[var(--t-elevated)] px-3.5 py-2">
              {(pool.reserveUsd < 500 || pool.risk === 'trap'
                ? RISKY_QUICK_PROMPTS
                : position && !position.locked
                  ? POSITION_QUICK_PROMPTS
                  : DEFAULT_QUICK_PROMPTS
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void answerQuestion(p.label)}
                  className="rounded-full border border-[var(--t-border)] bg-[var(--t-elevated-well)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--t-muted)] transition-colors hover:border-ink hover:bg-[var(--t-elevated)] hover:text-ink disabled:opacity-50"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Clean pill input composer */}
            <form onSubmit={handleSubmit} className="shrink-0 border-t border-[var(--t-border)] bg-[var(--t-elevated)] p-2.5">
              <div className="flex items-center gap-2 rounded-full border border-[var(--t-border-strong)] bg-[var(--t-elevated-well)] py-1 pr-1 pl-3.5 transition-colors focus-within:border-ink/40 focus-within:bg-[var(--t-elevated)]">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={`Message Pip about ${pool.symbol}…`}
                  className="h-7 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-[var(--t-subtle)] sm:text-xs"
                />
                {busy ? (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    aria-label="Stop Pip"
                    title="Stop generating"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-paper transition-opacity hover:opacity-85"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    aria-label="Ask Pip"
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-paper transition-opacity hover:opacity-90 disabled:opacity-25"
                  >
                    <Send className="h-3 w-3" />
                  </button>
                )}
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle magnetic edge-snap guide visible only while dragging Pip */}
      <AnimatePresence>
        {isDragging && (
          <motion.div
            key="pip-edge-guide"
            initial={{ opacity: 0, scaleY: 0.6 }}
            animate={{ opacity: 1, scaleY: 1 }}
            exit={{ opacity: 0, scaleY: 0.6 }}
            transition={{ duration: 0.14 }}
            style={{ top: Math.max(PIP_MIN_TOP, Math.min(maxTop, currentTop)) }}
            className={`pointer-events-none fixed z-30 h-[60px] w-1.5 rounded-full bg-signal/70 shadow-[0_0_16px_rgba(20,241,149,0.6)] ${
              previewEdge === 'left' ? 'left-0.5' : 'right-0.5'
            }`}
          />
        )}
      </AnimatePresence>

      {/* Speech bubble anchored cleanly beside Pip on whichever screen edge Pip is docked */}
      <AnimatePresence>
        {!isDragging && !suppressed && !muted && !chatOpen && bubble && (
          <motion.div
            key={bubble.id}
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: dock.edge === 'left' ? -14 : 14, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: dock.edge === 'left' ? -10 : 10, scale: 0.95 }}
            transition={{ duration: 0.22, ease: EASE }}
            style={
              isLowerHalf
                ? {
                    bottom: Math.max(bottomMargin, viewport.h - dockedTop - PIP_SIZE),
                    ...(dock.edge === 'left' ? { left: PIP_SIZE + 2 } : { right: PIP_SIZE + 2 }),
                  }
                : {
                    top: dockedTop,
                    ...(dock.edge === 'left' ? { left: PIP_SIZE + 2 } : { right: PIP_SIZE + 2 }),
                  }
            }
            className="pointer-events-auto fixed z-40 max-w-[260px] rounded-2xl border border-[var(--t-elevated-border)] bg-[var(--t-elevated)] px-3.5 py-2.5 text-left text-ink shadow-[0_20px_50px_-14px_rgba(0,0,0,0.5)] sm:max-w-[290px]"
          >
            {/* Speech bubble pointer arrow aiming at coach's head */}
            <span
              aria-hidden="true"
              className={`absolute h-3 w-3 rotate-45 border-[var(--t-elevated-border)] bg-[var(--t-elevated)] ${
                isLowerHalf ? 'bottom-5' : 'top-5'
              } ${
                dock.edge === 'left'
                  ? '-left-1.5 border-b border-l'
                  : '-right-1.5 border-t border-r'
              }`}
            />

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setBubble(null)
              }}
              aria-label="Dismiss coach message"
              className="absolute top-2 right-2 grid h-5 w-5 place-items-center rounded-full text-mute transition-colors hover:bg-wash hover:text-ink"
            >
              <X className="h-3 w-3" />
            </button>

            <div onClick={openChat} className="cursor-pointer pr-4">
              <div className="flex items-center gap-1.5 font-mono text-[9px] font-semibold tracking-wider text-mute uppercase">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    bubble.tone === 'danger'
                      ? 'bg-down'
                      : bubble.tone === 'warn'
                        ? 'bg-warn'
                        : 'bg-up'
                  }`}
                />
                Pip
              </div>
              <p
                className={`mt-1 text-[11px] leading-snug ${
                  bubble.tone === 'danger' ? 'font-medium text-down' : 'text-ink'
                }`}
              >
                {bubble.text}
              </p>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {bubble.action && (
                <button
                  type="button"
                  onClick={() => {
                    onAction(bubble.action!)
                    setBubble(null)
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 font-mono text-[10px] font-semibold text-paper transition-opacity hover:opacity-90"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-up" />
                  {bubble.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={openChat}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-wash/60 px-2 py-1 text-[10px] font-medium text-mute transition-colors hover:border-ink hover:text-ink"
              >
                <MessageCircle className="h-2.5 w-2.5" />
                Chat
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleMute()
                }}
                aria-label="Mute Pip"
                title="Mute Pip proactive tips"
                className="inline-flex items-center gap-1 rounded-full border border-line bg-wash/60 px-2 py-1 text-[10px] font-medium text-mute transition-colors hover:border-ink hover:text-ink"
              >
                <VolumeX className="h-2.5 w-2.5" />
                Mute
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Draggable Edge-Snapping Animated AI Coach */}
      <motion.div
        initial={false}
        animate={{ x: currentLeft, y: currentTop }}
        transition={
          isDragging || reduced
            ? { duration: 0 }
            : { type: 'spring', stiffness: 460, damping: 32, mass: 0.75 }
        }
        className="pointer-events-none fixed top-0 left-0 z-40"
      >
        <motion.button
          type="button"
          onPointerDown={handlePipPointerDown}
          onPointerMove={handlePipPointerMove}
          onPointerUp={finishPipDrag}
          onPointerCancel={finishPipDrag}
          onClick={() => {
            if (suppressClickRef.current || suppressed) return
            toggleChat()
          }}
          aria-label={chatOpen ? 'Close Pip chat' : muted ? 'Open Pip chat (muted)' : 'Open Pip chat'}
          title={
            chatOpen
              ? 'Close Pip (drag to move along edges)'
              : muted
                ? 'Pip is muted (click to chat, drag to move)'
                : 'Chat with Pip (drag to move along edges)'
          }
          initial={reduced ? false : { opacity: 0, scale: 0.9 }}
          animate={
            isDragging
              ? { opacity: 1, scale: 1.07 }
              : { opacity: 1, scale: 1 }
          }
          transition={{ duration: 0.16, ease: EASE }}
          className={`pointer-events-auto relative flex touch-none select-none items-center justify-center focus:outline-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          } ${
            !reduced && !isDragging && !chatOpen
              ? dock.edge === 'left'
                ? 'animate-pip-left'
                : 'animate-pip-right'
              : ''
          }`}
        >
          <PeepingCoachArt
            active={chatOpen || isDragging}
            reduced={Boolean(reduced)}
            edge={previewEdge}
            mood={
              busy
                ? 'thinking'
                : !suppressed && !muted && bubble?.tone === 'danger'
                  ? 'danger'
                  : !suppressed && !muted && bubble?.tone === 'warn'
                    ? 'warn'
                    : !suppressed && !muted && bubble?.tone === 'good'
                      ? 'happy'
                      : !suppressed && !muted && !chatOpen && bubble
                        ? 'talking'
                        : 'idle'
            }
          />

          {/* Muted badge when Pip is silenced */}
          {!suppressed && muted && (
            <span
              aria-hidden="true"
              className={`absolute top-0.5 grid h-4 w-4 place-items-center rounded-full bg-ink text-paper ring-2 ring-paper ${
                previewEdge === 'left' ? 'right-0.5' : 'left-0.5'
              }`}
            >
              <VolumeX className="h-2.5 w-2.5" />
            </span>
          )}

          {/* Unread pulse dot when coach has a fresh tip */}
          {!suppressed && !muted && !chatOpen && unread && (
            <span
              className={`absolute top-1 flex h-3 w-3 ${
                previewEdge === 'left' ? 'right-1' : 'left-1'
              }`}
            >
              <span className="relative inline-flex h-3 w-3 rounded-full bg-signal ring-2 ring-ink" />
            </span>
          )}
        </motion.button>
      </motion.div>
    </>
  )
}

type PipTerminalMood = 'idle' | 'happy' | 'warn' | 'danger' | 'thinking' | 'talking'

/**
 * Lightweight animated SVG of Pip peeping sideways from the docked screen edge,
 * using pure CSS idle animations (zero idle JS animation frames) and desktop-only throttled gaze.
 */
function PeepingCoachArt({
  active,
  reduced,
  mood,
  edge = 'right',
}: {
  active: boolean
  reduced: boolean
  mood: PipTerminalMood
  edge?: PipEdge
}) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [gaze, setGaze] = useState<{ x: number; y: number }>({ x: -1.5, y: 0 })
  const edgeRef = useRef<PipEdge>(edge)
  edgeRef.current = edge

  useEffect(() => {
    if (reduced || typeof window === 'undefined') return
    // Only track cursor gaze on devices with a real mouse/trackpad (never on touch phones)
    if (!window.matchMedia('(pointer: fine)').matches) return
    let lastAt = 0
    const onMove = (e: PointerEvent) => {
      const now = performance.now()
      if (now - lastAt < 90) return
      lastAt = now
      const el = svgRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const dx = e.clientX - (rect.left + rect.width / 2)
      const dy = e.clientY - (rect.top + rect.height / 2)
      const dist = Math.hypot(dx, dy) || 1
      const strength = Math.min(1, dist / 320)
      const rawX = Number(((dx / dist) * 2.8 * strength).toFixed(1))
      const nextX = edgeRef.current === 'left' ? -rawX : rawX
      const nextY = Number(((dy / dist) * 2.0 * strength).toFixed(1))
      setGaze((prev) =>
        Math.abs(prev.x - nextX) < 0.25 && Math.abs(prev.y - nextY) < 0.25
          ? prev
          : { x: nextX, y: nextY },
      )
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [reduced])

  const ledColor =
    mood === 'danger' ? '#f6465d' : mood === 'warn' ? '#f0b90b' : '#14f195'

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 88 88"
      className={`h-[60px] w-[60px] transition-transform duration-150 ${
        edge === 'left' ? '-scale-x-100' : ''
      }`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pc-shell" x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e2e8ec" />
        </linearGradient>
        <linearGradient id="pc-visor" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1c2125" />
          <stop offset="100%" stopColor="#07090a" />
        </linearGradient>
        <clipPath id="pc-visor-clip">
          <rect x="23" y="34" width="44" height="28" rx="12" />
        </clipPath>
      </defs>

      {/* Subtle mood aura behind helmet */}
      <circle cx="48" cy="46" r="33" fill={ledColor} opacity={active ? 0.3 : 0.16} />

      {/* Comms arch + glowing signal crest */}
      <path d="M18 44 C18 16, 76 16, 76 44" fill="none" stroke="#0a0b0c" strokeWidth="5" strokeLinecap="round" />
      <rect
        x="40"
        y="13"
        width="14"
        height="7"
        rx="3.5"
        fill={ledColor}
        stroke="#0a0b0c"
        strokeWidth="2"
        className={!reduced && (mood === 'thinking' || mood === 'danger') ? 'animate-blink' : ''}
      />

      {/* Ear pods */}
      <rect x="13" y="38" width="9" height="18" rx="4.5" fill="#0a0b0c" stroke={ledColor} strokeWidth="1.6" />
      <rect x="72" y="38" width="9" height="18" rx="4.5" fill="#0a0b0c" stroke={ledColor} strokeWidth="1.6" />

      {/* Porcelain-white tactical helmet head */}
      <path
        d="M24 27 C24 21, 34 19, 47 19 C60 19, 70 21, 70 27 L74 52 C75 66, 64 76, 47 76 C30 76, 19 66, 20 52 Z"
        fill="url(#pc-shell)"
        stroke="#0a0b0c"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M32 25 Q47 21 62 25" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />

      {/* Curved dark glass visor */}
      <rect x="23" y="34" width="44" height="28" rx="12" fill="url(#pc-visor)" stroke="#0a0b0c" strokeWidth="2" />

      {/* Visor radar scanline only when actively thinking */}
      {!reduced && mood === 'thinking' && (
        <g clipPath="url(#pc-visor-clip)">
          <motion.rect
            x="23"
            width="44"
            height="3.5"
            fill={ledColor}
            opacity="0.35"
            animate={{ y: [34, 59, 34] }}
            transition={{ duration: 1.15, repeat: Infinity, ease: 'easeInOut' }}
          />
        </g>
      )}

      {/* Expressive LED eyes */}
      <g style={{ transform: `translate(${gaze.x}px, ${gaze.y}px)`, transition: 'transform 120ms ease-out' }}>
        {mood === 'happy' ? (
          <>
            <path d="M31 48 Q35.5 41 40 48" fill="none" stroke={ledColor} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M48 48 Q52.5 41 57 48" fill="none" stroke={ledColor} strokeWidth="3.2" strokeLinecap="round" />
          </>
        ) : mood === 'danger' ? (
          <>
            <path d="M31 42 L40 45" stroke={ledColor} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M57 42 L48 45" stroke={ledColor} strokeWidth="2.4" strokeLinecap="round" />
            <rect x="33" y="45" width="5.5" height="6" rx="2.7" fill={ledColor} />
            <rect x="49.5" y="45" width="5.5" height="6" rx="2.7" fill={ledColor} />
          </>
        ) : mood === 'warn' ? (
          <>
            <path d="M31 42.5 Q35.5 40 40 42.5" fill="none" stroke={ledColor} strokeWidth="2.2" strokeLinecap="round" />
            <rect x="33" y="44.5" width="5.5" height="6.8" rx="2.7" fill={ledColor} />
            <rect x="49.5" y="46.2" width="5.8" height="4.8" rx="2.4" fill={ledColor} />
          </>
        ) : (
          <g className={reduced ? '' : 'animate-pip-blink'}>
            <rect x="32.5" y="42.5" width="6.4" height="8.6" rx="3.2" fill={ledColor} />
            <rect x="49.1" y="42.5" width="6.4" height="8.6" rx="3.2" fill={ledColor} />
            <circle cx="34.6" cy="44.8" r="1.25" fill="#e6fff4" />
            <circle cx="51.2" cy="44.8" r="1.25" fill="#e6fff4" />
          </g>
        )}

        {/* Expressive mouth */}
        {mood === 'talking' && !reduced ? (
          <g>
            {[0, 1, 2].map((bar) => (
              <motion.rect
                key={bar}
                x={40.5 + bar * 3.5}
                width="2"
                rx="1"
                fill={ledColor}
                animate={{
                  y: [55, 52.8, 55.5, 53.5, 55],
                  height: [2.5, 6, 2, 5, 2.5],
                }}
                transition={{ duration: 0.7, repeat: Infinity, delay: bar * 0.14, ease: 'easeInOut' }}
              />
            ))}
          </g>
        ) : mood === 'danger' ? (
          <path d="M40 56.5 Q44 54.5 48 56.5" fill="none" stroke={ledColor} strokeWidth="2.1" strokeLinecap="round" />
        ) : (
          <path
            d={mood === 'happy' ? 'M38.5 53.5 Q44 58.8 49.5 53.5' : 'M40 55 Q44 57.6 48 55'}
            fill="none"
            stroke={ledColor}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        )}
      </g>

      {/* Boom mic with glowing tip */}
      <path d="M74 52 C71 62, 62 66, 55 66" fill="none" stroke="#0a0b0c" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="54" cy="66" r="2.6" fill={ledColor} stroke="#0a0b0c" strokeWidth="1.4" />

      {/* Two little tactical fingers gripping the screen edge */}
      <rect x="71" y="61" width="12" height="6.5" rx="3.25" fill="#0a0b0c" stroke={ledColor} strokeWidth="1.3" />
      <rect x="73" y="69" width="11" height="6" rx="3" fill="#0a0b0c" stroke={ledColor} strokeWidth="1.3" />
    </svg>
  )
}
