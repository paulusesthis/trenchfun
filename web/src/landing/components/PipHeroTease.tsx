import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

const EASE = [0.22, 1, 0.36, 1] as const

type FaceMood = 'normal' | 'wink' | 'happy'

// Bold, unmistakable gaze targets inside the 60x60 SVG visor (8.2u horizontal / 7.8u vertical margin)
const GAZE_SCRIPT: Array<{ x: number; y: number; holdMs: number }> = [
  { x: 6.0, y: -0.4, holdMs: 1200 },   // look far right toward "L."
  { x: 4.5, y: 3.4, holdMs: 1100 },    // glance down-right toward chart
  { x: -6.0, y: -0.3, holdMs: 1250 },  // sweep far left toward "S"
  { x: 0, y: 0, holdMs: 1050 },        // look straight at visitor
  { x: -4.4, y: -3.2, holdMs: 1050 },  // curious glance up-left
  { x: 0.4, y: 3.6, holdMs: 1150 },    // look down at CTA button
  { x: 5.8, y: 1.4, holdMs: 1100 },    // side-eye right
  { x: -5.2, y: 2.6, holdMs: 1100 },   // glance down-left
  { x: 0, y: 0, holdMs: 1000 },        // center
]

/**
 * Animated Pip glyph sized to seamlessly replace the capital "O" in "SOL."
 * inside the landing hero headline. Uses native SVG transforms driven by a single
 * 60fps animation loop so full-size #14f195 LED eyes look around expressively,
 * track the cursor when moved, and blink both eyes crisply in every browser.
 */
export function PipLetterO({ onClick }: { onClick?: () => void }) {
  const btnRef = useRef<HTMLButtonElement>(null)
  const eyesGroupRef = useRef<SVGGElement>(null)
  const blinkGroupRef = useRef<SVGGElement>(null)
  const glowRef = useRef<SVGEllipseElement>(null)
  const helmetWrapRef = useRef<HTMLDivElement>(null)
  const antennaGroupRef = useRef<SVGGElement>(null)

  const hoveredRef = useRef(false)
  const pointerTargetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })
  const lastPointerAtRef = useRef(0)

  const [hovered, setHovered] = useState(false)
  const [mood, setMood] = useState<FaceMood>('normal')

  useEffect(() => {
    hoveredRef.current = hovered
  }, [hovered])

  // Track desktop pointer softly; automatically yields back to autonomous looking after 1.5s
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const el = btnRef.current
      if (!el) return
      lastPointerAtRef.current = performance.now()
      const rect = el.getBoundingClientRect()
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      const dx = e.clientX - cx
      const dy = e.clientY - cy
      const dist = Math.hypot(dx, dy) || 1
      const strength = Math.min(1, dist / 200)
      pointerTargetRef.current = {
        x: (dx / dist) * 6.0 * strength,
        y: (dy / dist) * 3.5 * strength,
      }
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  // Unified 60fps SVG animation loop: autonomous looking around + crisp two-eye blinks + subtle float/tilt
  useEffect(() => {
    let raf = 0
    let stepIdx = 0
    const startNow = performance.now()
    let nextGazeAt = startNow + 850
    let idleTarget = { x: 0, y: 0 }

    let curX = 0
    let curY = 0
    let curTilt = 0

    // Blink state machine (both eyes close smoothly and pop back open, with occasional double-blinks)
    let blinkCount = 0
    let blinkStartAt = startNow + 700
    let isDoubleBlink = false
    const SINGLE_BLINK_MS = 230
    const DOUBLE_GAP_MS = 120

    const computeBlinkScale = (now: number): number => {
      const elapsed = now - blinkStartAt
      if (elapsed < 0) return 1

      // First blink pulse
      if (elapsed <= SINGLE_BLINK_MS) {
        const p = elapsed / SINGLE_BLINK_MS
        // Fast close (0..0.42), brief hold shut (0.42..0.58), snappy open (0.58..1)
        if (p < 0.42) {
          const t = p / 0.42
          return 1 - 0.88 * (t * t)
        }
        if (p < 0.58) return 0.12
        const t = (p - 0.58) / 0.42
        return 0.12 + 0.88 * (1 - (1 - t) * (1 - t))
      }

      // Optional second blink pulse on every 3rd blink
      if (isDoubleBlink) {
        const secondElapsed = elapsed - (SINGLE_BLINK_MS + DOUBLE_GAP_MS)
        if (secondElapsed >= 0 && secondElapsed <= SINGLE_BLINK_MS) {
          const p = secondElapsed / SINGLE_BLINK_MS
          if (p < 0.42) {
            const t = p / 0.42
            return 1 - 0.88 * (t * t)
          }
          if (p < 0.58) return 0.12
          const t = (p - 0.58) / 0.42
          return 0.12 + 0.88 * (1 - (1 - t) * (1 - t))
        }
        if (secondElapsed < 0) return 1
      }

      // Schedule next blink 1.8s - 3.1s later
      blinkCount += 1
      isDoubleBlink = blinkCount % 3 === 0
      blinkStartAt = now + 1800 + ((blinkCount * 547) % 1300)
      return 1
    }

    const tick = (now: number) => {
      // Advance autonomous gaze target whenever pointer is idle
      if (now >= nextGazeAt) {
        const step = GAZE_SCRIPT[stepIdx % GAZE_SCRIPT.length]
        idleTarget = { x: step.x, y: step.y }
        stepIdx += 1
        nextGazeAt = now + step.holdMs
      }

      const isPointerActive = lastPointerAtRef.current > 0 && now - lastPointerAtRef.current < 1500
      const target = hoveredRef.current
        ? { x: 0, y: -0.5 }
        : isPointerActive
          ? pointerTargetRef.current
          : idleTarget

      // Smooth spring-like damping toward target gaze
      curX += (target.x - curX) * 0.14
      curY += (target.y - curY) * 0.14

      const targetTilt = hoveredRef.current ? 0 : curX * 1.15
      curTilt += (targetTilt - curTilt) * 0.1
      const floatY = hoveredRef.current ? -2.5 : Math.sin((now - startNow) / 560) * 1.6

      const eyeScaleY = computeBlinkScale(now)

      // Apply pure SVG transforms directly to DOM nodes (zero React re-renders, 100% browser-safe)
      if (eyesGroupRef.current) {
        eyesGroupRef.current.setAttribute('transform', `translate(${curX.toFixed(2)}, ${curY.toFixed(2)})`)
      }
      if (blinkGroupRef.current) {
        blinkGroupRef.current.setAttribute(
          'transform',
          `translate(30, 28.5) scale(1, ${eyeScaleY.toFixed(3)}) translate(-30, -28.5)`,
        )
      }
      if (glowRef.current) {
        glowRef.current.setAttribute('transform', `translate(${(curX * 0.85).toFixed(2)}, ${(curY * 0.85).toFixed(2)})`)
      }
      if (antennaGroupRef.current) {
        antennaGroupRef.current.setAttribute('transform', `rotate(${(curTilt * 0.7).toFixed(2)} 30 4)`)
      }
      if (helmetWrapRef.current) {
        helmetWrapRef.current.style.transform = `translateY(${floatY.toFixed(2)}px) rotate(${curTilt.toFixed(2)}deg)`
      }

      raf = window.requestAnimationFrame(tick)
    }

    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [])

  // Occasional playful wink or happy squint every ~9.5s (plenty of time to see normal looking & blinking)
  useEffect(() => {
    let resetTimer: number | undefined
    let step = 0
    const id = window.setInterval(() => {
      step = (step + 1) % 2
      setMood(step === 0 ? 'wink' : 'happy')
      resetTimer = window.setTimeout(() => setMood('normal'), 1200)
    }, 9500)
    return () => {
      window.clearInterval(id)
      if (resetTimer) window.clearTimeout(resetTimer)
    }
  }, [])

  const activeMood: FaceMood = hovered ? 'happy' : mood

  return (
    <span className="relative mx-[0.04em] inline-flex align-baseline">
      <span className="sr-only">O</span>
      <motion.button
        ref={btnRef}
        type="button"
        onClick={onClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        aria-label="Meet Pip, your AI trading co-pilot"
        initial={{ scale: 0.7, opacity: 0 }}
        animate={{ scale: hovered ? 1.14 : 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 20 }}
        whileTap={{ scale: 0.92 }}
        className="relative inline-flex h-[0.76em] w-[0.78em] translate-y-[0.055em] cursor-pointer items-center justify-center rounded-full focus:outline-none"
      >
        <div ref={helmetWrapRef} className="h-full w-full will-change-transform">
          <svg
            viewBox="0 0 60 60"
            fill="none"
            className="h-full w-full overflow-visible drop-shadow-[0_6px_14px_rgba(0,0,0,0.18)]"
          >
            <defs>
              <linearGradient id="pip-o-shell" x1="8" y1="4" x2="52" y2="56" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#282b32" />
                <stop offset="52%" stopColor="#101216" />
                <stop offset="100%" stopColor="#050608" />
              </linearGradient>
              <linearGradient id="pip-o-visor" x1="12" y1="16" x2="48" y2="46" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#1b2621" />
                <stop offset="100%" stopColor="#070a09" />
              </linearGradient>
              <radialGradient id="pip-o-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#14f195" stopOpacity="0.48" />
                <stop offset="100%" stopColor="#14f195" stopOpacity="0" />
              </radialGradient>
              <clipPath id="pip-o-visor-clip">
                <rect x="10" y="16" width="40" height="28" rx="13.5" />
              </clipPath>
            </defs>

            {/* Crown antenna + pulsing live radar beacon */}
            <g ref={antennaGroupRef}>
              <rect x="28.3" y="-3.5" width="3.4" height="7" rx="1.7" fill="#181a1f" />
              <motion.circle
                cx="30"
                cy="-3.5"
                r="3"
                stroke="#14f195"
                strokeWidth="1.2"
                fill="none"
                animate={{ r: [2.8, 7.6], opacity: [0.8, 0] }}
                transition={{ duration: hovered ? 1.0 : 2.3, repeat: Infinity, ease: 'easeOut' }}
              />
              <circle cx="30" cy="-3.5" r="2.7" fill="#14f195" />
            </g>

            {/* Tiny tactile side ear-pods */}
            <rect x="0" y="23" width="4.5" height="14" rx="2.25" fill="#14161b" stroke="#14f195" strokeOpacity="0.7" strokeWidth="1" />
            <rect x="55.5" y="23" width="4.5" height="14" rx="2.25" fill="#14161b" stroke="#14f195" strokeOpacity="0.7" strokeWidth="1" />

            {/* Rounded O-shaped glossy pilot helmet */}
            <rect x="3" y="3" width="54" height="54" rx="22" fill="url(#pip-o-shell)" stroke="#2e3138" strokeWidth="1.8" />
            {/* Top crown specular highlight */}
            <path d="M15 10C21 6.5 39 6.5 45 10" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="2.4" strokeLinecap="round" />

            {/* Visor window */}
            <rect x="10" y="16" width="40" height="28" rx="13.5" fill="url(#pip-o-visor)" stroke="#2b3530" strokeWidth="1.2" />

            {/* Clipped visor interior: gaze-following glow, eyes, and sweeping reflection */}
            <g clipPath="url(#pip-o-visor-clip)">
              <ellipse ref={glowRef} cx="30" cy="30" rx="16" ry="10" fill="url(#pip-o-glow)" />

              {/* Native SVG gaze transform group */}
              <g ref={eyesGroupRef}>
                {activeMood === 'happy' ? (
                  <g>
                    <path
                      d="M17.5 30.5 Q21.5 23.5 25.5 30.5"
                      fill="none"
                      stroke="#14f195"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M34.5 30.5 Q38.5 23.5 42.5 30.5"
                      fill="none"
                      stroke="#14f195"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M25.5 36.2 Q30 40.5 34.5 36.2"
                      fill="none"
                      stroke="#14f195"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                  </g>
                ) : activeMood === 'wink' ? (
                  <g>
                    <rect x="18.2" y="23.8" width="6.8" height="9.4" rx="3.4" fill="#14f195" />
                    <circle cx="20.4" cy="26.2" r="1.35" fill="#e6fff4" />
                    <path
                      d="M34.8 29.8 Q38.5 24.5 42.2 29.8"
                      fill="none"
                      stroke="#14f195"
                      strokeWidth="3.1"
                      strokeLinecap="round"
                    />
                    <path
                      d="M26 36.8 Q30 39.8 34 36.8"
                      fill="none"
                      stroke="#14f195"
                      strokeOpacity="0.88"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                  </g>
                ) : (
                  <g>
                    {/* Full-size #14f195 LED eyes with native SVG centered scaleY blink */}
                    <g ref={blinkGroupRef}>
                      <rect x="18.2" y="23.8" width="6.8" height="9.4" rx="3.4" fill="#14f195" />
                      <rect x="35" y="23.8" width="6.8" height="9.4" rx="3.4" fill="#14f195" />
                      <circle cx="20.4" cy="26.2" r="1.35" fill="#e6fff4" />
                      <circle cx="37.2" cy="26.2" r="1.35" fill="#e6fff4" />
                    </g>
                    <path
                      d="M26.5 37.2 Q30 39.2 33.5 37.2"
                      fill="none"
                      stroke="#14f195"
                      strokeOpacity="0.72"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    />
                  </g>
                )}
              </g>

              {/* Sweeping diagonal glass visor reflection */}
              <motion.path
                d="M-4 14 L8 14 L-2 46 L-14 46 Z"
                fill="#ffffff"
                opacity="0.14"
                animate={{ x: [0, 74] }}
                transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 4.5, ease: 'easeInOut' }}
              />
            </g>
          </svg>
        </div>

        {/* Crisp monochrome hover cue */}
        <AnimatePresence>
          {hovered && (
            <motion.span
              initial={{ opacity: 0, y: 4, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 2, scale: 0.94 }}
              transition={{ duration: 0.16, ease: EASE }}
              className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 rounded-full bg-[#0a0a0a] px-2.5 py-1 font-sans text-[10.5px] leading-none font-medium tracking-normal whitespace-nowrap text-white shadow-[0_8px_18px_-6px_rgba(0,0,0,0.3)]"
            >
              Hey, I'm Pip ↗
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
    </span>
  )
}
