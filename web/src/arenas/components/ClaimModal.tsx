import React, { useEffect, useState } from 'react'
import { animate, motion, useReducedMotion } from 'framer-motion'

import { TrenchMark } from '../../shared/components/Logos'

type ArenaChoice = { id: 'fresh' | 'longtail' | 'rwa'; name: string; risk: string }

/** First visit: claim the paper SOL, pick a name and a starting arena, then you are in. */
export function ClaimModal({
  amount,
  arenas,
  onClaim,
}: {
  amount: number
  arenas: ArenaChoice[]
  onClaim?: (arena: ArenaChoice['id']) => void
}) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(reduce ? amount : 0)
  const [handle, setHandle] = useState('trencher_4821')
  const [arena, setArena] = useState<ArenaChoice['id']>('longtail')

  useEffect(() => {
    if (reduce) return
    const c = animate(0, amount, { duration: 0.6, ease: [0.23, 1, 0.32, 1], onUpdate: (v) => setShown(v) })
    return () => c.stop()
  }, [amount, reduce])

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 backdrop-blur-[2px] sm:items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="claim-title"
        className="w-full max-w-md overflow-hidden rounded-2xl bg-paper shadow-[0_30px_80px_-30px_rgba(0,0,0,0.5)]"
        initial={{ opacity: 0, y: 12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.96 }}
        transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
      >
        <div className="bg-ink px-6 pt-6 pb-7 text-paper">
          <TrenchMark className="h-7 w-7 [&_rect]:fill-[#1f2224]" />
          <h2 id="claim-title" className="mt-5 text-lg font-semibold tracking-tight">
            Your paper SOL is ready
          </h2>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-5xl font-medium tracking-tight text-signal tabular">{shown.toFixed(2)}</span>
            <span className="text-lg text-paper/60">SOL</span>
          </div>
          <p className="mt-2 text-xs text-paper/60">Paper only. Nothing real is ever bought or held. Resets each season.</p>
        </div>

        <div className="p-6">
          <label className="block">
            <span className="text-xs text-mute">Your trader name</span>
            <div className="mt-1.5 flex items-center rounded-lg border border-line px-3 focus-within:border-ink">
              <span className="text-sm text-mute">@</span>
              <input
                value={handle}
                onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                className="h-10 min-w-0 flex-1 bg-transparent pl-0.5 text-base outline-none sm:text-sm"
              />
            </div>
          </label>

          <fieldset className="mt-5">
            <legend className="text-xs text-mute">Start in</legend>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {arenas.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setArena(a.id)}
                  aria-pressed={arena === a.id}
                  className={`rounded-lg border px-2.5 py-2.5 text-left transition-colors duration-150 ease-out ${
                    arena === a.id ? 'border-ink bg-ink text-paper' : 'border-line hover:border-ink'
                  }`}
                >
                  <span className="block text-xs font-semibold">{a.name}</span>
                  <span className={`block text-[10px] ${arena === a.id ? 'text-paper/60' : 'text-mute'}`}>{a.risk}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-mute">New here? Long Tail is real trading without the rug rate of fresh mints.</p>
          </fieldset>

          <button
            onClick={() => onClaim?.(arena)}
            disabled={handle.length < 3}
            className="mt-6 flex h-11 w-full items-center justify-center rounded-full bg-signal text-sm font-semibold text-ink transition-[transform,opacity] duration-150 ease-out active:scale-[0.98] disabled:opacity-40"
          >
            Claim {amount} SOL and enter
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
