import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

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

function PipLessonAvatar({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      aria-hidden="true"
      className="shrink-0 rounded-xl"
    >
      <rect width="120" height="120" rx="26" fill="#14f195" />
      <path d="M22 120 C24 98, 40 90, 60 90 C80 90, 96 98, 98 120 Z" fill="#121416" stroke="#0a0b0c" strokeWidth="2.4" />
      <path d="M52 92 L60 104 L68 92" fill="none" stroke="#14f195" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 56 C24 22, 96 22, 96 56" fill="none" stroke="#0a0b0c" strokeWidth="6" strokeLinecap="round" />
      <rect x="52" y="19" width="16" height="8" rx="4" fill="#14f195" stroke="#0a0b0c" strokeWidth="2.2" />
      <rect x="19" y="50" width="11" height="22" rx="5" fill="#0a0b0c" stroke="#14f195" strokeWidth="1.8" />
      <rect x="90" y="50" width="11" height="22" rx="5" fill="#0a0b0c" stroke="#14f195" strokeWidth="1.8" />
      <path d="M32 34 C32 28, 44 25, 60 25 C76 25, 88 28, 88 34 L93 66 C94 82, 81 94, 60 94 C39 94, 26 82, 27 66 Z" fill="#f7f9fa" stroke="#0a0b0c" strokeWidth="2.6" strokeLinejoin="round" />
      <rect x="33" y="43" width="54" height="34" rx="14" fill="#0e1114" stroke="#0a0b0c" strokeWidth="2.2" />
      <path d="M44 61 Q49 53 54 61" fill="none" stroke="#14f195" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M66 61 Q71 53 76 61" fill="none" stroke="#14f195" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M55 68 Q60 72 65 68" fill="none" stroke="#14f195" strokeWidth="2.4" strokeLinecap="round" opacity="0.9" />
      <path d="M93 68 C90 80, 79 84, 71 84" fill="none" stroke="#0a0b0c" strokeWidth="3" strokeLinecap="round" />
      <circle cx="70" cy="84" r="3" fill="#14f195" stroke="#0a0b0c" strokeWidth="1.5" />
    </svg>
  )
}

/** Clean educational honeypot modal triggered when a trapped position fails to sell. */
export function HoneypotModal({
  event,
  onClose,
}: {
  event: HoneypotEvent | null
  onClose: () => void
}) {
  useEffect(() => {
    if (!event) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [event, onClose])

  if (!event || typeof document === 'undefined') return null
  const savedUsd = event.solPriceUsd > 0 ? event.lockedSol * event.solPriceUsd : 0
  const isDark = document.documentElement.classList.contains('dark') || Boolean(document.querySelector('.terminal-dark'))

  return createPortal(
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="honeypot-modal-title"
      style={{ fontFamily: 'var(--font-wallet)' }}
      className={`${isDark ? 'terminal-dark ' : ''}fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-snap w-full max-w-[420px] overflow-hidden rounded-2xl border border-line bg-paper text-ink shadow-[0_24px_70px_-20px_rgba(0,0,0,0.4)]"
      >
        {/* Minimal editorial header */}
        <div className="relative px-6 pt-6 pb-5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close honeypot alert"
            className="absolute top-4 right-4 grid h-8 w-8 place-items-center rounded-full text-mute transition-colors hover:bg-[var(--t-well)] hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.08em] text-down uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-down" />
            Sell locked on chain
          </div>

          <h2
            id="honeypot-modal-title"
            className="mt-2 text-[22px] leading-tight font-bold tracking-[-0.03em] text-ink"
          >
            Honeypot triggered
          </h2>

          <p className="mt-1.5 text-[13.5px] leading-snug text-mute">
            You just saved{' '}
            <span className="font-bold text-ink tabular">{event.lockedSol.toFixed(2)} SOL</span>
            {savedUsd > 0 ? ` (~$${savedUsd.toFixed(0)})` : ''} by catching this in paper mode.
          </p>
        </div>

        {/* Clean hairline 3-column metrics strip */}
        <dl className="grid grid-cols-3 gap-px border-y border-line bg-line">
          <div className="bg-paper px-4 py-3">
            <dt className="text-[10.5px] font-medium text-mute">Security</dt>
            <dd className="mt-1 text-[14.5px] font-bold tracking-[-0.02em] text-down tabular">
              {event.gtScore !== null ? `${Math.round(event.gtScore)}/100` : 'Flagged'}
            </dd>
          </div>
          <div className="bg-paper px-4 py-3">
            <dt className="text-[10.5px] font-medium text-mute">1h Swaps</dt>
            <dd className="mt-1 text-[14.5px] font-bold tracking-[-0.02em] text-ink tabular">
              {event.buysH1}B / {event.sellsH1}S
            </dd>
          </div>
          <div className="bg-paper px-4 py-3">
            <dt className="text-[10.5px] font-medium text-mute">Liquidity</dt>
            <dd className="mt-1 text-[14.5px] font-bold tracking-[-0.02em] text-ink tabular">
              {event.liq}
            </dd>
          </div>
        </dl>

        {/* Body + Pip's Lesson */}
        <div className="p-6">
          <p className="text-[12.5px] leading-relaxed text-mute">
            <strong className="font-semibold text-ink">{event.symbol}</strong> accepted your buy but blocked your exit.
            Honeypot contracts restrict transfers, apply extreme sell taxes, or keep freeze authority active.
          </p>

          <div className="mt-4 flex items-start gap-3 rounded-xl border border-line bg-[var(--t-well)] p-3.5">
            <PipLessonAvatar size={38} />
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-bold tracking-[-0.01em] text-ink">Pip's lesson</div>
              <p className="mt-0.5 text-[12px] leading-relaxed text-mute">
                Check for real sell swaps in Transactions and review Pool health before sizing into fresh tokens.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mt-5 flex h-11 w-full items-center justify-center rounded-full bg-ink text-[13.5px] font-bold tracking-[-0.01em] text-paper transition-opacity hover:opacity-90"
          >
            Got it, keep paper trading
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
