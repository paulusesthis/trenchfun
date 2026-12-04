import type { LivePool } from '../api/trenchApi'

const WSOL_MINT = 'So11111111111111111111111111111111111111112'

/**
 * Resolves a live CoinGecko Solana pool + DEX name to the real tradeable URL
 * on that DEX (falling back to Jupiter Swap or GeckoTerminal).
 */
export function getDexTradeUrl(pool: Pick<LivePool, 'dex' | 'poolAddress' | 'baseTokenAddress'>): string {
  const dex = pool.dex.toLowerCase()
  const mint = encodeURIComponent(pool.baseTokenAddress || '')
  const poolAddr = encodeURIComponent(pool.poolAddress || '')

  if (dex.includes('pump')) {
    return mint ? `https://pump.fun/coin/${mint}` : `https://www.geckoterminal.com/solana/pools/${poolAddr}`
  }

  if (dex.includes('raydium')) {
    return mint
      ? `https://raydium.io/swap/?inputMint=sol&outputMint=${mint}`
      : `https://www.geckoterminal.com/solana/pools/${poolAddr}`
  }

  if (dex.includes('orca') || dex.includes('whirlpool')) {
    return mint
      ? `https://www.orca.so/?tokenIn=${WSOL_MINT}&tokenOut=${mint}`
      : `https://www.geckoterminal.com/solana/pools/${poolAddr}`
  }

  if (dex.includes('meteora')) {
    if (poolAddr) {
      if (dex.includes('dlmm')) return `https://app.meteora.ag/dlmm/${poolAddr}`
      if (dex.includes('damm')) return `https://app.meteora.ag/dammv2/${poolAddr}`
      return `https://app.meteora.ag/pools/${poolAddr}`
    }
    return mint ? `https://jup.ag/swap/SOL-${mint}` : 'https://app.meteora.ag'
  }

  if (dex.includes('fluxbeam')) {
    return mint
      ? `https://fluxbeam.xyz/app/swap?in=${WSOL_MINT}&out=${mint}`
      : `https://www.geckoterminal.com/solana/pools/${poolAddr}`
  }

  if (dex.includes('saros')) {
    return mint
      ? `https://dex.saros.xyz/swap?inputMint=${WSOL_MINT}&outputMint=${mint}`
      : `https://www.geckoterminal.com/solana/pools/${poolAddr}`
  }

  if (mint) {
    return `https://jup.ag/swap/SOL-${mint}`
  }

  return `https://www.geckoterminal.com/solana/pools/${poolAddr}`
}
