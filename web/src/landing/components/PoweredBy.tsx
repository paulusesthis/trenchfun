import React, { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

type Partner = {
  id: string
  name: string
  role: string
  href: string
  logoUrl: string
  circular?: boolean
}

const PARTNERS: Partner[] = [
  {
    id: 'coingecko',
    name: 'CoinGecko',
    role: 'Analyst API & live 0.1s WebSocket feed',
    href: 'https://www.coingecko.com',
    logoUrl:
      'https://docs.coingecko.com/mintlify-assets/_mintlify/favicons/coingecko/cEsEN1BHYMTujBc-/_generated/favicon/android-chrome-192x192.png',
    circular: true,
  },
  {
    id: 'solana',
    name: 'Solana',
    role: 'Mainnet pools & real-time slot pricing',
    href: 'https://solana.com',
    logoUrl: 'https://coin-images.coingecko.com/coins/images/4128/small/solana.png',
    circular: true,
  },
  {
    id: 'raydium',
    name: 'Raydium',
    role: 'AMM & concentrated liquidity reserves',
    href: 'https://raydium.io',
    logoUrl: 'https://dd.dexscreener.com/ds-data/dexes/raydium.png',
    circular: true,
  },
  {
    id: 'orca',
    name: 'Orca',
    role: 'Concentrated Whirlpools depth',
    href: 'https://www.orca.so',
    logoUrl: 'https://dd.dexscreener.com/ds-data/dexes/orca.png',
    circular: true,
  },
  {
    id: 'meteora',
    name: 'Meteora',
    role: 'Dynamic DLMM liquidity bins',
    href: 'https://www.meteora.ag',
    logoUrl: 'https://dd.dexscreener.com/ds-data/dexes/meteora.png',
    circular: true,
  },
  {
    id: 'pump',
    name: 'Pump',
    role: 'Fresh launch bonding curves',
    href: 'https://pump.fun',
    logoUrl: 'https://dd.dexscreener.com/ds-data/dexes/pumpfun.png',
    circular: true,
  },
]

function PartnerLogo({ partner }: { partner: Partner }) {
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink font-mono text-[9px] font-semibold text-paper">
        {partner.name.slice(0, 2).toUpperCase()}
      </span>
    )
  }

  return (
    <img
      src={partner.logoUrl}
      alt={`${partner.name} logo`}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`h-5 w-5 shrink-0 object-cover transition-transform duration-200 group-hover:scale-105 ${
        partner.circular ? 'rounded-full ring-1 ring-black/[0.08]' : 'object-contain'
      }`}
    />
  )
}

export function PoweredBy() {
  const reduced = useReducedMotion()
  const [hovered, setHovered] = useState<string | null>(null)
  const active = PARTNERS.find((p) => p.id === hovered)

  return (
    <div className="mt-8 border-t border-line bg-paper">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-5 sm:py-10">
        {/* Minimal centered status caption that smoothly updates on logo hover */}
        <div className="flex h-5 items-center justify-center text-center text-xs text-black/45">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={active ? active.id : 'default'}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="inline-flex items-center gap-2"
            >
              <span className="relative flex h-1.5 w-1.5 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-up opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-up" />
              </span>
              {active ? (
                <span>
                  <strong className="font-semibold text-ink">{active.name}</strong>
                  <span className="mx-1.5 text-black/25">·</span>
                  <span>{active.role}</span>
                </span>
              ) : (
                <span>Live Solana market data streaming across</span>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Clean editorial hairline grid with official partner logos (2x3 mobile, 3x2 tablet, 6x1 desktop) */}
        <div className="mt-6 grid grid-cols-2 border-y border-black/[0.06] sm:grid-cols-3 lg:grid-cols-6">
          {PARTNERS.map((p, idx) => {
            const isHovered = hovered === p.id
            const dimmed = hovered !== null && !isHovered
            return (
              <motion.a
                key={p.id}
                href={p.href}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={() => setHovered(p.id)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(p.id)}
                onBlur={() => setHovered(null)}
                initial={reduced ? false : { opacity: 0, y: 8 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.4, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                className={`group relative flex h-16 items-center justify-center gap-2.5 border-black/[0.06] px-4 transition-all duration-200 focus:outline-none sm:h-[70px] ${
                  idx % 2 === 1 ? 'border-l sm:border-l-0' : ''
                } ${idx >= 2 ? 'border-t sm:border-t-0' : ''} ${
                  idx % 3 !== 0 ? 'sm:border-l lg:border-l-0' : ''
                } ${idx >= 3 ? 'sm:border-t lg:border-t-0' : ''} ${
                  idx > 0 ? 'lg:border-l' : ''
                } ${
                  isHovered
                    ? 'bg-[#fafafa] text-ink opacity-100'
                    : dimmed
                      ? 'text-ink opacity-40'
                      : 'text-ink opacity-85 hover:opacity-100'
                }`}
              >
                <PartnerLogo partner={p} />
                <span className="text-[14px] font-semibold tracking-[-0.02em] whitespace-nowrap">
                  {p.name}
                </span>
              </motion.a>
            )
          })}
        </div>
      </div>
    </div>
  )
}
