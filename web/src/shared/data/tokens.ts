export type Token = {
  symbol: string
  name: string
  price: number
  change: number
  mcap: string
  liq: string
  vol: string
  age: string
  dex: string
  risk: 'clean' | 'caution' | 'trap'
  holders: number
  spark: number[]
}

export const TOKENS: Token[] = [
  { symbol: 'GRUB', name: 'Grubstake', price: 0.004127, change: 184.2, mcap: '$412K', liq: '$38.4K', vol: '$1.9M', age: '14m', dex: 'Raydium', risk: 'caution', holders: 812, spark: [1, 2, 2, 4, 7, 6, 9, 12, 10, 14] },
  { symbol: 'MOLE', name: 'Trench Mole', price: 0.000318, change: 42.7, mcap: '$318K', liq: '$22.1K', vol: '$640K', age: '38m', dex: 'Pump', risk: 'clean', holders: 1204, spark: [4, 5, 4, 6, 6, 7, 8, 7, 9, 10] },
  { symbol: 'RUGZ', name: 'Totally Safe', price: 0.01994, change: 612.5, mcap: '$1.99M', liq: '$9.8K', vol: '$3.4M', age: '6m', dex: 'Raydium', risk: 'trap', holders: 96, spark: [1, 1, 2, 3, 5, 8, 13, 17, 22, 30] },
  { symbol: 'BONKR', name: 'Bonker', price: 0.000071, change: -23.4, mcap: '$71K', liq: '$14.0K', vol: '$212K', age: '1h', dex: 'Orca', risk: 'clean', holders: 540, spark: [9, 8, 9, 7, 6, 6, 5, 4, 5, 4] },
  { symbol: 'SHOVL', name: 'Shovel', price: 0.00231, change: 12.9, mcap: '$2.31M', liq: '$184K', vol: '$880K', age: '2d', dex: 'Meteora', risk: 'clean', holders: 6420, spark: [5, 6, 5, 6, 7, 6, 7, 8, 7, 8] },
  { symbol: 'WAGMI', name: 'We Are Gonna', price: 0.0614, change: -8.1, mcap: '$4.8M', liq: '$402K', vol: '$1.1M', age: '9d', dex: 'Orca', risk: 'clean', holders: 11840, spark: [8, 9, 8, 8, 7, 7, 8, 7, 7, 6] },
  { symbol: 'USTB', name: 'Superstate T-Bill', price: 10.412, change: 0.02, mcap: '$162M', liq: '$8.2M', vol: '$2.4M', age: '1y', dex: 'Orca', risk: 'clean', holders: 3120, spark: [5, 5, 5, 5, 5, 5, 5, 5, 5, 6] },
  { symbol: 'PAXG', name: 'Pax Gold', price: 2648.2, change: 0.84, mcap: '$540M', liq: '$3.1M', vol: '$5.8M', age: '2y', dex: 'Raydium', risk: 'clean', holders: 8410, spark: [5, 5, 6, 5, 6, 6, 6, 7, 6, 7] },
  { symbol: 'OUSG', name: 'Ondo Short-Term Treasuries', price: 109.31, change: 0.01, mcap: '$94M', liq: '$2.6M', vol: '$740K', age: '1y', dex: 'Orca', risk: 'clean', holders: 1890, spark: [5, 5, 5, 5, 5, 5, 6, 6, 6, 6] },
  { symbol: 'AAPLx', name: 'Apple xStock', price: 229.4, change: -1.32, mcap: '$21M', liq: '$1.4M', vol: '$3.2M', age: '4mo', dex: 'Raydium', risk: 'clean', holders: 4210, spark: [7, 7, 8, 7, 6, 6, 5, 6, 5, 5] },
  { symbol: 'FREEZ', name: 'Icebox', price: 0.00088, change: 96.3, mcap: '$88K', liq: '$6.2K', vol: '$410K', age: '22m', dex: 'Pump', risk: 'trap', holders: 64, spark: [2, 3, 3, 4, 6, 7, 8, 9, 11, 12] },
]

const SUBSCRIPT_DIGITS = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉']

function toSubscript(n: number): string {
  return String(n)
    .split('')
    .map((ch) => SUBSCRIPT_DIGITS[Number(ch)] ?? ch)
    .join('')
}

/**
 * Formats USD token prices cleanly, collapsing 3+ leading fractional zeros
 * into compact subscript notation (e.g. 0.00004127 -> $0.0₄4127).
 */
export function fmtPrice(p: number): string {
  if (!Number.isFinite(p) || p <= 0) return '$0.00'
  if (p >= 100) return `$${p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  if (p >= 1) return `$${p.toFixed(3)}`
  if (p >= 0.01) return `$${p.toFixed(4)}`
  if (p >= 0.001) return `$${p.toFixed(5)}`

  const [mantissa, expStr] = p.toExponential(3).split('e')
  const exp = Number(expStr)
  const zeros = Math.max(0, -exp - 1)
  const sig = mantissa.replace('.', '').replace(/0+$/, '') || '0'
  if (zeros >= 3) {
    return `$0.0${toSubscript(zeros)}${sig}`
  }
  return `$${p.toFixed(6)}`
}

/** Formats small SOL-denominated token prices using the same compact subscript notation. */
export function fmtPriceSol(sol: number): string {
  if (!Number.isFinite(sol) || sol <= 0) return '0 SOL'
  if (sol >= 1) return `${sol.toFixed(3)} SOL`
  if (sol >= 0.01) return `${sol.toFixed(4)} SOL`
  if (sol >= 0.001) return `${sol.toFixed(5)} SOL`

  const [mantissa, expStr] = sol.toExponential(2).split('e')
  const exp = Number(expStr)
  const zeros = Math.max(0, -exp - 1)
  const sig = mantissa.replace('.', '').replace(/0+$/, '') || '0'
  if (zeros >= 3) {
    return `0.0${toSubscript(zeros)}${sig} SOL`
  }
  return `${sol.toFixed(6)} SOL`
}

export function fmtChange(c: number) {
  return `${c >= 0 ? '+' : ''}${c.toFixed(c >= 100 || c <= -100 ? 0 : 1)}%`
}
