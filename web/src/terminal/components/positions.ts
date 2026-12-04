export type Position = {
  pair: string
  size: string
  entry: string
  mark: string
  pnl: string
  pnlPct: string
  up: boolean
  locked?: boolean
  when?: string
}

export const POSITIONS: Position[] = [
  { pair: 'GRUB', size: '2.00 SOL', entry: '0.003210', mark: '0.004127', pnl: '+0.57 SOL', pnlPct: '+28.6%', up: true },
  { pair: 'MOLE', size: '5.00 SOL', entry: '0.000201', mark: '0.000318', pnl: '+2.91 SOL', pnlPct: '+58.2%', up: true },
  { pair: 'FREEZ', size: '1.50 SOL', entry: '0.000412', mark: '0.000880', pnl: '+1.34 SOL', pnlPct: '+89.4%', up: true, locked: true },
]

export const HISTORY: Position[] = [
  { pair: 'RUGZ', size: '3.00 SOL', entry: '0.008800', mark: '0.000014', pnl: '−2.99 SOL', pnlPct: '−99.8%', up: false, when: '2h ago' },
  { pair: 'SHOVL', size: '4.00 SOL', entry: '0.002050', mark: '0.002310', pnl: '+0.51 SOL', pnlPct: '+12.7%', up: true, when: '5h ago' },
  { pair: 'BONKR', size: '1.00 SOL', entry: '0.000094', mark: '0.000071', pnl: '−0.24 SOL', pnlPct: '−24.5%', up: false, when: 'Yesterday' },
]
