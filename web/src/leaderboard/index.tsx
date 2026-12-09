import React, { useEffect, useId, useState } from 'react'

import { LeaderboardAnimation } from './components/LeaderboardAnimation'

function TitleCrown() {
  const uid = useId().replace(/:/g, '')
  const goldId = `lb-tc-gold-${uid}`
  return (
    <svg
      viewBox="0 0 36 26"
      className="h-[22px] w-[30px] sm:h-[26px] sm:w-[36px]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="55%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <path
        d="M4 21 L7 8 L14 14 L18 4 L22 14 L29 8 L32 21 C32 22.3 31 23 29.6 23 H6.4 C5 23 4 22.3 4 21 Z"
        fill={`url(#${goldId})`}
        stroke="#0a0a0a"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="16.5" r="2" fill="#ffffff" />
      <circle cx="11.5" cy="17.5" r="1.2" fill="#0a0a0a" opacity="0.22" />
      <circle cx="24.5" cy="17.5" r="1.2" fill="#0a0a0a" opacity="0.22" />
    </svg>
  )
}

export default function Leaderboard() {
  const [tabVisible, setTabVisible] = useState(() => (typeof document !== 'undefined' ? !document.hidden : true))

  useEffect(() => {
    const onVis = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  return (
    <main
      className={`flex min-h-[calc(100dvh-64px)] items-center justify-center bg-paper px-5 py-12 text-ink ${
        tabVisible ? '' : 'lb-paused'
      }`}
    >
      <div className="mx-auto flex w-full max-w-[460px] flex-col items-center text-center">
        <LeaderboardAnimation />

        <h1
          style={{ fontFamily: 'var(--font-wallet)' }}
          className="mt-7 flex flex-col items-center"
        >
          <span className="text-[40px] leading-[1.02] font-bold tracking-[-0.045em] text-ink sm:text-[50px]">
            <span className="relative inline-block">
              <span className="lb-title-crown pointer-events-none absolute -top-[16px] -left-[12px] origin-bottom sm:-top-[20px] sm:-left-[15px]">
                <TitleCrown />
              </span>
              L
            </span>
            eaderboard
          </span>
          <span className="mt-1 text-[23px] leading-[1.15] font-semibold tracking-[-0.03em] text-ink/35 sm:text-[28px]">
            coming soon<span className="text-[#0ecb81]">.</span>
          </span>
        </h1>

        <p className="mt-3.5 max-w-[320px] text-[14px] leading-[1.58] tracking-[-0.005em] text-mute">
          Season rankings, verified paper P&amp;L, and USDC rewards for the sharpest traders.
        </p>
      </div>
    </main>
  )
}
