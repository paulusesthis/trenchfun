import React from 'react'

type Size = 'sm' | 'md' | 'lg'

type Props = {
  label?: string
  size?: Size
  className?: string
}

const SIZE_MAP: Record<Size, { mark: string; label: string }> = {
  sm: {
    mark: 'h-8 w-8',
    label: 'text-[11px]',
  },
  md: {
    mark: 'h-11 w-11',
    label: 'text-xs',
  },
  lg: {
    mark: 'h-14 w-14',
    label: 'text-xs',
  },
}

/** Renders the standalone geometric TF logo mark (full color or single RGB chroma tint). */
function GlitchMark({ size, tint }: { size: Size; tint?: string }) {
  const cfg = SIZE_MAP[size]
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${cfg.mark} shrink-0`} aria-hidden="true">
      <path d="M3.2 4.5H21.4L19.8 8.3H2.2L3.2 4.5Z" fill={tint ?? 'var(--color-ink)'} />
      <path d="M9.1 8.3H13.1L10.4 19.5H6.4L9.1 8.3Z" fill={tint ?? 'var(--color-ink)'} />
      <path d="M14.1 11.4H20.4L19.1 14.8H12.8L14.1 11.4Z" fill={tint ?? '#0ecb81'} />
    </svg>
  )
}

/**
 * VHS / CRT horizontal-tear + RGB chromatic-aberration glitch loader
 * applied strictly to the TrenchFun TF logo mark (for chart loading states).
 */
export function TrenchLoader({ label, size = 'md', className = '' }: Props) {
  const cfg = SIZE_MAP[size]

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex flex-col items-center justify-center select-none ${className}`}
    >
      <div className="relative inline-flex items-center justify-center px-2 py-1">
        {/* Invisible sizer keeps box stable during horizontal shear */}
        <div aria-hidden="true" className="invisible">
          <GlitchMark size={size} />
        </div>

        {/* Red / Crimson chromatic aberration channel */}
        <div
          aria-hidden="true"
          className="tf-chroma-red pointer-events-none absolute inset-0 flex items-center justify-center opacity-80 mix-blend-multiply"
        >
          <GlitchMark size={size} tint="#ff1e56" />
        </div>

        {/* Electric green chromatic aberration channel */}
        <div
          aria-hidden="true"
          className="tf-chroma-green pointer-events-none absolute inset-0 flex items-center justify-center opacity-85 mix-blend-multiply"
        >
          <GlitchMark size={size} tint="#00e676" />
        </div>

        {/* Primary TF logo physically sheared into 3 horizontal VHS slices */}
        <div className="tf-slice-top pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <GlitchMark size={size} />
        </div>
        <div
          aria-hidden="true"
          className="tf-slice-mid pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
        >
          <GlitchMark size={size} />
        </div>
        <div
          aria-hidden="true"
          className="tf-slice-bot pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
        >
          <GlitchMark size={size} />
        </div>

        {/* Crisp horizontal VHS static tear line across the split seam */}
        <div
          aria-hidden="true"
          className="tf-tear-line pointer-events-none absolute right-0 left-0 z-20 h-[2px] bg-gradient-to-r from-[#ff1e56]/80 via-[#00f59b] to-[#ff1e56]/70"
        />
      </div>

      {label && (
        <span className={`mt-2.5 font-mono tracking-tight text-mute ${cfg.label}`}>
          {label}
        </span>
      )}
    </div>
  )
}
