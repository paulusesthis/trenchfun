import React from 'react'

export type DegenArtItem = {
  id: string
  label: string
  kind: 'svg' | 'image'
  mood: 'win' | 'loss'
  src?: string
}

export const WIN_ARTS: DegenArtItem[] = [
  { id: 'pepe-01', label: 'Champagne Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-01.jpg' },
  { id: 'pepe-02', label: 'Shades Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-02.jpg' },
  { id: 'pepe-03', label: 'Crown Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-03.jpg' },
  { id: 'pepe-04', label: 'Chef Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-04.jpg' },
  { id: 'pepe-05', label: 'Laser Eyes Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-05.jpg' },
  { id: 'pepe-06', label: 'Diamond Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-06.jpg' },
  { id: 'pepe-07', label: 'Big Brain Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-07.jpg' },
  { id: 'pepe-08', label: 'Supercar Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-08.jpg' },
  { id: 'pepe-09', label: 'Sniper Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-09.jpg' },
  { id: 'pepe-11', label: 'Money Guns Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-11.jpg' },
]

export const LOSS_ARTS: DegenArtItem[] = [
  { id: 'pepe-10', label: 'Sweat Cope Pepe', kind: 'image', mood: 'loss', src: '/pnl-pepe/pepe-10.jpg' },
  { id: 'sad-rain', label: 'Rain Cloud Pepe', kind: 'svg', mood: 'loss' },
  { id: 'sad-burger', label: 'Burger Shift Pepe', kind: 'svg', mood: 'loss' },
  { id: 'sad-wallet', label: 'Empty Wallet Pepe', kind: 'svg', mood: 'loss' },
  { id: 'sad-candle', label: 'Red Candle Pepe', kind: 'svg', mood: 'loss' },
  { id: 'sad-clown', label: 'Clown Wig Pepe', kind: 'svg', mood: 'loss' },
  { id: 'sad-tears', label: 'Waterfalls Pepe', kind: 'svg', mood: 'loss' },
  { id: 'sad-rug', label: 'Rugged Pepe', kind: 'svg', mood: 'loss' },
  { id: 'sad-ramen', label: 'Instant Ramen Pepe', kind: 'svg', mood: 'loss' },
  { id: 'sad-blanket', label: 'Blanket Cope Pepe', kind: 'svg', mood: 'loss' },
  { id: 'sad-rip', label: 'RIP Bag Pepe', kind: 'svg', mood: 'loss' },
]

export const DEGEN_ARTS: DegenArtItem[] = [...WIN_ARTS, ...LOSS_ARTS]

const imageCache = new Map<string, HTMLImageElement>()
const decodedUrls = new Set<string>()
const inflightLoads = new Map<string, Promise<HTMLImageElement | null>>()
let warmStarted = false

/** Returns true when the raster Pepe image is already loaded and decoded in memory. */
export function isPnlArtReady(src?: string): boolean {
  if (!src) return true
  if (decodedUrls.has(src)) return true
  const cached = imageCache.get(src)
  return Boolean(cached && cached.complete && cached.naturalWidth > 0)
}

/** Returns the cached HTMLImageElement if already loaded so canvas exports avoid re-fetching. */
export function getCachedPnlArtImage(src: string): HTMLImageElement | null {
  const cached = imageCache.get(src)
  if (cached && cached.complete && cached.naturalWidth > 0) return cached
  return null
}

/** Downloads and decodes a single Pepe raster image into memory so it paints on frame 1. */
export function preloadPnlArt(src: string): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined') return Promise.resolve(null)
  const existing = getCachedPnlArtImage(src)
  if (existing && decodedUrls.has(src)) return Promise.resolve(existing)

  const pending = inflightLoads.get(src)
  if (pending) return pending

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = imageCache.get(src) ?? new Image()
    img.decoding = 'async'
    const finish = (ok: boolean) => {
      inflightLoads.delete(src)
      if (!ok) {
        resolve(null)
        return
      }
      imageCache.set(src, img)
      if (typeof img.decode === 'function') {
        img
          .decode()
          .catch(() => {})
          .finally(() => {
            decodedUrls.add(src)
            resolve(img)
          })
      } else {
        decodedUrls.add(src)
        resolve(img)
      }
    }
    img.onload = () => finish(true)
    img.onerror = () => finish(false)
    if (!img.src) img.src = src
    if (img.complete && img.naturalWidth > 0) {
      finish(true)
    }
  })

  inflightLoads.set(src, promise)
  return promise
}

/** Preloads and decodes all raster Pepe assets during browser idle time so PnL cards paint instantaneously. */
export function warmPnlPepeCache(): void {
  if (warmStarted || typeof window === 'undefined') return
  warmStarted = true

  const srcs = DEGEN_ARTS.filter((a): a is DegenArtItem & { src: string } => a.kind === 'image' && Boolean(a.src)).map(
    (a) => a.src,
  )
  const run = () => {
    srcs.forEach((src) => {
      void preloadPnlArt(src)
    })
  }

  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
  }
  if (typeof w.requestIdleCallback === 'function') {
    w.requestIdleCallback(run, { timeout: 1500 })
  } else {
    window.setTimeout(run, 400)
  }
}

/**
 * Returns a standalone 240x240 SVG string for each of the 10 TrenchFun degen graphics,
 * styled in sleek dark-obsidian / cream / neon-emerald (#14f195) 3D-shaded vector craft
 * so both the live preview card and the 1200x960 PNG canvas exporter render identically.
 */
export function getDegenArtSvg(id: string): string {
  const isLoss = id.startsWith('sad-')
  const glowColor = isLoss ? '#f24957' : '#14f195'
  const commonDefs = `
    <defs>
      <radialGradient id="glow" cx="50%" cy="62%" r="48%">
        <stop offset="0%" stop-color="${glowColor}" stop-opacity="0.30"/>
        <stop offset="55%" stop-color="${glowColor}" stop-opacity="0.09"/>
        <stop offset="100%" stop-color="${glowColor}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="floorGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${glowColor}" stop-opacity="0.28"/>
        <stop offset="65%" stop-color="${isLoss ? '#4a121b' : '#0a3d28'}" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#090b0d" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="obs" x1="15%" y1="0%" x2="85%" y2="100%">
        <stop offset="0%" stop-color="#2b323b"/>
        <stop offset="50%" stop-color="#15191f"/>
        <stop offset="100%" stop-color="#0b0d11"/>
      </linearGradient>
      <linearGradient id="cream" x1="10%" y1="0%" x2="90%" y2="100%">
        <stop offset="0%" stop-color="#f7f2e7"/>
        <stop offset="60%" stop-color="#dfd7c7"/>
        <stop offset="100%" stop-color="#b4ab9a"/>
      </linearGradient>
      <linearGradient id="mint" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#5effbe"/>
        <stop offset="55%" stop-color="#14f195"/>
        <stop offset="100%" stop-color="#089c60"/>
      </linearGradient>
      <linearGradient id="redDump" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ff7a85"/>
        <stop offset="55%" stop-color="#f24957"/>
        <stop offset="100%" stop-color="#9e1925"/>
      </linearGradient>
      <linearGradient id="frogSkin" x1="20%" y1="0%" x2="80%" y2="100%">
        <stop offset="0%" stop-color="#4ee694"/>
        <stop offset="60%" stop-color="#1eb368"/>
        <stop offset="100%" stop-color="#0f6b3e"/>
      </linearGradient>
      <linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffe785"/>
        <stop offset="55%" stop-color="#f5b83d"/>
        <stop offset="100%" stop-color="#a86d11"/>
      </linearGradient>
      <linearGradient id="visor" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#1b2229"/>
        <stop offset="100%" stop-color="#06080a"/>
      </linearGradient>
      <filter id="neon" x="-35%" y="-35%" width="170%" height="170%">
        <feGaussianBlur stdDeviation="3.5" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <circle cx="120" cy="128" r="102" fill="url(#glow)"/>
    <ellipse cx="120" cy="212" rx="72" ry="15" fill="url(#floorGlow)"/>
  `

  const sadHeadBase = `
    <ellipse cx="102" cy="84" rx="22" ry="18" fill="#54a82a" stroke="#050608" stroke-width="4"/>
    <ellipse cx="142" cy="84" rx="22" ry="18" fill="#54a82a" stroke="#050608" stroke-width="4"/>
    <ellipse cx="122" cy="118" rx="48" ry="37" fill="#54a82a" stroke="#050608" stroke-width="4.5"/>
    <ellipse cx="100" cy="98" rx="15" ry="12" fill="#ffffff" stroke="#050608" stroke-width="3.5"/>
    <ellipse cx="140" cy="98" rx="15" ry="12" fill="#ffffff" stroke="#050608" stroke-width="3.5"/>
    <circle cx="97" cy="101" r="5.5" fill="#050608"/>
    <circle cx="137" cy="101" r="5.5" fill="#050608"/>
    <circle cx="95" cy="98" r="2.2" fill="#ffffff"/>
    <circle cx="135" cy="98" r="2.2" fill="#ffffff"/>
    <!-- Droopy sad eyelids -->
    <path d="M84 95 Q100 84 114 91" stroke="#050608" stroke-width="3.8" stroke-linecap="round" fill="none"/>
    <path d="M126 91 Q140 84 156 95" stroke="#050608" stroke-width="3.8" stroke-linecap="round" fill="none"/>
    <!-- Sad downturned coral lips -->
    <path d="M84 142 Q122 126 158 142 Q154 150 122 140 Q88 150 84 142 Z" fill="#c95349" stroke="#050608" stroke-width="3.5" stroke-linejoin="round"/>
  `

  let body = ''

  switch (id) {
    case 'sad-rain':
      body = `
        <!-- Dark gloomy hoodie -->
        <path d="M54 226 C58 174 84 156 122 156 C160 156 186 174 190 226 Z" fill="#1b222c" stroke="#050608" stroke-width="4.5"/>
        <line x1="108" y1="162" x2="106" y2="196" stroke="#3b4859" stroke-width="3.5" stroke-linecap="round"/>
        <line x1="136" y1="162" x2="138" y2="196" stroke="#3b4859" stroke-width="3.5" stroke-linecap="round"/>
        ${sadHeadBase}
        <!-- Glazed tear puddle -->
        <path d="M88 107 Q98 112 108 108" stroke="#60c5ff" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M132 108 Q142 112 152 107" stroke="#60c5ff" stroke-width="3" fill="none" stroke-linecap="round"/>
        <!-- Tiny storm cloud raining directly on Pepe -->
        <path d="M74 52 C64 52 60 36 74 34 C78 20 100 18 110 26 C122 16 146 20 148 34 C162 34 164 52 150 52 Z" fill="#3b4656" stroke="#050608" stroke-width="3.5"/>
        <path d="M84 58 L80 68 M104 60 L100 72 M126 58 L122 70 M144 60 L140 70" stroke="#60c5ff" stroke-width="3.2" stroke-linecap="round"/>
      `
      break

    case 'sad-burger':
      body = `
        <!-- Fast-food red uniform polo -->
        <path d="M54 226 C58 174 84 156 122 156 C160 156 186 174 190 226 Z" fill="#b8232f" stroke="#050608" stroke-width="4.5"/>
        <path d="M104 156 L122 178 L140 156" fill="#232830" stroke="#050608" stroke-width="3"/>
        <rect x="136" y="182" width="28" height="14" rx="3" fill="#ffffff" stroke="#050608" stroke-width="2.5"/>
        ${sadHeadBase}
        <!-- Red fast-food visor cap with yellow M-arch -->
        <path d="M76 74 C80 48 164 48 168 74 Z" fill="#d92b3a" stroke="#050608" stroke-width="4"/>
        <path d="M62 74 Q122 62 174 76 Q146 84 74 82 Z" fill="#b01f2c" stroke="#050608" stroke-width="3.5"/>
        <path d="M110 66 Q116 54 122 65 Q128 54 134 66" stroke="#ffd23f" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        <!-- Spatula held sadly -->
        <line x1="48" y1="126" x2="62" y2="188" stroke="#9aa5b4" stroke-width="5" stroke-linecap="round"/>
        <rect x="34" y="100" width="26" height="30" rx="4" transform="rotate(-12 47 115)" fill="#c7d0dc" stroke="#050608" stroke-width="3.5"/>
        <circle cx="62" cy="186" r="11" fill="#54a82a" stroke="#050608" stroke-width="3.5"/>
      `
      break

    case 'sad-wallet':
      body = `
        <!-- Dark sweater -->
        <path d="M54 226 C58 174 84 156 122 156 C160 156 186 174 190 226 Z" fill="#20252e" stroke="#050608" stroke-width="4.5"/>
        ${sadHeadBase}
        <!-- Upside-down open empty brown wallet -->
        <g transform="translate(26, 134) rotate(-14)">
          <path d="M8 10 H64 V46 H8 Z" fill="#6b442a" stroke="#050608" stroke-width="3.5"/>
          <path d="M8 46 L26 60 H74 L64 46 Z" fill="#3a2213" stroke="#050608" stroke-width="3"/>
          <!-- Tiny cartoon moth flying out -->
          <path d="M40 72 Q30 64 26 74 Q32 82 40 76 Q48 82 54 74 Q50 64 40 72 Z" fill="#d7d2c5" stroke="#050608" stroke-width="2"/>
          <path d="M42 54 Q46 62 40 68" stroke="#9aa5b4" stroke-width="2" stroke-dasharray="3 3" fill="none"/>
        </g>
        <circle cx="48" cy="150" r="10" fill="#54a82a" stroke="#050608" stroke-width="3.5"/>
      `
      break

    case 'sad-candle':
      body = `
        <!-- Dark hoodie -->
        <path d="M72 226 C76 178 98 160 132 160 C166 160 190 178 194 226 Z" fill="#181c24" stroke="#050608" stroke-width="4.5"/>
        <g transform="translate(12, 4)">
          ${sadHeadBase}
          <!-- Single tear -->
          <path d="M90 112 C86 122 94 126 94 120 Z" fill="#60c5ff" stroke="#050608" stroke-width="2"/>
        </g>
        <!-- Giant glowing red dump candle crashing on the left -->
        <g filter="url(#neon)">
          <line x1="48" y1="30" x2="48" y2="210" stroke="#f24957" stroke-width="4.5" stroke-linecap="round"/>
          <rect x="30" y="54" width="36" height="126" rx="8" fill="url(#redDump)" stroke="#050608" stroke-width="3.5"/>
        </g>
        <path d="M48 198 L36 184 H60 Z" fill="#f24957"/>
      `
      break

    case 'sad-clown':
      body = `
        <!-- Clown collar & dark suit -->
        <path d="M54 226 C58 174 84 156 122 156 C160 156 186 174 190 226 Z" fill="#1c212b" stroke="#050608" stroke-width="4.5"/>
        <path d="M84 156 Q96 172 108 158 Q122 174 136 158 Q148 172 160 156" fill="#ffffff" stroke="#050608" stroke-width="3.5" stroke-linejoin="round"/>
        <!-- Colorful curly clown wig -->
        <circle cx="72" cy="88" r="20" fill="#ff595e" stroke="#050608" stroke-width="3.5"/>
        <circle cx="172" cy="88" r="20" fill="#ffca3a" stroke="#050608" stroke-width="3.5"/>
        <circle cx="84" cy="64" r="20" fill="#1982c4" stroke="#050608" stroke-width="3.5"/>
        <circle cx="160" cy="64" r="20" fill="#8ac926" stroke="#050608" stroke-width="3.5"/>
        <circle cx="122" cy="54" r="22" fill="#ff595e" stroke="#050608" stroke-width="3.5"/>
        ${sadHeadBase}
        <!-- Red clown nose -->
        <circle cx="118" cy="118" r="12" fill="#f24957" stroke="#050608" stroke-width="3.5"/>
        <circle cx="114" cy="114" r="3.5" fill="#ffffff" opacity="0.7"/>
      `
      break

    case 'sad-tears':
      body = `
        <!-- Grey hoodie -->
        <path d="M54 226 C58 174 84 156 122 156 C160 156 186 174 190 226 Z" fill="#2a313c" stroke="#050608" stroke-width="4.5"/>
        ${sadHeadBase}
        <!-- Twin waterfall tear streams -->
        <path d="M88 108 C82 138 78 176 80 218 H98 C98 178 100 138 104 108 Z" fill="#5cc8ff" opacity="0.88" stroke="#050608" stroke-width="2.5"/>
        <path d="M136 108 C140 138 144 176 142 218 H160 C160 178 158 138 152 108 Z" fill="#5cc8ff" opacity="0.88" stroke="#050608" stroke-width="2.5"/>
        <!-- Crumpled white tissue in hand -->
        <path d="M44 154 C38 138 62 130 74 146 C82 154 68 172 52 168 Z" fill="#ffffff" stroke="#050608" stroke-width="3.5"/>
        <circle cx="56" cy="170" r="11" fill="#54a82a" stroke="#050608" stroke-width="3.5"/>
      `
      break

    case 'sad-rug':
      body = `
        <!-- Dark tee -->
        <path d="M54 226 C58 174 84 156 122 156 C160 156 186 174 190 226 Z" fill="#181c24" stroke="#050608" stroke-width="4.5"/>
        <!-- Wide traumatized Pepe head -->
        <ellipse cx="102" cy="84" rx="22" ry="18" fill="#54a82a" stroke="#050608" stroke-width="4"/>
        <ellipse cx="142" cy="84" rx="22" ry="18" fill="#54a82a" stroke="#050608" stroke-width="4"/>
        <ellipse cx="122" cy="118" rx="48" ry="37" fill="#54a82a" stroke="#050608" stroke-width="4.5"/>
        <circle cx="100" cy="98" r="14" fill="#ffffff" stroke="#050608" stroke-width="3.5"/>
        <circle cx="140" cy="98" r="14" fill="#ffffff" stroke="#050608" stroke-width="3.5"/>
        <circle cx="99" cy="98" r="3" fill="#050608"/>
        <circle cx="139" cy="98" r="3" fill="#050608"/>
        <path d="M90 138 Q122 128 154 138" stroke="#c95349" stroke-width="7" stroke-linecap="round" fill="none"/>
        <path d="M90 138 Q122 128 154 138" stroke="#050608" stroke-width="2.5" stroke-linecap="round" fill="none"/>
        <!-- Pulled red carpet rug whipping out from underneath -->
        <path d="M22 192 L82 174 L198 188 L174 218 L34 212 Z" fill="#c92a37" stroke="#050608" stroke-width="4" stroke-linejoin="round"/>
        <path d="M40 198 L176 202" stroke="#ffd23f" stroke-width="3" stroke-dasharray="8 6"/>
      `
      break

    case 'sad-ramen':
      body = `
        <!-- Grey broke hoodie -->
        <path d="M54 226 C58 174 84 156 122 156 C160 156 186 174 190 226 Z" fill="#2c333f" stroke="#050608" stroke-width="4.5"/>
        ${sadHeadBase}
        <!-- Instant noodle cup + chopsticks -->
        <g transform="translate(26, 134)">
          <path d="M14 26 H66 L58 76 H22 Z" fill="#f5f0e4" stroke="#050608" stroke-width="3.5"/>
          <rect x="17" y="42" width="46" height="14" fill="#e03a47" stroke="#050608" stroke-width="2"/>
          <!-- Wavy yellow noodles + chopsticks -->
          <path d="M22 26 Q32 14 40 24 Q48 12 58 26" stroke="#f7cf52" stroke-width="4" fill="none" stroke-linecap="round"/>
          <line x1="30" y1="26" x2="62" y2="2" stroke="#c49a6c" stroke-width="3.5" stroke-linecap="round"/>
          <line x1="38" y1="26" x2="72" y2="8" stroke="#c49a6c" stroke-width="3.5" stroke-linecap="round"/>
          <path d="M26 10 Q24 2 28 -4 M44 6 Q42 -2 46 -8" stroke="#ffffff" stroke-width="2" opacity="0.45" stroke-linecap="round" fill="none"/>
        </g>
        <circle cx="52" cy="186" r="11" fill="#54a82a" stroke="#050608" stroke-width="3.5"/>
      `
      break

    case 'sad-blanket':
      body = `
        <!-- Wrapped blanket hood over Pepe's head -->
        <path d="M50 226 C44 134 62 48 122 48 C182 48 200 134 194 226 Z" fill="#2d3646" stroke="#050608" stroke-width="4.5"/>
        <path d="M68 156 C62 104 82 64 122 64 C162 64 182 104 176 156 Z" fill="#151a22" stroke="#050608" stroke-width="3.5"/>
        <g transform="translate(0, 6) scale(0.92)" transform-origin="122 118">
          ${sadHeadBase}
          <ellipse cx="98" cy="107" rx="8" ry="3.5" fill="#60c5ff" opacity="0.75"/>
          <ellipse cx="140" cy="107" rx="8" ry="3.5" fill="#60c5ff" opacity="0.75"/>
        </g>
        <!-- Blanket fold lines clutching up to chin -->
        <path d="M54 166 Q122 186 190 166" stroke="#050608" stroke-width="4" fill="none"/>
        <path d="M62 192 Q122 208 182 192" stroke="#424e63" stroke-width="3" fill="none"/>
      `
      break

    case 'sad-rip':
    default:
      body = `
        <!-- Dark funeral suit -->
        <path d="M72 226 C76 176 98 158 134 158 C170 158 192 176 196 226 Z" fill="#14171f" stroke="#050608" stroke-width="4.5"/>
        <g transform="translate(12, 0)">
          ${sadHeadBase}
        </g>
        <!-- Little tilted grey tombstone on the left -->
        <g transform="translate(18, 122) rotate(-8)">
          <path d="M10 92 V32 C10 10 58 10 58 32 V92 Z" fill="#525c6b" stroke="#050608" stroke-width="4"/>
          <text x="34" y="54" text-anchor="middle" fill="#151920" font-family="monospace" font-weight="800" font-size="14">R.I.P</text>
          <path d="M18 68 H50" stroke="#2c3440" stroke-width="3" stroke-linecap="round"/>
        </g>
        <!-- Tiny wilted flower -->
        <path d="M88 206 C86 184 92 168 102 168" stroke="#2b7a3d" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <circle cx="104" cy="172" r="6" fill="#f24957" stroke="#050608" stroke-width="2.5"/>
      `
      break
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="480" height="480" fill="none">${commonDefs}${body}</svg>`
}

/** Inline React renderer for the selected degen or Pepe graphic (exact same source used for PNG export). */
export function PnlDegenArt({ art, className = '' }: { art: DegenArtItem; className?: string }) {
  if (art.kind === 'image' && art.src) {
    return (
      <img
        src={art.src}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="sync"
        style={{
          WebkitMaskImage:
            'linear-gradient(to right, transparent 0%, black 18%, black 100%)',
          maskImage:
            'linear-gradient(to right, transparent 0%, black 18%, black 100%)',
        }}
        className={`pointer-events-none select-none ${className}`}
      />
    )
  }
  const svg = getDegenArtSvg(art.id)
  const src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
  return <img src={src} alt="" aria-hidden="true" className={`pointer-events-none select-none ${className}`} />
}
