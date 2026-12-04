import React, { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

import { CoinGeckoLogo, SolanaLogo } from '../../shared/components/Logos'

type Partner = {
  id: string
  name: string
  role: string
  badge: string
  href: string
  accent: string
  icon: React.ReactNode
}

const PARTNERS: Partner[] = [
  {
    id: 'coingecko',
    name: 'CoinGecko',
    role: 'Analyst API & 0.1s WebSocket feed',
    badge: '0.1s WS',
    href: 'https://www.coingecko.com',
    accent: '#8DC63F',
    icon: <CoinGeckoLogo className="h-7 w-7" />,
  },
  {
    id: 'solana',
    name: 'Solana',
    role: 'Mainnet DEX pools & slot latency',
    badge: 'MAINNET',
    href: 'https://solana.com',
    accent: '#14f195',
    icon: (
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-ink text-signal">
        <SolanaLogo className="h-4 w-4" />
      </span>
    ),
  },
  {
    id: 'raydium',
    name: 'Raydium',
    role: 'AMM & CLMM liquidity curves',
    badge: 'DEX',
    href: 'https://raydium.io',
    accent: '#38bdf8',
    icon: (
      <svg viewBox="0 0 28 28" className="h-7 w-7" fill="none" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill="#0a0a0a" />
        <path
          d="M14 5.5 21.5 9.8v8.4L14 22.5l-7.5-4.3V9.8L14 5.5Z"
          stroke="#38bdf8"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M11 17.5V10.5h3.8a2.2 2.2 0 0 1 0 4.4H11m3.2 0 2.8 2.6" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'orca',
    name: 'Orca',
    role: 'Concentrated Whirlpools depth',
    badge: 'DEX',
    href: 'https://www.orca.so',
    accent: '#f5a524',
    icon: (
      <svg viewBox="0 0 28 28" className="h-7 w-7" fill="none" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill="#0a0a0a" />
        <circle cx="14" cy="14" r="7.5" stroke="#f5a524" strokeWidth="1.6" />
        <path d="M9.5 15.2c1.5-3.2 4.2-4.6 7.5-4.2-1.2 2.4-1.8 4.1-2.2 6.5-2.1-.2-3.9-1-5.3-2.3Z" fill="#f5a524" />
        <circle cx="15.8" cy="12.8" r="1" fill="#0a0a0a" />
      </svg>
    ),
  },
  {
    id: 'meteora',
    name: 'Meteora',
    role: 'Dynamic DLMM liquidity bins',
    badge: 'DEX',
    href: 'https://www.meteora.ag',
    accent: '#f472b6',
    icon: (
      <svg viewBox="0 0 28 28" className="h-7 w-7" fill="none" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill="#0a0a0a" />
        <path d="M8 19 19 8M11 20l8-8M8 15l7-7" stroke="#f472b6" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="19" cy="8" r="2.2" fill="#ffffff" />
      </svg>
    ),
  },
  {
    id: 'pump',
    name: 'Pump',
    role: 'Fresh launch bonding curves',
    badge: 'MINTS',
    href: 'https://pump.fun',
    accent: '#14f195',
    icon: (
      <svg viewBox="0 0 28 28" className="h-7 w-7" fill="none" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill="#0a0a0a" />
        <g transform="rotate(-35 14 14)">
          <rect x="8" y="10.5" width="12" height="7" rx="3.5" stroke="#14f195" strokeWidth="1.6" />
          <path d="M14 10.5v7" stroke="#14f195" strokeWidth="1.5" />
          <rect x="8.5" y="11" width="5.5" height="6" rx="2.75" fill="#14f195" />
        </g>
      </svg>
    ),
  },
]

export function PoweredBy() {
  const reduced = useReducedMotion()
  const [hovered, setHovered] = useState<string | null>(null)
  const active = PARTNERS.find((p) => p.id === hovered)

  return (
    <div className="mt-6 border-t border-line bg-wash/40">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-5 py-8 lg:flex-row lg:justify-between">
        {/* Left live status + dynamic hover readout */}
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-up opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-up" />
            </span>
            <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-mute uppercase">
              Powered by live rails
            </span>
          </div>
          <div className="mt-1.5 h-5 text-xs text-mute">
            <AnimatePresence mode="wait">
              <motion.span
                key={active ? active.id : 'default'}
                initial={reduced ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="inline-flex items-center gap-1.5"
              >
                {active ? (
                  <>
                    <span className="font-semibold text-ink">{active.name}</span>
                    <span>· {active.role}</span>
                  </>
                ) : (
                  <span>CoinGecko WebSockets streaming live across Solana DEXs</span>
                )}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>

        {/* Staggered partner dock with spotlight focus on hover */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {PARTNERS.map((p, idx) => {
            const isHovered = hovered === p.id
            const dimmed = hovered !== null && !isHovered
            return (
              <motion.div
                key={p.id}
                initial={reduced ? false : { opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.045, ease: [0.16, 1, 0.3, 1] }}
              >
                <a
                  href={p.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${p.name}, ${p.role}`}
                  onMouseEnter={() => setHovered(p.id)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(p.id)}
                  onBlur={() => setHovered(null)}
                  className={`group relative flex items-center gap-2.5 rounded-2xl border bg-paper py-2 pr-3.5 pl-2.5 transition-[transform,border-color,box-shadow,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isHovered
                      ? '-translate-y-0.5 border-ink shadow-[0_12px_28px_-14px_rgba(0,0,0,0.22)]'
                      : dimmed
                        ? 'border-line opacity-55 shadow-[0_2px_8px_-4px_rgba(0,0,0,0.04)]'
                        : 'border-line shadow-[0_2px_8px_-4px_rgba(0,0,0,0.06)]'
                  }`}
                >
                  <span className="shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105">
                    {p.icon}
                  </span>
                  <div className="leading-tight">
                    <div className="text-xs font-semibold text-ink">{p.name}</div>
                    <div className="font-mono text-[9px] tracking-wide text-mute">{p.badge}</div>
                  </div>
                </a>
              </motion.div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
