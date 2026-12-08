export type AgentId = 'quant' | 'degen' | 'whale'

export type AgentMeta = {
  id: AgentId
  name: string
  glyph: string
}

export const AGENTS: AgentMeta[] = [
  { id: 'quant', name: 'The Quant', glyph: 'Q' },
  { id: 'degen', name: 'The Momentum Degen', glyph: 'M' },
  { id: 'whale', name: 'The Whale Shadower', glyph: 'W' },
]
