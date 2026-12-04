import React from 'react'

/** The small outlined section label from the reference: a hairline pill. */
export function Pill({ children, tone = 'light' }: { children: React.ReactNode; tone?: 'light' | 'dark' | 'terminal' }) {
  const cls =
    tone === 'dark'
      ? 'border-ink/30 text-ink'
      : tone === 'terminal'
        ? 'border-rule text-dim'
        : 'border-line text-mute'
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${cls}`}>
      {children}
    </span>
  )
}
