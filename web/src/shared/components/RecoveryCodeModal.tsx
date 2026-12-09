import React, { useEffect, useState } from 'react'
import { Check, Copy, KeyRound, Loader2, RefreshCw, X } from 'lucide-react'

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
        className={`animate-modal-snap w-full max-w-[384px] overflow-hidden rounded-[22px] border p-5 shadow-[0_28px_72px_-20px_rgba(0,0,0,0.55)] ${
          dark
            ? 'border-white/[0.1] bg-[#10131a] text-paper'
            : 'border-black/[0.08] bg-white text-ink'
        }`}
      >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${
                    dark
                      ? 'border-white/[0.1] bg-white/[0.04] text-signal'
                      : 'border-black/[0.08] bg-[#f4f5f7] text-ink'
                  }`}
                >
                  <KeyRound className="h-4 w-4" />
                </span>
                <div>
                  <h2 id="recovery-modal-title" className="text-[15px] leading-tight font-semibold">
                    Recovery code
                  </h2>
                  <p className={`mt-0.5 text-[12px] ${dark ? 'text-dim' : 'text-mute'}`}>@{username}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => !generating && onClose()}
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

            <p className={`mt-4 text-[13px] leading-relaxed ${dark ? 'text-dim' : 'text-mute'}`}>
              {code
                ? 'Save this new code somewhere safe. It replaces any previous recovery code and will not be shown again.'
                : 'Recovery codes are hashed and only shown once. Generate a fresh code if you lost your previous one or created your account before recovery codes were added.'}
            </p>

            {code && (
              <div
                className={`mt-4 rounded-[14px] border p-3 ${
                  dark ? 'border-white/[0.1] bg-white/[0.03]' : 'border-black/[0.08] bg-[#f4f5f7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] font-medium ${dark ? 'text-dim' : 'text-mute'}`}>
                    New recovery code
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2.5 text-[11.5px] font-semibold transition-colors ${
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
                  className={`mt-2 select-all rounded-[9px] px-3 py-2.5 text-center font-mono text-[15px] font-semibold tracking-[0.08em] ${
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
                className="mt-3 rounded-[10px] border border-down/20 bg-down/[0.06] px-3 py-2 text-[12px] font-medium text-down"
              >
                {error}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={generating}
                onClick={onClose}
                className={`h-9 cursor-pointer rounded-[10px] px-3.5 text-[13px] font-medium transition-colors disabled:opacity-50 ${
                  dark
                    ? 'text-dim hover:bg-white/[0.06] hover:text-paper'
                    : 'text-mute hover:bg-black/[0.04] hover:text-ink'
                }`}
              >
                {code ? 'Done' : 'Cancel'}
              </button>
              {!code && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGenerate()}
                  className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-signal px-4 text-[13px] font-semibold text-[#0a0a0a] transition-[filter] duration-150 hover:brightness-95 disabled:opacity-60"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Generate code</span>
                    </>
                  )}
                </button>
              )}
            </div>
      </div>
    </div>
  )
}
