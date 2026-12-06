import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { LivePool, RiskLevel } from './coingecko.js'
import { buildTradeAutopsy, type TradeAutopsy } from './autopsy.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '..', 'data')
const SESSIONS_DIR = path.join(DATA_DIR, 'sessions')
const DEFAULT_STATE_FILE = path.join(DATA_DIR, 'portfolio.json')
const MAX_SESSIONS = 500

function normalizeSessionId(raw?: string): string {
  const clean = String(raw || '').trim()
  if (!clean || clean === 'default') return 'default'
  const safe = clean.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
  return safe.length >= 6 ? safe : 'default'
}

function stateFileFor(sessionId: string): string {
  return sessionId === 'default' ? DEFAULT_STATE_FILE : path.join(SESSIONS_DIR, `${sessionId}.json`)
}

export type PaperPosition = {
  symbol: string
  name?: string
  imageUrl?: string | null
  poolAddress: string
  baseTokenAddress: string
  tokens: number
  costSol: number
  entryPrice: number
  entryImpactPct?: number
  entryReserveUsd?: number
  entryRisk?: RiskLevel
  entryGtScore?: number | null
  locked: boolean
  openedAt: string
}

export type ClosedTrade = {
  id: string
  symbol: string
  name?: string
  imageUrl?: string | null
  poolAddress: string
  side: 'buy' | 'sell'
  sizeSol: number
  entryPrice: number
  exitPrice: number
  pnlSol: number
  pnlPct: number
  entryImpactPct?: number
  exitImpactPct?: number
  autopsy?: TradeAutopsy
  closedAt: string
}

export type TradeFillRecord = {
  id: string
  poolAddress: string
  symbol: string
  side: 'buy' | 'sell'
  sol: number
  price: number
  timestamp: number // Unix seconds
}

type PortfolioState = {
  balanceSol: number
  positions: PaperPosition[]
  history: ClosedTrade[]
  fills: TradeFillRecord[]
}

const DEFAULT_STATE: PortfolioState = {
  balanceSol: 100,
  positions: [],
  history: [],
  fills: [],
}

function loadState(sessionId: string): PortfolioState {
  const filePath = stateFileFor(sessionId)
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<PortfolioState>
      if (typeof parsed.balanceSol === 'number' && Array.isArray(parsed.positions)) {
        const positions = parsed.positions
        const history = Array.isArray(parsed.history) ? parsed.history : []
        let fills: TradeFillRecord[] = Array.isArray(parsed.fills) ? parsed.fills : []
        // Backfill markers from existing open positions & closed trades if fills log was empty
        if (fills.length === 0 && (positions.length > 0 || history.length > 0)) {
          const seeded: TradeFillRecord[] = []
          for (const p of positions) {
            const ts = Math.floor((Date.parse(p.openedAt) || Date.now()) / 1000)
            seeded.push({
              id: `seed-buy-${p.poolAddress}-${ts}`,
              poolAddress: p.poolAddress,
              symbol: p.symbol,
              side: 'buy',
              sol: Number(p.costSol.toFixed(2)),
              price: p.entryPrice,
              timestamp: ts,
            })
          }
          for (const h of history) {
            const ts = Math.floor((Date.parse(h.closedAt) || Date.now()) / 1000)
            seeded.push({
              id: `seed-sell-${h.id}`,
              poolAddress: h.poolAddress,
              symbol: h.symbol,
              side: 'sell',
              sol: Number(h.sizeSol.toFixed(2)),
              price: h.exitPrice,
              timestamp: ts,
            })
          }
          fills = seeded.sort((a, b) => a.timestamp - b.timestamp)
        }
        // Backfill past Buy entries into history if existing state only recorded sells
        const hasBuyHistory = history.some((h) => h.side === 'buy')
        let mergedHistory = history
        if (!hasBuyHistory && fills.some((f) => f.side === 'buy')) {
          const buyEntries: ClosedTrade[] = fills
            .filter((f) => f.side === 'buy')
            .map((f) => ({
              id: `hist-${f.id}`,
              symbol: f.symbol,
              poolAddress: f.poolAddress,
              side: 'buy' as const,
              sizeSol: Number(f.sol.toFixed(3)),
              entryPrice: f.price,
              exitPrice: f.price,
              pnlSol: 0,
              pnlPct: 0,
              closedAt: new Date(f.timestamp * 1000).toISOString(),
            }))
          mergedHistory = [...history, ...buyEntries]
            .sort((a, b) => (Date.parse(b.closedAt) || 0) - (Date.parse(a.closedAt) || 0))
            .slice(0, 80)
        }
        return { balanceSol: parsed.balanceSol, positions, history: mergedHistory, fills }
      }
    }
  } catch {
    // Fallback to clean state
  }
  return structuredClone(DEFAULT_STATE)
}

function saveState(sessionId: string, state: PortfolioState) {
  const filePath = stateFileFor(sessionId)
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2))
  } catch {
    // Non-fatal in read-only or ephemeral environments
  }
}

const sessionStates = new Map<string, PortfolioState>()

function ensureSessionState(rawSessionId?: string): { sid: string; state: PortfolioState } {
  const sid = normalizeSessionId(rawSessionId)
  const existing = sessionStates.get(sid)
  if (existing) {
    // Refresh insertion order for simple LRU eviction
    sessionStates.delete(sid)
    sessionStates.set(sid, existing)
    return { sid, state: existing }
  }
  const loaded = loadState(sid)
  sessionStates.set(sid, loaded)
  if (sessionStates.size > MAX_SESSIONS) {
    const oldestKey = sessionStates.keys().next().value
    if (oldestKey && oldestKey !== 'default') {
      sessionStates.delete(oldestKey)
    }
  }
  return { sid, state: loaded }
}

export function getPortfolio(sessionId?: string) {
  return ensureSessionState(sessionId).state
}

export function resetPortfolio(sessionId?: string) {
  const sid = normalizeSessionId(sessionId)
  const fresh = structuredClone(DEFAULT_STATE)
  sessionStates.set(sid, fresh)
  saveState(sid, fresh)
  return fresh
}

export function restorePortfolio(raw: unknown, sessionId?: string): PortfolioState {
  const sid = normalizeSessionId(sessionId)
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<PortfolioState>
  const balanceSol =
    typeof input.balanceSol === 'number' && Number.isFinite(input.balanceSol) && input.balanceSol >= 0 && input.balanceSol <= 1_000_000
      ? Number(input.balanceSol.toFixed(4))
      : 100

  const positions: PaperPosition[] = Array.isArray(input.positions)
    ? input.positions
        .filter(
          (p): p is PaperPosition =>
            Boolean(p) &&
            typeof p.poolAddress === 'string' &&
            p.poolAddress.length > 0 &&
            typeof p.symbol === 'string' &&
            p.symbol.length > 0 &&
            typeof p.tokens === 'number' &&
            Number.isFinite(p.tokens) &&
            p.tokens > 0 &&
            typeof p.costSol === 'number' &&
            Number.isFinite(p.costSol) &&
            p.costSol >= 0 &&
            typeof p.entryPrice === 'number' &&
            Number.isFinite(p.entryPrice) &&
            p.entryPrice > 0,
        )
        .slice(0, 60)
        .map((p) => ({
          symbol: p.symbol,
          name: typeof p.name === 'string' ? p.name : undefined,
          imageUrl: typeof p.imageUrl === 'string' ? p.imageUrl : null,
          poolAddress: p.poolAddress,
          baseTokenAddress: typeof p.baseTokenAddress === 'string' ? p.baseTokenAddress : p.poolAddress,
          tokens: p.tokens,
          costSol: Number(p.costSol.toFixed(4)),
          entryPrice: p.entryPrice,
          entryImpactPct: typeof p.entryImpactPct === 'number' ? p.entryImpactPct : undefined,
          entryReserveUsd: typeof p.entryReserveUsd === 'number' ? p.entryReserveUsd : undefined,
          entryRisk: p.entryRisk,
          entryGtScore: typeof p.entryGtScore === 'number' ? p.entryGtScore : null,
          locked: Boolean(p.locked),
          openedAt: typeof p.openedAt === 'string' ? p.openedAt : new Date().toISOString(),
        }))
    : []

  const history: ClosedTrade[] = Array.isArray(input.history)
    ? input.history
        .filter(
          (h): h is ClosedTrade =>
            Boolean(h) &&
            typeof h.id === 'string' &&
            typeof h.symbol === 'string' &&
            typeof h.poolAddress === 'string' &&
            (h.side === 'buy' || h.side === 'sell'),
        )
        .slice(0, 80)
    : []

  const fills: TradeFillRecord[] = Array.isArray(input.fills)
    ? input.fills
        .filter(
          (f): f is TradeFillRecord =>
            Boolean(f) &&
            typeof f.id === 'string' &&
            typeof f.poolAddress === 'string' &&
            typeof f.symbol === 'string' &&
            (f.side === 'buy' || f.side === 'sell') &&
            typeof f.sol === 'number' &&
            typeof f.price === 'number' &&
            typeof f.timestamp === 'number',
        )
        .slice(-200)
    : []

  const restored: PortfolioState = { balanceSol, positions, history, fills }
  sessionStates.set(sid, restored)
  saveState(sid, restored)
  return restored
}

export function executePaperTrade(params: {
  pool: LivePool
  side: 'buy' | 'sell'
  amountSol: number
  slippagePct: number
  solPriceUsd: number
  sessionId?: string
}) {
  const { pool, side, amountSol, slippagePct, solPriceUsd, sessionId } = params
  const { sid, state } = ensureSessionState(sessionId)
  if (!Number.isFinite(amountSol) || amountSol <= 0) {
    return { ok: false as const, error: 'Order amount must be greater than 0 SOL.' }
  }
  if (solPriceUsd <= 0 || pool.price <= 0) {
    return { ok: false as const, error: 'Live pricing unavailable for this pool.' }
  }

  // Constant-product reserve impact: ΔP / P = ΔSOL / (reserveSOL + ΔSOL)
  const reserveSol = Math.max(1, pool.reserveUsd / 2 / solPriceUsd)
  const impactPct = (amountSol / (reserveSol + amountSol)) * 100
  const feeRate = 0.0025 // 0.25% standard Solana AMM fee

  if (impactPct > slippagePct) {
    return {
      ok: false as const,
      error: `Price impact (${impactPct.toFixed(2)}%) exceeds your ${slippagePct}% slippage limit.`,
    }
  }

  if (side === 'buy') {
    if (amountSol > state.balanceSol) {
      return {
        ok: false as const,
        error: `Insufficient virtual SOL. Available: ${state.balanceSol.toFixed(2)} SOL.`,
      }
    }
    const execPrice = pool.price * (1 + impactPct / 100)
    const tokensBought = ((amountSol * (1 - feeRate)) * solPriceUsd) / execPrice

    state.balanceSol = Number((state.balanceSol - amountSol).toFixed(4))

    const existing = state.positions.find((p) => p.poolAddress === pool.poolAddress)
    if (existing) {
      const totalTokens = existing.tokens + tokensBought
      const totalCost = existing.costSol + amountSol
      existing.entryPrice = ((existing.entryPrice * existing.tokens) + (execPrice * tokensBought)) / totalTokens
      existing.tokens = totalTokens
      existing.costSol = Number(totalCost.toFixed(4))
      existing.entryImpactPct = Math.max(existing.entryImpactPct ?? 0, Number(impactPct.toFixed(2)))
      existing.entryReserveUsd = pool.reserveUsd
      existing.entryRisk = pool.risk
      existing.entryGtScore = pool.gtScore
      existing.name = pool.name || existing.name
      existing.imageUrl = pool.imageUrl ?? existing.imageUrl ?? null
      existing.locked = existing.locked || pool.risk === 'trap'
    } else {
      state.positions.unshift({
        symbol: pool.symbol,
        name: pool.name,
        imageUrl: pool.imageUrl,
        poolAddress: pool.poolAddress,
        baseTokenAddress: pool.baseTokenAddress,
        tokens: tokensBought,
        costSol: Number(amountSol.toFixed(4)),
        entryPrice: execPrice,
        entryImpactPct: Number(impactPct.toFixed(2)),
        entryReserveUsd: pool.reserveUsd,
        entryRisk: pool.risk,
        entryGtScore: pool.gtScore,
        locked: pool.risk === 'trap',
        openedAt: new Date().toISOString(),
      })
    }

    state.history.unshift({
      id: `tx-buy-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      symbol: pool.symbol,
      name: pool.name,
      imageUrl: pool.imageUrl,
      poolAddress: pool.poolAddress,
      side: 'buy',
      sizeSol: Number(amountSol.toFixed(3)),
      entryPrice: execPrice,
      exitPrice: execPrice,
      pnlSol: 0,
      pnlPct: 0,
      entryImpactPct: Number(impactPct.toFixed(2)),
      closedAt: new Date().toISOString(),
    })
    state.history = state.history.slice(0, 80)

    state.fills.push({
      id: `fill-buy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      poolAddress: pool.poolAddress,
      symbol: pool.symbol,
      side: 'buy',
      sol: Number(amountSol.toFixed(2)),
      price: execPrice,
      timestamp: Math.floor(Date.now() / 1000),
    })
    state.fills = state.fills.slice(-200)

    saveState(sid, state)
    return {
      ok: true as const,
      trapped: false,
      impactPct,
      execPrice,
      tokens: tokensBought,
      message: `Bought ${fmtQty(tokensBought)} ${pool.symbol} for ${amountSol} SOL (${impactPct.toFixed(2)}% impact).`,
      portfolio: state,
    }
  }

  // SELL
  const idx = state.positions.findIndex((p) => p.poolAddress === pool.poolAddress)
  if (idx === -1) {
    return { ok: false as const, error: `You have no open ${pool.symbol} position to sell.` }
  }
  const pos = state.positions[idx]

  // Honeypot trap physics: lock sell when GT Security / pool risk flagged as trap
  if (pos.locked || pool.risk === 'trap') {
    pos.locked = true
    saveState(sid, state)
    return {
      ok: false as const,
      trapped: true,
      lockedSol: pos.costSol,
      symbol: pool.symbol,
      gtScore: pool.gtScore,
      buysH1: pool.buysH1,
      sellsH1: pool.sellsH1,
      liq: pool.liq,
      error: `HONEYPOT TRIGGERED on ${pool.symbol}: contract restrictions locked your ${pos.costSol.toFixed(2)} SOL exit. You just saved real SOL by learning this here.`,
    }
  }

  const currentValSol = (pos.tokens * pool.price) / solPriceUsd
  const sellRatio = Math.min(1, amountSol / Math.max(0.0001, currentValSol))
  const tokensToSell = pos.tokens * sellRatio
  const costSold = pos.costSol * sellRatio
  const execPrice = pool.price * (1 - impactPct / 100)
  const solOut = ((tokensToSell * execPrice) / solPriceUsd) * (1 - feeRate)
  const pnlSol = solOut - costSold
  const pnlPct = costSold > 0 ? (pnlSol / costSold) * 100 : 0
  const holdSeconds = Math.max(1, Math.round((Date.now() - Date.parse(pos.openedAt || new Date().toISOString())) / 1000))

  const autopsy = buildTradeAutopsy({
    symbol: pool.symbol,
    sizeSol: costSold,
    pnlSol,
    pnlPct,
    entryImpactPct: pos.entryImpactPct ?? 0.5,
    exitImpactPct: Number(impactPct.toFixed(2)),
    entryReserveUsd: pos.entryReserveUsd ?? pool.reserveUsd,
    entryRisk: pos.entryRisk ?? pool.risk,
    entryGtScore: pos.entryGtScore ?? pool.gtScore,
    holdSeconds,
  })

  state.balanceSol = Number((state.balanceSol + solOut).toFixed(4))

  if (sellRatio >= 0.99) {
    state.positions.splice(idx, 1)
  } else {
    pos.tokens -= tokensToSell
    pos.costSol = Number((pos.costSol - costSold).toFixed(4))
  }

  const closedTrade: ClosedTrade = {
    id: `tx-${Date.now()}`,
    symbol: pool.symbol,
    name: pool.name || pos.name,
    imageUrl: pool.imageUrl ?? pos.imageUrl ?? null,
    poolAddress: pool.poolAddress,
    side: 'sell',
    sizeSol: Number(costSold.toFixed(3)),
    entryPrice: pos.entryPrice,
    exitPrice: execPrice,
    pnlSol: Number(pnlSol.toFixed(3)),
    pnlPct: Number(pnlPct.toFixed(1)),
    entryImpactPct: pos.entryImpactPct ?? 0.5,
    exitImpactPct: Number(impactPct.toFixed(2)),
    autopsy,
    closedAt: new Date().toISOString(),
  }

  state.history.unshift(closedTrade)
  state.history = state.history.slice(0, 80)

  state.fills.push({
    id: `fill-sell-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    poolAddress: pool.poolAddress,
    symbol: pool.symbol,
    side: 'sell',
    sol: Number(costSold.toFixed(2)),
    price: execPrice,
    timestamp: Math.floor(Date.now() / 1000),
  })
  state.fills = state.fills.slice(-200)

  saveState(sid, state)
  return {
    ok: true as const,
    trapped: false,
    impactPct,
    execPrice,
    solOut,
    pnlSol,
    pnlPct: Number(pnlPct.toFixed(1)),
    autopsy,
    closedTrade,
    message: `Sold ${pool.symbol} for ${solOut.toFixed(3)} SOL (${pnlSol >= 0 ? '+' : ''}${pnlSol.toFixed(3)} SOL) · Risk IQ ${autopsy.riskIq}/100.`,
    portfolio: state,
  }
}

function fmtQty(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return Math.round(n).toLocaleString('en-US')
  return n.toFixed(n >= 1 ? 2 : 4)
}
