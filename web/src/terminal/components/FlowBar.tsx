import React from 'react'

/** Real 1h buy vs sell transaction pressure from CoinGecko. */
export function FlowBar({ buysH1, sellsH1 }: { buysH1: number; sellsH1: number }) {
  const total = buysH1 + sellsH1
  const buysPct = total > 0 ? Math.round((buysH1 / total) * 100) : 50
  const sellsPct = 100 - buysPct

  return (
    <div className="border-t border-line px-4 py-2.5">
      <div className="flex items-center justify-between text-[11.5px] tabular">
        <span className="font-semibold text-[#0b9e63]">
          Buys {buysPct}% <span className="font-normal text-mute">({buysH1})</span>
        </span>
        <span className="font-semibold text-[#e02d46]">
          <span className="font-normal text-mute">({sellsH1}) </span>Sells {sellsPct}%
        </span>
      </div>
      <div className="mt-1.5 flex h-1.5 gap-[2px] overflow-hidden rounded-full bg-wash">
        <span
          className="h-full rounded-l-full bg-[#0ecb81] transition-[width] duration-300 ease-out"
          style={{ width: `${buysPct}%` }}
        />
        <span className="h-full flex-1 rounded-r-full bg-[#f6465d]" />
      </div>
    </div>
  )
}
