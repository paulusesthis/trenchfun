import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, Loader2, X } from 'lucide-react'

import { TRADER_AVATARS, TraderAvatar, getTraderAvatar, resolveTraderAvatarId } from '../data/avatars'

const EASE = [0.22, 1, 0.36, 1] as const

export function AvatarPickerModal({
  open,
  username,
  currentAvatar,
  dark = false,
  onSave,
  onClose,
}: {
  open: boolean
  username: string
  currentAvatar: string
  dark?: boolean
  onSave: (avatarId: string) => Promise<void>
  onClose: () => void
}) {
  const reduced = useReducedMotion()
  const [selected, setSelected] = useState(() => resolveTraderAvatarId(currentAvatar))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setSelected(resolveTraderAvatarId(currentAvatar))
    setError(null)
    // Sync selection only when the modal opens, never while saving
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, saving, onClose])

  const activeObj = getTraderAvatar(selected)
  const unchanged = selected === resolveTraderAvatarId(currentAvatar)

  const handleSave = async () => {
    if (saving) return
    if (unchanged) {
      onClose()
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSave(selected)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update avatar.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="avatar-picker-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={{ duration: 0.16 }}
          onClick={() => !saving && onClose()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="avatar-picker-title"
        >
          <motion.div
            initial={reduced ? false : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.2, ease: EASE }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-[392px] overflow-hidden rounded-[22px] border p-5 shadow-[0_28px_72px_-20px_rgba(0,0,0,0.55)] ${
              dark
                ? 'border-white/[0.1] bg-[#10131a] text-paper'
                : 'border-black/[0.08] bg-white text-ink'
            }`}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <TraderAvatar
                  avatarId={activeObj.id}
                  className={`h-10 w-10 rounded-xl ring-2 ring-signal ${
                    dark ? 'ring-offset-2 ring-offset-[#10131a]' : 'ring-offset-2 ring-offset-white'
                  }`}
                />
                <div className="min-w-0">
                  <h2 id="avatar-picker-title" className="text-[15px] leading-tight font-semibold">
                    Choose your pilot
                  </h2>
                  <p className={`mt-0.5 truncate text-[12px] ${dark ? 'text-dim' : 'text-mute'}`}>
                    @{username} · {activeObj.label}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => !saving && onClose()}
                aria-label="Close"
                className={`grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full transition-colors ${
                  dark
                    ? 'text-dim hover:bg-white/[0.08] hover:text-paper'
                    : 'text-mute hover:bg-black/[0.05] hover:text-ink'
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Avatar Grid */}
            <div className="mt-5 grid grid-cols-4 gap-2.5">
              {TRADER_AVATARS.map((av) => {
                const isSelected = av.id === selected
                return (
                  <button
                    key={av.id}
                    type="button"
                    onClick={() => setSelected(av.id)}
                    className={`group relative flex cursor-pointer flex-col items-center rounded-2xl border p-2 transition-all duration-150 ${
                      isSelected
                        ? dark
                          ? 'border-signal/70 bg-signal/[0.08]'
                          : 'border-signal bg-signal/[0.09]'
                        : dark
                          ? 'border-white/[0.08] bg-white/[0.02] hover:border-white/[0.2] hover:bg-white/[0.05]'
                          : 'border-black/[0.07] bg-[#f7f8fa] hover:border-black/[0.2] hover:bg-white'
                    }`}
                  >
                    <div className="relative">
                      <TraderAvatar
                        avatarId={av.id}
                        className="h-13 w-13 rounded-xl ring-1 ring-inset ring-black/10 transition-transform duration-150 group-hover:scale-[1.04]"
                      />
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className={`absolute -right-0.5 -bottom-0.5 grid h-4.5 w-4.5 place-items-center rounded-full bg-signal text-[#0a0a0a] ring-2 ${
                            dark ? 'ring-[#10131a]' : 'ring-white'
                          }`}
                        >
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <span
                      className={`mt-1.5 w-full truncate text-center text-[10.5px] font-medium ${
                        isSelected
                          ? dark
                            ? 'text-paper'
                            : 'text-ink'
                          : dark
                            ? 'text-dim'
                            : 'text-mute'
                      }`}
                    >
                      {av.label}
                    </span>
                  </button>
                )
              })}
            </div>

            {error && (
              <div
                role="alert"
                className="mt-3 rounded-[10px] border border-down/20 bg-down/[0.06] px-3 py-2 text-[12px] font-medium text-down"
              >
                {error}
              </div>
            )}

            {/* Footer actions */}
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className={`h-9 cursor-pointer rounded-[10px] px-3.5 text-[13px] font-medium transition-colors disabled:opacity-50 ${
                  dark
                    ? 'text-dim hover:bg-white/[0.06] hover:text-paper'
                    : 'text-mute hover:bg-black/[0.04] hover:text-ink'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-signal px-4 text-[13px] font-semibold text-[#0a0a0a] transition-[filter] duration-150 hover:brightness-95 disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save avatar</span>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
