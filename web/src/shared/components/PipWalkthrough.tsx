import React, { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, X } from 'lucide-react'

const EASE = [0.22, 1, 0.36, 1] as const
const TOUR_DONE_KEY = 'trenchsim:pip_tour_done_v1'

export function hasCompletedPipTour(): boolean {
  try {
    return window.localStorage.getItem(TOUR_DONE_KEY) === '1'
  } catch {
    return false
  }
}

export function markPipTourDone(): void {
  try {
    window.localStorage.setItem(TOUR_DONE_KEY, '1')
  } catch {
    // Ignore storage errors
  }
}

type TourStep = {
  id: string
  target: string
  title: string
  body: (ctx: { symbol: string | null }) => string
  cta: string
  route: 'arenas' | 'terminal'
}

const STEPS: TourStep[] = [
  {
    id: 'longtail',
    target: 'arena-longtail',
    title: 'Start in Long Tail',
    body: () =>
      "Hey, I'm Pip. Long Tail tracks live Solana micro-caps with active volume and thin liquidity.",
    cta: 'Next',
    route: 'arenas',
  },
  {
    id: 'pool-row',
    target: 'first-pool-row',
    title: 'Pick a live pool',
    body: ({ symbol }) =>
      `${symbol ? `${symbol}/SOL` : 'Each row'} streams live from CoinGecko. Check its 24h move, liquidity, and risk badge before opening.`,
    cta: 'Open pool',
    route: 'arenas',
  },
  {
    id: 'chart',
    target: 'terminal-chart',
    title: 'Watch real price & swaps',
    body: ({ symbol }) =>
      `Live candles${symbol ? ` for ${symbol}` : ''} with Price or Market Cap view and real-time swaps below.`,
    cta: 'Next',
    route: 'terminal',
  },
  {
    id: 'trade',
    target: 'terminal-trade',
    title: 'Trade with real slippage',
    body: () =>
      'Choose Buy or Sell and slide your size. Every paper fill models real price impact with zero real SOL at risk.',
    cta: 'Next',
    route: 'terminal',
  },
  {
    id: 'health',
    target: 'terminal-health',
    title: 'Check safety first',
    body: () =>
      'Scan Pool Health and top holders before entering. Honeypot traps let you buy, then lock your exit.',
    cta: 'Next',
    route: 'terminal',
  },
  {
    id: 'wallet',
    target: 'terminal-wallet',
    title: 'Wallet & Pip ready',
    body: () =>
      "Your 100 virtual SOL wallet lives up here, and I'm always on the right edge whenever you want help.",
    cta: 'Done',
    route: 'terminal',
  },
]

type SpotlightRect = { top: number; left: number; width: number; height: number }

/** Simple inline Pip avatar disc for the compact walkthrough card. */
function PipMiniAvatar() {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0a0a0a] shadow-xs" aria-hidden="true">
      <svg viewBox="0 0 36 36" fill="none" className="h-5 w-5">
        <rect x="4" y="9" width="28" height="18" rx="9" fill="#141816" stroke="#2c3531" strokeWidth="1.2" />
        <rect x="11" y="14.5" width="4.5" height="6.4" rx="2.25" fill="#14f195" />
        <rect x="20.5" y="14.5" width="4.5" height="6.4" rx="2.25" fill="#14f195" />
        <circle cx="12.5" cy="16.2" r="0.9" fill="#e6fff4" />
        <circle cx="22" cy="16.2" r="0.9" fill="#e6fff4" />
      </svg>
    </span>
  )
}

export function PipWalkthrough({
  active,
  onFinish,
  onNavigateArenas,
  onNavigateTerminal,
  fallbackPoolAddress,
}: {
  active: boolean
  onFinish: () => void
  onNavigateArenas: (arena?: 'fresh' | 'longtail' | 'rwa') => void
  onNavigateTerminal: (poolAddress?: string) => void
  fallbackPoolAddress?: string
}) {
  const reduced = useReducedMotion()
  const [stepIdx, setStepIdx] = useState(0)
  const [rect, setRect] = useState<SpotlightRect | null>(null)
  const [pickedPool, setPickedPool] = useState<{ address: string; symbol: string } | null>(null)

  const step = STEPS[stepIdx] ?? STEPS[0]

  const finish = useCallback(() => {
    markPipTourDone()
    setStepIdx(0)
    setRect(null)
    onFinish()
  }, [onFinish])

  // Escape dismisses cleanly
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, finish])

  // Locate, scroll smoothly into view, and track the target element
  useEffect(() => {
    if (!active) {
      setRect(null)
      return
    }

    let cancelled = false
    let scrolledOnce = false
    let pollTimer = 0
    let attempts = 0

    const measureTarget = () => {
      const el = document.querySelector(`[data-tour="${step.target}"]`) as HTMLElement | null
      if (!el) return false

      if (step.id === 'pool-row') {
        const addr = el.getAttribute('data-pool-address')
        const sym = el.getAttribute('data-pool-symbol')
        if (addr && sym) {
          setPickedPool((cur) => (cur?.address === addr ? cur : { address: addr, symbol: sym }))
        }
      }

      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return false

      if (!scrolledOnce) {
        scrolledOnce = true
        const bottomSafe = window.innerHeight - 190
        const needsScroll = r.top < 72 || r.bottom > bottomSafe
        if (needsScroll) {
          el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' })
        }
      }

      const pad = step.id === 'wallet' ? 5 : 6
      setRect({
        top: Math.max(4, r.top - pad),
        left: Math.max(4, r.left - pad),
        width: Math.min(window.innerWidth - 8, r.width + pad * 2),
        height: Math.min(window.innerHeight - 8, r.height + pad * 2),
      })
      return true
    }

    const poll = () => {
      if (cancelled) return
      const found = measureTarget()
      attempts++
      if (!found && attempts < 30) {
        pollTimer = window.setTimeout(poll, 120)
      } else if (found) {
        pollTimer = window.setTimeout(() => {
          if (!cancelled) measureTarget()
        }, 360)
      }
    }

    setRect(null)
    poll()

    const onReflow = () => {
      if (!cancelled) measureTarget()
    }
    window.addEventListener('scroll', onReflow, true)
    window.addEventListener('resize', onReflow)

    return () => {
      cancelled = true
      window.clearTimeout(pollTimer)
      window.removeEventListener('scroll', onReflow, true)
      window.removeEventListener('resize', onReflow)
    }
  }, [active, stepIdx, step.id, step.target, reduced])

  const handleNext = () => {
    if (stepIdx === 0) {
      onNavigateArenas('longtail')
      setStepIdx(1)
    } else if (stepIdx === 1) {
      const targetAddr = pickedPool?.address || fallbackPoolAddress
      onNavigateTerminal(targetAddr)
      setStepIdx(2)
    } else if (stepIdx < STEPS.length - 1) {
      setStepIdx((i) => i + 1)
    } else {
      finish()
    }
  }

  const handleBack = () => {
    if (stepIdx === 0) return
    const prevIdx = stepIdx - 1
    if (stepIdx === 2) {
      onNavigateArenas('longtail')
    }
    setStepIdx(prevIdx)
  }

  if (!active) return null

  return (
    <div
      className="fixed inset-0 z-[60] pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Pip quick walkthrough"
    >
      {/* Soft, minimal spotlight cutout */}
      <svg className="fixed inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <mask id="pip-tour-spotlight-mask">
            <rect width="100%" height="100%" fill="white" />
            {rect && (
              <motion.rect
                initial={false}
                animate={{
                  x: rect.left,
                  y: rect.top,
                  width: rect.width,
                  height: rect.height,
                }}
                transition={{ duration: 0.32, ease: EASE }}
                rx={step.id === 'wallet' ? 999 : 14}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill="rgba(10, 10, 10, 0.30)"
          mask="url(#pip-tour-spotlight-mask)"
        />
      </svg>

      {/* Clean single white ring framing the active area */}
      {rect && (
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
          transition={{ duration: 0.32, ease: EASE }}
          className={`pointer-events-none fixed z-10 ring-2 ring-white/95 shadow-[0_0_0_1px_rgba(10,10,10,0.08)] ${
            step.id === 'wallet' ? 'rounded-full' : 'rounded-[14px]'
          }`}
        />
      )}

      {/* Simple, compact white walkthrough card anchored at bottom-center */}
      <motion.div
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: EASE }}
        className="fixed bottom-5 left-1/2 z-20 w-[min(410px,calc(100vw-1.5rem))] -translate-x-1/2 sm:bottom-6"
      >
        <div className="rounded-2xl border border-black/[0.09] bg-white p-4 text-[#0a0a0a] shadow-[0_20px_50px_-18px_rgba(0,0,0,0.24)]">
          {/* Header: Pip badge + Title + Close */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <PipMiniAvatar />
              <div className="min-w-0">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.h3
                    key={step.id}
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, y: -3 }}
                    transition={{ duration: 0.16, ease: EASE }}
                    className="truncate text-[14px] font-semibold tracking-tight text-[#0a0a0a]"
                  >
                    {step.title}
                  </motion.h3>
                </AnimatePresence>
              </div>
            </div>

            <button
              type="button"
              onClick={finish}
              aria-label="Close walkthrough"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-black/40 transition-colors hover:bg-black/[0.06] hover:text-[#0a0a0a]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Concise one-sentence explanation */}
          <div className="mt-2.5 min-h-[40px] pl-[38px]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={step.id}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -3 }}
                transition={{ duration: 0.16, ease: EASE }}
                className="text-[12.5px] leading-[1.5] text-black/60"
              >
                {step.body({ symbol: pickedPool?.symbol ?? null })}
              </motion.p>
            </AnimatePresence>
          </div>

          {/* Simple footer: step dots on left, Back/Next on right */}
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-black/[0.06] pt-3">
            <div className="flex items-center gap-1.5" aria-label={`Step ${stepIdx + 1} of ${STEPS.length}`}>
              {STEPS.map((s, i) => (
                <span
                  key={s.id}
                  className={`h-1.5 rounded-full transition-all duration-200 ${
                    i === stepIdx
                      ? 'w-4 bg-[#0a0a0a]'
                      : i < stepIdx
                        ? 'w-1.5 bg-black/35'
                        : 'w-1.5 bg-black/15'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              {stepIdx > 0 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="h-8 rounded-full px-3 text-xs font-medium text-black/55 transition-colors hover:bg-black/[0.05] hover:text-[#0a0a0a]"
                >
                  Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={finish}
                  className="h-8 rounded-full px-3 text-xs font-medium text-black/45 transition-colors hover:bg-black/[0.05] hover:text-[#0a0a0a]"
                >
                  Skip
                </button>
              )}

              <button
                type="button"
                onClick={handleNext}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#0a0a0a] pr-3 pl-3.5 text-xs font-medium text-white transition-colors hover:bg-black/85 active:scale-[0.97]"
              >
                <span>{step.cta}</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
