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
