import React from 'react'
import { motion, useReducedMotion } from 'framer-motion'

import { SectionHeader } from './SectionHeader'

export function HowItWorks() {
  const reduced = useReducedMotion()

  return (
    <section className="mx-auto max-w-6xl px-5 py-24 sm:py-28">
      <SectionHeader
        index="03"
        label="How it works"
        title="Claim 100 SOL. Trade live pools. Beat the bots."
      />

      <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
        {STEPS.map((step, idx) => (
          <motion.div
            key={step.num}
            initial={reduced ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-50px' }}
            transition={{ duration: 0.45, delay: idx * 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col rounded-2xl border border-line bg-paper p-6 transition-colors duration-150 hover:border-ink/25"
          >
            <span className="font-mono text-xs font-medium text-mute">{step.num}</span>

            <div className="my-4 flex h-40 items-center justify-center">
              {step.art(Boolean(reduced))}
            </div>

            <h3 className="text-base font-semibold tracking-tight">{step.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-mute">{step.body}</p>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

/** Step 01: Stylized person catching falling virtual SOL coins into their wallet */
function ClaimSolArt({ reduced }: { reduced: boolean }) {
  return (
    <svg viewBox="0 0 260 180" className="h-full w-full" fill="none" aria-hidden="true">
      {/* Ground line */}
      <line x1="28" y1="154" x2="232" y2="154" stroke="#e7e7e5" strokeWidth="1.5" strokeLinecap="round" />

      {/* Falling SOL coins */}
      {[
        { cx: 158, delay: 0, r: 11 },
        { cx: 186, delay: 0.7, r: 9 },
        { cx: 138, delay: 1.3, r: 8 },
      ].map((coin, i) => (
        <motion.g
          key={i}
          animate={
            reduced
              ? undefined
              : {
                  y: [-26, 46, 46],
                  opacity: [0, 1, 0],
                  rotate: [0, i % 2 === 0 ? 18 : -18, 0],
                }
          }
          transition={{ duration: 2.2, repeat: Infinity, delay: coin.delay, ease: 'easeInOut' }}
        >
          <circle cx={coin.cx} cy={46} r={coin.r} fill="#14f195" stroke="#0a0a0a" strokeWidth="1.75" />
          <path
            d={`M${coin.cx - 4} ${44}h8M${coin.cx - 3} ${47.5}h6`}
            stroke="#0a0a0a"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </motion.g>
      ))}

      {/* Floating +100 SOL pill */}
      <motion.g
        animate={reduced ? undefined : { y: [0, -4, 0] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <rect x="148" y="18" width="76" height="22" rx="11" fill="#0a0a0a" />
        <text
          x="186"
          y="32.5"
          textAnchor="middle"
          fill="#14f195"
          fontSize="10"
          fontWeight="600"
          fontFamily="Inter, sans-serif"
        >
          +100 SOL
        </text>
      </motion.g>

      {/* Character body (editorial ink line art) */}
      <motion.g
        animate={reduced ? undefined : { y: [0, -2, 0] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
      >
        {/* Legs */}
        <path d="M74 118 L68 153 M92 118 L98 153" stroke="#0a0a0a" strokeWidth="2.5" strokeLinecap="round" />
        {/* Shoes */}
        <path d="M62 153 H72 M95 153 H106" stroke="#0a0a0a" strokeWidth="2.5" strokeLinecap="round" />

        {/* Torso / Hoodie */}
        <path
          d="M64 82 C64 72, 102 72, 102 82 L106 118 H60 Z"
          fill="#ffffff"
          stroke="#0a0a0a"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Hoodie pocket detail */}
        <path d="M74 104 H92" stroke="#0a0a0a" strokeWidth="1.5" strokeLinecap="round" />

        {/* Head */}
        <circle cx="83" cy="54" r="14" fill="#ffffff" stroke="#0a0a0a" strokeWidth="2" />
        {/* Hair / Cap */}
        <path d="M70 50 C71 40, 95 40, 96 50" fill="#0a0a0a" />
        <path d="M90 48 L103 46" stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round" />
        {/* Eyes & smile */}
        <circle cx="87" cy="54" r="1.4" fill="#0a0a0a" />
        <path d="M85 60 Q89 63 92 60" stroke="#0a0a0a" strokeWidth="1.5" strokeLinecap="round" />

        {/* Extended arm holding open paper wallet */}
        <path d="M100 88 L136 96" stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round" />
        {/* Back arm */}
        <path d="M65 88 L52 106" stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round" />

        {/* Wallet / Pouch catching coins */}
        <motion.g
          animate={reduced ? undefined : { rotate: [0, -4, 2, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          style={{ originX: '158px', originY: '104px' }}
        >
          <rect x="136" y="88" width="52" height="32" rx="7" fill="#ffffff" stroke="#0a0a0a" strokeWidth="2" />
          <path d="M136 98 H188" stroke="#0a0a0a" strokeWidth="1.5" />
          <rect x="166" y="102" width="16" height="10" rx="3" fill="#14f195" stroke="#0a0a0a" strokeWidth="1.5" />
        </motion.g>
      </motion.g>
    </svg>
  )
}

/** Step 02: Trader at laptop with AI Coach whisper spotting a honeypot trap */
function DodgeTrapsArt({ reduced }: { reduced: boolean }) {
  return (
    <svg viewBox="0 0 260 180" className="h-full w-full" fill="none" aria-hidden="true">
      {/* Desk surface */}
      <line x1="26" y1="146" x2="234" y2="146" stroke="#0a0a0a" strokeWidth="2" strokeLinecap="round" />

      {/* Pulsing danger radar behind honeypot alert */}
      <motion.circle
        cx="192"
        cy="60"
        r="24"
        stroke="#e5383b"
        strokeWidth="1.25"
        animate={reduced ? undefined : { scale: [0.85, 1.25, 0.85], opacity: [0.5, 0, 0.5] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut' }}
        style={{ originX: '192px', originY: '60px' }}
      />

      {/* Honeypot trap card floating right */}
      <motion.g
        animate={reduced ? undefined : { y: [0, -5, 0] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
      >
        <rect x="158" y="34" width="70" height="52" rx="10" fill="#ffffff" stroke="#e5383b" strokeWidth="1.8" />
        {/* Warning triangle */}
        <path
          d="M193 45 L203 62 H183 Z"
          fill="#e5383b"
          fillOpacity="0.14"
          stroke="#e5383b"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <line x1="193" y1="51" x2="193" y2="56" stroke="#e5383b" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="193" cy="59" r="1" fill="#e5383b" />
        <text
          x="193"
          y="76"
          textAnchor="middle"
          fill="#e5383b"
          fontSize="8.5"
          fontWeight="600"
          fontFamily="Inter, sans-serif"
        >
          TRAP LOCKED
        </text>
      </motion.g>

      {/* AI Coach whisper bubble floating top-left */}
      <motion.g
        animate={reduced ? undefined : { y: [0, 3, 0] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        <rect x="26" y="20" width="96" height="28" rx="10" fill="#0a0a0a" />
        <circle cx="40" cy="34" r="4" fill="#14f195" />
        <text x="50" y="37" fill="#ffffff" fontSize="9" fontWeight="500" fontFamily="Inter, sans-serif">
          AI: Thin liq!
        </text>
        <path d="M62 48 L68 55 L74 48" fill="#0a0a0a" />
      </motion.g>

      {/* Person seated at desk */}
      <g>
        {/* Shoulders / Torso */}
        <path
          d="M44 146 L50 104 C52 94, 86 94, 90 104 L96 146 Z"
          fill="#ffffff"
          stroke="#0a0a0a"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Head leaning forward attentively */}
        <motion.g
          animate={reduced ? undefined : { rotate: [0, 3, 0, -2, 0] }}
          transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
          style={{ originX: '72px', originY: '92px' }}
        >
          <circle cx="72" cy="76" r="14" fill="#ffffff" stroke="#0a0a0a" strokeWidth="2" />
          {/* Hair */}
          <path d="M58 74 C58 60, 84 58, 86 71 C80 68, 68 68, 58 74 Z" fill="#0a0a0a" />
          {/* Glasses */}
          <rect x="73" y="73" width="9" height="6" rx="2" stroke="#0a0a0a" strokeWidth="1.5" fill="#ffffff" />
          <line x1="68" y1="76" x2="73" y2="76" stroke="#0a0a0a" strokeWidth="1.5" />
        </motion.g>

        {/* Arm reaching toward laptop */}
        <path d="M84 114 L112 128" stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round" />

        {/* Laptop */}
        <path
          d="M110 146 L120 112 H164 L156 146 Z"
          fill="#ffffff"
          stroke="#0a0a0a"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Green safety check on laptop lid */}
        <circle cx="139" cy="129" r="7" fill="#14f195" stroke="#0a0a0a" strokeWidth="1.5" />
        <path d="M136 129 L138.5 131.5 L143 126.5" stroke="#0a0a0a" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

/** Step 03: Human trader on #1 podium ahead of 3 minimalist AI bot characters */
function BeatBotsArt({ reduced }: { reduced: boolean }) {
  return (
    <svg viewBox="0 0 260 180" className="h-full w-full" fill="none" aria-hidden="true">
      {/* Ground line */}
      <line x1="24" y1="154" x2="236" y2="154" stroke="#e7e7e5" strokeWidth="1.5" strokeLinecap="round" />

      {/* Podium blocks */}
      {/* #2 left */}
      <rect x="38" y="122" width="54" height="32" rx="4" fill="#ffffff" stroke="#0a0a0a" strokeWidth="1.8" />
      <text x="65" y="142" textAnchor="middle" fill="#6b6b6b" fontSize="10" fontWeight="600" fontFamily="Inter, sans-serif">
        #2
      </text>

      {/* #1 center (highlighted with signal green top bar) */}
      <rect x="96" y="102" width="68" height="52" rx="4" fill="#0a0a0a" />
      <rect x="96" y="102" width="68" height="5" rx="2" fill="#14f195" />
      <text x="130" y="134" textAnchor="middle" fill="#14f195" fontSize="13" fontWeight="700" fontFamily="Inter, sans-serif">
        #1 YOU
      </text>

      {/* #3 right */}
      <rect x="168" y="130" width="54" height="24" rx="4" fill="#ffffff" stroke="#0a0a0a" strokeWidth="1.8" />
      <text x="195" y="146" textAnchor="middle" fill="#6b6b6b" fontSize="10" fontWeight="600" fontFamily="Inter, sans-serif">
        #3
      </text>

      {/* Human winner on #1 podium */}
      <motion.g
        animate={reduced ? undefined : { y: [0, -3, 0] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
      >
        {/* Legs */}
        <path d="M124 84 L122 102 M136 84 L138 102" stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round" />
        {/* Torso */}
        <path
          d="M118 62 C118 55, 142 55, 142 62 L144 85 H116 Z"
          fill="#ffffff"
          stroke="#0a0a0a"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Head */}
        <circle cx="130" cy="42" r="11" fill="#ffffff" stroke="#0a0a0a" strokeWidth="2" />
        <path d="M120 39 C121 31, 139 31, 140 39" fill="#0a0a0a" />
        <circle cx="127" cy="43" r="1.2" fill="#0a0a0a" />
        <circle cx="133" cy="43" r="1.2" fill="#0a0a0a" />
        <path d="M127 47 Q130 50 133 47" stroke="#0a0a0a" strokeWidth="1.4" strokeLinecap="round" />
        {/* Raised arms celebrating */}
        <path d="M117 65 L104 49 M143 65 L156 49" stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round" />

        {/* Small green flag / trophy spark above */}
        <motion.g
          animate={reduced ? undefined : { scale: [1, 1.15, 1] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          style={{ originX: '158px', originY: '42px' }}
        >
          <circle cx="159" cy="43" r="6" fill="#14f195" stroke="#0a0a0a" strokeWidth="1.5" />
          <path d="M159 40 V46 M156 43 H162" stroke="#0a0a0a" strokeWidth="1.4" strokeLinecap="round" />
        </motion.g>
      </motion.g>

      {/* Session P&L badge top-left */}
      <motion.g
        animate={reduced ? undefined : { y: [0, -3, 0] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        <rect x="24" y="20" width="76" height="22" rx="11" fill="#14f195" stroke="#0a0a0a" strokeWidth="1.5" />
        <text x="62" y="34" textAnchor="middle" fill="#0a0a0a" fontSize="9.5" fontWeight="600" fontFamily="Inter, sans-serif">
          +14.2 SOL
        </text>
      </motion.g>

      {/* Bot #1 (The Quant) on #2 podium */}
      <motion.g
        animate={reduced ? undefined : { y: [0, -2, 0] }}
        transition={{ duration: 2.6, repeat: Infinity, delay: 0.3, ease: 'easeInOut' }}
      >
        <line x1="65" y1="84" x2="65" y2="92" stroke="#0a0a0a" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="65" cy="82" r="2.5" fill="#14f195" stroke="#0a0a0a" strokeWidth="1.4" />
        <rect x="49" y="92" width="32" height="24" rx="6" fill="#ffffff" stroke="#0a0a0a" strokeWidth="1.8" />
        <motion.g
          animate={reduced ? undefined : { scaleY: [1, 1, 0.15, 1] }}
          transition={{ duration: 3.4, repeat: Infinity, times: [0, 0.9, 0.95, 1] }}
          style={{ originX: '65px', originY: '102px' }}
        >
          <circle cx="59" cy="102" r="2" fill="#0a0a0a" />
          <circle cx="71" cy="102" r="2" fill="#0a0a0a" />
        </motion.g>
        <line x1="60" y1="109" x2="70" y2="109" stroke="#0a0a0a" strokeWidth="1.5" strokeLinecap="round" />
      </motion.g>

      {/* Bot #2 (Momentum Degen) on #3 podium */}
      <motion.g
        animate={reduced ? undefined : { y: [0, -2, 0] }}
        transition={{ duration: 2.3, repeat: Infinity, delay: 0.8, ease: 'easeInOut' }}
      >
        <line x1="195" y1="92" x2="195" y2="100" stroke="#0a0a0a" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="195" cy="90" r="2.5" fill="#f5a524" stroke="#0a0a0a" strokeWidth="1.4" />
        <rect x="179" y="100" width="32" height="24" rx="6" fill="#ffffff" stroke="#0a0a0a" strokeWidth="1.8" />
        <motion.g
          animate={reduced ? undefined : { scaleY: [1, 1, 0.15, 1] }}
          transition={{ duration: 4, repeat: Infinity, delay: 1.2, times: [0, 0.9, 0.95, 1] }}
          style={{ originX: '195px', originY: '110px' }}
        >
          <rect x="186" y="108" width="5" height="3.5" rx="1" fill="#0a0a0a" />
          <rect x="199" y="108" width="5" height="3.5" rx="1" fill="#0a0a0a" />
        </motion.g>
        <path d="M190 117 Q195 114 200 117" stroke="#0a0a0a" strokeWidth="1.5" strokeLinecap="round" />
      </motion.g>
    </svg>
  )
}

const STEPS = [
  {
    num: '01',
    title: 'Claim 100 virtual SOL',
    body: 'Start instantly with no wallet needed and pick a live Solana arena.',
    art: (reduced: boolean) => <ClaimSolArt reduced={reduced} />,
  },
  {
    num: '02',
    title: 'Trade live pools & dodge traps',
    body: 'Experience real liquidity slippage while the AI Coach flags honeypots and whales.',
    art: (reduced: boolean) => <DodgeTrapsArt reduced={reduced} />,
  },
  {
    num: '03',
    title: 'Outscore 3 AI agents',
    body: 'Get a full breakdown on every closed trade and climb past the bots.',
    art: (reduced: boolean) => <BeatBotsArt reduced={reduced} />,
  },
]
