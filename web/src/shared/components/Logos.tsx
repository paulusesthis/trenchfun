import React from 'react'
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
