import React, { useEffect } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Check, X } from 'lucide-react'

import { TrenchMark } from './Logos'

const EASE = [0.22, 1, 0.36, 1] as const

/**
 * Shown once to logged-out guest users right after completing their first trade,
 * inviting them to create a free account so their paper SOL progress is saved permanently.
 */
export function FirstTradePromptModal({
  open,
  dark = false,
  onCreateAccount,
  onLogin,
  onDismiss,
}: {
  open: boolean
  dark?: boolean
  onCreateAccount: () => void
  onLogin: () => void
  onDismiss: () => void
}) {
  const reduced = useReducedMotion()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onDismiss])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="first-trade-prompt-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={{ duration: 0.18 }}
          onClick={onDismiss}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="first-trade-prompt-title"
        >
          <motion.div
            initial={reduced ? false : { opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: EASE }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full max-w-[368px] overflow-hidden rounded-[22px] border p-6 text-center shadow-[0_28px_72px_-20px_rgba(0,0,0,0.55)] ${
              dark
                ? 'border-white/[0.1] bg-[#10131a] text-paper'
                : 'border-black/[0.08] bg-white text-ink'
            }`}
          >
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss"
              className={`absolute top-3.5 right-3.5 grid h-7 w-7 cursor-pointer place-items-center rounded-full transition-colors ${
                dark
                  ? 'text-dim hover:bg-white/[0.08] hover:text-paper'
                  : 'text-mute hover:bg-black/[0.05] hover:text-ink'
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </button>

            {/* Centered TrenchFun mark with emerald completion badge */}
            <div className="mt-1 flex justify-center">
              <div className="relative inline-flex items-center justify-center">
                <TrenchMark className={`h-10 w-10 ${dark ? 'text-paper' : 'text-ink'}`} />
                <span
                  aria-hidden="true"
                  className={`absolute -right-2 -bottom-1 grid h-5 w-5 place-items-center rounded-full bg-signal text-[#0a0a0a] ring-2 ${
                    dark ? 'ring-[#10131a]' : 'ring-white'
                  }`}
                >
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
              </div>
            </div>

            <h2
              id="first-trade-prompt-title"
              className="mt-5 text-[22px] leading-[1.15] font-bold tracking-[-0.025em]"
            >
              First trade complete
            </h2>

            <p className={`mx-auto mt-2.5 max-w-[290px] text-[13.5px] leading-[1.55] ${dark ? 'text-dim' : 'text-mute'}`}>
              Create a free account to save your paper SOL balance, open positions, and trade history.
            </p>

            <div className="mt-6 space-y-2">
              <button
                type="button"
                onClick={onCreateAccount}
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[11px] bg-signal px-4 text-[14px] font-semibold text-[#0a0a0a] transition-[filter,transform] duration-150 hover:brightness-95 active:scale-[0.99]"
              >
                <span>Create account</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onDismiss}
                className={`inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-[11px] text-[13.5px] font-medium transition-colors duration-150 ${
                  dark
                    ? 'text-dim hover:bg-white/[0.06] hover:text-paper'
                    : 'text-mute hover:bg-black/[0.04] hover:text-ink'
                }`}
              >
                Not now
              </button>
            </div>

            <div className={`mt-4 text-[12.5px] ${dark ? 'text-dim' : 'text-mute'}`}>
              Already have an account?{' '}
              <button
                type="button"
                onClick={onLogin}
                className={`cursor-pointer font-medium underline underline-offset-4 transition-colors ${
                  dark
                    ? 'text-paper decoration-white/30 hover:decoration-paper'
                    : 'text-ink decoration-black/25 hover:decoration-ink'
                }`}
              >
                Log in
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
