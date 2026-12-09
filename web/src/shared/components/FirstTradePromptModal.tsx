import React, { useEffect } from 'react'
import { useReducedMotion } from 'framer-motion'
import { ArrowRight, X } from 'lucide-react'

import { AnimatedTrenchMark } from './Logos'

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

  if (!open) return null

  return (
    <div
      onClick={onDismiss}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-trade-prompt-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-snap relative w-full max-w-[324px] overflow-hidden rounded-[20px] border p-5 text-center shadow-[0_24px_64px_-20px_rgba(0,0,0,0.55)] ${
          dark
            ? 'border-white/[0.1] bg-[#10131a] text-[#f2f4f8]'
            : 'border-black/[0.08] bg-white text-[#0a0a0a]'
        }`}
      >
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className={`absolute top-3 right-3 grid h-7 w-7 cursor-pointer place-items-center rounded-full transition-colors ${
            dark
              ? 'text-[#8b94a7] hover:bg-white/[0.08] hover:text-white'
              : 'text-[#6b6b6b] hover:bg-black/[0.05] hover:text-[#0a0a0a]'
          }`}
        >
          <X className="h-3.5 w-3.5" />
        </button>

        {/* Kinetic TrenchFun mark matching Login / Sign Up */}
        <div className="mt-1 flex justify-center">
          <AnimatedTrenchMark
            className={`h-10 w-10 ${dark ? 'text-white' : 'text-[#0a0a0a]'}`}
            reduced={Boolean(reduced)}
          />
        </div>

        <h2
          id="first-trade-prompt-title"
          className="mt-3.5 text-[19px] leading-[1.15] font-bold tracking-[-0.02em]"
        >
          First trade complete
        </h2>

        <p
          className={`mx-auto mt-1.5 max-w-[245px] text-[12.5px] leading-[1.45] ${
            dark ? 'text-[#8b94a7]' : 'text-[#6b6b6b]'
          }`}
        >
          Create a free account to save your balance and trade history.
        </p>

        <div className="mt-4 space-y-1.5">
          <button
            type="button"
            onClick={onCreateAccount}
            className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-signal px-4 text-[13.5px] font-semibold text-[#0a0a0a] transition-[filter,transform] duration-150 hover:brightness-95 active:scale-[0.99]"
          >
            <span>Create account</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onDismiss}
            className={`inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-[10px] text-[13px] font-medium transition-colors duration-150 ${
              dark
                ? 'text-[#8b94a7] hover:bg-white/[0.06] hover:text-white'
                : 'text-[#6b6b6b] hover:bg-black/[0.04] hover:text-[#0a0a0a]'
            }`}
          >
            Not now
          </button>
        </div>

        <div className={`mt-3.5 text-[12px] ${dark ? 'text-[#8b94a7]' : 'text-[#6b6b6b]'}`}>
          Already have an account?{' '}
          <button
            type="button"
            onClick={onLogin}
            className={`cursor-pointer font-medium underline underline-offset-4 transition-colors ${
              dark
                ? 'text-white decoration-white/30 hover:decoration-white'
                : 'text-[#0a0a0a] decoration-black/25 hover:decoration-[#0a0a0a]'
            }`}
          >
            Log in
          </button>
        </div>
      </div>
    </div>
  )
}
