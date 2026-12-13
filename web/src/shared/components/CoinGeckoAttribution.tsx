import React from 'react'

export const COINGECKO_API_URL =
  'https://www.coingecko.com/en/api/?utm_source=trenchfun&utm_medium=referral'

export const COINGECKO_HOME_URL =
  'https://www.coingecko.com/?utm_source=trenchfun&utm_medium=referral'

export type CoinGeckoLogoPrefix =
  | 'On-chain data provided by'
  | 'On-chain data powered by'
  | 'Data powered by'
  | 'Price data provided by'

export type CoinGeckoTextPreset = 'api' | 'price' | 'data'

type Props = {
  /** 'logo' renders the official CoinGecko API combination mark with manual prefix text; 'text' renders hyperlinked text attribution. */
  variant?: 'logo' | 'text'
  /** Approved prefix text placed manually next to the official CoinGecko API logo (Inter sans-serif). */
  prefix?: CoinGeckoLogoPrefix
  /** Approved text attribution preset when variant="text". */
  textPreset?: CoinGeckoTextPreset
  /** Switches between the official Moon Night (light bg) and White (dark bg) Brand Kit SVGs. */
  dark?: boolean
  className?: string
}

/**
 * Official CoinGecko API attribution following https://brand.coingecko.com/resources/attribution-guide
 * - Uses unmodified Brand Kit SVG lockups (light/dark) at >= 120px width with >= "o" clearspace
 * - Hyperlinks directly to CoinGecko API with referral UTM parameters
 * - Uses Inter sans-serif text >= 11px for manual prefix / text attribution
 */
export function CoinGeckoAttribution({
  variant = 'logo',
  prefix = 'On-chain data provided by',
  textPreset = 'api',
  dark = false,
  className = '',
}: Props) {
  if (variant === 'text') {
    const linkClass = dark
      ? 'font-medium text-paper/90 underline decoration-white/25 underline-offset-2 transition-colors hover:text-paper hover:decoration-white/60'
      : 'font-medium text-ink underline decoration-black/25 underline-offset-2 transition-colors hover:decoration-ink'

    return (
      <span
        className={`inline-flex flex-wrap items-center gap-1 font-sans text-[11.5px] leading-snug ${
          dark ? 'text-dim' : 'text-mute'
        } ${className}`}
      >
        {textPreset === 'price' ? (
          <>
            <span>Price data by</span>
            <a
              href={COINGECKO_HOME_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              CoinGecko
            </a>
          </>
        ) : textPreset === 'data' ? (
          <>
            <span>Data provided by</span>
            <a
              href={COINGECKO_HOME_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              CoinGecko
            </a>
          </>
        ) : (
          <>
            <span>Powered by</span>
            <a
              href={COINGECKO_API_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={linkClass}
            >
              CoinGecko API
            </a>
          </>
        )}
      </span>
    )
  }

  return (
    <div
      className={`inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 font-sans text-[10px] leading-none sm:justify-start sm:gap-x-2.5 sm:gap-y-1 sm:text-[11.5px] ${
        dark ? 'text-dim' : 'text-mute'
      } ${className}`}
    >
      <span className="font-normal whitespace-nowrap">{prefix}</span>
      <a
        href={COINGECKO_API_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="CoinGecko API"
        className="inline-flex shrink-0 items-center py-0.5 transition-transform duration-150 hover:scale-[1.015] focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 sm:py-1"
      >
        <img
          src={dark ? '/brand/coingecko-api-dark.svg' : '/brand/coingecko-api-light.svg'}
          alt="CoinGecko API"
          width={121}
          height={22}
          loading="lazy"
          decoding="async"
          className="block h-[16px] w-auto shrink-0 select-none sm:h-[22px]"
        />
      </a>
    </div>
  )
}
