import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Activity, ArrowUpRight, ShieldAlert, Sparkles } from 'lucide-react'

import { Pill } from '../../shared/components/Pill'
import { useMarket } from '../../shared/context/MarketContext'

const EASE = [0.16, 1, 0.36, 1] as const

type TopicId = 'slippage' | 'traps' | 'pip'

const TOPICS: {
  id: TopicId
  tab: string
  shortTab: string
  pill: string
  icon: React.ComponentType<{ className?: string }>
  iconColor: string
  title: string
  body: string
  highlights: string[]
}[] = [
  {
    id: 'slippage',
    tab: 'Real slippage',
    shortTab: 'Slippage',
    pill: 'Live pool depth',
    icon: Activity,
    iconColor: 'text-ink',
    title: 'Big orders actually move the price',
    body: 'On real Solana pools, buying too much into thin liquidity pushes your own fill price up. TrenchFun uses live CoinGecko reserves so you feel real slippage before risking real SOL.',
    highlights: ['Live CoinGecko reserves', '0.25% AMM fee', 'Live P&L on chart'],
  },
  {
    id: 'traps',
    tab: 'Honeypot traps',
    shortTab: 'Traps',
    pill: 'On-chain safety',
    icon: ShieldAlert,
    iconColor: 'text-ink',
    title: 'Spot scam tokens before getting stuck',
    body: 'Some Solana tokens let anyone buy, then block you from ever selling. TrenchFun scans top holders and security flags, and locks your paper exit on trap pools so you learn to spot them safely.',
    highlights: ['Top-10 holder scan', 'GT security score', 'Zero real SOL lost'],
  },
  {
    id: 'pip',
    tab: 'Pip AI coach',
    shortTab: 'Pip AI',
    pill: 'Live co-pilot',
    icon: Sparkles,
    iconColor: 'text-ink',
    title: 'A co-pilot watching every trade with you',
    body: 'Pip reads live liquidity, recent swaps, and your order size in real time. Ask if a coin looks safe, get warned before a bad fill, or mute Pip anytime you want quiet.',
    highlights: ['Powered by NVIDIA NIM', '1-click safer sizing', 'Mute anytime'],
  },
]

/**
 * Single clean, chart-free interactive explainer for Section 01 ("The terminal").
 * Top toolbar pairs 3 topic pills with the live terminal icon CTA; inside, plain-English
 * copy pairs with continuously animated minimalist vector infographics.
 */
export function TerminalPreview({ onTrade }: { onTrade?: (poolAddress?: string) => void }) {
  const reduced = useReducedMotion()
  const { arenas, allPools } = useMarket()
  const [activeId, setActiveId] = useState<TopicId>('slippage')
  const [spot, setSpot] = useState<{ x: number; y: number; visible: boolean }>({ x: 0, y: 0, visible: false })

  const featuredPool = arenas?.longtail?.[0] ?? allPools[0]
  const topic = TOPICS.find((t) => t.id === activeId) ?? TOPICS[0]
  const PillIcon = topic.icon

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType === 'touch') return
    const rect = e.currentTarget.getBoundingClientRect()
    setSpot({ x: e.clientX - rect.left, y: e.clientY - rect.top, visible: true })
  }

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 22, filter: 'blur(4px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.16 }}
      transition={{ duration: 0.6, ease: EASE }}
      className="mx-auto max-w-5xl"
    >
      {/* Top 3-tab selector: crisp single-row segmented control on mobile, centered pills on desktop */}
      <div className="flex justify-center">
        <div
          role="tablist"
          aria-label="Terminal concepts"
          className="grid w-full grid-cols-3 rounded-full border border-line bg-wash/75 p-1 sm:inline-flex sm:w-auto sm:gap-2 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0"
        >
          {TOPICS.map((t, idx) => {
            const active = t.id === activeId
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveId(t.id)}
                className={`relative flex items-center justify-center rounded-full px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors duration-200 sm:border sm:px-4 ${
                  active
                    ? 'text-paper sm:border-transparent'
                    : 'text-mute hover:text-ink sm:border-line sm:bg-paper sm:hover:border-ink/40'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="terminal-concept-pill"
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-ink shadow-xs"
                  />
                )}
                <span className="relative z-10 flex items-center justify-center gap-1.5 sm:gap-2">
                  <span className={`hidden font-mono text-[10px] sm:inline ${active ? 'text-signal' : 'text-black/35'}`}>
                    0{idx + 1}
                  </span>
                  <span className="sm:hidden">{t.shortTab}</span>
                  <span className="hidden sm:inline">{t.tab}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Single calm editorial card with subtle cursor-following light sheen & crisp border hover */}
      <div
        onPointerMove={handleCardPointerMove}
        onPointerLeave={() => setSpot((s) => (s.visible ? { ...s, visible: false } : s))}
        className="relative mt-3.5 overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_14px_40px_-28px_rgba(0,0,0,0.12)] transition-colors duration-300 hover:border-ink/30 sm:mt-5 sm:rounded-3xl"
      >
        {/* Subtle cursor-tracking spotlight sheen (no vertical jump or heavy shadow) */}
        {!reduced && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
            style={{
              opacity: spot.visible ? 1 : 0,
              background: `radial-gradient(420px circle at ${spot.x}px ${spot.y}px, rgba(10, 10, 10, 0.032), transparent 68%)`,
            }}
          />
        )}

        <div className="relative z-0 grid grid-cols-1 items-center lg:grid-cols-[1fr_1.18fr]">
          {/* Left (top on mobile): aligned eyebrow pill + terminal shortcut arrow, clean copy & pills */}
          <div className="p-5 sm:p-8 lg:p-10">
            <div className="flex items-center justify-between gap-3">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`pill-${topic.id}`}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: EASE }}
                >
                  <Pill>
                    <span className="inline-flex items-center gap-1.5">
                      <PillIcon className={`h-3 w-3 ${topic.iconColor}`} />
                      <span>{topic.pill}</span>
                    </span>
                  </Pill>
                </motion.div>
              </AnimatePresence>

              <button
                type="button"
                onClick={() => onTrade?.(featuredPool?.poolAddress)}
                title="Open live terminal"
                aria-label="Open live terminal"
                className="group grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-paper text-ink transition-all duration-200 hover:border-ink hover:bg-ink hover:text-signal active:scale-[0.94] sm:h-9 sm:w-9"
              >
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={topic.id}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10, filter: 'blur(3px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8, filter: 'blur(2px)' }}
                transition={{ duration: 0.26, ease: EASE }}
              >
                <h3 className="mt-3.5 text-[21px] leading-[1.2] font-semibold tracking-tight text-ink sm:mt-4 sm:text-[27px] sm:leading-[1.16]">
                  {topic.title}
                </h3>
                <p className="mt-2.5 text-[13.5px] leading-relaxed text-mute sm:mt-3.5 sm:text-[14.5px]">
                  {topic.body}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5 sm:mt-6 sm:gap-2">
                  {topic.highlights.map((item, i) => (
                    <motion.span
                      key={item}
                      initial={reduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.26, delay: 0.06 + i * 0.05, ease: EASE }}
                      className="inline-flex"
                    >
                      <Pill>{item}</Pill>
                    </motion.span>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right (bottom on mobile): clean proportional drawing infographic */}
          <div className="border-t border-line bg-[#fafaf9] p-3 sm:p-5 lg:border-t-0 lg:border-l lg:p-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={topic.id}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.985 }}
                transition={{ duration: 0.26, ease: EASE }}
                className="overflow-hidden rounded-xl border border-black/[0.06] bg-paper sm:rounded-2xl"
              >
                {topic.id === 'slippage' && <SlippageDrawing reduced={Boolean(reduced)} />}
                {topic.id === 'traps' && <HoneypotDrawing reduced={Boolean(reduced)} />}
                {topic.id === 'pip' && <PipDrawing reduced={Boolean(reduced)} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Drawing 1: Animated Small Order vs Big Order slippage infographic         */
/* -------------------------------------------------------------------------- */
function SlippageDrawing({ reduced }: { reduced: boolean }) {
  return (
    <svg viewBox="0 0 460 270" fill="none" className="block aspect-[460/270] h-auto w-full" role="img" aria-label="Small order vs big order price impact diagram">
      <defs>
        <pattern id="simple-dots-1" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.9" fill="#0a0a0a" fillOpacity="0.08" />
        </pattern>
      </defs>
      <rect width="460" height="270" fill="url(#simple-dots-1)" />

      <text x="34" y="34" fill="#6b6b6b" fontSize="10.5" fontWeight="600" fontFamily="Inter, sans-serif">
        SAME THIN POOL ($35K LIQUIDITY)
      </text>

      {/* Row 1: Small Order -> Clean Fill */}
      <g transform="translate(34, 56)">
        <motion.g
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: EASE }}
        >
          <rect width="392" height="76" rx="18" fill="#ffffff" stroke="#e7e7e5" strokeWidth="1.2" />
          <rect x="16" y="20" width="84" height="36" rx="18" fill="#f6f6f5" />
          <text x="58" y="42" textAnchor="middle" fill="#0a0a0a" fontSize="12" fontWeight="600" fontFamily="Inter, sans-serif">
            0.5 SOL
          </text>

          {/* Clean neutral architectural path */}
          <motion.path
            d="M114 38 H234"
            stroke="#0a0a0a"
            strokeOpacity="0.65"
            strokeWidth="1.8"
            strokeLinecap="round"
            initial={reduced ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.65, delay: 0.1, ease: EASE }}
          />
          <path d="M228 32.5 L235 38 L228 43.5" stroke="#0a0a0a" strokeOpacity="0.65" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

          {/* Subtle gliding signal dot */}
          {!reduced && (
            <motion.circle
              cy="38"
              r="3.2"
              fill="#14f195"
              stroke="#0a0a0a"
              strokeWidth="1.1"
              animate={{ cx: [114, 232], opacity: [0, 1, 1, 0] }}
              transition={{ duration: 2.1, repeat: Infinity, repeatDelay: 0.8, ease: 'easeInOut' }}
            />
          )}

          {/* Crisp neutral result card with tiny status dot */}
          <motion.g
            initial={reduced ? false : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, delay: 0.25, ease: EASE }}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          >
            <rect x="248" y="18" width="128" height="40" rx="12" fill="#fafaf9" stroke="#e5e5e3" />
            <circle cx="271" cy="31" r="2.8" fill="#14f195" />
            <text x="279" y="34.5" fill="#0a0a0a" fontSize="11.5" fontWeight="600" fontFamily="Inter, sans-serif">
              0.4% impact
            </text>
            <text x="312" y="49" textAnchor="middle" fill="#6b6b6b" fontSize="9.5" fontFamily="Inter, sans-serif">
              Clean entry price
            </text>
          </motion.g>
        </motion.g>
      </g>

      {/* Row 2: Big Order -> Heavy Slippage */}
      <g transform="translate(34, 152)">
        <motion.g
          initial={reduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.46, delay: 0.14, ease: EASE }}
        >
          <rect width="392" height="86" rx="18" fill="#ffffff" stroke="#e7e7e5" strokeWidth="1.2" />
          <rect x="16" y="25" width="84" height="36" rx="18" fill="#0a0a0a" />
          <text x="58" y="47" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="600" fontFamily="Inter, sans-serif">
            15 SOL
          </text>

          <path d="M114 54 H232" stroke="#0a0a0a" strokeOpacity="0.14" strokeDasharray="3 3" strokeWidth="1.2" />

          {/* Crisp ink rising curve */}
          <motion.path
            d="M114 54 C 158 54, 188 46, 232 24"
            stroke="#0a0a0a"
            strokeWidth="2.1"
            strokeLinecap="round"
            initial={reduced ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.8, delay: 0.22, ease: EASE }}
          />
          <path d="M223 22 L233 23 L228 32" stroke="#0a0a0a" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />

          {/* Subtle gliding dark pulse climbing up the slippage curve */}
          {!reduced && (
            <motion.circle
              r="3.6"
              fill="#0a0a0a"
              stroke="#ffffff"
              strokeWidth="1.2"
              animate={{
                cx: [114, 154, 194, 230],
                cy: [54, 52, 42, 25],
                opacity: [0, 1, 1, 0],
              }}
              transition={{ duration: 2.1, delay: 0.6, repeat: Infinity, repeatDelay: 0.8, ease: 'easeInOut' }}
            />
          )}

          {/* Sleek obsidian result card with tiny muted coral dot */}
          <motion.g
            initial={reduced ? false : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, delay: 0.38, ease: EASE }}
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          >
            <rect x="248" y="23" width="128" height="40" rx="12" fill="#0a0a0a" />
            <circle cx="272" cy="36" r="2.8" fill="#ff5a5f" />
            <text x="280" y="39.5" fill="#ffffff" fontSize="11.5" fontWeight="600" fontFamily="Inter, sans-serif">
              +12.4% slip
            </text>
            <text x="312" y="54" textAnchor="middle" fill="#a3a3a3" fontSize="9.5" fontFamily="Inter, sans-serif">
              You pushed price up
            </text>
          </motion.g>
        </motion.g>
      </g>
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/*  Drawing 2: Animated One-Way Honeypot Lock Infographic (Monochrome)        */
/* -------------------------------------------------------------------------- */
function HoneypotDrawing({ reduced }: { reduced: boolean }) {
  return (
    <svg viewBox="0 0 460 270" fill="none" className="block aspect-[460/270] h-auto w-full" role="img" aria-label="Honeypot buy allowed, sell locked diagram">
      <defs>
        <pattern id="simple-dots-2" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.9" fill="#0a0a0a" fillOpacity="0.08" />
        </pattern>
      </defs>
      <rect width="460" height="270" fill="url(#simple-dots-2)" />

      {/* Left box: You */}
      <g transform="translate(34, 96)">
        <motion.g
          initial={reduced ? false : { opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, ease: EASE }}
        >
          <rect width="96" height="68" rx="18" fill="#ffffff" stroke="#e7e7e5" strokeWidth="1.4" />
          <text x="48" y="30" textAnchor="middle" fill="#0a0a0a" fontSize="12" fontWeight="600" fontFamily="Inter, sans-serif">
            You
          </text>
          <text x="48" y="48" textAnchor="middle" fill="#6b6b6b" fontSize="10" fontFamily="Inter, sans-serif">
            Paper SOL
          </text>
        </motion.g>
      </g>

      {/* Right box: Trap Coin */}
      <g transform="translate(330, 96)">
        <motion.g
          initial={reduced ? false : { opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, delay: 0.08, ease: EASE }}
        >
          <rect width="96" height="68" rx="18" fill="#0a0a0a" />
          <text x="48" y="30" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="600" fontFamily="Inter, sans-serif">
            Trap Coin
          </text>
          <text x="48" y="48" textAnchor="middle" fill="#a3a3a3" fontSize="10" fontFamily="Inter, sans-serif">
            Honeypot
          </text>
        </motion.g>
      </g>

      {/* Top curved arrow: BUY passes smoothly (crisp ink line) */}
      <motion.path
        d="M130 112 C 185 62, 275 62, 326 110"
        stroke="#0a0a0a"
        strokeOpacity="0.72"
        strokeWidth="2"
        strokeLinecap="round"
        initial={reduced ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.75, ease: EASE }}
      />
      <path d="M317 109 L327 111 L324 101" stroke="#0a0a0a" strokeOpacity="0.72" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />

      {/* Subtle mint dot gliding into Trap Coin */}
      {!reduced && (
        <motion.circle
          r="3.5"
          fill="#14f195"
          stroke="#0a0a0a"
          strokeWidth="1.1"
          animate={{
            cx: [132, 185, 230, 278, 324],
            cy: [110, 82, 74, 82, 108],
            opacity: [0, 1, 1, 1, 0],
          }}
          transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 1.2, ease: 'easeInOut' }}
        />
      )}

      {/* Minimal white Buy pill */}
      <g transform="translate(174, 40)">
        <motion.g
          initial={reduced ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.2, ease: EASE }}
        >
          <rect width="112" height="28" rx="14" fill="#ffffff" stroke="#e5e5e3" />
          <circle cx="17" cy="14" r="3" fill="#14f195" />
          <text x="27" y="18" fill="#0a0a0a" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">
            Buy goes in
          </text>
        </motion.g>
      </g>

      {/* Bottom curved path: SELL stops at obsidian padlock */}
      <motion.path
        d="M330 148 C 296 174, 266 184, 250 185"
        stroke="#0a0a0a"
        strokeOpacity="0.55"
        strokeWidth="1.9"
        strokeDasharray="5 4"
        strokeLinecap="round"
        initial={reduced ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.6, delay: 0.28, ease: EASE }}
      />
      <path
        d="M210 185 C 180 183, 152 170, 132 150"
        stroke="#0a0a0a"
        strokeOpacity="0.14"
        strokeWidth="1.5"
        strokeDasharray="4 4"
        strokeLinecap="round"
      />

      {/* Sell attempt dot hitting the padlock */}
      {!reduced && (
        <motion.circle
          r="3.5"
          fill="#0a0a0a"
          stroke="#ffffff"
          strokeWidth="1.1"
          animate={{
            cx: [328, 294, 256, 252],
            cy: [149, 173, 184, 185],
            opacity: [0, 1, 1, 0],
          }}
          transition={{ duration: 1.1, delay: 1.2, repeat: Infinity, repeatDelay: 2.3, ease: 'easeIn' }}
        />
      )}

      {/* Sleek obsidian padlock that jiggles when sell pulse hits it */}
      <g transform="translate(210, 162)">
        <motion.g
          animate={reduced ? undefined : { rotate: [0, 0, -7, 7, -4, 4, 0, 0] }}
          transition={{
            duration: 3.4,
            repeat: Infinity,
            times: [0, 0.62, 0.66, 0.7, 0.74, 0.78, 0.82, 1],
            ease: 'easeInOut',
          }}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        >
          <rect width="40" height="44" rx="13" fill="#0a0a0a" />
          <path
            d="M14 21V16.8C14 13.5 16.7 11 20 11C23.3 11 26 13.5 26 16.8V21"
            stroke="#ffffff"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <rect x="12" y="20.5" width="16" height="12.5" rx="3" fill="#ffffff" />
          <circle cx="20" cy="26.5" r="1.7" fill="#0a0a0a" />
        </motion.g>
      </g>

      {/* Clean neutral bottom pill with surgical status dot */}
      <g transform="translate(142, 220)">
        <motion.g
          initial={reduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.35, ease: EASE }}
        >
          <rect width="176" height="26" rx="13" fill="#ffffff" stroke="#e5e5e3" />
          <circle cx="15" cy="13" r="2.8" fill="#ff5a5f" />
          <text x="24" y="16.5" fill="#0a0a0a" fontSize="10.5" fontWeight="600" fontFamily="Inter, sans-serif">
            Sell blocked · Real SOL saved
          </text>
        </motion.g>
      </g>
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/*  Drawing 3: Animated Pip Co-Pilot Dialogue Infographic (native 60fps Pip)  */
/* -------------------------------------------------------------------------- */
const PIP_CARD_GAZE: Array<{ x: number; y: number; holdMs: number }> = [
  { x: 5.5, y: -2.8, holdMs: 1300 }, // look up-right at user's question
  { x: 6.2, y: 0.4, holdMs: 1400 },  // look right at Pip's reply card
  { x: 5.2, y: 3.0, holdMs: 1200 },  // glance down-right at "Apply 1.2 SOL"
  { x: 0, y: 0, holdMs: 1100 },      // look straight at visitor
  { x: -3.5, y: -1.5, holdMs: 950 }, // curious glance left
  { x: 5.8, y: -0.2, holdMs: 1300 }, // back to chat
]

function PipDrawing({ reduced }: { reduced: boolean }) {
  const helmetRef = useRef<SVGGElement>(null)
  const eyesRef = useRef<SVGGElement>(null)
  const blinkRef = useRef<SVGGElement>(null)
  const antennaRef = useRef<SVGGElement>(null)
  const glowRef = useRef<SVGEllipseElement>(null)

  useEffect(() => {
    let raf = 0
    const startNow = performance.now()
    let stepIdx = 0
    let nextGazeAt = startNow + 450
    let target = PIP_CARD_GAZE[0]

    let curX = 0
    let curY = 0
    let curTilt = 0

    let blinkCount = 0
    let blinkStartAt = startNow + 650
    let isDouble = false
    const BLINK_MS = 230
    const GAP_MS = 120

    const getBlinkScale = (now: number): number => {
      const elapsed = now - blinkStartAt
      if (elapsed < 0) return 1
      if (elapsed <= BLINK_MS) {
        const p = elapsed / BLINK_MS
        if (p < 0.42) {
          const t = p / 0.42
          return 1 - 0.88 * (t * t)
        }
        if (p < 0.58) return 0.12
        const t = (p - 0.58) / 0.42
        return 0.12 + 0.88 * (1 - (1 - t) * (1 - t))
      }
      if (isDouble) {
        const e2 = elapsed - (BLINK_MS + GAP_MS)
        if (e2 >= 0 && e2 <= BLINK_MS) {
          const p = e2 / BLINK_MS
          if (p < 0.42) {
            const t = p / 0.42
            return 1 - 0.88 * (t * t)
          }
          if (p < 0.58) return 0.12
          const t = (p - 0.58) / 0.42
          return 0.12 + 0.88 * (1 - (1 - t) * (1 - t))
        }
        if (e2 < 0) return 1
      }
      blinkCount += 1
      isDouble = blinkCount % 3 === 0
      blinkStartAt = now + 1850 + ((blinkCount * 521) % 1150)
      return 1
    }

    const tick = (now: number) => {
      if (now >= nextGazeAt) {
        target = PIP_CARD_GAZE[stepIdx % PIP_CARD_GAZE.length]
        stepIdx += 1
        nextGazeAt = now + target.holdMs
      }

      curX += (target.x - curX) * 0.14
      curY += (target.y - curY) * 0.14
      const targetTilt = curX * 0.9
      curTilt += (targetTilt - curTilt) * 0.1
      const floatY = Math.sin((now - startNow) / 520) * 3.2
      const eyeScaleY = getBlinkScale(now)

      if (helmetRef.current) {
        helmetRef.current.setAttribute(
          'transform',
          `translate(0, ${floatY.toFixed(2)}) rotate(${curTilt.toFixed(2)} 35 35)`,
        )
      }
      if (eyesRef.current) {
        eyesRef.current.setAttribute('transform', `translate(${curX.toFixed(2)}, ${curY.toFixed(2)})`)
      }
      if (blinkRef.current) {
        blinkRef.current.setAttribute(
          'transform',
          `translate(35, 31.75) scale(1, ${eyeScaleY.toFixed(3)}) translate(-35, -31.75)`,
        )
      }
      if (glowRef.current) {
        glowRef.current.setAttribute(
          'transform',
          `translate(${(curX * 0.8).toFixed(2)}, ${(curY * 0.8).toFixed(2)})`,
        )
      }
      if (antennaRef.current) {
        antennaRef.current.setAttribute('transform', `rotate(${(curTilt * 0.8).toFixed(2)} 35 2)`)
      }

      raf = window.requestAnimationFrame(tick)
    }

    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [])

  return (
    <svg viewBox="0 0 460 270" fill="none" className="block aspect-[460/270] h-auto w-full" role="img" aria-label="Pip AI co-pilot live advice diagram">
      <defs>
        <pattern id="simple-dots-3" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.9" fill="#0a0a0a" fillOpacity="0.08" />
        </pattern>
        <radialGradient id="pip-card-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#14f195" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#14f195" stopOpacity="0" />
        </radialGradient>
        <clipPath id="pip-card-visor-clip">
          <rect x="11" y="18" width="48" height="32" rx="15" />
        </clipPath>
      </defs>
      <rect width="460" height="270" fill="url(#simple-dots-3)" />

      {/* Pip animated at 60fps: looking at the chat, blinking both eyes, tilting & floating */}
      <g transform="translate(42, 86)">
        <g ref={helmetRef}>
          <g ref={antennaRef}>
            <rect x="33" y="-7" width="4" height="9" rx="2" fill="#181a1f" />
            <motion.circle
              cx="35"
              cy="-7"
              r="3.4"
              stroke="#14f195"
              strokeWidth="1.3"
              fill="none"
              animate={{ r: [3.4, 10], opacity: [0.85, 0] }}
              transition={{ duration: 2.1, repeat: Infinity, ease: 'easeOut' }}
            />
            <circle cx="35" cy="-7" r="3.4" fill="#14f195" />
          </g>

          {/* Side ear-pods */}
          <rect x="-1" y="25" width="4.5" height="16" rx="2.25" fill="#14161b" stroke="#14f195" strokeOpacity="0.7" strokeWidth="1" />
          <rect x="66.5" y="25" width="4.5" height="16" rx="2.25" fill="#14161b" stroke="#14f195" strokeOpacity="0.7" strokeWidth="1" />

          {/* Glossy pilot helmet */}
          <rect x="2" y="2" width="66" height="66" rx="24" fill="#0a0a0a" stroke="#2c2f36" strokeWidth="1.6" />
          <path d="M16 11C23 7.5 47 7.5 54 11" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="2.4" strokeLinecap="round" />

          {/* Visor window */}
          <rect x="11" y="18" width="48" height="32" rx="15" fill="#131c18" stroke="#2b3530" strokeWidth="1.2" />

          <g clipPath="url(#pip-card-visor-clip)">
            <ellipse ref={glowRef} cx="35" cy="34" rx="19" ry="12" fill="url(#pip-card-glow)" />
            <g ref={eyesRef}>
              <g ref={blinkRef}>
                <rect x="20.5" y="26.5" width="7.8" height="10.5" rx="3.9" fill="#14f195" />
                <rect x="41.5" y="26.5" width="7.8" height="10.5" rx="3.9" fill="#14f195" />
                <circle cx="23" cy="29.2" r="1.4" fill="#e6fff4" />
                <circle cx="44" cy="29.2" r="1.4" fill="#e6fff4" />
              </g>
              <path d="M30.5 42 Q35 45 39.5 42" stroke="#14f195" strokeOpacity="0.8" strokeWidth="1.8" strokeLinecap="round" />
            </g>
          </g>
        </g>
        <text x="35" y="88" textAnchor="middle" fill="#0a0a0a" fontSize="11" fontWeight="600" fontFamily="Inter, sans-serif">
          Pip
        </text>
      </g>

      {/* Dotted connector */}
      <motion.path
        d="M116 118 H148"
        stroke="#0a0a0a"
        strokeOpacity="0.22"
        strokeDasharray="4 4"
        strokeWidth="1.4"
        initial={reduced ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.45, delay: 0.12, ease: EASE }}
      />

      {/* Step 1: User question pill pops in */}
      <g transform="translate(226, 42)">
        <motion.g
          initial={reduced ? false : { opacity: 0, y: 8, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.36, delay: 0.06, ease: EASE }}
        >
          <rect width="194" height="36" rx="18" fill="#0a0a0a" />
          <text x="97" y="22" textAnchor="middle" fill="#ffffff" fontSize="11.5" fontWeight="500" fontFamily="Inter, sans-serif">
            Should I buy 10 SOL here?
          </text>
        </motion.g>
      </g>

      {/* Step 2: Pip reply card pops in right after */}
      <g transform="translate(150, 94)">
        <motion.g
          initial={reduced ? false : { opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.24, ease: EASE }}
        >
          <rect width="270" height="84" rx="20" fill="#ffffff" stroke="#e7e7e5" strokeWidth="1.3" />
          <circle cx="18" cy="22" r="3.5" fill="#0ecb81" />
          <text x="28" y="25.5" fill="#6b6b6b" fontSize="9.5" fontWeight="600" fontFamily="Inter, sans-serif">
            PIP · LIVE CHECK
          </text>
          <text x="18" y="47" fill="#0a0a0a" fontSize="12" fontWeight="500" fontFamily="Inter, sans-serif">
            Liquidity is thin ($22K). 10 SOL costs
          </text>
          <text x="18" y="65" fill="#0a0a0a" fontSize="12" fontWeight="500" fontFamily="Inter, sans-serif">
            7.6% impact. Try 1.2 SOL instead.
          </text>
        </motion.g>
      </g>

      {/* Step 3: Action pills stagger in underneath */}
      <g transform="translate(150, 192)">
        <motion.g
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, delay: 0.42, ease: EASE }}
        >
          <rect width="118" height="30" rx="15" fill="#0a0a0a" />
          <motion.circle
            cx="16"
            cy="15"
            r="3.2"
            fill="#14f195"
            animate={reduced ? undefined : { opacity: [0.45, 1, 0.45] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          />
          <text x="27" y="19" fill="#ffffff" fontSize="10.5" fontWeight="600" fontFamily="Inter, sans-serif">
            Apply 1.2 SOL
          </text>

          <rect x="128" y="0" width="76" height="30" rx="15" fill="#ffffff" stroke="#e7e7e5" />
          <text x="166" y="19" textAnchor="middle" fill="#6b6b6b" fontSize="10.5" fontWeight="500" fontFamily="Inter, sans-serif">
            Rug check
          </text>

          <rect x="214" y="0" width="56" height="30" rx="15" fill="#ffffff" stroke="#e7e7e5" />
          <text x="242" y="19" textAnchor="middle" fill="#6b6b6b" fontSize="10.5" fontWeight="500" fontFamily="Inter, sans-serif">
            Mute
          </text>
        </motion.g>
      </g>
    </svg>
  )
}
