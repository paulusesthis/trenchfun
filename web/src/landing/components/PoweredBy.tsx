import React, { useState } from 'react'

type Venue = {
  id: string
  name: string
  href: string
  logoUrl: string
}

const VENUES: Venue[] = [
  {
    id: 'solana',
    name: 'Solana',
    href: 'https://solana.com',
    logoUrl: 'https://coin-images.coingecko.com/coins/images/4128/small/solana.png',
  },
  {
    id: 'raydium',
    name: 'Raydium',
    href: 'https://raydium.io',
    logoUrl: 'https://dd.dexscreener.com/ds-data/dexes/raydium.png',
  },
  {
    id: 'orca',
    name: 'Orca',
    href: 'https://www.orca.so',
    logoUrl: 'https://dd.dexscreener.com/ds-data/dexes/orca.png',
  },
  {
    id: 'meteora',
    name: 'Meteora',
    href: 'https://www.meteora.ag',
    logoUrl: 'https://dd.dexscreener.com/ds-data/dexes/meteora.png',
  },
  {
    id: 'pump',
    name: 'Pump',
    href: 'https://pump.fun',
    logoUrl: 'https://dd.dexscreener.com/ds-data/dexes/pumpfun.png',
  },
]

function VenueLogo({ venue }: { venue: Venue }) {
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink font-mono text-[8px] font-semibold text-paper ring-2 ring-paper">
        {venue.name.slice(0, 2).toUpperCase()}
      </span>
    )
  }

  return (
    <img
      src={venue.logoUrl}
      alt={venue.name}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="h-5 w-5 shrink-0 rounded-full bg-paper object-cover ring-2 ring-paper"
    />
  )
}

export function PoweredBy() {
  return (
    <div className="inline-flex flex-wrap items-center justify-center gap-2.5 lg:justify-start">
      <div className="flex items-center -space-x-1.5">
        {VENUES.map((v) => (
          <a
            key={v.id}
            href={v.href}
            target="_blank"
            rel="noopener noreferrer"
            title={v.name}
            aria-label={v.name}
            className="relative transition-transform duration-150 hover:z-10 hover:-translate-y-0.5 hover:scale-110"
          >
            <VenueLogo venue={v} />
          </a>
        ))}
      </div>
      <div className="flex items-center gap-1.5 text-[11.5px] leading-none">
        <span className="font-semibold text-ink">Live Solana DEXs</span>
        <span className="hidden text-mute sm:inline">· Raydium, Orca, Meteora &amp; Pump</span>
      </div>
    </div>
  )
}
