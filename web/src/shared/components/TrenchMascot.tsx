import React, { useId } from 'react'

export type MascotVariant = 'coach' | 'quant' | 'degen' | 'whale'

const LABELS: Record<MascotVariant, string> = {
  coach: 'Pip, AI Trade Coach',
  quant: 'The Quant',
  degen: 'The Momentum Degen',
  whale: 'The Whale Shadower',
}

/**
 * Original TrenchSim signature mascot family ("Trench Pilots"):
 * Sleek ceramic/obsidian tactical helmet bust with a curved dark-glass visor
 * and glowing expressive LED eyes, distinctly TrenchSim across all 4 variants.
 */
export function TrenchMascot({
  variant,
  className = 'h-9 w-9',
}: {
  variant: MascotVariant
  className?: string
}) {
  const uid = useId().replace(/:/g, '')
  const bgId = `tp-bg-${variant}-${uid}`
  const shellId = `tp-shell-${variant}-${uid}`
  const visorId = `tp-visor-${variant}-${uid}`
  const cfg = CONFIG[variant]

  return (
    <svg
      viewBox="0 0 120 120"
      className={`shrink-0 overflow-hidden rounded-xl ring-1 ring-inset ring-black/10 ${className}`}
      role="img"
      aria-label={LABELS[variant]}
    >
      <defs>
        <linearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={cfg.bgTop} />
          <stop offset="100%" stopColor={cfg.bgBottom} />
        </linearGradient>
        <linearGradient id={shellId} x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor={cfg.shellTop} />
          <stop offset="100%" stopColor={cfg.shellBottom} />
        </linearGradient>
        <linearGradient id={visorId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#1b2024" />
          <stop offset="100%" stopColor="#070809" />
        </linearGradient>
      </defs>

      {/* Signature Tile Backdrop */}
      <rect width="120" height="120" fill={`url(#${bgId})`} />

      {/* Subtle geometric backdrop aura */}
      <circle cx="60" cy="64" r="44" fill="#ffffff" opacity={variant === 'quant' ? 0.05 : 0.22} />

      {/* Trench collar / shoulders */}
      <path
        d="M22 120 C24 98, 40 90, 60 90 C80 90, 96 98, 98 120 Z"
        fill={cfg.collar}
        stroke="#0a0b0c"
        strokeWidth="2.4"
      />
      {/* Subtle center trench-coat seam & accent badge */}
      <path d="M52 92 L60 104 L68 92" fill="none" stroke={cfg.accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      {/* Top helmet crest / specialty silhouette (unique per variant) */}
      {variant === 'coach' && (
        /* Sleek tactical comms arch + central signal crest */
        <g>
          <path d="M24 56 C24 22, 96 22, 96 56" fill="none" stroke="#0a0b0c" strokeWidth="6" strokeLinecap="round" />
          <rect x="52" y="19" width="16" height="8" rx="4" fill="#14f195" stroke="#0a0b0c" strokeWidth="2.2" />
        </g>
      )}

      {variant === 'quant' && (
        /* Twin precision telemetry fins */
        <g>
          <rect x="44" y="17" width="8" height="16" rx="3" fill="#14f195" stroke="#0a0b0c" strokeWidth="2.2" />
          <rect x="68" y="17" width="8" height="16" rx="3" fill="#ffffff" stroke="#0a0b0c" strokeWidth="2.2" />
        </g>
      )}

      {variant === 'degen' && (
        /* Angled turbo/lightning bolt ears */
        <g>
          <path d="M32 42 L20 20 L38 30 Z" fill="#14f195" stroke="#0a0b0c" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M88 42 L100 20 L82 30 Z" fill="#ff5a5f" stroke="#0a0b0c" strokeWidth="2.4" strokeLinejoin="round" />
        </g>
      )}

      {variant === 'whale' && (
        /* Sleek hydro-sonar periscope fin on crown */
        <g>
          <path
            d="M52 30 C52 16, 68 14, 74 22 C67 23, 66 27, 66 31 Z"
            fill="#0284c7"
            stroke="#0a0b0c"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <circle cx="60" cy="22" r="2.6" fill="#e0f2fe" />
        </g>
      )}

      {/* Side helmet ear-pods */}
      <rect x="19" y="50" width="11" height="22" rx="5" fill="#0a0b0c" stroke={cfg.accent} strokeWidth="1.8" />
      <rect x="90" y="50" width="11" height="22" rx="5" fill="#0a0b0c" stroke={cfg.accent} strokeWidth="1.8" />

      {/* Main Tactical Helmet Shell (rounded trapezoid/pod silhouette) */}
      <path
        d="M32 34 C32 28, 44 25, 60 25 C76 25, 88 28, 88 34 L93 66 C94 82, 81 94, 60 94 C39 94, 26 82, 27 66 Z"
        fill={`url(#${shellId})`}
        stroke="#0a0b0c"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />

      {/* Crisp helmet crown highlight */}
      <path
        d="M42 32 Q60 28 78 32"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        opacity={variant === 'degen' ? 0.25 : 0.75}
      />

      {/* Curved Dark Glass Visor Screen */}
      <rect
        x="33"
        y="43"
        width="54"
        height="34"
        rx="14"
        fill={`url(#${visorId})`}
        stroke="#0a0b0c"
        strokeWidth="2.2"
      />

      {/* Diagonal glass reflection inside visor */}
      <path
        d="M40 46 L48 46 L41 62 L36 62 Z"
        fill="#ffffff"
        opacity="0.11"
      />

      {/* Glowing Expressive LED Face Inside Visor */}
      {variant === 'coach' && (
        <g>
          {/* Warm friendly glowing arched mentor eyes + mic */}
          <path d="M44 61 Q49 53 54 61" fill="none" stroke="#14f195" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M66 61 Q71 53 76 61" fill="none" stroke="#14f195" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M55 68 Q60 72 65 68" fill="none" stroke="#14f195" strokeWidth="2.4" strokeLinecap="round" opacity="0.9" />
          {/* Mentor boom mic */}
          <path d="M93 68 C90 80, 79 84, 71 84" fill="none" stroke="#0a0b0c" strokeWidth="3" strokeLinecap="round" />
          <circle cx="70" cy="84" r="3" fill="#14f195" stroke="#0a0b0c" strokeWidth="1.5" />
        </g>
      )}

      {variant === 'quant' && (
        <g>
          {/* Sharp glowing candlestick-bar analytical eyes + HUD scanline */}
          <line x1="37" y1="60" x2="83" y2="60" stroke="#14f195" strokeWidth="1" opacity="0.22" />
          <rect x="44" y="52" width="6.5" height="16" rx="3" fill="#14f195" />
          <rect x="53" y="56" width="3.5" height="8" rx="1.75" fill="#14f195" opacity="0.5" />
          <rect x="69.5" y="52" width="6.5" height="16" rx="3" fill="#14f195" />
          <rect x="63.5" y="56" width="3.5" height="8" rx="1.75" fill="#14f195" opacity="0.5" />
        </g>
      )}

      {variant === 'degen' && (
        <g>
          {/* Electric hyped chevron/spark eyes + cheeky digital grin */}
          <path d="M43 54 L52 59 L43 64" fill="none" stroke="#14f195" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M77 54 L68 59 L77 64" fill="none" stroke="#14f195" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M52 69 L56 67 L60 70 L64 67 L68 69" fill="none" stroke="#ffd047" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {variant === 'whale' && (
        <g>
          {/* Cool half-lidded deep-aqua sonar eyes + subtle smirk */}
          <rect x="42" y="56" width="13" height="6" rx="3" fill="#38bdf8" />
          <rect x="65" y="56" width="13" height="6" rx="3" fill="#38bdf8" />
          <circle cx="51" cy="59" r="1.6" fill="#e0f2fe" />
          <circle cx="74" cy="59" r="1.6" fill="#e0f2fe" />
          <path d="M54 69 Q61 72 67 67" fill="none" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {/* Subtle chin vent detail on helmet */}
      <line x1="54" y1="84.5" x2="66" y2="84.5" stroke="#0a0b0c" strokeWidth="2.2" strokeLinecap="round" opacity="0.35" />
    </svg>
  )
}

const CONFIG: Record<
  MascotVariant,
  {
    bgTop: string
    bgBottom: string
    shellTop: string
    shellBottom: string
    collar: string
    accent: string
  }
> = {
  coach: {
    bgTop: '#24f59f',
    bgBottom: '#0dd07c',
    shellTop: '#ffffff',
    shellBottom: '#e5e9ec',
    collar: '#121416',
    accent: '#14f195',
  },
  quant: {
    bgTop: '#161a1d',
    bgBottom: '#090b0c',
    shellTop: '#f8fafc',
    shellBottom: '#dce3e8',
    collar: '#20262b',
    accent: '#14f195',
  },
  degen: {
    bgTop: '#ffd86b',
    bgBottom: '#ff9f43',
    shellTop: '#25292e',
    shellBottom: '#0c0e10',
    collar: '#15181b',
    accent: '#14f195',
  },
  whale: {
    bgTop: '#c4ecff',
    bgBottom: '#7dd3fc',
    shellTop: '#ffffff',
    shellBottom: '#dff0f8',
    collar: '#0c2738',
    accent: '#38bdf8',
  },
}
