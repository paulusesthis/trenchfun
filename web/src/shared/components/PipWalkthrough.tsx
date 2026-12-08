import React, { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'

import { TrenchMascot } from './TrenchMascot'

const EASE = [0.22, 1, 0.36, 1] as const
const TOUR_DONE_KEY = 'trenchsim:pip_tour_done_v2'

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
    title: 'Pick your risk lane',
    body: () =>
      'Thinner liquidity means sharper swings and heavier slippage. Start in Long Tail for real movement without instant rugs.',
    cta: 'See pools',
    route: 'arenas',
  },
  {
    id: 'pool-row',
    target: 'first-pool-row',
    title: 'Check liquidity before price',
    body: ({ symbol }) =>
      `On ${symbol ? `${symbol}/SOL` : 'any pool'}, weigh 24h volume against liquidity and check the risk badge before opening.`,
    cta: 'Open chart',
    route: 'arenas',
  },
  {
    id: 'chart',
    target: 'terminal-chart',
    title: 'Read candles with live flow',
    body: () =>
      'Rallies hold when live buyers stay ahead. Check the Depth tab to see how much SOL it takes to move price.',
    cta: 'Next',
    route: 'terminal',
  },
  {
    id: 'trade',
    target: 'terminal-trade',
    title: 'Watch slippage before buying',
    body: () =>
      'Check the price impact % before you click Buy. In thin pools, smaller clips get much cleaner entries.',
    cta: 'Next',
    route: 'terminal',
  },
  {
    id: 'health',
    target: 'terminal-health',
    title: 'Check safety before entry',
    body: () =>
      'Inspect mint authority, freeze risk, and top-holder share here. Honeypots let you buy in, then lock your sell.',
    cta: 'Next',
    route: 'terminal',
  },
  {
    id: 'wallet',
    target: 'terminal-wallet',
    title: 'Track your 100 virtual SOL',
    body: () =>
      'View your paper balance and open positions here. Tap me anytime for a quick risk check before a trade.',
    cta: 'Start trading',
    route: 'terminal',
  },
]

type SpotlightRect = { top: number; left: number; width: number; height: number }

export function PipWalkthrough({
  active,
  onFinish,
  onNavigateArenas,
  onNavigateTerminal,
  fallbackPoolAddress,
}: {
  active: boolean
  dark?: boolean
  onFinish: () => void
  onNavigateArenas: (arena?: 'fresh' | 'longtail' | 'rwa') => void
  onNavigateTerminal: (poolAddress?: string) => void
  fallbackPoolAddress?: string
}) {
  const reduced = useReducedMotion()
  const [stepIdx, setStepIdx] = useState(0)
  const [rect, setRect] = useState<SpotlightRect | null>(null)
  const [pickedPool, setPickedPool] = useState<{ address: string; symbol: string } | null>(null)
  const [viewportH, setViewportH] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800,
  )

  const step = STEPS[stepIdx] ?? STEPS[0]

  const finish = useCallback(() => {
    markPipTourDone()
    setStepIdx(0)
    setRect(null)
    onFinish()
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: reduced ? 'auto' : 'smooth' })
    })
  }, [onFinish, reduced])

  useEffect(() => {
    if (active) setStepIdx(0)
  }, [active])

  const jumpToStep = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(STEPS.length - 1, nextIdx))
      const targetStep = STEPS[clamped]
      if (targetStep.route === 'arenas' && step.route !== 'arenas') {
        onNavigateArenas('longtail')
      } else if (targetStep.route === 'terminal' && step.route !== 'terminal') {
        const targetAddr = pickedPool?.address || fallbackPoolAddress
        onNavigateTerminal(targetAddr)
      } else if (clamped === 1 && stepIdx === 0) {
        onNavigateArenas('longtail')
      }
      setStepIdx(clamped)
    },
    [step.route, stepIdx, pickedPool?.address, fallbackPoolAddress, onNavigateArenas, onNavigateTerminal],
  )

  const handleNext = useCallback(() => {
    if (stepIdx < STEPS.length - 1) {
      jumpToStep(stepIdx + 1)
    } else {
      finish()
    }
  }, [stepIdx, jumpToStep, finish])

  const handleBack = useCallback(() => {
    if (stepIdx > 0) jumpToStep(stepIdx - 1)
  }, [stepIdx, jumpToStep])

  // Keyboard shortcuts: Escape closes, ArrowRight / Enter advances, ArrowLeft goes back
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        finish()
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault()
        handleNext()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        handleBack()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, finish, handleNext, handleBack])

  // Locate, scroll smoothly into view, and track the spotlight target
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
      const vh = window.innerHeight
      const vw = window.innerWidth
      setViewportH(vh)

      const candidates = Array.from(
        document.querySelectorAll(`[data-tour="${step.target}"]`),
      ) as HTMLElement[]
      const el = candidates.find((node) => {
        const box = node.getBoundingClientRect()
        return box.width > 0 && box.height > 0
      })
      if (!el) return false

      if (step.id === 'pool-row') {
        const addr = el.getAttribute('data-pool-address')
        const sym = el.getAttribute('data-pool-symbol')
        if (addr && sym) {
          setPickedPool((cur) => (cur?.address === addr ? cur : { address: addr, symbol: sym }))
        }
      }

      const r = el.getBoundingClientRect()
      if (!scrolledOnce) {
        scrolledOnce = true
        const isFixedBottom = r.top > vh - 120 && r.bottom <= vh + 4
        if (!isFixedBottom) {
          const bottomSafe = vh - 210
          const needsScroll = r.top < 68 || r.bottom > bottomSafe
          if (needsScroll) {
            el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
          }
        }
      }

      const pad = step.id === 'wallet' ? 5 : 6
      const clampedTop = Math.max(4, Math.min(vh - 44, r.top - pad))
      const clampedLeft = Math.max(4, r.left - pad)
      const maxH = Math.max(36, vh - clampedTop - 4)
      setRect({
        top: clampedTop,
        left: clampedLeft,
        width: Math.min(vw - clampedLeft - 4, r.width + pad * 2),
        height: Math.min(maxH, r.height + pad * 2),
      })
      return true
    }

    const poll = () => {
      if (cancelled) return
      const found = measureTarget()
      attempts++
      if (!found && attempts < 35) {
        pollTimer = window.setTimeout(poll, 120)
      } else if (found) {
        pollTimer = window.setTimeout(() => {
          if (!cancelled) measureTarget()
        }, 380)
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

  if (!active) return null

  // Move card to top only when highlighting a bottom-anchored element (e.g. mobile Buy/Sell bar)
  const placeAtTop = Boolean(rect && rect.top > viewportH * 0.62)

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label="Pip guided walkthrough"
    >
      {/* Clean soft spotlight cutout */}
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
                transition={{ duration: 0.28, ease: EASE }}
                rx={step.id === 'wallet' ? 999 : 14}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill="rgba(10, 10, 10, 0.36)"
          mask="url(#pip-tour-spotlight-mask)"
        />
      </svg>

      {/* Simple clean white focus outline */}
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
          transition={{ duration: 0.28, ease: EASE }}
          className={`pointer-events-none fixed z-10 ring-2 ring-white shadow-[0_8px_28px_-8px_rgba(0,0,0,0.3)] ${
            step.id === 'wallet' ? 'rounded-full' : 'rounded-[14px]'
          }`}
        />
      )}

      {/* Simple White Teacher Card with Pip clearly visible beside the speech bubble */}
      <motion.div
        layout={!reduced}
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: placeAtTop ? -12 : 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.24, ease: EASE }}
        className={`fixed left-1/2 z-20 flex w-[min(470px,calc(100vw-1.5rem))] -translate-x-1/2 items-end gap-3 ${
          placeAtTop
            ? 'top-[68px]'
            : 'bottom-[max(1.25rem,env(safe-area-inset-bottom))] sm:bottom-6'
        }`}
      >
        {/* Pip mascot standing clearly beside the card as your teacher */}
        <div className="flex shrink-0 flex-col items-center pb-1">
          <div className="rounded-2xl bg-white p-1 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.32)] ring-1 ring-black/[0.08]">
            <TrenchMascot variant="coach" className="h-14 w-14 rounded-xl sm:h-16 sm:w-16" />
          </div>
          <span className="mt-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0a0a0a] shadow-xs ring-1 ring-black/[0.08]">
            Pip
          </span>
        </div>

        {/* Clean White Speech Card */}
        <div className="relative min-w-0 flex-1 rounded-2xl border border-black/[0.09] bg-white p-4 text-[#0a0a0a] shadow-[0_22px_55px_-18px_rgba(0,0,0,0.28)] sm:p-[18px]">
          {/* Subtle speech tail pointing to Pip */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-9 -left-[6px] h-3 w-3 rotate-45 rounded-[2px] border-b border-l border-black/[0.09] bg-white"
          />

          {/* Top row: progress dots + step count + close */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1" role="tablist" aria-label="Walkthrough steps">
                {STEPS.map((s, i) => {
                  const isCurrent = i === stepIdx
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`Step ${i + 1}: ${s.title}`}
                      onClick={() => jumpToStep(i)}
                      className={`h-1.5 rounded-full transition-all duration-200 ${
                        isCurrent
                          ? 'w-4 bg-[#0a0a0a]'
                          : i < stepIdx
                            ? 'w-1.5 bg-black/35 hover:bg-black/55'
                            : 'w-1.5 bg-black/15 hover:bg-black/35'
                      }`}
                    />
                  )
                })}
              </div>
              <span className="font-mono text-[10.5px] font-medium text-black/45 tabular">
                {stepIdx + 1}/{STEPS.length}
              </span>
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

          {/* Concise teaching title & specific lesson */}
          <div className="mt-2 min-h-[54px]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step.id}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -3 }}
                transition={{ duration: 0.15, ease: EASE }}
              >
                <h3 className="text-[14.5px] leading-snug font-semibold tracking-[-0.015em] text-[#0a0a0a]">
                  {step.title}
                </h3>
                <p className="mt-1 text-[12.5px] leading-[1.48] text-black/65">
                  {step.body({ symbol: pickedPool?.symbol ?? null })}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Clean single-line action buttons */}
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-black/[0.06] pt-3">
            {stepIdx > 0 ? (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-black/12 bg-white px-3 text-xs font-medium whitespace-nowrap text-black/70 transition-colors hover:border-black/25 hover:bg-black/[0.03] hover:text-[#0a0a0a]"
              >
                <ArrowLeft className="h-3 w-3 shrink-0" />
                <span>Back</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                className="inline-flex h-8 shrink-0 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap text-black/45 transition-colors hover:bg-black/[0.05] hover:text-[#0a0a0a]"
              >
                Skip tour
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-[#0a0a0a] px-3.5 text-xs font-semibold whitespace-nowrap text-white transition-colors hover:bg-black/85 active:scale-[0.97]"
            >
              <span>{step.cta}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
