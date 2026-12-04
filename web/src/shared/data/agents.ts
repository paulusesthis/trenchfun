export type AgentId = 'quant' | 'degen' | 'whale'

export type Agent = {
  id: AgentId
  name: string
  style: string
  status: 'In position' | 'Scanning' | 'Exiting'
  pnl: number
  pnlPct: number
  winRate: number
  trades: number
  balance: number
  positions: { symbol: string; pnl: number }[]
  curve: number[]
  glyph: string
}

export const AGENTS: Agent[] = [
  {
    id: 'quant',
    name: 'The Quant',
    style: 'Buys only when liquidity, holder spread and volume clear strict thresholds. Small size, many trades.',
    status: 'In position',
    pnl: 12.41,
    pnlPct: 12.4,
    winRate: 68,
    trades: 214,
    balance: 112.41,
    positions: [
      { symbol: 'SHOVL', pnl: 3.1 },
      { symbol: 'MOLE', pnl: 8.4 },
    ],
    curve: [0, 0.8, 1.4, 1.1, 2.6, 3.9, 4.4, 5.8, 6.1, 7.9, 9.2, 10.4, 11.8, 12.41],
    glyph: 'Q',
  },
  {
    id: 'degen',
    name: 'The Momentum Degen',
    style: 'Chases fresh mints with accelerating buy pressure. Big swings, fast exits, frequently wrong.',
    status: 'Scanning',
    pnl: 7.86,
    pnlPct: 7.9,
    winRate: 41,
    trades: 388,
    balance: 107.86,
    positions: [{ symbol: 'GRUB', pnl: 28.6 }],
    curve: [0, 4.2, -2.1, 6.8, 1.3, -3.9, 5.5, 11.2, 2.4, 9.7, 4.1, 13.6, 6.2, 7.86],
    glyph: 'M',
  },
  {
    id: 'whale',
    name: 'The Whale Shadower',
    style: 'Follows wallets that moved more than 50 SOL into a pool, entering one slot behind them.',
    status: 'In position',
    pnl: -2.13,
    pnlPct: -2.1,
    winRate: 52,
    trades: 96,
    balance: 97.87,
    positions: [
      { symbol: 'WAGMI', pnl: -6.2 },
      { symbol: 'PAXG', pnl: 0.4 },
      { symbol: 'GRUB', pnl: 14.1 },
    ],
    curve: [0, 1.2, 2.8, 2.1, 0.6, -0.8, 1.4, 0.2, -1.9, -0.6, -2.8, -1.4, -2.6, -2.13],
    glyph: 'W',
  },
]

export const AGENT_BY_ID: Record<AgentId, Agent> = Object.fromEntries(AGENTS.map((a) => [a.id, a])) as Record<AgentId, Agent>
