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
      <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-ink font-mono text-[8px] font-semibold text-paper">
        {venue.name.slice(0, 2).toUpperCase()}
      </span>
    )
  }

  return (
    <img
      src={venue.logoUrl}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="h-4 w-4 shrink-0 rounded-full object-cover ring-1 ring-black/[0.08]"
    />
  )
}

export function PoweredBy() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 lg:justify-start">
      <span className="text-[11px] font-medium text-mute">Live pools across</span>
      {VENUES.map((v) => (
        <a
          key={v.id}
          href={v.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold tracking-[-0.015em] text-ink/80 transition-colors hover:text-ink"
        >
          <VenueLogo venue={v} />
          <span>{v.name}</span>
        </a>
      ))}
    </div>
  )
}
