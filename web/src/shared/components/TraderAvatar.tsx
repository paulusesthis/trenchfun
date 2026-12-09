import React, { useId } from 'react'

export type TraderAvatarId =
  | 'pilot-jade'
  | 'pilot-sniper'
  | 'pilot-cyber'
  | 'pilot-gold'
  | 'pilot-phantom'
  | 'pilot-crimson'
  | 'pilot-astro'
  | 'pilot-acid'
  | 'pilot-rose'
  | 'pilot-frost'
  | 'pilot-ronin'
  | 'pilot-nova'

export type TraderAvatarItem = {
  id: TraderAvatarId
  label: string
}

export const TRADER_AVATARS: TraderAvatarItem[] = [
  { id: 'pilot-jade', label: 'Jade' },
  { id: 'pilot-sniper', label: 'Sniper' },
  { id: 'pilot-cyber', label: 'Cyber' },
  { id: 'pilot-gold', label: 'Alpha' },
  { id: 'pilot-phantom', label: 'Phantom' },
  { id: 'pilot-crimson', label: 'Rogue' },
  { id: 'pilot-astro', label: 'Orbital' },
  { id: 'pilot-acid', label: 'Volt' },
  { id: 'pilot-rose', label: 'Sakura' },
  { id: 'pilot-frost', label: 'Frost' },
  { id: 'pilot-ronin', label: 'Ronin' },
  { id: 'pilot-nova', label: 'Nova' },
]

export const DEFAULT_AVATAR_ID: TraderAvatarId = 'pilot-jade'

const VALID_IDS = new Set<string>(TRADER_AVATARS.map((a) => a.id))

export function resolveTraderAvatarId(raw?: string | null): TraderAvatarId {
  if (raw && VALID_IDS.has(raw)) return raw as TraderAvatarId
  return DEFAULT_AVATAR_ID
}

export function getTraderAvatar(avatarId?: string | null): TraderAvatarItem {
  const id = resolveTraderAvatarId(avatarId)
  return TRADER_AVATARS.find((a) => a.id === id) ?? TRADER_AVATARS[0]
}

type PilotConfig = {
  bgTop: string
  bgBottom: string
  shellTop: string
  shellBottom: string
  collar: string
  accent: string
  auraOpacity: number
  crownHighlightOpacity: number
}

const PILOT_CONFIG: Record<TraderAvatarId, PilotConfig> = {
  'pilot-jade': {
    bgTop: '#a7f3d0',
    bgBottom: '#059669',
    shellTop: '#1f2924',
    shellBottom: '#0c120f',
    collar: '#0a120e',
    accent: '#34d399',
    auraOpacity: 0.24,
    crownHighlightOpacity: 0.26,
  },
  'pilot-sniper': {
    bgTop: '#0f2e24',
    bgBottom: '#071712',
    shellTop: '#2d363a',
    shellBottom: '#13181a',
    collar: '#0b1012',
    accent: '#14f195',
    auraOpacity: 0.08,
    crownHighlightOpacity: 0.25,
  },
  'pilot-cyber': {
    bgTop: '#a78bfa',
    bgBottom: '#6d28d9',
    shellTop: '#ffffff',
    shellBottom: '#ede9fe',
    collar: '#1e1038',
    accent: '#38f8e2',
    auraOpacity: 0.2,
    crownHighlightOpacity: 0.75,
  },
  'pilot-gold': {
    bgTop: '#fde68a',
    bgBottom: '#f59e0b',
    shellTop: '#1f2328',
    shellBottom: '#0a0c0e',
    collar: '#14171a',
    accent: '#ffd047',
    auraOpacity: 0.24,
    crownHighlightOpacity: 0.28,
  },
  'pilot-phantom': {
    bgTop: '#e0e7ff',
    bgBottom: '#a5b4fc',
    shellTop: '#27272f',
    shellBottom: '#101016',
    collar: '#181822',
    accent: '#c084fc',
    auraOpacity: 0.24,
    crownHighlightOpacity: 0.28,
  },
  'pilot-crimson': {
    bgTop: '#ff7b82',
    bgBottom: '#e11d48',
    shellTop: '#212529',
    shellBottom: '#0c0e10',
    collar: '#180c10',
    accent: '#ff6b78',
    auraOpacity: 0.18,
    crownHighlightOpacity: 0.25,
  },
  'pilot-astro': {
    bgTop: '#1e293b',
    bgBottom: '#090d16',
    shellTop: '#f1f5f9',
    shellBottom: '#cbd5e1',
    collar: '#0f172a',
    accent: '#38bdf8',
    auraOpacity: 0.08,
    crownHighlightOpacity: 0.8,
  },
  'pilot-acid': {
    bgTop: '#bef264',
    bgBottom: '#65a30d',
    shellTop: '#262b26',
    shellBottom: '#0f120f',
    collar: '#141914',
    accent: '#d9f99d',
    auraOpacity: 0.22,
    crownHighlightOpacity: 0.25,
  },
  'pilot-rose': {
    bgTop: '#fecdd3',
    bgBottom: '#fb7185',
    shellTop: '#fffaf8',
    shellBottom: '#ffe4e6',
    collar: '#29151b',
    accent: '#fb7185',
    auraOpacity: 0.25,
    crownHighlightOpacity: 0.8,
  },
  'pilot-frost': {
    bgTop: '#99f6e4',
    bgBottom: '#0d9488',
    shellTop: '#f0fdfa',
    shellBottom: '#ccfbf1',
    collar: '#112c2a',
    accent: '#5eead4',
    auraOpacity: 0.24,
    crownHighlightOpacity: 0.82,
  },
  'pilot-ronin': {
    bgTop: '#fdba74',
    bgBottom: '#c2410c',
    shellTop: '#2c2523',
    shellBottom: '#14100f',
    collar: '#1c1411',
    accent: '#fbbf24',
    auraOpacity: 0.22,
    crownHighlightOpacity: 0.26,
  },
  'pilot-nova': {
    bgTop: '#4c1d68',
    bgBottom: '#140821',
    shellTop: '#faf5ff',
    shellBottom: '#e9d5ff',
    collar: '#1e0b2e',
    accent: '#f0abfc',
    auraOpacity: 0.12,
    crownHighlightOpacity: 0.78,
  },
}

/**
 * Crisp vector Trench Pilot user avatar (12 unique designs, completely separate
 * from Pip and the 3 AI Trading Agents).
 */
export function TraderAvatar({
  avatarId,
  className = 'h-8 w-8 rounded-full',
}: {
  avatarId?: string | null
  className?: string
}) {
  const id = resolveTraderAvatarId(avatarId)
  const item = getTraderAvatar(id)
  const cfg = PILOT_CONFIG[id]
  const uid = useId().replace(/:/g, '')
  const bgId = `ta-bg-${id}-${uid}`
  const shellId = `ta-sh-${id}-${uid}`
  const visorId = `ta-vs-${id}-${uid}`

  return (
    <svg
      viewBox="0 0 120 120"
      className={`shrink-0 overflow-hidden ${className}`}
      role="img"
      aria-label={`${item.label} avatar`}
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
          <stop offset="0%" stopColor="#1c2126" />
          <stop offset="100%" stopColor="#070809" />
        </linearGradient>
      </defs>

      {/* Gradient backdrop */}
      <rect width="120" height="120" fill={`url(#${bgId})`} />
      <circle cx="60" cy="64" r="44" fill="#ffffff" opacity={cfg.auraOpacity} />

      {/* Shoulders / tactical collar */}
      <path
        d="M22 120 C24 98, 40 90, 60 90 C80 90, 96 98, 98 120 Z"
        fill={cfg.collar}
        stroke="#0a0b0c"
        strokeWidth="2.4"
      />
      <path
        d="M52 92 L60 104 L68 92"
        fill="none"
        stroke={cfg.accent}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Unique helmet crest / silhouette per user pilot */}
      {id === 'pilot-jade' && (
        <g>
          {/* Twin inward-angled V-radar blades */}
          <path d="M36 30 L48 15 L54 27 Z" fill="#34d399" stroke="#0a0b0c" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M84 30 L72 15 L66 27 Z" fill="#34d399" stroke="#0a0b0c" strokeWidth="2.2" strokeLinejoin="round" />
        </g>
      )}

      {id === 'pilot-sniper' && (
        <g>
          {/* Tactical rangefinder pod mounted on left crown */}
          <rect x="33" y="16" width="18" height="14" rx="4" fill="#182022" stroke="#0a0b0c" strokeWidth="2.2" />
          <circle cx="42" cy="23" r="4.2" fill="#14f195" stroke="#0a0b0c" strokeWidth="1.6" />
          <line x1="78" y1="28" x2="84" y2="14" stroke="#0a0b0c" strokeWidth="3" strokeLinecap="round" />
          <circle cx="84" cy="14" r="2.6" fill="#14f195" stroke="#0a0b0c" strokeWidth="1.4" />
        </g>
      )}

      {id === 'pilot-cyber' && (
        <g>
          {/* Sleek cyber-cat audio ears */}
          <path d="M30 40 L26 16 L46 28 Z" fill="#ffffff" stroke="#0a0b0c" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M32 34 L30 22 L40 28 Z" fill="#38f8e2" />
          <path d="M90 40 L94 16 L74 28 Z" fill="#ffffff" stroke="#0a0b0c" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M88 34 L90 22 L80 28 Z" fill="#f472b6" />
        </g>
      )}

      {id === 'pilot-gold' && (
        <g>
          {/* 3-point geometric gold crown */}
          <path
            d="M40 31 L43 16 L53 23 L60 13 L67 23 L77 16 L80 31 Z"
            fill="#ffd047"
            stroke="#0a0b0c"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <circle cx="60" cy="24" r="2.2" fill="#0a0b0c" />
        </g>
      )}

      {id === 'pilot-phantom' && (
        <g>
          {/* Swept-back phantom twin wings */}
          <path d="M32 38 L16 26 L26 20 L42 29 Z" fill="#c084fc" stroke="#0a0b0c" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M88 38 L104 26 L94 20 L78 29 Z" fill="#c084fc" stroke="#0a0b0c" strokeWidth="2.2" strokeLinejoin="round" />
        </g>
      )}

      {id === 'pilot-crimson' && (
        <g>
          {/* Sharp forward-angled central fin */}
          <path
            d="M54 29 L58 13 L68 17 L66 29 Z"
            fill="#ff5a5f"
            stroke="#0a0b0c"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
        </g>
      )}

      {id === 'pilot-astro' && (
        <g>
          {/* Orbital beacon ring & spire */}
          <line x1="60" y1="26" x2="60" y2="14" stroke="#0a0b0c" strokeWidth="3" strokeLinecap="round" />
          <circle cx="60" cy="14" r="3.5" fill="#38bdf8" stroke="#0a0b0c" strokeWidth="1.8" />
          <ellipse cx="60" cy="21" rx="14" ry="3.6" fill="none" stroke="#38bdf8" strokeWidth="2" />
        </g>
      )}

      {id === 'pilot-acid' && (
        <g>
          {/* Twin volt antennae */}
          <path d="M44 29 L38 16 L46 18 L42 11" fill="none" stroke="#0a0b0c" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M76 29 L82 16 L74 18 L78 11" fill="none" stroke="#0a0b0c" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="42" cy="11" r="2.6" fill="#d9f99d" stroke="#0a0b0c" strokeWidth="1.4" />
          <circle cx="78" cy="11" r="2.6" fill="#d9f99d" stroke="#0a0b0c" strokeWidth="1.4" />
        </g>
      )}

      {id === 'pilot-rose' && (
        <g>
          {/* Rounded twin pilot pods */}
          <rect x="34" y="14" width="12" height="19" rx="6" fill="#fffaf8" stroke="#0a0b0c" strokeWidth="2.3" />
          <rect x="37" y="18" width="6" height="10" rx="3" fill="#fda4af" />
          <rect x="74" y="14" width="12" height="19" rx="6" fill="#fffaf8" stroke="#0a0b0c" strokeWidth="2.3" />
          <rect x="77" y="18" width="6" height="10" rx="3" fill="#fda4af" />
        </g>
      )}

      {id === 'pilot-frost' && (
        <g>
          {/* Crystalline faceted ice crest */}
          <polygon points="60,11 69,24 60,30 51,24" fill="#5eead4" stroke="#0a0b0c" strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="41,28 45,18 51,27" fill="#ccfbf1" stroke="#0a0b0c" strokeWidth="2" strokeLinejoin="round" />
          <polygon points="79,28 75,18 69,27" fill="#ccfbf1" stroke="#0a0b0c" strokeWidth="2" strokeLinejoin="round" />
        </g>
      )}

      {id === 'pilot-ronin' && (
        <g>
          {/* Golden crescent kabuto brow crest */}
          <path
            d="M34 22 C44 33, 76 33, 86 22 C76 26, 67 27, 60 27 C53 27, 44 26, 34 22 Z"
            fill="#fbbf24"
            stroke="#0a0b0c"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="60" cy="24" r="3.4" fill="#fbbf24" stroke="#0a0b0c" strokeWidth="1.8" />
        </g>
      )}

      {id === 'pilot-nova' && (
        <g>
          {/* Floating cosmic star halo above crown */}
          <path
            d="M60 11 L62 17 L68 19 L62 21 L60 27 L58 21 L52 19 L58 17 Z"
            fill="#f0abfc"
            stroke="#0a0b0c"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="42" cy="22" r="2.6" fill="#e879f9" stroke="#0a0b0c" strokeWidth="1.5" />
          <circle cx="78" cy="22" r="2.6" fill="#e879f9" stroke="#0a0b0c" strokeWidth="1.5" />
        </g>
      )}

      {/* Side ear-pods */}
      <rect x="19" y="50" width="11" height="22" rx="5" fill="#0a0b0c" stroke={cfg.accent} strokeWidth="1.8" />
      <rect x="90" y="50" width="11" height="22" rx="5" fill="#0a0b0c" stroke={cfg.accent} strokeWidth="1.8" />

      {/* Main Tactical Helmet Shell */}
      <path
        d="M32 34 C32 28, 44 25, 60 25 C76 25, 88 28, 88 34 L93 66 C94 82, 81 94, 60 94 C39 94, 26 82, 27 66 Z"
        fill={`url(#${shellId})`}
        stroke="#0a0b0c"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />

      {/* Crown highlight */}
      <path
        d="M42 32 Q60 28 78 32"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        opacity={cfg.crownHighlightOpacity}
      />

      {/* Curved Dark Glass Visor */}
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
      <path d="M40 46 L48 46 L41 62 L36 62 Z" fill="#ffffff" opacity="0.11" />

      {/* Unique Expressive LED Visor Face */}
      {id === 'pilot-jade' && (
        <g>
          {/* Crisp minimal pill eyes + calm flat tech bar */}
          <rect x="44" y="53" width="7" height="11" rx="3.5" fill="#34d399" />
          <rect x="69" y="53" width="7" height="11" rx="3.5" fill="#34d399" />
          <circle cx="47.5" cy="56" r="1.4" fill="#ecfdf5" />
          <circle cx="72.5" cy="56" r="1.4" fill="#ecfdf5" />
          <line x1="55" y1="69" x2="65" y2="69" stroke="#34d399" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {id === 'pilot-sniper' && (
        <g>
          {/* Left crosshair reticle eye, right locked bar */}
          <circle cx="48" cy="59" r="6.5" fill="none" stroke="#14f195" strokeWidth="2.2" />
          <line x1="48" y1="50" x2="48" y2="68" stroke="#14f195" strokeWidth="1.6" />
          <line x1="39" y1="59" x2="57" y2="59" stroke="#14f195" strokeWidth="1.6" />
          <circle cx="48" cy="59" r="2" fill="#14f195" />
          <rect x="65" y="56.5" width="13" height="5" rx="2.5" fill="#14f195" />
        </g>
      )}

      {id === 'pilot-cyber' && (
        <g>
          {/* Bright rounded cyan/pink cyber eyes + tiny cat mouth */}
          <ellipse cx="48" cy="58" rx="5.5" ry="6.5" fill="#38f8e2" />
          <ellipse cx="72" cy="58" rx="5.5" ry="6.5" fill="#38f8e2" />
          <circle cx="46.5" cy="55.5" r="2" fill="#ffffff" />
          <circle cx="70.5" cy="55.5" r="2" fill="#ffffff" />
          <path d="M55 68 Q57.5 71 60 68 Q62.5 71 65 68" fill="none" stroke="#f472b6" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {id === 'pilot-gold' && (
        <g>
          {/* Cool golden sunglasses-style sleek bar eyes + confident smirk */}
          <path d="M41 56 L55 58 L54 63 L42 62 Z" fill="#ffd047" />
          <path d="M79 56 L65 58 L66 63 L78 62 Z" fill="#ffd047" />
          <path d="M54 69 Q62 72 68 66" fill="none" stroke="#ffd047" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {id === 'pilot-phantom' && (
        <g>
          {/* Glowing diamond eyes */}
          <polygon points="48,51 54,59 48,67 42,59" fill="#c084fc" />
          <polygon points="72,51 78,59 72,67 66,59" fill="#c084fc" />
          <circle cx="48" cy="59" r="1.8" fill="#ffffff" />
          <circle cx="72" cy="59" r="1.8" fill="#ffffff" />
        </g>
      )}

      {id === 'pilot-crimson' && (
        <g>
          {/* Fierce angled red-neon visor eyes */}
          <path d="M41 54 L55 59 L43 63 Z" fill="#ff5a5f" />
          <path d="M79 54 L65 59 L77 63 Z" fill="#ff5a5f" />
          <line x1="53" y1="69" x2="67" y2="69" stroke="#ff5a5f" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}

      {id === 'pilot-astro' && (
        <g>
          {/* Calm orbital dot eyes + subtle smile */}
          <circle cx="48" cy="58" r="4.8" fill="#38bdf8" />
          <circle cx="72" cy="58" r="4.8" fill="#38bdf8" />
          <circle cx="46.5" cy="56.5" r="1.6" fill="#ffffff" />
          <circle cx="70.5" cy="56.5" r="1.6" fill="#ffffff" />
          <path d="M55 68 Q60 72 65 68" fill="none" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {id === 'pilot-acid' && (
        <g>
          {/* High-voltage electric eyes */}
          <path d="M51 52 L44 59 H50 L46 66" fill="none" stroke="#d9f99d" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M75 52 L68 59 H74 L70 66" fill="none" stroke="#d9f99d" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="56" y1="69" x2="64" y2="69" stroke="#d9f99d" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {id === 'pilot-rose' && (
        <g>
          {/* Warm happy curved eyes + soft blush dots */}
          <path d="M43 60 Q48 53 53 60" fill="none" stroke="#fb7185" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M67 60 Q72 53 77 60" fill="none" stroke="#fb7185" strokeWidth="3.4" strokeLinecap="round" />
          <circle cx="41" cy="65" r="2.2" fill="#fda4af" opacity="0.65" />
          <circle cx="79" cy="65" r="2.2" fill="#fda4af" opacity="0.65" />
          <path d="M56 67 Q60 71 64 67" fill="none" stroke="#fb7185" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {id === 'pilot-frost' && (
        <g>
          {/* Crisp geometric hexagonal frost eyes */}
          <polygon points="48,52 54,55.5 54,62.5 48,66 42,62.5 42,55.5" fill="none" stroke="#5eead4" strokeWidth="2.6" />
          <polygon points="72,52 78,55.5 78,62.5 72,66 66,62.5 66,55.5" fill="none" stroke="#5eead4" strokeWidth="2.6" />
          <circle cx="48" cy="59" r="2.2" fill="#ccfbf1" />
          <circle cx="72" cy="59" r="2.2" fill="#ccfbf1" />
        </g>
      )}

      {id === 'pilot-ronin' && (
        <g>
          {/* Sharp focused samurai slit eyes */}
          <path d="M40 57 L55 60 L41 62 Z" fill="#fbbf24" />
          <path d="M80 57 L65 60 L79 62 Z" fill="#fbbf24" />
          <path d="M54 69 H66" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {id === 'pilot-nova' && (
        <g>
          {/* Glowing 4-point star eyes */}
          <path d="M48 51 L50 57 L56 59 L50 61 L48 67 L46 61 L40 59 L46 57 Z" fill="#f0abfc" />
          <path d="M72 51 L74 57 L80 59 L74 61 L72 67 L70 61 L64 59 L70 57 Z" fill="#f0abfc" />
          <path d="M56 69 Q60 72 64 69" fill="none" stroke="#f0abfc" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}

      {/* Chin vent detail */}
      <line x1="54" y1="84.5" x2="66" y2="84.5" stroke="#0a0b0c" strokeWidth="2.2" strokeLinecap="round" opacity="0.35" />
    </svg>
  )
}
