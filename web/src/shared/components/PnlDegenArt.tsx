import React from 'react'

export type DegenArtItem = {
  id: string
  label: string
}

export const DEGEN_ARTS: DegenArtItem[] = [
  { id: 'frog', label: 'Degen Frog' },
  { id: 'diamond', label: 'Diamond Hands' },
  { id: 'rocket', label: 'Moon Rocket' },
  { id: 'bull', label: 'Cyber Bull' },
  { id: 'whale', label: 'Trench Whale' },
  { id: 'cat', label: 'Sniper Cat' },
  { id: 'skull', label: 'Grim Degen' },
  { id: 'trophy', label: 'Bag Trophy' },
  { id: 'candle', label: 'God Candle' },
  { id: 'pip', label: 'Puffer Pip' },
]

/**
 * Returns a standalone 240x240 SVG string for each of the 10 TrenchFun degen graphics,
 * styled in sleek dark-obsidian / cream / neon-emerald (#14f195) 3D-shaded vector craft
 * so both the live preview card and the 1200x960 PNG canvas exporter render identically.
 */
export function getDegenArtSvg(id: string): string {
  const commonDefs = `
    <defs>
      <radialGradient id="glow" cx="50%" cy="62%" r="48%">
        <stop offset="0%" stop-color="#14f195" stop-opacity="0.34"/>
        <stop offset="55%" stop-color="#14f195" stop-opacity="0.10"/>
        <stop offset="100%" stop-color="#14f195" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="floorGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#14f195" stop-opacity="0.32"/>
        <stop offset="65%" stop-color="#0a3d28" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#090b0c" stop-opacity="0"/>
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

  let body = ''

  switch (id) {
    case 'frog':
      body = `
        <!-- Raised puffer arms -->
        <path d="M74 128 C52 114 44 96 52 80" stroke="url(#cream)" stroke-width="22" stroke-linecap="round" fill="none"/>
        <path d="M166 128 C188 114 196 96 188 80" stroke="url(#cream)" stroke-width="22" stroke-linecap="round" fill="none"/>
        <!-- Hands + glowing green candle -->
        <circle cx="52" cy="76" r="11" fill="url(#frogSkin)"/>
        <circle cx="188" cy="76" r="11" fill="url(#frogSkin)"/>
        <g filter="url(#neon)">
          <line x1="188" y1="32" x2="188" y2="90" stroke="#14f195" stroke-width="3" stroke-linecap="round"/>
          <rect x="180" y="46" width="16" height="30" rx="4" fill="url(#mint)"/>
        </g>
        <!-- Legs & glowing-sole boots -->
        <rect x="86" y="168" width="22" height="28" rx="10" fill="url(#obs)"/>
        <rect x="132" y="168" width="22" height="28" rx="10" fill="url(#obs)"/>
        <path d="M84 192 H112 A6 6 0 0 1 112 200 H84 A6 6 0 0 1 84 192 Z" fill="#14f195" filter="url(#neon)"/>
        <path d="M128 192 H156 A6 6 0 0 1 156 200 H128 A6 6 0 0 1 128 192 Z" fill="#14f195" filter="url(#neon)"/>
        <!-- Cream puffer jacket torso -->
        <rect x="72" y="114" width="96" height="64" rx="26" fill="url(#cream)"/>
        <path d="M76 136 Q120 144 164 136" stroke="#b9b09f" stroke-width="2" fill="none"/>
        <path d="M76 156 Q120 164 164 156" stroke="#b9b09f" stroke-width="2" fill="none"/>
        <line x1="120" y1="116" x2="120" y2="178" stroke="#181c22" stroke-width="3"/>
        <!-- Frog head & bulging eyes -->
        <circle cx="94" cy="68" r="18" fill="url(#frogSkin)"/>
        <circle cx="146" cy="68" r="18" fill="url(#frogSkin)"/>
        <ellipse cx="120" cy="92" rx="46" ry="30" fill="url(#frogSkin)"/>
        <!-- Dark degen shades -->
        <rect x="76" y="62" width="38" height="22" rx="8" fill="url(#obs)" stroke="#14f195" stroke-width="2"/>
        <rect x="126" y="62" width="38" height="22" rx="8" fill="url(#obs)" stroke="#14f195" stroke-width="2"/>
        <line x1="114" y1="72" x2="126" y2="72" stroke="#14f195" stroke-width="2.5"/>
        <path d="M82 68 L94 68 L88 78 L80 78 Z" fill="#14f195" opacity="0.45"/>
        <path d="M132 68 L144 68 L138 78 L130 78 Z" fill="#14f195" opacity="0.45"/>
        <!-- Smug grin -->
        <path d="M95 102 Q120 116 145 102" stroke="#072617" stroke-width="4" stroke-linecap="round" fill="none"/>
      `
      break

    case 'diamond':
      body = `
        <!-- Radiant emerald diamond center -->
        <g filter="url(#neon)">
          <polygon points="120,38 174,84 120,164 66,84" fill="url(#mint)"/>
        </g>
        <polygon points="120,38 148,84 92,84" fill="#a8ffdc" opacity="0.8"/>
        <polygon points="92,84 148,84 120,164" fill="#14f195"/>
        <polygon points="66,84 92,84 120,164" fill="#0ab870"/>
        <polygon points="148,84 174,84 120,164" fill="#078752"/>
        <polygon points="120,38 66,84 92,84" fill="#46f5ae"/>
        <polygon points="120,38 174,84 148,84" fill="#0dd180"/>
        <!-- Crisp stylized dark gloved hands cradling the diamond -->
        <path d="M40 132 C46 112 68 112 80 128 L94 150 C100 160 92 174 80 174 L56 174 C44 174 36 150 40 132 Z" fill="url(#obs)" stroke="#2e3742" stroke-width="2.5"/>
        <path d="M200 132 C194 112 172 112 160 128 L146 150 C140 160 148 174 160 174 L184 174 C196 174 204 150 200 132 Z" fill="url(#obs)" stroke="#2e3742" stroke-width="2.5"/>
        <!-- Emerald cuff stripes -->
        <rect x="44" y="172" width="44" height="14" rx="7" fill="url(#cream)"/>
        <rect x="152" y="172" width="44" height="14" rx="7" fill="url(#cream)"/>
        <!-- Sparkle stars -->
        <path d="M56 54 L60 64 L70 68 L60 72 L56 82 L52 72 L42 68 L52 64 Z" fill="#14f195" filter="url(#neon)"/>
        <path d="M184 44 L187 51 L194 54 L187 57 L184 64 L181 57 L174 54 L181 51 Z" fill="#a8ffdc"/>
      `
      break

    case 'rocket':
      body = `
        <g transform="rotate(30 120 120)">
          <!-- Thruster plume -->
          <g filter="url(#neon)">
            <path d="M104 166 Q120 226 136 166 Z" fill="url(#mint)"/>
            <path d="M111 166 Q120 204 129 166 Z" fill="#d9ffef"/>
          </g>
          <!-- Side fins -->
          <path d="M88 128 L64 162 L92 156 Z" fill="url(#mint)"/>
          <path d="M152 128 L176 162 L148 156 Z" fill="url(#mint)"/>
          <!-- Sleek obsidian + cream fuselage -->
          <path d="M120 28 C148 58 154 112 146 162 H94 C86 112 92 58 120 28 Z" fill="url(#obs)" stroke="#384350" stroke-width="2.5"/>
          <path d="M120 28 C134 45 141 62 144 76 H96 C99 62 106 45 120 28 Z" fill="url(#cream)"/>
          <!-- Glowing porthole -->
          <circle cx="120" cy="108" r="19" fill="#090c0f" stroke="#14f195" stroke-width="3.5" filter="url(#neon)"/>
          <circle cx="120" cy="108" r="11" fill="url(#mint)" opacity="0.28"/>
          <path d="M112 102 A9 9 0 0 1 124 98" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" fill="none" opacity="0.8"/>
          <!-- Nozzle -->
          <path d="M100 162 H140 L134 172 H106 Z" fill="#2c3540"/>
        </g>
      `
      break

    case 'bull':
      body = `
        <!-- Sweeping glowing emerald horns -->
        <g filter="url(#neon)">
          <path d="M74 86 C36 74 30 42 54 32 C48 54 62 66 84 70 Z" fill="url(#mint)"/>
          <path d="M166 86 C204 74 210 42 186 32 C192 54 178 66 156 70 Z" fill="url(#mint)"/>
        </g>
        <!-- Ears -->
        <path d="M72 90 L46 98 L68 112 Z" fill="url(#obs)" stroke="#323b46" stroke-width="2"/>
        <path d="M168 90 L194 98 L172 112 Z" fill="url(#obs)" stroke="#323b46" stroke-width="2"/>
        <!-- Geometric armored obsidian bull head -->
        <path d="M78 68 H162 L172 122 L148 168 H92 L68 122 Z" fill="url(#obs)" stroke="#36414d" stroke-width="2.5"/>
        <!-- Crown highlight ridge -->
        <path d="M96 68 H144 L136 102 H104 Z" fill="#29313b"/>
        <!-- Fierce glowing neon eyes -->
        <g filter="url(#neon)">
          <polygon points="84,104 110,112 104,122 82,116" fill="#14f195"/>
          <polygon points="156,104 130,112 136,122 158,116" fill="#14f195"/>
        </g>
        <!-- Snout plate + gold/mint nose ring -->
        <rect x="92" y="138" width="56" height="32" rx="14" fill="url(#cream)"/>
        <circle cx="108" cy="152" r="4.5" fill="#11151a"/>
        <circle cx="132" cy="152" r="4.5" fill="#11151a"/>
        <circle cx="120" cy="176" r="14" fill="none" stroke="url(#mint)" stroke-width="5.5" filter="url(#neon)"/>
      `
      break

    case 'whale':
      body = `
        <!-- Tail fluke -->
        <path d="M174 134 C198 118 212 94 198 86 C188 100 174 106 164 114 C180 120 198 134 194 150 C180 148 172 142 164 138 Z" fill="url(#obs)" stroke="#14f195" stroke-width="2"/>
        <!-- Sleek leaping obsidian whale body -->
        <path d="M40 122 C40 72 96 54 144 74 C172 86 184 118 170 144 C150 166 84 172 52 152 C42 146 40 134 40 122 Z" fill="url(#obs)" stroke="#333e4a" stroke-width="2.5"/>
        <!-- Cream belly ribs -->
        <path d="M48 144 C78 164 134 162 158 144 C138 142 82 142 48 144 Z" fill="url(#cream)"/>
        <!-- Pectoral fin -->
        <path d="M108 138 C118 164 142 174 150 164 C144 150 132 138 120 132 Z" fill="url(#obs)" stroke="#14f195" stroke-width="2"/>
        <!-- Cool neon-rimmed shades on whale -->
        <rect x="52" y="96" width="52" height="20" rx="8" fill="#080a0d" stroke="#14f195" stroke-width="2.5" filter="url(#neon)"/>
        <path d="M60 101 H78 L70 111 H56 Z" fill="#14f195" opacity="0.5"/>
        <!-- Water-spout emerald droplets -->
        <g filter="url(#neon)">
          <path d="M88 54 C84 36 70 30 62 36" stroke="#14f195" stroke-width="3.5" stroke-linecap="round" fill="none"/>
          <path d="M96 54 C102 36 116 30 124 36" stroke="#14f195" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        </g>
        <!-- Glowing price wave underneath -->
        <path d="M36 186 Q78 172 120 186 T204 182" stroke="url(#mint)" stroke-width="4" stroke-linecap="round" fill="none" filter="url(#neon)"/>
      `
      break

    case 'cat':
      body = `
        <!-- Cream puffer body -->
        <rect x="74" y="124" width="92" height="58" rx="24" fill="url(#cream)"/>
        <path d="M78 146 Q120 154 162 146" stroke="#b9b09f" stroke-width="2" fill="none"/>
        <line x1="120" y1="126" x2="120" y2="182" stroke="#181c22" stroke-width="3"/>
        <!-- Boots with emerald soles -->
        <rect x="88" y="178" width="22" height="20" rx="8" fill="url(#obs)"/>
        <rect x="130" y="178" width="22" height="20" rx="8" fill="url(#obs)"/>
        <rect x="86" y="194" width="26" height="6" rx="3" fill="#14f195" filter="url(#neon)"/>
        <rect x="128" y="194" width="26" height="6" rx="3" fill="#14f195" filter="url(#neon)"/>
        <!-- Sharp cat ears -->
        <polygon points="74,80 68,36 104,64" fill="url(#obs)" stroke="#323b47" stroke-width="2.5"/>
        <polygon points="166,80 172,36 136,64" fill="url(#obs)" stroke="#323b47" stroke-width="2.5"/>
        <polygon points="77,72 74,47 95,64" fill="#14f195" opacity="0.55"/>
        <polygon points="163,72 166,47 145,64" fill="#14f195" opacity="0.55"/>
        <!-- Sleek black cat head -->
        <ellipse cx="120" cy="96" rx="46" ry="38" fill="url(#obs)" stroke="#36414f" stroke-width="2.5"/>
        <!-- Night-vision sniper goggles -->
        <rect x="68" y="76" width="104" height="30" rx="14" fill="#0d1116" stroke="#3d4957" stroke-width="2"/>
        <g filter="url(#neon)">
          <circle cx="96" cy="91" r="12" fill="#072216" stroke="#14f195" stroke-width="3"/>
          <circle cx="144" cy="91" r="12" fill="#072216" stroke="#14f195" stroke-width="3"/>
          <circle cx="96" cy="91" r="4" fill="#14f195"/>
          <circle cx="144" cy="91" r="4" fill="#14f195"/>
        </g>
        <!-- Sly grin -->
        <path d="M108 116 Q120 124 134 114" stroke="#f7f2e7" stroke-width="3" stroke-linecap="round" fill="none"/>
      `
      break

    case 'skull':
      body = `
        <!-- Oversized obsidian techwear hoodie -->
        <path d="M58 192 C58 134 80 114 120 114 C160 114 182 134 182 192 Z" fill="url(#obs)" stroke="#2e3844" stroke-width="2.5"/>
        <!-- Neon hoodie drawstrings -->
        <line x1="106" y1="128" x2="104" y2="164" stroke="#14f195" stroke-width="3.5" stroke-linecap="round" filter="url(#neon)"/>
        <line x1="134" y1="128" x2="136" y2="164" stroke="#14f195" stroke-width="3.5" stroke-linecap="round" filter="url(#neon)"/>
        <!-- Hoodie hood silhouette -->
        <path d="M68 112 C62 56 84 36 120 36 C156 36 178 56 172 112 Z" fill="#101419" stroke="#2c3540" stroke-width="2.5"/>
        <!-- Smooth matte-cream ceramic skull -->
        <path d="M84 82 C84 56 156 56 156 82 C156 102 146 112 140 116 V126 H100 V116 C94 112 84 102 84 82 Z" fill="url(#cream)"/>
        <!-- Glowing emerald crescent eyes -->
        <g filter="url(#neon)">
          <ellipse cx="104" cy="90" rx="11" ry="12" fill="#090c0f"/>
          <ellipse cx="136" cy="90" rx="11" ry="12" fill="#090c0f"/>
          <path d="M97 91 Q104 82 111 91" stroke="#14f195" stroke-width="3.5" stroke-linecap="round" fill="none"/>
          <path d="M129 91 Q136 82 143 91" stroke="#14f195" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        </g>
        <!-- Minimal nose & teeth lines -->
        <polygon points="120,101 116,109 124,109" fill="#13171d"/>
        <line x1="112" y1="116" x2="112" y2="126" stroke="#13171d" stroke-width="2.5"/>
        <line x1="120" y1="116" x2="120" y2="126" stroke="#13171d" stroke-width="2.5"/>
        <line x1="128" y1="116" x2="128" y2="126" stroke="#13171d" stroke-width="2.5"/>
      `
      break

    case 'trophy':
      body = `
        <!-- Overflowing floating coins -->
        <circle cx="96" cy="54" r="13" fill="url(#mint)" filter="url(#neon)"/>
        <circle cx="144" cy="50" r="11" fill="url(#gold)"/>
        <circle cx="122" cy="40" r="14" fill="url(#cream)" stroke="#14f195" stroke-width="2.5"/>
        <!-- Trophy handles -->
        <path d="M74 78 C46 78 46 122 82 124" stroke="url(#mint)" stroke-width="9" stroke-linecap="round" fill="none"/>
        <path d="M166 78 C194 78 194 122 158 124" stroke="url(#mint)" stroke-width="9" stroke-linecap="round" fill="none"/>
        <!-- Sleek obsidian cup body -->
        <path d="M72 68 H168 L156 126 C152 148 136 158 120 158 C104 158 88 148 84 126 Z" fill="url(#obs)" stroke="#3a4654" stroke-width="2.5"/>
        <!-- Glowing emerald emblem on cup -->
        <path d="M120 88 L136 112 H125 L129 132 L106 106 H117 Z" fill="#14f195" filter="url(#neon)"/>
        <!-- Pedestal & base -->
        <rect x="110" y="156" width="20" height="22" rx="4" fill="#232b34"/>
        <rect x="82" y="176" width="76" height="18" rx="9" fill="url(#obs)" stroke="#14f195" stroke-width="2"/>
      `
      break

    case 'candle':
      body = `
        <!-- Subtle muted prior candles -->
        <line x1="66" y1="128" x2="66" y2="192" stroke="#3a4552" stroke-width="3" stroke-linecap="round"/>
        <rect x="54" y="144" width="24" height="36" rx="6" fill="url(#obs)" stroke="#3a4552" stroke-width="2"/>
        <line x1="100" y1="110" x2="100" y2="188" stroke="#285945" stroke-width="3" stroke-linecap="round"/>
        <rect x="88" y="126" width="24" height="48" rx="6" fill="#0f3d29" stroke="#14f195" stroke-width="1.5"/>
        <!-- Towering neon-emerald God Candle -->
        <g filter="url(#neon)">
          <line x1="150" y1="24" x2="150" y2="194" stroke="#14f195" stroke-width="5" stroke-linecap="round"/>
          <rect x="130" y="46" width="40" height="128" rx="10" fill="url(#mint)"/>
        </g>
        <!-- Glossy glass highlight on god candle -->
        <rect x="137" y="54" width="8" height="110" rx="4" fill="#ffffff" opacity="0.35"/>
        <!-- Breakout dashed line + sparkles -->
        <line x1="40" y1="96" x2="202" y2="96" stroke="#ffffff" stroke-width="1.5" stroke-dasharray="5 6" opacity="0.28"/>
        <path d="M188 38 L192 48 L202 52 L192 56 L188 66 L184 56 L174 52 L184 48 Z" fill="#14f195" filter="url(#neon)"/>
      `
      break

    case 'pip':
    default:
      body = `
        <!-- Raised cream puffer arms -->
        <path d="M76 130 C54 114 48 96 56 80" stroke="url(#cream)" stroke-width="22" stroke-linecap="round" fill="none"/>
        <path d="M164 130 C186 114 192 96 184 80" stroke="url(#cream)" stroke-width="22" stroke-linecap="round" fill="none"/>
        <circle cx="56" cy="76" r="10" fill="url(#obs)"/>
        <circle cx="184" cy="76" r="10" fill="url(#obs)"/>
        <!-- Boots with glowing emerald soles -->
        <rect x="88" y="166" width="22" height="28" rx="10" fill="url(#obs)"/>
        <rect x="130" y="166" width="22" height="28" rx="10" fill="url(#obs)"/>
        <rect x="84" y="190" width="28" height="7" rx="3.5" fill="#14f195" filter="url(#neon)"/>
        <rect x="128" y="190" width="28" height="7" rx="3.5" fill="#14f195" filter="url(#neon)"/>
        <!-- Cozy cream puffer jacket -->
        <rect x="74" y="114" width="92" height="62" rx="26" fill="url(#cream)"/>
        <path d="M78 136 Q120 144 162 136" stroke="#b9b09f" stroke-width="2" fill="none"/>
        <path d="M78 156 Q120 164 162 156" stroke="#b9b09f" stroke-width="2" fill="none"/>
        <line x1="120" y1="116" x2="120" y2="176" stroke="#181c22" stroke-width="3"/>
        <!-- Glowing antenna droplet -->
        <path d="M120 52 C120 38 128 32 134 30" stroke="#36414f" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        <circle cx="136" cy="29" r="5" fill="#14f195" filter="url(#neon)"/>
        <!-- Sleek dark-charcoal Pip helmet & visor -->
        <rect x="72" y="50" width="96" height="68" rx="30" fill="url(#obs)" stroke="#384351" stroke-width="2.5"/>
        <rect x="82" y="60" width="76" height="48" rx="20" fill="url(#visor)"/>
        <path d="M90 64 H104 L94 84 H86 Z" fill="#ffffff" opacity="0.09"/>
        <!-- Happy glowing emerald eyes & smile -->
        <g filter="url(#neon)">
          <path d="M96 84 Q104 74 112 84" stroke="#14f195" stroke-width="4" stroke-linecap="round" fill="none"/>
          <path d="M128 84 Q136 74 144 84" stroke="#14f195" stroke-width="4" stroke-linecap="round" fill="none"/>
          <path d="M108 94 Q120 103 132 94" stroke="#14f195" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        </g>
      `
      break
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="480" height="480" fill="none">${commonDefs}${body}</svg>`
}

/** Inline React renderer for the selected degen graphic (exact same SVG used for PNG export). */
export function PnlDegenArt({ id, className = '' }: { id: string; className?: string }) {
  const svg = getDegenArtSvg(id)
  const src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
  return <img src={src} alt="" aria-hidden="true" className={`pointer-events-none select-none ${className}`} />
}
