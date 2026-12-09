import React, { memo, useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

type PilotId = 'jade' | 'cyber' | 'ronin'
type Slot = 1 | 2 | 3 | 'floorL' | 'floorR'
type Expression = 'happy' | 'smug' | 'determined' | 'leaping' | 'shocked' | 'dizzy'

type PilotFrame = {
  from: Slot
  to: Slot
  arcLift: number
  spin: number
  expr: Expression
  facing: 'left' | 'right'
  delay: number
  dur: number
  crouch?: boolean
  floorSplat?: boolean
}

type SceneState = {
  id: number
  mode: 'idle' | 'action'
  pattern: string
  slots: Record<PilotId, Slot>
  frames: Record<PilotId, PilotFrame>
  bonkSlot: Slot | null
  dustSlot: 'floorL' | 'floorR' | null
  bounceBar: 1 | 2 | 3 | null
  dizzyPilots: PilotId[]
}

const PILOTS: PilotId[] = ['jade', 'cyber', 'ronin']

const SLOT_COORD: Record<Slot, { x: number; y: number; cx: number; footY: number }> = {
  floorL: { x: 34 - 29, y: 193, cx: 34, footY: 246 },
  2: { x: 102 - 29, y: 100, cx: 102, footY: 154 },
  1: { x: 180 - 29, y: 64, cx: 180, footY: 118 },
  3: { x: 258 - 29, y: 128, cx: 258, footY: 182 },
  floorR: { x: 326 - 29, y: 193, cx: 326, footY: 246 },
}

const FLOATING_USDC = [
  { x: 18, y: 44, size: 'h-7 w-7', delay: '0s', dur: '3.6s', rot: -10 },
  { x: 310, y: 36, size: 'h-7 w-7', delay: '0.8s', dur: '4.1s', rot: 12 },
  { x: 64, y: 18, size: 'h-5 w-5', delay: '1.5s', dur: '3.3s', rot: 7 },
  { x: 286, y: 108, size: 'h-6 w-6', delay: '0.4s', dur: '3.8s', rot: -12 },
]

/** Crisp official-style USDC coin SVG (memoized, zero CSS filter overhead). */
const UsdcCoin = memo(function UsdcCoin({ className = 'h-7 w-7' }: { className?: string }) {
  const uid = useId().replace(/:/g, '')
  const gradId = `usdc-g-${uid}`
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#3b8ee8" />
          <stop offset="100%" stopColor="#1d5fb3" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="19" fill={`url(#${gradId})`} stroke="#ffffff" strokeWidth="2" />
      <circle cx="20" cy="20" r="15.5" fill="none" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" />
      <path
        d="M14.2 10.6 A10.5 10.5 0 0 0 14.2 29.4"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M25.8 10.6 A10.5 10.5 0 0 1 25.8 29.4"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M20 11.2 V28.8 M23.3 15.6 C23.3 13.9 21.9 13 20 13 C18 13 16.7 14 16.7 15.5 C16.7 17.2 18 18 20.1 18.6 C22.2 19.2 23.5 20.1 23.5 22 C23.5 23.8 22 25 20 25 C17.8 25 16.5 23.9 16.5 22.1"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
})

/**
 * Freestanding expressive Trench Pilot (Jade, Cyber, or Ronin).
 * Memoized and free of CSS drop-shadow filters so mobile GPUs stay cool.
 */
const ExpressivePilot = memo(function ExpressivePilot({
  variant,
  expression,
  facing = 'right',
}: {
  variant: PilotId
  expression: Expression
  facing?: 'left' | 'right'
}) {
  const uid = useId().replace(/:/g, '')
  const shellId = `ep-sh-${variant}-${uid}`
  const visorId = `ep-vs-${variant}-${uid}`

  const cfg =
    variant === 'jade'
      ? {
          shellTop: '#24302a',
          shellBottom: '#0c120f',
          accent: '#34d399',
          collar: '#0a120e',
          eye: '#34d399',
          blush: '#14f195',
          crownOp: 0.25,
        }
      : variant === 'cyber'
        ? {
            shellTop: '#ffffff',
            shellBottom: '#ede9fe',
            accent: '#38f8e2',
            collar: '#1e1038',
            eye: '#38f8e2',
            blush: '#f472b6',
            crownOp: 0.82,
          }
        : {
            shellTop: '#302724',
            shellBottom: '#14100f',
            accent: '#fbbf24',
            collar: '#1c1411',
            eye: '#fbbf24',
            blush: '#fb923c',
            crownOp: 0.28,
          }

  const lookShift = facing === 'left' ? -2 : 2

  return (
    <svg viewBox="0 0 120 124" className="h-[58px] w-[58px] overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={shellId} x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor={cfg.shellTop} />
          <stop offset="100%" stopColor={cfg.shellBottom} />
        </linearGradient>
        <linearGradient id={visorId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1e242c" />
          <stop offset="100%" stopColor="#07090b" />
        </linearGradient>
      </defs>

      {/* Grounded boots */}
      <ellipse cx="47" cy="113" rx="10" ry="6.2" fill={cfg.collar} stroke="#0a0b0c" strokeWidth="2.4" />
      <ellipse cx="73" cy="113" rx="10" ry="6.2" fill={cfg.collar} stroke="#0a0b0c" strokeWidth="2.4" />

      {/* Compact tactical body */}
      <path
        d="M32 108 C34 91, 44 86, 60 86 C76 86, 86 91, 88 108 C88 112, 84 114, 78 114 L42 114 C36 114, 32 112, 32 108 Z"
        fill={cfg.collar}
        stroke="#0a0b0c"
        strokeWidth="2.4"
      />
      <path
        d="M52 90 L60 101 L68 90"
        fill="none"
        stroke={cfg.accent}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Signature helmet crests from TraderAvatar */}
      {variant === 'jade' && (
        <g>
          <path d="M36 30 L48 14 L54 27 Z" fill="#34d399" stroke="#0a0b0c" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M84 30 L72 14 L66 27 Z" fill="#34d399" stroke="#0a0b0c" strokeWidth="2.4" strokeLinejoin="round" />
        </g>
      )}
      {variant === 'cyber' && (
        <g>
          <path d="M30 40 L25 14 L46 28 Z" fill="#ffffff" stroke="#0a0b0c" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M32 34 L29 21 L40 28 Z" fill="#38f8e2" />
          <path d="M90 40 L95 14 L74 28 Z" fill="#ffffff" stroke="#0a0b0c" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M88 34 L91 21 L80 28 Z" fill="#f472b6" />
        </g>
      )}
      {variant === 'ronin' && (
        <g>
          <path
            d="M34 22 C44 33, 76 33, 86 22 C76 26, 67 27, 60 27 C53 27, 44 26, 34 22 Z"
            fill="#fbbf24"
            stroke="#0a0b0c"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <circle cx="60" cy="24" r="3.4" fill="#fbbf24" stroke="#0a0b0c" strokeWidth="1.8" />
        </g>
      )}

      {/* Ear-pods */}
      <rect x="19" y="50" width="11" height="22" rx="5" fill="#0a0b0c" stroke={cfg.accent} strokeWidth="1.9" />
      <rect x="90" y="50" width="11" height="22" rx="5" fill="#0a0b0c" stroke={cfg.accent} strokeWidth="1.9" />

      {/* Main helmet shell */}
      <path
        d="M32 34 C32 28, 44 25, 60 25 C76 25, 88 28, 88 34 L93 66 C94 82, 81 94, 60 94 C39 94, 26 82, 27 66 Z"
        fill={`url(#${shellId})`}
        stroke="#0a0b0c"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d="M42 32 Q60 28 78 32"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        opacity={cfg.crownOp}
      />

      {/* Curved dark glass visor */}
      <rect
        x="33"
        y="43"
        width="54"
        height="34"
        rx="14"
        fill={`url(#${visorId})`}
        stroke="#0a0b0c"
        strokeWidth="2.3"
      />
      <path d="M40 46 L48 46 L41 62 L36 62 Z" fill="#ffffff" opacity="0.11" />

      {/* Live facial expressions */}
      {expression === 'happy' && (
        <g>
          <path d="M43 60 Q48 53 53 60" fill="none" stroke={cfg.eye} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M67 60 Q72 53 77 60" fill="none" stroke={cfg.eye} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M54 66 Q60 72 66 66" fill="none" stroke={cfg.eye} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="42" cy="65" r="2.2" fill={cfg.blush} opacity="0.55" />
          <circle cx="78" cy="65" r="2.2" fill={cfg.blush} opacity="0.55" />
        </g>
      )}

      {expression === 'smug' && (
        <g transform={`translate(${lookShift}, 0)`}>
          <path d="M42 57 H54" stroke={cfg.eye} strokeWidth="3" strokeLinecap="round" />
          <path d="M45 58 A3.5 3.5 0 0 0 51 58" fill={cfg.eye} />
          <path d="M66 57 H78" stroke={cfg.eye} strokeWidth="3" strokeLinecap="round" />
          <path d="M69 58 A3.5 3.5 0 0 0 75 58" fill={cfg.eye} />
          <path d="M54 68 Q62 72 68 65" fill="none" stroke={cfg.eye} strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}

      {expression === 'determined' && (
        <g transform={`translate(${lookShift}, 0)`}>
          <path d="M42 54 L53 58" stroke={cfg.eye} strokeWidth="3" strokeLinecap="round" />
          <path d="M78 54 L67 58" stroke={cfg.eye} strokeWidth="3" strokeLinecap="round" />
          <rect x="44" y="58" width="7" height="6.5" rx="3" fill={cfg.eye} />
          <rect x="69" y="58" width="7" height="6.5" rx="3" fill={cfg.eye} />
          <path d="M54 69 Q61 67 66 70" fill="none" stroke={cfg.eye} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {expression === 'leaping' && (
        <g transform={`translate(${lookShift}, 0)`}>
          <ellipse cx="48" cy="57" rx="4.5" ry="6" fill={cfg.eye} />
          <ellipse cx="72" cy="57" rx="4.5" ry="6" fill={cfg.eye} />
          <circle cx="49.5" cy="55" r="1.5" fill="#ffffff" />
          <circle cx="73.5" cy="55" r="1.5" fill="#ffffff" />
          <path d="M53 66 Q60 74 67 66 Z" fill={cfg.eye} />
        </g>
      )}

      {expression === 'shocked' && (
        <g>
          <circle cx="48" cy="57" r="5.5" fill="none" stroke={cfg.eye} strokeWidth="2.8" />
          <circle cx="48" cy="57" r="1.8" fill={cfg.eye} />
          <circle cx="72" cy="57" r="5.5" fill="none" stroke={cfg.eye} strokeWidth="2.8" />
          <circle cx="72" cy="57" r="1.8" fill={cfg.eye} />
          <circle cx="60" cy="69" r="3.4" fill="none" stroke={cfg.eye} strokeWidth="2.4" />
          <path d="M98 30 C101 35, 102 38, 98 40 C94 38, 95 35, 98 30 Z" fill="#38bdf8" stroke="#0a0b0c" strokeWidth="1.4" />
        </g>
      )}

      {expression === 'dizzy' && (
        <g>
          <path d="M44 54 L52 62 M52 54 L44 62" stroke={cfg.eye} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M68 54 L76 62 M76 54 L68 62" stroke={cfg.eye} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M52 69 Q56 66 60 69 T68 69" fill="none" stroke={cfg.eye} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
    </svg>
  )
})

const MiniCrown = memo(function MiniCrown() {
  return (
    <svg viewBox="0 0 32 22" className="h-4.5 w-6.5" aria-hidden="true">
      <path
        d="M3 18 L6 6 L12.5 11.5 L16 3 L19.5 11.5 L26 6 L29 18 Z"
        fill="#fbbf24"
        stroke="#0a0b0c"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="13.5" r="1.7" fill="#ffffff" />
    </svg>
  )
})

const DizzyStars = memo(function DizzyStars() {
  return (
    <div className="lb-dizzy-spin pointer-events-none absolute -top-2 left-1/2 h-5 w-11 -translate-x-1/2">
      <span className="absolute top-0 left-0 text-[11px] leading-none text-[#f59e0b]">✦</span>
      <span className="absolute right-0 bottom-0 text-[10px] leading-none text-[#fbbf24]">★</span>
    </div>
  )
})

function facingToward(from: Slot, to: Slot): 'left' | 'right' {
  return SLOT_COORD[to].cx >= SLOT_COORD[from].cx ? 'right' : 'left'
}

function findPilotAt(slots: Record<PilotId, Slot>, target: Slot): PilotId | undefined {
  return PILOTS.find((p) => slots[p] === target)
}

function makeIdleScene(
  id: number,
  slots: Record<PilotId, Slot>,
  dizzyPilots: PilotId[],
  lastPattern: string,
): SceneState {
  const frames = {} as Record<PilotId, PilotFrame>
  const king = findPilotAt(slots, 1)
  const plotter =
    PILOTS.find((p) => p !== king && !dizzyPilots.includes(p)) ??
    PILOTS.find((p) => p !== king)

  for (const p of PILOTS) {
    const s = slots[p]
    const isKing = p === king
    const isDizzy = dizzyPilots.includes(p)
    const isPlotter = p === plotter && !isDizzy
    const expr: Expression = isKing
      ? id % 2 === 0
        ? 'happy'
        : 'smug'
      : isDizzy
        ? 'dizzy'
        : isPlotter
          ? 'determined'
          : 'happy'

    frames[p] = {
      from: s,
      to: s,
      arcLift: 0,
      spin: 0,
      expr,
      facing: isKing ? (id % 2 === 0 ? 'left' : 'right') : facingToward(s, 1),
      delay: 0,
      dur: 0.7,
      crouch: isPlotter,
    }
  }

  return {
    id,
    mode: 'idle',
    pattern: lastPattern,
    slots,
    frames,
    bonkSlot: null,
    dustSlot: null,
    bounceBar: null,
    dizzyPilots,
  }
}

function buildNextActionScene(prev: SceneState): SceneState {
  const slots = { ...prev.slots }
  const id = prev.id + 1
  const king = findPilotAt(slots, 1)!
  const p2 = findPilotAt(slots, 2)
  const p3 = findPilotAt(slots, 3)
  const onFloor = findPilotAt(slots, 'floorL') ?? findPilotAt(slots, 'floorR')

  const candidates: Array<{ name: string; build: () => SceneState }> = []

  const staticFrame = (p: PilotId, expr: Expression = 'happy', facing?: 'left' | 'right'): PilotFrame => ({
    from: slots[p],
    to: slots[p],
    arcLift: 0,
    spin: 0,
    expr,
    facing: facing ?? facingToward(slots[p], 1),
    delay: 0,
    dur: 0.55,
  })

  if (p2 && p3) {
    candidates.push({
      name: 'domino-right',
      build: () => {
        const nextSlots: Record<PilotId, Slot> = { ...slots, [p2]: 1, [king]: 3, [p3]: 'floorR' }
        return {
          id,
          mode: 'action',
          pattern: 'domino-right',
          slots: nextSlots,
          frames: {
            [p2]: { from: 2, to: 1, arcLift: 54, spin: 12, expr: 'leaping', facing: 'right', delay: 0, dur: 0.62 },
            [king]: { from: 1, to: 3, arcLift: 34, spin: 26, expr: 'shocked', facing: 'right', delay: 0.14, dur: 0.62 },
            [p3]: { from: 3, to: 'floorR', arcLift: 28, spin: 42, expr: 'shocked', facing: 'left', delay: 0.28, dur: 0.62, floorSplat: true },
          } as Record<PilotId, PilotFrame>,
          bonkSlot: 1,
          dustSlot: 'floorR',
          bounceBar: 1,
          dizzyPilots: [p3],
        }
      },
    })

    candidates.push({
      name: 'domino-left',
      build: () => {
        const nextSlots: Record<PilotId, Slot> = { ...slots, [p3]: 1, [king]: 2, [p2]: 'floorL' }
        return {
          id,
          mode: 'action',
          pattern: 'domino-left',
          slots: nextSlots,
          frames: {
            [p3]: { from: 3, to: 1, arcLift: 62, spin: -14, expr: 'leaping', facing: 'left', delay: 0, dur: 0.64 },
            [king]: { from: 1, to: 2, arcLift: 32, spin: -28, expr: 'shocked', facing: 'left', delay: 0.14, dur: 0.62 },
            [p2]: { from: 2, to: 'floorL', arcLift: 30, spin: -44, expr: 'shocked', facing: 'right', delay: 0.28, dur: 0.62, floorSplat: true },
          } as Record<PilotId, PilotFrame>,
          bonkSlot: 1,
          dustSlot: 'floorL',
          bounceBar: 1,
          dizzyPilots: [p2],
        }
      },
    })

    candidates.push({
      name: 'lower-scuffle',
      build: () => {
        const nextSlots: Record<PilotId, Slot> = { ...slots, [p3]: 2, [p2]: 'floorL' }
        return {
          id,
          mode: 'action',
          pattern: 'lower-scuffle',
          slots: nextSlots,
          frames: {
            [king]: staticFrame(king, 'smug', 'left'),
            [p3]: { from: 3, to: 2, arcLift: 46, spin: -10, expr: 'leaping', facing: 'left', delay: 0, dur: 0.62 },
            [p2]: { from: 2, to: 'floorL', arcLift: 28, spin: -38, expr: 'shocked', facing: 'right', delay: 0.18, dur: 0.62, floorSplat: true },
          } as Record<PilotId, PilotFrame>,
          bonkSlot: 2,
          dustSlot: 'floorL',
          bounceBar: 2,
          dizzyPilots: [p2],
        }
      },
    })
  }

  if (onFloor) {
    const floorSlot = slots[onFloor]
    const otherPilot = PILOTS.find((p) => p !== king && p !== onFloor)!
    const otherSlot = slots[otherPilot]
    const openBar: 2 | 3 = otherSlot === 2 ? 3 : 2
    const oppFloor: 'floorL' | 'floorR' = floorSlot === 'floorL' ? 'floorR' : 'floorL'

    candidates.push({
      name: 'ground-revenge-king',
      build: () => {
        const nextSlots: Record<PilotId, Slot> = { ...slots, [onFloor]: 1, [king]: openBar }
        return {
          id,
          mode: 'action',
          pattern: 'ground-revenge-king',
          slots: nextSlots,
          frames: {
            [onFloor]: {
              from: floorSlot,
              to: 1,
              arcLift: 74,
              spin: floorSlot === 'floorL' ? 18 : -18,
              expr: 'leaping',
              facing: floorSlot === 'floorL' ? 'right' : 'left',
              delay: 0,
              dur: 0.68,
            },
            [king]: {
              from: 1,
              to: openBar,
              arcLift: 34,
              spin: openBar === 3 ? 30 : -30,
              expr: 'shocked',
              facing: openBar === 3 ? 'left' : 'right',
              delay: 0.18,
              dur: 0.6,
            },
            [otherPilot]: staticFrame(otherPilot, 'determined', facingToward(otherSlot, 1)),
          } as Record<PilotId, PilotFrame>,
          bonkSlot: 1,
          dustSlot: null,
          bounceBar: 1,
          dizzyPilots: [king],
        }
      },
    })

    candidates.push({
      name: 'floor-flip-chaos',
      build: () => {
        const nextSlots: Record<PilotId, Slot> = {
          ...slots,
          [onFloor]: otherSlot,
          [otherPilot]: 1,
          [king]: oppFloor,
        }
        return {
          id,
          mode: 'action',
          pattern: 'floor-flip-chaos',
          slots: nextSlots,
          frames: {
            [otherPilot]: {
              from: otherSlot,
              to: 1,
              arcLift: 54,
              spin: otherSlot === 2 ? 12 : -12,
              expr: 'leaping',
              facing: otherSlot === 2 ? 'right' : 'left',
              delay: 0,
              dur: 0.6,
            },
            [king]: {
              from: 1,
              to: oppFloor,
              arcLift: 46,
              spin: oppFloor === 'floorR' ? 46 : -46,
              expr: 'shocked',
              facing: oppFloor === 'floorR' ? 'left' : 'right',
              delay: 0.16,
              dur: 0.68,
              floorSplat: true,
            },
            [onFloor]: {
              from: floorSlot,
              to: otherSlot,
              arcLift: 48,
              spin: floorSlot === 'floorL' ? 10 : -10,
              expr: 'leaping',
              facing: facingToward(floorSlot, otherSlot),
              delay: 0.12,
              dur: 0.62,
            },
          } as Record<PilotId, PilotFrame>,
          bonkSlot: 1,
          dustSlot: oppFloor,
          bounceBar: 1,
          dizzyPilots: [king],
        }
      },
    })

    candidates.push({
      name: 'podium-reclaim',
      build: () => {
        const nextSlots: Record<PilotId, Slot> = {
          ...slots,
          [onFloor]: openBar,
          [otherPilot]: 1,
          [king]: otherSlot,
        }
        return {
          id,
          mode: 'action',
          pattern: 'podium-reclaim',
          slots: nextSlots,
          frames: {
            [otherPilot]: {
              from: otherSlot,
              to: 1,
              arcLift: 56,
              spin: otherSlot === 2 ? 14 : -14,
              expr: 'leaping',
              facing: otherSlot === 2 ? 'right' : 'left',
              delay: 0,
              dur: 0.62,
            },
            [king]: {
              from: 1,
              to: otherSlot,
              arcLift: 32,
              spin: otherSlot === 2 ? -24 : 24,
              expr: 'shocked',
              facing: otherSlot === 2 ? 'right' : 'left',
              delay: 0.14,
              dur: 0.6,
            },
            [onFloor]: {
              from: floorSlot,
              to: openBar,
              arcLift: 58,
              spin: floorSlot === 'floorL' ? 12 : -12,
              expr: 'determined',
              facing: facingToward(floorSlot, openBar),
              delay: 0.1,
              dur: 0.64,
            },
          } as Record<PilotId, PilotFrame>,
          bonkSlot: 1,
          dustSlot: null,
          bounceBar: 1,
          dizzyPilots: [king],
        }
      },
    })
  }

  const freshPool = candidates.filter((c) => c.name !== prev.pattern)
  const pool = freshPool.length > 0 ? freshPool : candidates
  const chosen = pool[Math.floor(Math.random() * pool.length)]
  return chosen.build()
}

const INITIAL_SLOTS: Record<PilotId, Slot> = {
  jade: 1,
  cyber: 2,
  ronin: 3,
}

export function LeaderboardAnimation() {
  const reduced = useReducedMotion()
  const stageRef = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(true)
  const [tabVisible, setTabVisible] = useState(() => (typeof document !== 'undefined' ? !document.hidden : true))
  const [scene, setScene] = useState<SceneState>(() => makeIdleScene(0, INITIAL_SLOTS, [], 'init'))

  const paused = Boolean(reduced) || !inView || !tabVisible

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    const el = stageRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const obs = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting))
      },
      { threshold: 0.1 },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  useEffect(() => {
    if (paused) {
      // Settle any in-flight jump into idle so returning to the tab never replays an interrupted leap
      setScene((curr) =>
        curr.mode === 'action' ? makeIdleScene(curr.id + 1, curr.slots, curr.dizzyPilots, curr.pattern) : curr,
      )
      return
    }
    const waitMs = scene.mode === 'idle' ? 1650 : 980
    const timer = window.setTimeout(() => {
      setScene((curr) =>
        curr.mode === 'idle'
          ? buildNextActionScene(curr)
          : makeIdleScene(curr.id + 1, curr.slots, curr.dizzyPilots, curr.pattern),
      )
    }, waitMs)
    return () => window.clearTimeout(timer)
  }, [scene, paused])

  const king = findPilotAt(scene.slots, 1)

  return (
    <div ref={stageRef} className={`flex w-full justify-center ${paused ? 'lb-paused' : ''}`}>
      <div
        className="relative h-[268px] w-[360px] shrink-0 origin-center scale-[0.88] select-none min-[380px]:scale-95 min-[420px]:scale-100"
        role="img"
        aria-label="Animated 3D leaderboard podium with three TrenchFun pilots playfully jumping between rank bars and knocking each other onto the floor surrounded by floating USDC coins"
      >
        {/* Lightweight radial glow (zero CSS blur filter) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 68% 58% at 50% 54%, rgba(16, 185, 129, 0.1) 0%, rgba(39, 117, 202, 0.05) 48%, rgba(255,255,255,0) 76%)',
          }}
        />

        {/* Pure-CSS floating USDC coins (compositor-only, zero JS frames) */}
        {FLOATING_USDC.map((coin, idx) => (
          <div
            key={idx}
            style={{
              left: coin.x,
              top: coin.y,
              animationDelay: coin.delay,
              animationDuration: coin.dur,
            }}
            className="lb-coin-float pointer-events-none absolute"
          >
            <div style={{ transform: `rotate(${coin.rot}deg)` }}>
              <UsdcCoin className={coin.size} />
            </div>
          </div>
        ))}

        {/* Static radial ground shadow (zero CSS blur filter) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 bottom-[12px] h-[16px]"
          style={{
            background:
              'radial-gradient(ellipse 50% 50% at 50% 50%, rgba(15, 23, 42, 0.14) 0%, rgba(15, 23, 42, 0) 100%)',
          }}
        />

        {/* Realistic 3D Architectural Podium Bars (#2 Silver, #1 Emerald Champion, #3 Warm Bronze) */}
        <div className="absolute inset-x-0 bottom-[36px] flex items-end justify-center gap-1">
          {/* Rank #2 — Brushed Silver 3D Bar */}
          <motion.div
            animate={!paused && scene.bounceBar === 2 ? { scaleY: [1, 0.94, 1.02, 1] } : { scaleY: 1 }}
            transition={{ duration: 0.42, delay: 0.18 }}
            style={{ originY: 1 }}
            className="relative flex h-[78px] w-[74px] flex-col overflow-hidden rounded-t-[10px] border border-b-0 border-black/[0.1] bg-gradient-to-b from-[#e6ebf2] via-[#cfd7e3] to-[#a9b5c7] shadow-[inset_1px_0_0_rgba(255,255,255,0.65)]"
          >
            <div className="h-[10px] w-full border-b border-black/[0.08] bg-gradient-to-b from-[#ffffff] to-[#e2e8f0]" />
            <div className="flex flex-1 items-center justify-center pb-1">
              <span className="text-[24px] leading-none font-bold tracking-[-0.04em] text-[#334155]/75 [text-shadow:0_1px_0_rgba(255,255,255,0.8)]">
                2
              </span>
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3 bg-gradient-to-t from-black/[0.12] to-transparent" />
          </motion.div>

          {/* Rank #1 — Satin Emerald Champion 3D Pillar */}
          <motion.div
            animate={!paused && scene.bounceBar === 1 ? { scaleY: [1, 0.94, 1.02, 1] } : { scaleY: 1 }}
            transition={{ duration: 0.42, delay: 0.18 }}
            style={{ originY: 1 }}
            className="relative z-10 flex h-[114px] w-[74px] flex-col overflow-hidden rounded-t-[11px] border border-b-0 border-[#047857]/40 bg-gradient-to-b from-[#10b981] via-[#059669] to-[#047857] shadow-[inset_1px_0_0_rgba(255,255,255,0.45)]"
          >
            <div className="h-[11px] w-full border-b border-[#065f46]/25 bg-gradient-to-b from-[#a7f3d0] to-[#34d399]" />
            <div className="flex flex-1 items-start justify-center pt-5">
              <span className="text-[30px] leading-none font-bold tracking-[-0.04em] text-white/95 [text-shadow:0_2px_6px_rgba(4,120,87,0.5)]">
                1
              </span>
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-black/[0.18] to-transparent" />
          </motion.div>

          {/* Rank #3 — Warm Satin Bronze 3D Bar */}
          <motion.div
            animate={!paused && scene.bounceBar === 3 ? { scaleY: [1, 0.94, 1.02, 1] } : { scaleY: 1 }}
            transition={{ duration: 0.42, delay: 0.18 }}
            style={{ originY: 1 }}
            className="relative flex h-[50px] w-[74px] flex-col overflow-hidden rounded-t-[10px] border border-b-0 border-[#9a3412]/25 bg-gradient-to-b from-[#f3b07c] via-[#da8449] to-[#b25c28] shadow-[inset_1px_0_0_rgba(255,255,255,0.45)]"
          >
            <div className="h-[9px] w-full border-b border-[#9a3412]/20 bg-gradient-to-b from-[#ffedd5] to-[#fdba74]" />
            <div className="flex flex-1 items-center justify-center pb-0.5">
              <span className="text-[20px] leading-none font-bold tracking-[-0.04em] text-[#fff7ed]/90 [text-shadow:0_1px_3px_rgba(124,45,18,0.4)]">
                3
              </span>
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2.5 bg-gradient-to-t from-black/[0.15] to-transparent" />
          </motion.div>
        </div>

        {/* Multi-tier dark slate podium plinth */}
        <div className="absolute right-[52px] bottom-[20px] left-[52px] h-[16px] overflow-hidden rounded-[7px] border border-white/10 bg-gradient-to-b from-[#232a37] to-[#11161f]">
          <div className="h-[3px] w-full bg-white/[0.12]" />
          <div className="mt-[4px] mr-3 ml-auto h-[3px] w-10 rounded-full bg-white/[0.16]" />
        </div>

        {/* Impact BONK star burst */}
        <AnimatePresence>
          {!paused && scene.mode === 'action' && scene.bonkSlot && (
            <motion.div
              key={`bonk-${scene.id}`}
              initial={{ opacity: 0, scale: 0.35 }}
              animate={{ opacity: [0, 1, 0], scale: [0.45, 1.15, 1.3], y: [4, -10, -18] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, delay: 0.14, ease: 'easeOut' }}
              style={{
                left: SLOT_COORD[scene.bonkSlot].cx - 20,
                top: SLOT_COORD[scene.bonkSlot].y - 16,
              }}
              className="pointer-events-none absolute z-30"
            >
              <svg viewBox="0 0 44 44" className="h-10 w-10" aria-hidden="true">
                <path
                  d="M22 3 L26 14 L38 10 L30 20 L41 26 L29 29 L33 40 L22 32 L12 40 L15 29 L3 25 L14 19 L7 9 L19 14 Z"
                  fill="#14f195"
                  stroke="#0a0b0c"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floor splat dust puff */}
        <AnimatePresence>
          {!paused && scene.mode === 'action' && scene.dustSlot && (
            <motion.div
              key={`dust-${scene.id}`}
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: [0, 0.9, 0], scale: [0.5, 1.25, 1.5], y: [2, -6, -12] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.56, delay: 0.36, ease: 'easeOut' }}
              style={{
                left: SLOT_COORD[scene.dustSlot].cx - 26,
                top: SLOT_COORD[scene.dustSlot].footY - 20,
              }}
              className="pointer-events-none absolute z-20"
            >
              <svg viewBox="0 0 52 24" className="h-6 w-13" aria-hidden="true">
                <circle cx="12" cy="15" r="6" fill="#cbd5e1" opacity="0.85" />
                <circle cx="24" cy="11" r="7.5" fill="#e2e8f0" opacity="0.9" />
                <circle cx="38" cy="15" r="6" fill="#cbd5e1" opacity="0.85" />
              </svg>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Zero-filter radial contact shadows under each pilot */}
        {PILOTS.map((p) => {
          const frame = scene.frames[p]
          const fromPt = SLOT_COORD[frame.from]
          const toPt = SLOT_COORD[frame.to]
          const moving = !paused && frame.from !== frame.to
          return (
            <motion.div
              key={`shadow-${p}`}
              initial={false}
              animate={
                moving
                  ? {
                      x: [fromPt.cx - 19, (fromPt.cx + toPt.cx) / 2 - 19, toPt.cx - 19],
                      y: [fromPt.footY - 5, Math.min(fromPt.footY, toPt.footY) - 5, toPt.footY - 5],
                      scaleX: [1, 0.55, 1.15, 1],
                      opacity: [1, 0.3, 1, 1],
                    }
                  : {
                      x: toPt.cx - 19,
                      y: toPt.footY - 5,
                      scaleX: frame.crouch ? 1.1 : 1,
                      opacity: 1,
                    }
              }
              transition={{
                duration: moving ? frame.dur : 0.4,
                delay: moving ? frame.delay : 0,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                background:
                  'radial-gradient(ellipse 50% 50% at 50% 50%, rgba(10, 12, 16, 0.28) 0%, rgba(10, 12, 16, 0) 100%)',
              }}
              className="pointer-events-none absolute top-0 left-0 z-10 h-[10px] w-[38px]"
            />
          )
        })}

        {/* The 3 Animated Expressive Trench Pilots */}
        {PILOTS.map((p) => {
          const frame = scene.frames[p]
          const fromPt = SLOT_COORD[frame.from]
          const toPt = SLOT_COORD[frame.to]
          const moving = !paused && frame.from !== frame.to
          const midX = (fromPt.x + toPt.x) / 2
          const peakY = Math.min(fromPt.y, toPt.y) - frame.arcLift
          const isKing = king === p
          const isOnFloor = frame.to === 'floorL' || frame.to === 'floorR'

          const anim = moving
            ? {
                x: [fromPt.x, midX, toPt.x],
                y: [fromPt.y, peakY, toPt.y],
                rotate: frame.floorSplat
                  ? [0, frame.spin, frame.spin * 0.4, 0]
                  : [0, frame.spin, frame.spin * -0.25, 0],
                scaleX: frame.floorSplat ? [1, 0.9, 1.24, 1] : [0.92, 0.92, 1.14, 1],
                scaleY: frame.floorSplat ? [1, 1.08, 0.76, 1] : [1.1, 1.1, 0.86, 1],
              }
            : paused
              ? {
                  x: toPt.x,
                  y: toPt.y,
                  rotate: 0,
                  scaleX: 1,
                  scaleY: 1,
                }
              : frame.expr === 'dizzy'
                ? {
                    x: toPt.x,
                    y: toPt.y,
                    rotate: [-5, 5, -3, 0],
                    scaleX: 1,
                    scaleY: 1,
                  }
                : frame.crouch
                  ? {
                      x: toPt.x,
                      y: [toPt.y, toPt.y + 4],
                      rotate: [0, frame.facing === 'right' ? 6 : -6],
                      scaleX: [1, 1.09],
                      scaleY: [1, 0.89],
                    }
                  : {
                      x: toPt.x,
                      y: isKing ? [toPt.y, toPt.y - 5, toPt.y] : toPt.y,
                      rotate: isKing ? [0, -3, 3, 0] : 0,
                      scaleX: 1,
                      scaleY: 1,
                    }

          return (
            <motion.div
              key={p}
              initial={false}
              animate={anim}
              transition={{
                duration: moving ? frame.dur : 0.85,
                delay: moving ? frame.delay : 0,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{ originX: 0.5, originY: 1 }}
              className={`pointer-events-none absolute top-0 left-0 ${
                frame.expr === 'leaping' ? 'z-[25]' : isOnFloor ? 'z-20' : 'z-[15]'
              }`}
            >
              {isKing && (
                <div className="lb-crown-bob absolute -top-3.5 left-1/2 -translate-x-1/2">
                  <MiniCrown />
                </div>
              )}
              {frame.expr === 'dizzy' && <DizzyStars />}
              <ExpressivePilot variant={p} expression={frame.expr} facing={frame.facing} />
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
