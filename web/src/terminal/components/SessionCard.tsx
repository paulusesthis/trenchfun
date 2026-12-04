import React from 'react'

import { Sparkline } from '../../shared/components/Sparkline'

/** How today is going: the paper P&L and where it puts you this season. */
export function SessionCard() {
  return (
    <div className="rounded-xl border border-rule bg-panel p-4">
      <div className="flex items-center justify-between text-[11px] text-dim">
        <span>Today's P&L</span>
        <span>Season 3</span>
      </div>
      <div className="mt-1 flex items-end justify-between gap-4">
        <div>
          <div className="font-mono text-xl font-medium text-signal tabular">+4.82 SOL</div>
          <div className="font-mono text-[11px] text-dim tabular">+4.8% on 100 SOL</div>
        </div>
        <Sparkline values={[0, -0.4, 0.3, 1.1, 0.8, 2.2, 1.9, 3.4, 4.1, 4.82]} dark className="h-10 w-28" />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-rule pt-3">
        {[
          ['Trades', '11'],
          ['Win rate', '64%'],
          ['Rank', '#412'],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-[10px] text-dim">{k}</dt>
            <dd className="mt-0.5 font-mono text-[13px] tabular">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
