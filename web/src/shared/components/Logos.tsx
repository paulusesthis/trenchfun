import React, { useId } from 'react'
import type { AgentId } from '../data/agents'
import { TrenchMascot } from './TrenchMascot'

/** CoinGecko mark: the gecko head in its brand green. */
export function CoinGeckoLogo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-label="CoinGecko">
      <circle cx="16" cy="16" r="15.5" fill="#8DC63F" />
      <path d="M16 1.5a14.5 14.5 0 0 0-7.6 26.85C9.4 22 11 17.5 14.5 15.4 18.6 13 23.4 14.3 27 17.2 27.8 9 22.5 1.5 16 1.5z" fill="#F9E988" opacity="0.55" />
      <circle cx="20.2" cy="11.2" r="4.4" fill="#fff" />
      <circle cx="20.8" cy="11.2" r="2.1" fill="#0a0a0a" />
      <path d="M8 22.5c3.2 1.6 8.6 1.9 13.5-.6" stroke="#5A8F29" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  )
}

/** Solana mark: three offset bars, drawn monochrome to sit in the black-and-white system. */
export function SolanaLogo({ className = '', color = 'currentColor' }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 32 28" className={className} aria-label="Solana">
      <path d="M6 1h25l-5 6H1z" fill={color} />
      <path d="M1 11h25l5 6H6z" fill={color} />
      <path d="M6 21h25l-5 6H1z" fill={color} />
    </svg>
  )
}

/**
 * TrenchFun mark: sleek freestanding geometric TF monogram (no background box)
 * with forward-leaning precision cuts and a vivid emerald-mint signal bar.
 */
export function TrenchMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Sleek forward-angled top crossbar */}
      <path d="M3.2 4.5H21.4L19.8 8.3H2.2L3.2 4.5Z" fill="currentColor" />
      {/* Forward-leaning vertical stem (overlaps top crossbar by 0.4px to eliminate anti-alias seam) */}
      <path d="M9.2 7.9H13.2L10.4 19.5H6.4L9.2 7.9Z" fill="currentColor" />
      {/* Precision emerald-mint F-bar accent */}
      <path d="M14.1 11.4H20.4L19.1 14.8H12.8L14.1 11.4Z" fill="#0ecb81" />
    </svg>
  )
}

/**
 * Self-running kinetic TrenchFun TF mark used on the Login, Sign Up, and First Trade prompts:
 * the 3 geometric parallelograms gently float, unlock/expand in harmonic precision,
 * flare the emerald F-bar, lock back together, and catch a diagonal specular sheen.
 */
export function AnimatedTrenchMark({
  className = 'h-11 w-11',
  reduced = false,
}: {
  className?: string
  reduced?: boolean
}) {
  const uid = useId().replace(/:/g, '')
  const clipId = `tf-auth-bars-clip-${uid}`
  const sheenId = `tf-auth-sheen-${uid}`

  return (
    <div className={reduced ? '' : 'tf-auth-float'}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={`overflow-visible ${className}`}
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M3.2 4.5H21.4L19.8 8.3H2.2L3.2 4.5Z" />
            <path d="M9.2 7.9H13.2L10.4 19.5H6.4L9.2 7.9Z" />
          </clipPath>
          <linearGradient id={sheenId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.65" />
            <stop offset="58%" stopColor="#14f195" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        <path
          d="M3.2 4.5H21.4L19.8 8.3H2.2L3.2 4.5Z"
          fill="currentColor"
          className={reduced ? '' : 'tf-auth-top'}
        />
        <path
          d="M9.2 7.9H13.2L10.4 19.5H6.4L9.2 7.9Z"
          fill="currentColor"
          className={reduced ? '' : 'tf-auth-stem'}
        />
        {!reduced && (
          <g clipPath={`url(#${clipId})`}>
            <g className="tf-auth-sheen">
              <polygon points="0,2 7,2 2,22 -5,22" fill={`url(#${sheenId})`} />
            </g>
          </g>
        )}
        <path
          d="M14.1 11.4H20.4L19.1 14.8H12.8L14.1 11.4Z"
          fill="#0ecb81"
          className={reduced ? '' : 'tf-auth-fbar'}
        />
      </svg>
    </div>
  )
}

/** Mark + name, for headers and footers. */
export function LogoLockup({ className = '', dark = false }: { className?: string; dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${dark ? 'text-paper' : 'text-ink'} ${className}`}>
      <TrenchMark className="h-[22px] w-[22px] shrink-0" />
      <span className="text-[16px] leading-none tracking-[-0.03em]">
        <span className="font-semibold">Trench</span>
        <span className={dark ? 'font-normal text-paper/55' : 'font-normal text-ink/45'}>Fun</span>
      </span>
    </span>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 1000 150" className={className} aria-label="TrenchFun">
      <text
        x="0"
        y="138"
        textLength="1000"
        lengthAdjust="spacingAndGlyphs"
        fill="currentColor"
        style={{ font: '700 180px Inter, sans-serif', letterSpacing: '-0.04em' }}
      >
        TRENCHFUN
      </text>
    </svg>
  )
}

/** Signature TrenchFun mascot variants for the 3 autonomous AI trading agents. */
export function AgentLogo({ id, className = 'h-7 w-7' }: { id: AgentId; className?: string }) {
  return <TrenchMascot variant={id} className={className} />
}
