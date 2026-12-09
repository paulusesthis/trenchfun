import React, { useEffect } from 'react'
import { X } from 'lucide-react'

import { TraderAvatar } from '../data/avatars'

export function LogoutConfirmModal({
  open,
  username,
  avatarId,
  dark = false,
  onConfirm,
  onClose,
}: {
  open: boolean
  username: string
  avatarId: string
  dark?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-confirm-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-snap relative w-full max-w-[312px] overflow-hidden rounded-[20px] border p-5 text-center shadow-[0_24px_64px_-20px_rgba(0,0,0,0.55)] ${
          dark
            ? 'border-white/[0.1] bg-[#10131a] text-paper'
            : 'border-black/[0.08] bg-white text-ink'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className={`absolute top-3 right-3 grid h-7 w-7 cursor-pointer place-items-center rounded-full transition-colors ${
            dark
              ? 'text-dim hover:bg-white/[0.08] hover:text-paper'
              : 'text-mute hover:bg-black/[0.05] hover:text-ink'
          }`}
        >
          <X className="h-3.5 w-3.5" />
        </button>

        <div className="mt-0.5 flex justify-center">
          <TraderAvatar
            avatarId={avatarId}
            className={`h-10 w-10 rounded-xl ring-1 ring-inset ${
              dark ? 'ring-white/15' : 'ring-black/10'
            }`}
          />
        </div>

        <h2
          id="logout-confirm-title"
          className="mt-3 text-[19px] leading-[1.15] font-bold tracking-[-0.02em]"
        >
          Log out?
        </h2>

        <p className={`mx-auto mt-1.5 max-w-[235px] text-[12.5px] leading-[1.45] ${dark ? 'text-dim' : 'text-mute'}`}>
          Signed in as <span className={`font-medium ${dark ? 'text-paper' : 'text-ink'}`}>@{username}</span>. Your trades stay saved.
        </p>

        <div className="mt-4 space-y-1.5">
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-[10px] bg-down px-4 text-[13.5px] font-semibold text-white transition-[filter,transform] duration-150 hover:brightness-95 active:scale-[0.99]"
          >
            Log out
          </button>

          <button
            type="button"
            onClick={onClose}
            className={`inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-[10px] text-[13px] font-medium transition-colors duration-150 ${
              dark
                ? 'text-dim hover:bg-white/[0.06] hover:text-paper'
                : 'text-mute hover:bg-black/[0.04] hover:text-ink'
            }`}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
