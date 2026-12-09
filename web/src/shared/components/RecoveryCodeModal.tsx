import React, { useEffect, useState } from 'react'
import { Check, Copy, KeyRound, Loader2, X } from 'lucide-react'

export function RecoveryCodeModal({
  open,
  username,
  dark = false,
  onRegenerate,
  onClose,
}: {
  open: boolean
  username: string
  dark?: boolean
  onRegenerate: () => Promise<string>
  onClose: () => void
}) {
  const [code, setCode] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setCode(null)
    setCopied(false)
    setError(null)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !generating) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, generating, onClose])

  const handleGenerate = async () => {
    if (generating) return
    setGenerating(true)
    setError(null)
    setCopied(false)
    try {
      const fresh = await onRegenerate()
      setCode(fresh)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate a recovery code.')
    } finally {
      setGenerating(false)
    }
  }

  const handleCopy = async () => {
    if (!code) return
    let ok = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code)
        ok = true
      }
    } catch {
      ok = false
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea')
        ta.value = code
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        ok = document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        ok = false
      }
    }
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  if (!open) return null

  return (
    <div
      onClick={() => !generating && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-snap relative w-full max-w-[316px] overflow-hidden rounded-[20px] border p-5 text-center shadow-[0_24px_64px_-20px_rgba(0,0,0,0.55)] ${
          dark
            ? 'border-white/[0.1] bg-[#10131a] text-paper'
            : 'border-black/[0.08] bg-white text-ink'
        }`}
      >
        <button
          type="button"
          onClick={() => !generating && onClose()}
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
          <span
            className={`grid h-10 w-10 place-items-center rounded-xl ${
              dark
                ? 'bg-white/[0.06] text-signal'
                : 'bg-[#f2f3f5] text-ink'
            }`}
          >
            <KeyRound className="h-4.5 w-4.5" />
          </span>
        </div>

        <h2
          id="recovery-modal-title"
          className="mt-3 text-[19px] leading-[1.15] font-bold tracking-[-0.02em]"
        >
          {code ? 'Save your code' : 'Recovery code'}
        </h2>

        <p className={`mx-auto mt-1.5 max-w-[240px] text-[12.5px] leading-[1.45] ${dark ? 'text-dim' : 'text-mute'}`}>
          {code
            ? 'Shown once. Keep it safe to reset your password.'
            : `Generate a new code for @${username}. Replaces your old one.`}
        </p>

        {code && (
          <div
            className={`mt-3.5 rounded-[12px] border p-2.5 text-left ${
              dark ? 'border-white/[0.1] bg-white/[0.03]' : 'border-black/[0.08] bg-[#f4f5f7]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[10.5px] font-medium ${dark ? 'text-dim' : 'text-mute'}`}>
                New code
              </span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-semibold transition-colors ${
                  dark
                    ? 'border-white/[0.12] bg-[#181d27] text-paper hover:border-white/25'
                    : 'border-black/[0.08] bg-white text-ink hover:border-black/25'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-[#0bb874]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <div
              className={`mt-2 select-all rounded-[8px] px-2.5 py-2 text-center font-mono text-[14px] font-semibold tracking-[0.08em] ${
                dark
                  ? 'bg-[#090b0f] text-paper ring-1 ring-white/[0.08]'
                  : 'bg-white text-ink ring-1 ring-black/[0.06]'
              }`}
            >
              {code}
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-2.5 rounded-[9px] border border-down/20 bg-down/[0.06] px-2.5 py-1.5 text-[11.5px] font-medium text-down"
          >
            {error}
          </div>
        )}

        <div className="mt-4 space-y-1.5">
          {code ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-[10px] bg-signal px-4 text-[13.5px] font-semibold text-[#0a0a0a] transition-[filter,transform] duration-150 hover:brightness-95 active:scale-[0.99]"
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerate()}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-signal px-4 text-[13.5px] font-semibold text-[#0a0a0a] transition-[filter,transform,opacity] duration-150 hover:brightness-95 active:scale-[0.99] disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Generating...</span>
                  </>
                ) : (
                  <span>Generate code</span>
                )}
              </button>
              <button
                type="button"
                disabled={generating}
                onClick={onClose}
                className={`inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-[10px] text-[13px] font-medium transition-colors duration-150 disabled:opacity-50 ${
                  dark
                    ? 'text-dim hover:bg-white/[0.06] hover:text-paper'
                    : 'text-mute hover:bg-black/[0.04] hover:text-ink'
                }`}
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
