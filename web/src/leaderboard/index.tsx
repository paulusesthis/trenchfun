import React from 'react'

import { LeaderboardAnimation } from './components/LeaderboardAnimation'

export default function Leaderboard() {
  return (
    <main className="flex min-h-[calc(100dvh-64px)] items-center justify-center bg-paper px-5 py-12 text-ink">
      <div className="mx-auto flex w-full max-w-[440px] flex-col items-center text-center">
        <LeaderboardAnimation />

        <h1 className="mt-6 text-[28px] leading-[1.12] font-bold tracking-[-0.03em] text-ink sm:text-[34px]">
          Leaderboard coming soon
        </h1>

        <p className="mt-2.5 max-w-[330px] text-[14px] leading-[1.55] text-mute">
          Season rankings, verified paper P&amp;L, and USDC rewards for the sharpest traders.
        </p>
      </div>
    </main>
  )
}
