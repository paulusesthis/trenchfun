import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Activity, ArrowUpRight, ShieldAlert, Sparkles } from 'lucide-react'

import { useMarket } from '../../shared/context/MarketContext'

const EASE = [0.16, 1, 0.36, 1] as const

type TopicId = 'slippage' | 'traps' | 'pip'

const TOPICS: {
  id: TopicId
  tab: string
  shortTab: string
  pill: string
  icon: React.ComponentType<{ className?: string }>
  iconClass: string
  title: string
  body: string
  captionLeft: string
  captionRight?: string
}[] = [
  {
    id: 'slippage',
    tab: 'Real slippage',
    shortTab: 'Slippage',
    pill: 'Pool depth',
    icon: Activity,
    iconClass: 'text-[#0a9a58]',
    title: 'Big orders move the price',
    body: 'Fills run on live CoinGecko reserves, so thin pools shift your entry price just like mainnet.',
    captionLeft: '0.5 SOL · tiny ripple',
    captionRight: '15 SOL · big price splash',
  },
  {
    id: 'traps',
    tab: 'Honeypot traps',
    shortTab: 'Traps',
    pill: 'Scam detection',
    icon: ShieldAlert,
    iconClass: 'text-[#e02d46]',
    title: 'Spot traps before you get stuck',
    body: 'Scam pools let you buy, then block sells. Learn the red flags safely without losing real SOL.',
    captionLeft: 'Easy to buy in',
    captionRight: 'Locked on the way out',
  },
  {
    id: 'pip',
    tab: 'Pip AI coach',
    shortTab: 'Pip AI',
    pill: 'AI co-pilot',
    icon: Sparkles,
    iconClass: 'text-[#0a9a58]',
    title: 'Live trade checks with Pip',
    body: 'Pip reads liquidity and order size in real time, warns before bad fills, and mutes anytime.',
    captionLeft: 'Live check right beside your desk',
  },
]

/**
 * Interactive 3-tab explainer for Section 02 ("How it works").
 * Pairs concise 1-sentence copy with hand-drawn editorial ink illustrations.
 */
export function TerminalPreview({ onTrade }: { onTrade?: (poolAddress?: string) => void }) {
  const reduced = useReducedMotion()
  const { arenas, allPools } = useMarket()
  const [activeId, setActiveId] = useState<TopicId>('slippage')
  const [mobileIdx, setMobileIdx] = useState(0)
  const [spot, setSpot] = useState<{ x: number; y: number; visible: boolean }>({ x: 0, y: 0, visible: false })
  const carouselRef = useRef<HTMLDivElement>(null)

  const featuredPool = arenas?.longtail?.[0] ?? allPools[0]
  const topic = TOPICS.find((t) => t.id === activeId) ?? TOPICS[0]
  const PillIcon = topic.icon

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType === 'touch') return
    const rect = e.currentTarget.getBoundingClientRect()
    setSpot({ x: e.clientX - rect.left, y: e.clientY - rect.top, visible: true })
  }

  const handleMobileScroll = () => {
    const el = carouselRef.current
    if (!el) return
    const cards = Array.from(el.children) as HTMLElement[]
    if (cards.length === 0) return
    const scrollCenter = el.scrollLeft + el.clientWidth / 2
    let nearest = 0
    let bestDist = Infinity
    cards.forEach((card, idx) => {
      const cardCenter = card.offsetLeft + card.offsetWidth / 2
      const dist = Math.abs(cardCenter - scrollCenter)
      if (dist < bestDist) {
        bestDist = dist
        nearest = idx
      }
    })
    setMobileIdx(nearest)
  }

  const scrollToMobileCard = (idx: number) => {
    const el = carouselRef.current
    if (!el) return
    const card = el.children[idx] as HTMLElement | undefined
    if (!card) return
    el.scrollTo({
      left: Math.max(0, card.offsetLeft - 16),
      behavior: reduced ? 'auto' : 'smooth',
    })
    setMobileIdx(idx)
  }

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 22, filter: 'blur(4px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.16 }}
      transition={{ duration: 0.6, ease: EASE }}
      className="mx-auto max-w-5xl"
    >
      {/* Mobile: Axiom-style horizontal swipeable cards with next card peeking from the right */}
      <div className="md:hidden">
        <div
          ref={carouselRef}
          onScroll={handleMobileScroll}
          className="-mx-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {TOPICS.map((item) => {
            const Icon = item.icon
            return (
              <article
                key={item.id}
                className="flex w-[84vw] max-w-[348px] shrink-0 snap-start scroll-ml-4 flex-col justify-between overflow-hidden rounded-[22px] border border-line bg-paper shadow-[0_12px_32px_-24px_rgba(0,0,0,0.14)]"
              >
                <div className="p-5 pb-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-full border border-line bg-wash/60">
                      <Icon className={`h-4 w-4 ${item.iconClass}`} />
                    </span>
                    <button
                      type="button"
                      onClick={() => onTrade?.(featuredPool?.poolAddress)}
                      title="Open live terminal"
                      aria-label={`Try ${item.tab} in live terminal`}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-paper text-ink transition-colors active:scale-[0.95]"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="mt-5 text-[16px] leading-[1.45] tracking-[-0.01em] text-mute">
                    <strong className="font-semibold text-ink">{item.tab}.</strong> {item.body}
                  </p>
                </div>

                <div className="mt-auto border-t border-line/70 bg-paper px-3 pt-2 pb-4">
                  {item.id === 'slippage' && (
                    <img
                      src="/illustrations/slippage.jpg"
                      alt="Hand-drawn sketch comparing a small order making a tiny ripple versus a big order making a large splash"
                      loading="eager"
                      decoding="async"
                      className="block aspect-[16/9] w-full bg-paper object-contain mix-blend-multiply"
                    />
                  )}
                  {item.id === 'traps' && (
                    <img
                      src="/illustrations/traps.jpg"
                      alt="Hand-drawn sketch showing easy entry into a honey pot trap and a locked barred exit"
                      loading="eager"
                      decoding="async"
                      className="block aspect-[16/9] w-full bg-paper object-contain mix-blend-multiply"
                    />
                  )}
                  {item.id === 'pip' && <PipSketchIllustration />}

                  <div
                    className={`mt-1.5 flex items-center px-2 font-mono text-[10px] text-black/45 ${
                      item.captionRight ? 'justify-around' : 'justify-center'
                    }`}
                  >
                    <span>{item.captionLeft}</span>
                    {item.captionRight && <span>{item.captionRight}</span>}
                  </div>
                </div>
              </article>
            )
          })}
        </div>

        {/* Quiet swipe progress dots */}
        <div className="mt-3.5 flex items-center justify-center gap-1.5" role="tablist" aria-label="How it works slides">
          {TOPICS.map((item, idx) => {
            const active = idx === mobileIdx
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Show ${item.tab}`}
                onClick={() => scrollToMobileCard(idx)}
                className={`h-1.5 rounded-full transition-all duration-200 ${
                  active ? 'w-5 bg-ink' : 'w-1.5 bg-black/15'
                }`}
              />
            )
          })}
        </div>
      </div>

      {/* Desktop: Interactive 3-tab selector + split editorial card */}
      <div className="hidden md:block">
        <div className="flex justify-center">
          <div
            role="tablist"
            aria-label="Terminal concepts"
            className="inline-flex gap-2"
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
                  className={`relative flex items-center justify-center rounded-full border px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors duration-200 ${
                    active
                      ? 'border-transparent text-paper'
                      : 'border-line bg-paper text-mute hover:border-ink/40 hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="terminal-concept-pill"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-0 rounded-full bg-ink shadow-xs"
                    />
                  )}
                  <span className="relative z-10 flex items-center justify-center gap-2">
                    <span className={`font-mono text-[10px] ${active ? 'text-signal' : 'text-black/35'}`}>
                      0{idx + 1}
                    </span>
                    <span>{t.tab}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Editorial split card */}
        <div
          onPointerMove={handleCardPointerMove}
          onPointerLeave={() => setSpot((s) => (s.visible ? { ...s, visible: false } : s))}
          className="relative mt-5 overflow-hidden rounded-3xl border border-line bg-paper shadow-[0_14px_40px_-28px_rgba(0,0,0,0.12)] transition-colors duration-300 hover:border-ink/30"
        >
          {!reduced && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
              style={{
                opacity: spot.visible ? 1 : 0,
                background: `radial-gradient(420px circle at ${spot.x}px ${spot.y}px, rgba(10, 10, 10, 0.028), transparent 68%)`,
              }}
            />
          )}

          <div className="relative z-0 grid grid-cols-1 items-center lg:grid-cols-[0.95fr_1.22fr]">
            {/* Left: eyebrow pill + shortcut arrow + concise headline & 1-sentence copy */}
            <div className="p-8 lg:p-10">
              <div className="flex items-center justify-between gap-3">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`pill-${topic.id}`}
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: EASE }}
                  >
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-1 font-mono text-[11px] font-medium text-mute">
                      <PillIcon className={`h-3 w-3 ${topic.iconClass}`} />
                      <span>{topic.pill}</span>
                    </span>
                  </motion.div>
                </AnimatePresence>

                <button
                  type="button"
                  onClick={() => onTrade?.(featuredPool?.poolAddress)}
                  title="Open live terminal"
                  aria-label="Open live terminal"
                  className="group grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-paper text-ink transition-all duration-200 hover:border-ink hover:bg-ink hover:text-signal active:scale-[0.94]"
                >
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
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
                  <h3 className="mt-4 text-[26px] leading-[1.16] font-semibold tracking-tight text-ink">
                    {topic.title}
                  </h3>
                  <p className="mt-3 max-w-md text-[15px] leading-relaxed text-mute">
                    {topic.body}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Right: pure white editorial illustration canvas */}
            <div className="border-t border-line bg-paper px-6 pt-4 pb-5 lg:border-t-0 lg:border-l">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={topic.id}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.985 }}
                  transition={{ duration: 0.26, ease: EASE }}
                >
                  {topic.id === 'slippage' && (
                    <img
                      src="/illustrations/slippage.jpg"
                      alt="Hand-drawn sketch comparing a small order making a tiny ripple versus a big order making a large splash"
                      loading="eager"
                      decoding="async"
                      className="block aspect-[16/9] w-full bg-paper object-contain mix-blend-multiply"
                    />
                  )}
                  {topic.id === 'traps' && (
                    <img
                      src="/illustrations/traps.jpg"
                      alt="Hand-drawn sketch showing easy entry into a honey pot trap and a locked barred exit"
                      loading="eager"
                      decoding="async"
                      className="block aspect-[16/9] w-full bg-paper object-contain mix-blend-multiply"
                    />
                  )}
                  {topic.id === 'pip' && <PipSketchIllustration />}

                  {/* Subtle editorial sketch caption */}
                  <div
                    className={`mt-1 flex items-center px-2 font-mono text-[11px] text-black/45 ${
                      topic.captionRight ? 'justify-around' : 'justify-center'
                    }`}
                  >
                    <span>{topic.captionLeft}</span>
                    {topic.captionRight && <span>{topic.captionRight}</span>}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Tab 3: Matching Hand-Drawn Editorial Ink Sketch of Trader + Live Pip      */
/* -------------------------------------------------------------------------- */
const PIP_SKETCH_GAZE: Array<{ x: number; y: number; holdMs: number }> = [
  { x: -3.2, y: 1.5, holdMs: 1400 }, // look down-left at laptop chart
  { x: -3.8, y: -0.8, holdMs: 1200 }, // look at trader's face
  { x: -2.5, y: 2.0, holdMs: 1300 }, // back to chart spark
  { x: 0, y: 0, holdMs: 1100 }, // glance at visitor
  { x: -3.4, y: 1.2, holdMs: 1350 }, // check chart again
]

function PipSketchIllustration() {
  const pipGroupRef = useRef<SVGGElement>(null)
  const eyesRef = useRef<SVGGElement>(null)
  const blinkRef = useRef<SVGGElement>(null)

  useEffect(() => {
    let raf = 0
    const startNow = performance.now()
    let stepIdx = 0
    let nextGazeAt = startNow + 450
    let target = PIP_SKETCH_GAZE[0]
    let curX = -2
    let curY = 1
    let blinkCount = 0
    let blinkStartAt = startNow + 700
    const BLINK_MS = 220

    const getBlinkScale = (now: number): number => {
      const elapsed = now - blinkStartAt
      if (elapsed < 0) return 1
      if (elapsed <= BLINK_MS) {
        const p = elapsed / BLINK_MS
        if (p < 0.42) return 1 - 0.88 * Math.pow(p / 0.42, 2)
        if (p < 0.58) return 0.12
        const t = (p - 0.58) / 0.42
        return 0.12 + 0.88 * (1 - (1 - t) * (1 - t))
      }
      blinkCount += 1
      blinkStartAt = now + 1900 + ((blinkCount * 547) % 1100)
      return 1
    }

    const tick = (now: number) => {
      if (!document.hidden) {
        if (now >= nextGazeAt) {
          target = PIP_SKETCH_GAZE[stepIdx % PIP_SKETCH_GAZE.length]
          stepIdx += 1
          nextGazeAt = now + target.holdMs
        }
        curX += (target.x - curX) * 0.12
        curY += (target.y - curY) * 0.12
        const floatY = Math.sin((now - startNow) / 560) * 3.2
        const eyeScaleY = getBlinkScale(now)

        if (pipGroupRef.current) {
          pipGroupRef.current.setAttribute('transform', `translate(318, ${(84 + floatY).toFixed(2)})`)
        }
        if (eyesRef.current) {
          eyesRef.current.setAttribute('transform', `translate(${curX.toFixed(2)}, ${curY.toFixed(2)})`)
        }
        if (blinkRef.current) {
          blinkRef.current.setAttribute(
            'transform',
            `translate(35, 31) scale(1, ${eyeScaleY.toFixed(3)}) translate(-35, -31)`,
          )
        }
      }

      raf = window.requestAnimationFrame(tick)
    }

    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [])

  return (
    <svg
      viewBox="0 0 480 270"
      fill="none"
      className="block aspect-[16/9] w-full bg-paper"
      role="img"
      aria-label="Hand-drawn sketch of a trader at a desk with Pip co-pilot warning about a risky chart spike"
    >
      <rect width="480" height="270" fill="#ffffff" />

      {/* Ground / desk sketchy baseline */}
      <path d="M56 226 C 145 224, 290 227, 412 225" stroke="#0a0a0a" strokeWidth="1.9" strokeLinecap="round" />

      {/* Simple sketched stool / chair */}
      <path d="M122 194 L164 193" stroke="#0a0a0a" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M130 195 L125 225" stroke="#0a0a0a" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M156 194 L160 225" stroke="#0a0a0a" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M128 210 L158 210" stroke="#0a0a0a" strokeWidth="1.5" strokeLinecap="round" />

      {/* Simple sketched desk */}
      <path d="M188 176 L326 175" stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M202 177 L200 225" stroke="#0a0a0a" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M312 176 L314 225" stroke="#0a0a0a" strokeWidth="2.1" strokeLinecap="round" />

      {/* Minimalist bald editorial human trader (matching the exact style of the Slippage & Traps sketches) */}
      <g stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        {/* Legs & shoes */}
        <path d="M148 188 C 165 186, 184 188, 190 198 L 194 221 L 207 222" fill="none" />
        <path d="M138 190 C 154 196, 174 198, 179 208 L 182 223 L 193 224" fill="none" />

        {/* Torso / sweater */}
        <path
          d="M134 140 C 130 156, 129 175, 134 190 L 164 189 C 168 174, 169 156, 163 141 C 155 137, 142 137, 134 140 Z"
          fill="#ffffff"
        />

        {/* Head (expressive bald minimalist head looking toward laptop & Pip) */}
        <path
          d="M143 102 C 154 98, 168 104, 169 118 C 170 130, 161 138, 151 138 C 141 138, 134 130, 135 117 C 136 108, 139 104, 143 102 Z"
          fill="#ffffff"
        />
        {/* Ear */}
        <path d="M135 118 C 131 118, 131 125, 136 125" fill="none" strokeWidth="1.9" />
        {/* Eyes & thoughtful relieved smile */}
        <circle cx="155" cy="116" r="1.4" fill="#0a0a0a" stroke="none" />
        <circle cx="163" cy="116" r="1.4" fill="#0a0a0a" stroke="none" />
        <path d="M153 126 C 157 129, 162 128, 164 125" fill="none" strokeWidth="1.7" />

        {/* Arms reaching thoughtfully toward laptop */}
        <path d="M158 147 C 174 156, 190 164, 208 168" fill="none" />
        <path d="M142 150 C 158 162, 178 168, 198 171" fill="none" />
      </g>

      {/* Open sketched laptop on desk */}
      <g stroke="#0a0a0a" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        {/* Laptop base */}
        <path d="M206 174 L268 174" />
        {/* Laptop angled screen */}
        <path d="M262 174 L278 122 L222 124 L208 173" fill="#ffffff" />
        {/* Sketchy candlestick / price spike inside laptop screen */}
        <path d="M222 159 L232 152 L240 156 L252 138 L262 142" stroke="#0a0a0a" strokeWidth="1.8" fill="none" />
        {/* Coral-red warning highlight on the spike */}
        <path d="M248 143 L254 134 L264 140" stroke="#f6465d" strokeWidth="2.4" fill="none" />
      </g>

      {/* Coral-red warning spark floating above the laptop screen */}
      <g stroke="#f6465d" strokeWidth="2.2" strokeLinecap="round">
        <path d="M264 96 L263 110" />
        <circle cx="263" cy="115.5" r="1.6" fill="#f6465d" stroke="none" />
        <path d="M250 101 L255 106" strokeWidth="1.7" />
        <path d="M277 101 L272 106" strokeWidth="1.7" />
      </g>

      {/* Hand-drawn Pip floating warmly beside the desk, looking at the chart with live mint eyes */}
      <g ref={pipGroupRef} transform="translate(318, 84)">
        {/* Subtle mint aura behind Pip */}
        <circle cx="35" cy="34" r="38" fill="#14f195" fillOpacity="0.14" />

        {/* Sketchy antenna with mint tip */}
        <path d="M35 6 L35 -5" stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="35" cy="-7" r="4" fill="#14f195" stroke="#0a0a0a" strokeWidth="1.8" />

        {/* Side ear pods */}
        <rect x="0" y="25" width="6" height="14" rx="3" fill="#ffffff" stroke="#0a0a0a" strokeWidth="2" />
        <rect x="64" y="25" width="6" height="14" rx="3" fill="#ffffff" stroke="#0a0a0a" strokeWidth="2" />

        {/* Hand-sketched round pilot helmet */}
        <path
          d="M14 10 C 24 4, 46 4, 56 10 C 65 16, 65 46, 56 56 C 46 64, 24 64, 14 56 C 5 46, 5 16, 14 10 Z"
          fill="#ffffff"
          stroke="#0a0a0a"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />

        {/* Dark curved visor */}
        <rect x="13" y="18" width="44" height="27" rx="13" fill="#0a0a0a" />

        {/* Animated mint-green LED eyes inside visor */}
        <g ref={eyesRef}>
          <g ref={blinkRef}>
            <rect x="23" y="26" width="6.5" height="9.5" rx="3.2" fill="#14f195" />
            <rect x="40.5" y="26" width="6.5" height="9.5" rx="3.2" fill="#14f195" />
          </g>
          <path d="M31 39 Q35 42 39 39" stroke="#14f195" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </g>

        {/* Little sketched helpful hand pointing left toward the chart warning */}
        <path
          d="M6 46 C -8 50, -18 52, -28 48"
          stroke="#0a0a0a"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M-22 43 L-29 48 L-23 53"
          stroke="#0a0a0a"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Tiny mint sparkle / lightbulb intuition marks next to Pip */}
        <g stroke="#14f195" strokeWidth="2" strokeLinecap="round">
          <path d="M78 8 L78 16" />
          <path d="M74 12 L82 12" />
          <circle cx="84" cy="28" r="2.2" fill="#14f195" stroke="none" />
        </g>

        {/* Comic motion arcs under Pip showing gentle hover */}
        <path d="M24 72 C 30 75, 40 75, 46 72" stroke="#0a0a0a" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M28 78 C 32 80, 38 80, 42 78" stroke="#0a0a0a" strokeOpacity="0.3" strokeWidth="1.4" strokeLinecap="round" />
      </g>
    </svg>
  )
}
