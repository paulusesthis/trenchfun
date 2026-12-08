import React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Lock, ShieldAlert, X } from 'lucide-react'

export type HoneypotEvent = {
  symbol: string
  lockedSol: number
  solPriceUsd: number
  gtScore: number | null
  buysH1: number
  sellsH1: number
  liq: string
  message: string
}

const EASE = [0.22, 1, 0.36, 1] as const

/** Dramatic educational honeypot modal triggered when a trapped position fails to sell. */
export function HoneypotModal({
  event,
  onClose,
}: {
  event: HoneypotEvent | null
  onClose: () => void
}) {
  const savedUsd = event && event.solPriceUsd > 0 ? event.lockedSol * event.solPriceUsd : 0

  return (
    <AnimatePresence>
      {event && (
        <motion.div
          key="honeypot-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-3xl border border-down/40 bg-[var(--t-elevated)] text-ink shadow-[0_30px_80px_-20px_rgba(229,56,59,0.45)]"
          >
            {/* Dramatic red alert header */}
            <div className="relative bg-down px-6 pt-6 pb-5 text-white">
              <button
                onClick={onClose}
                aria-label="Close honeypot alert"
                className="absolute top-4 right-4 grid h-8 w-8 place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider uppercase">
                <Lock className="h-3 w-3" />
                Sell locked on chain
              </div>
              <h2 className="mt-3 text-xl leading-tight font-semibold tracking-tight">
                HONEYPOT TRIGGERED
              </h2>
              <p className="mt-1.5 text-sm leading-snug text-white/90">
                You just saved{' '}
                <span className="font-mono font-bold underline decoration-white/50 underline-offset-2">
                  {event.lockedSol.toFixed(2)} real SOL
                </span>
                {savedUsd > 0 ? ` (~$${savedUsd.toFixed(0)})` : ''} by learning this here.
              </p>
            </div>

            {/* Diagnostic telemetry breakdown */}
            <div className="p-6">
              <p className="text-xs leading-relaxed text-mute">
                <strong className="font-semibold text-ink">{event.symbol}</strong> accepted your buy but blocked your exit.
                In real Solana trading, honeypot contracts disable transfers, impose 99% sell taxes, or retain freeze
                authority.
              </p>

              <dl className="mt-4 grid grid-cols-3 gap-2.5 rounded-2xl border border-line bg-wash/60 p-3.5">
                <div>
                  <dt className="font-mono text-[9px] text-mute uppercase">GT Score</dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold text-down tabular">
                    {event.gtScore !== null ? `${Math.round(event.gtScore)}/100` : 'Flagged'}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[9px] text-mute uppercase">1h Flow</dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold text-ink tabular">
                    {event.buysH1}B / {event.sellsH1}S
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[9px] text-mute uppercase">Reserves</dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold text-ink tabular">{event.liq}</dd>
                </div>
              </dl>

              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-line bg-paper p-3 text-xs leading-relaxed text-ink">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-down" />
                <span>
                  <strong className="font-semibold">Pip's lesson:</strong> Always verify active sell swaps in the
                  Transactions tab below the chart and inspect the Top 10 Holders dropdown before sizing into fresh mints.
                </span>
              </div>

              <button
                onClick={onClose}
                className="mt-5 flex h-11 w-full items-center justify-center rounded-full bg-ink text-xs font-semibold text-paper transition-opacity hover:opacity-90"
              >
                Got it, keep paper trading
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
