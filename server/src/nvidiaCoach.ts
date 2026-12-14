import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  fmtAgeLong,
  type LivePool,
  type OhlcvCandle,
  type PoolTrade,
  type TokenHealth,
  type TokenHolder,
} from './coingecko.js'
import type { TradeAutopsy } from './autopsy.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions'
const DEFAULT_NVIDIA_MODEL = 'meta/llama-3.3-70b-instruct'

const CHAT_FALLBACK_MODELS = [
  'meta/llama-3.3-70b-instruct',
  'nvidia/llama-3.1-nemotron-70b-instruct',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
]

const FAST_FALLBACK_MODELS = [
  'meta/llama-3.3-70b-instruct',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'meta/llama-3.1-8b-instruct',
]

/** Cleans single-line model text (for floating speech bubbles, autopsy tips, and bot logs). */
function cleanSingleLineText(raw: string | null | undefined): string {
  if (!raw) return ''
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\[\[(?:ACTION|TONE):[^\]]*\]\]?/gi, '')
    .replace(/\s*[\u2014\u2013]\s*/g, ', ')
    .replace(/\s*--\s*/g, ', ')
    .replace(/,\s*,+/g, ',')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ')
}

/** Cleans multi-paragraph conversational prose (preserving paragraphs, bold, and short bullet lists). */
function cleanCoachProse(raw: string | null | undefined): string {
  if (!raw) return ''
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\[\[(?:ACTION|TONE):[^\]]*\]\]?/gi, '')
    .replace(/\[\[[^\]]*$/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]*[\u2014\u2013][ \t]*/g, ', ')
    .replace(/[ \t]+--[ \t]+/g, ', ')
    .replace(/,\s*,+/g, ',')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .replace(/^["']|["']$/g, '')
}

/** Strips any in-progress control tags during live token streaming so raw [[ACTION... never flashes. */
function cleanStreamingChunk(accumulated: string): string {
  return accumulated
    .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '')
    .replace(/\s*\[\[(?:ACTION|TONE)[\s\S]*$/i, '')
    .replace(/\s*\[$/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]*[\u2014\u2013][ \t]*/g, ', ')
    .replace(/[ \t]+--[ \t]+/g, ', ')
    .replace(/\n{3,}/g, '\n\n')
    .trimStart()
}

function readEnvKey(name: string): string {
  if (process.env[name]?.trim()) return process.env[name]!.trim()
  const candidates = [
    path.resolve(__dirname, '..', '..', '.env'),
    path.resolve(__dirname, '..', '..', 'web', '.env'),
    path.resolve(__dirname, '..', '.env'),
  ]
  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue
    const raw = fs.readFileSync(filePath, 'utf8')
    const re = new RegExp(`^${name}=(.+)$`, 'm')
    const match = raw.match(re)
    if (match?.[1]) {
      const val = match[1].trim().replace(/^["']|["']$/g, '')
      if (val) {
        process.env[name] = val
        return val
      }
    }
  }
  return ''
}

export function isNvidiaConfigured(): boolean {
  return Boolean(readEnvKey('NVIDIA_API_KEY'))
}

export function getNvidiaModel(): string {
  return readEnvKey('NVIDIA_MODEL') || DEFAULT_NVIDIA_MODEL
}

function getModelCandidates(tier: 'chat' | 'fast'): string[] {
  if (tier === 'fast') {
    const fastOverride = readEnvKey('NVIDIA_FAST_MODEL')
    const list = fastOverride ? [fastOverride, ...FAST_FALLBACK_MODELS] : [...FAST_FALLBACK_MODELS]
    return Array.from(new Set(list.filter(Boolean)))
  }
  const configured = readEnvKey('NVIDIA_MODEL')
  const list = configured ? [configured, ...CHAT_FALLBACK_MODELS] : [...CHAT_FALLBACK_MODELS]
  return Array.from(new Set(list.filter(Boolean)))
}

function supportsThinkingKwarg(model: string): boolean {
  const lower = model.toLowerCase()
  return lower.includes('nemotron-3') || lower.includes('qwen3') || lower.includes('deepseek')
}

async function callNvidiaChat(params: {
  apiKey: string
  tier: 'chat' | 'fast'
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
  temperature: number
  maxTokens: number
  timeoutMs: number
  topP?: number
}): Promise<{ content: string; model: string } | null> {
  const candidates = getModelCandidates(params.tier)

  for (const model of candidates) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), params.timeoutMs)

    try {
      const payload: Record<string, unknown> = {
        model,
        messages: params.messages,
        temperature: params.temperature,
        top_p: params.topP ?? 0.85,
        max_tokens: params.maxTokens,
      }
      if (supportsThinkingKwarg(model)) {
        payload.chat_template_kwargs = { enable_thinking: false }
      }

      const res = await fetch(NVIDIA_API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })
      clearTimeout(timer)

      if (!res.ok) {
        const errBody = await res.text().catch(() => '')
        console.warn(`[Pip/NVIDIA] ${model} failed (${res.status}): ${errBody.slice(0, 180)}`)
        continue
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const content = data.choices?.[0]?.message?.content?.trim()
      if (content) {
        return { content, model }
      }
    } catch (err) {
      clearTimeout(timer)
      const reason = err instanceof Error ? err.message : 'unknown error'
      console.warn(`[Pip/NVIDIA] ${model} request error: ${reason}`)
    }
  }

  return null
}

export type CoachWalletSummary = {
  balanceSol: number
  openPositionsCount: number
  otherOpenSymbols: string[]
  closedTradesCount: number
  winRatePct: number
  avgImpactPct: number
  dnaTitle: string
  recentClosed?: Array<{ symbol: string; pnlSol: number; pnlPct: number }>
  recentOnThisPool?: Array<{ side: 'buy' | 'sell'; sizeSol: number; pnlSol: number; pnlPct: number; agoMins: number }>
  realizedPnlSol?: number
}

export type ArenaAlternative = {
  symbol: string
  dex: string
  liq: string
  change: number
  buyPct: number
  risk: string
}

export type CoachChatInput = {
  question: string
  pool: LivePool
  solPriceUsd: number
  solChange24h?: number
  orderSol: number
  orderImpactPct: number
  top10Pct: number | null
  tokenHealth?: TokenHealth | null
  topHolders?: TokenHolder[]
  arenaAlternatives?: ArenaAlternative[]
  position?: {
    costSol: number
    valueSol: number
    pnlSol: number
    pnlPct: number
    entryPrice: number
    locked: boolean
  } | null
  recentCandles?: OhlcvCandle[]
  recentTrades?: PoolTrade[]
  walletSummary?: CoachWalletSummary
  botContext?: string
  recentHistory?: Array<{ role: 'user' | 'assistant'; content: string }>
}

export type CoachChatOutput = {
  text: string
  tone: 'neutral' | 'good' | 'warn' | 'danger'
  provider: 'nvidia' | 'fallback'
  model: string
  action?:
    | { label: string; kind: 'set_size'; sol: number }
    | { label: string; kind: 'quick_sell'; pct: number }
    | { label: string; kind: 'open_agents' }
}

function getPoolDangerState(
  pool: LivePool,
  tokenHealth?: TokenHealth | null,
  position?: CoachChatInput['position'],
) {
  const isDrained = pool.reserveUsd < 500 || Boolean(tokenHealth?.rugged)
  const hasActiveSells = pool.sellsH1 >= 3
  const isHoneypot =
    !hasActiveSells &&
    (pool.risk === 'trap' ||
      tokenHealth?.risk === 'trap' ||
      Boolean(position?.locked) ||
      (pool.buysH1 >= 25 && pool.sellsH1 === 0))
  const isTrap = isDrained || isHoneypot
  return { isDrained, isHoneypot, isTrap }
}

function safeSolForImpact(reserveUsd: number, solPx: number, targetPct: number): number {
  if (!Number.isFinite(reserveUsd) || reserveUsd < 500) return 0
  const reserveSol = reserveUsd / 2 / Math.max(1, solPx)
  const ratio = targetPct / 100
  const raw = (reserveSol * ratio) / Math.max(0.01, 1 - ratio)
  return Math.max(0.05, Number(Math.min(25, raw).toFixed(2)))
}

function fmtUsdPrice(px: number): string {
  if (!Number.isFinite(px) || px <= 0) return '$0'
  if (px >= 1) return `$${px.toFixed(4)}`
  if (px >= 0.01) return `$${px.toFixed(5)}`
  return `$${px.toPrecision(4)}`
}

/** Computes a lightweight 14-period Wilder RSI from sorted candles. */
function computeRsi14(candles: OhlcvCandle[]): number | null {
  if (candles.length < 8) return null
  const period = Math.min(14, candles.length - 1)
  const slice = candles.slice(-(period + 1))
  let gains = 0
  let losses = 0
  for (let i = 1; i < slice.length; i++) {
    const diff = slice[i].c - slice[i - 1].c
    if (diff > 0) gains += diff
    else losses += -diff
  }
  const avgGain = gains / period
  const avgLoss = losses / period
  if (avgLoss === 0) return avgGain > 0 ? 100 : 50
  const rs = avgGain / avgLoss
  return Math.round(100 - 100 / (1 + rs))
}

/**
 * Builds a concise quantitative briefing from live CoinGecko pool depth, 5m OHLCV structure,
 * RSI(14), volume spike ratio, live swap tape, security checks, top whale wallets,
 * arena alternatives, and user session stats.
 */
function buildPreDigestedBriefing(params: {
  pool: LivePool
  solPriceUsd: number
  solChange24h?: number
  orderSol?: number
  orderImpactPct?: number
  top10Pct: number | null
  tokenHealth?: TokenHealth | null
  topHolders?: TokenHolder[]
  arenaAlternatives?: ArenaAlternative[]
  position?: CoachChatInput['position']
  recentCandles?: OhlcvCandle[]
  recentTrades?: PoolTrade[]
  walletSummary?: CoachWalletSummary
  botContext?: string
}): string {
  const {
    pool,
    solPriceUsd,
    solChange24h,
    top10Pct,
    tokenHealth,
    topHolders,
    arenaAlternatives,
    position,
    recentCandles,
    recentTrades,
    walletSummary,
    botContext,
  } = params
  const solPx = solPriceUsd > 0 ? solPriceUsd : 80
  const safe1 = safeSolForImpact(pool.reserveUsd, solPx, 1)
  const safe2 = safeSolForImpact(pool.reserveUsd, solPx, 2)
  const totalTx = pool.buysH1 + pool.sellsH1
  const buyPct = totalTx > 0 ? Math.round((pool.buysH1 / totalTx) * 100) : 50

  const { isDrained, isHoneypot, isTrap } = getPoolDangerState(pool, tokenHealth, position)
  const volToLiq = pool.reserveUsd > 0 ? pool.vol24h / pool.reserveUsd : 0
  const mcapToLiq = pool.reserveUsd > 0 && pool.mcapUsd > 0 ? pool.mcapUsd / pool.reserveUsd : 0
  const liqTier =
    pool.reserveUsd < 500
      ? 'drained / rugged'
      : pool.reserveUsd < 10_000
        ? 'micro-thin'
        : pool.reserveUsd < 35_000
          ? 'thin'
          : pool.reserveUsd < 150_000
            ? 'moderate'
            : 'deep'

  const safeLine = isTrap
    ? 'Safe buy size: 0 SOL (DO NOT BUY).'
    : `Safe buy size: ${safe1} SOL (<1% impact), ${safe2} SOL (<2% impact).`

  const lines: string[] = [
    `SOL: $${solPx.toFixed(2)}${typeof solChange24h === 'number' ? ` (${solChange24h >= 0 ? '+' : ''}${solChange24h.toFixed(1)}% 24h)` : ''}.`,
    `Pair: ${pool.symbol} (${pool.name}) on ${pool.dex}, age ${fmtAgeLong(pool.age)}, price ${fmtUsdPrice(pool.price)} (${pool.change >= 0 ? '+' : ''}${pool.change}% 24h), MCap ${pool.mcap}, 24h vol ${pool.vol}.`,
    `Liquidity: ${pool.liq} (${liqTier})${!isDrained ? `, Vol/Liq ${volToLiq.toFixed(1)}x` : ''}${!isDrained && mcapToLiq > 0 ? `, MCap/Liq ${mcapToLiq.toFixed(1)}x` : ''}. ${safeLine}`,
  ]

  if (typeof params.orderSol === 'number' && params.orderSol > 0) {
    const impact = params.orderImpactPct ?? 0
    lines.push(
      `Staged ticket: ${params.orderSol} SOL (${impact.toFixed(2)}% impact${impact >= 4 ? `, heavy; trimming to ${safe2} SOL saves slippage` : ''}).`,
    )
  }

  // Short-term chart structure + RSI(14) + 15m volume spike ratio
  if (recentCandles && recentCandles.length >= 4) {
    const sorted = [...recentCandles].sort((a, b) => a.t - b.t)
    const latest = sorted[sorted.length - 1]
    const bar15m = sorted[Math.max(0, sorted.length - 4)]
    const bar1h = sorted[Math.max(0, sorted.length - 13)]
    const chg15m = bar15m.c > 0 ? ((latest.c - bar15m.c) / bar15m.c) * 100 : 0
    const chg1h = bar1h.c > 0 ? ((latest.c - bar1h.c) / bar1h.c) * 100 : 0
    const high2h = Math.max(...sorted.map((c) => c.h))
    const fromHighPct = high2h > 0 ? ((latest.c - high2h) / high2h) * 100 : 0
    const rsi = computeRsi14(sorted)
    const momentumRead =
      rsi != null
        ? rsi >= 72
          ? 'overheated after a sharp run (high risk of chasing a top)'
          : rsi <= 30
            ? 'heavily beaten down and oversold (could bounce, or keep bleeding)'
            : 'steady with room to move (not overheated yet)'
        : 'neutral momentum'

    const avgVol = sorted.reduce((s, c) => s + (c.v || 0), 0) / sorted.length
    const recentVol = sorted.slice(-3).reduce((s, c) => s + (c.v || 0), 0) / 3
    const volSpike = avgVol > 0 ? recentVol / avgVol : 1
    const volNote =
      volSpike >= 1.8
        ? 'Trading activity just picked up sharply.'
        : volSpike <= 0.45
          ? 'Trading activity is slowing down.'
          : ''

    lines.push(
      `Recent chart trend: ${momentumRead} (15m: ${chg15m >= 0 ? '+' : ''}${chg15m.toFixed(1)}%, 1h: ${chg1h >= 0 ? '+' : ''}${chg1h.toFixed(1)}%, sitting ${Math.abs(fromHighPct).toFixed(1)}% below its 2-hour high). ${volNote}`.trim(),
    )
    if (rsi != null) {
      lines.push(`Internal technical indicator (only mention if user specifically asks for RSI): RSI(14) is ${rsi}.`)
    }
  }

  lines.push(`1h flow: ${pool.buysH1}B / ${pool.sellsH1}S (${buyPct}% buys, ${totalTx} swaps).`)

  if (recentTrades && recentTrades.length >= 3) {
    const sample = recentTrades.slice(0, 15)
    let buyCount = 0
    let sellCount = 0
    let buySol = 0
    let sellSol = 0
    let biggest: PoolTrade | null = null
    for (const t of sample) {
      if (t.side === 'buy') {
        buyCount++
        buySol += t.sol
      } else {
        sellCount++
        sellSol += t.sol
      }
      if (!biggest || t.sol > biggest.sol) biggest = t
    }
    const whaleNote =
      biggest && biggest.sol >= 2.5 ? ` Biggest print: ${biggest.sol.toFixed(1)} SOL ${biggest.side}.` : ''
    lines.push(
      `Tape (last ${sample.length}): ${buyCount}B/${sellCount}S (${buySol.toFixed(1)} SOL bought vs ${sellSol.toFixed(1)} SOL sold).${whaleNote}`,
    )
  }

  const onChainFlagsText =
    tokenHealth?.onChainFlags && tokenHealth.onChainFlags.length > 0
      ? ` On-chain RugCheck flags: ${tokenHealth.onChainFlags.join(', ')}.`
      : ''

  if (isDrained) {
    lines.push(
      `CRITICAL: ${pool.symbol} IS RUGGED / DRAINED (${pool.liq} liquidity left). Safe size is 0 SOL. NEVER suggest buying any SOL amount or emit set_size.${onChainFlagsText}`,
    )
  } else if (isHoneypot) {
    lines.push(
      `CRITICAL: ${pool.symbol} is a HONEYPOT / SELL-LOCK TRAP (${pool.buysH1} buys, ${pool.sellsH1} sells). Buys go through, sells get locked. Safe size is 0 SOL. NEVER recommend buying any SOL amount or emit set_size.${onChainFlagsText}`,
    )
  } else {
    const checksText = tokenHealth?.checks?.length
      ? ` Checks: ${tokenHealth.checks.map((c) => `${c.label}=${c.ok ? 'OK' : 'FLAG'}`).join(', ')}.`
      : ''
    const holdersTotal = tokenHealth?.holdersCount ?? (pool.holders > 0 ? pool.holders : null)
    const concText =
      top10Pct != null
        ? ` Top10=${top10Pct}%${top10Pct > 55 ? ' (heavy whale risk)' : top10Pct > 35 ? ' (moderate)' : ' (healthy)'}.`
        : ''
    lines.push(
      `Security: risk=${pool.risk}${pool.gtScore != null ? `, GT ${Math.round(pool.gtScore)}/100` : ''}${holdersTotal ? `, ${holdersTotal.toLocaleString()} holders` : ''}.${concText}${onChainFlagsText}${checksText}`,
    )
  }

  if (topHolders && topHolders.length > 0) {
    const topStr = topHolders
      .slice(0, 5)
      .map((h) => `#${h.rank} ${h.label ? `${h.label} ` : ''}${h.percentage.toFixed(1)}%`)
      .join(', ')
    lines.push(`Top 5 wallets: ${topStr}.`)
  }

  if (position) {
    const posState = position.locked
      ? `LOCKED in honeypot (${position.costSol.toFixed(2)} SOL stuck)`
      : `entry ${fmtUsdPrice(position.entryPrice)}, size ${position.costSol.toFixed(2)} SOL, PnL ${position.pnlSol >= 0 ? '+' : ''}${position.pnlSol.toFixed(3)} SOL (${position.pnlPct >= 0 ? '+' : ''}${position.pnlPct.toFixed(1)}%)`
    lines.push(`User position in ${pool.symbol}: ${posState}.`)
  } else {
    lines.push(`User position in ${pool.symbol}: none.`)
  }

  if (walletSummary) {
    const parts = [`${walletSummary.balanceSol.toFixed(1)} SOL free`]
    if (walletSummary.otherOpenSymbols.length > 0) {
      parts.push(`also holding ${walletSummary.otherOpenSymbols.slice(0, 3).join(', ')}`)
    }
    if (walletSummary.closedTradesCount > 0) {
      parts.push(`${walletSummary.winRatePct}% WR`)
      if (typeof walletSummary.realizedPnlSol === 'number') {
        parts.push(
          `session realized ${walletSummary.realizedPnlSol >= 0 ? '+' : ''}${walletSummary.realizedPnlSol.toFixed(2)} SOL`,
        )
      }
    }
    lines.push(`Wallet: ${parts.join('; ')}.`)

    if (walletSummary.recentOnThisPool && walletSummary.recentOnThisPool.length > 0) {
      const historyStr = walletSummary.recentOnThisPool
        .slice(0, 3)
        .map((h) => {
          const when = h.agoMins < 60 ? `${h.agoMins}m ago` : `${Math.round(h.agoMins / 60)}h ago`
          return h.side === 'sell'
            ? `sold ${h.sizeSol.toFixed(2)} SOL (${h.pnlPct >= 0 ? '+' : ''}${h.pnlPct.toFixed(1)}%, ${when})`
            : `bought ${h.sizeSol.toFixed(2)} SOL (${when})`
        })
        .join('; ')
      lines.push(`User's recent trades on ${pool.symbol}: ${historyStr}.`)
    }
  }

  if (arenaAlternatives && arenaAlternatives.length > 0) {
    const alts = arenaAlternatives
      .slice(0, 3)
      .map((a) => `${a.symbol} (${a.liq} liq, ${a.change >= 0 ? '+' : ''}${a.change}% 24h, ${a.buyPct}% buys)`)
      .join('; ')
    lines.push(`Cleaner active pools in TrenchFun right now: ${alts}.`)
  }

  if (botContext) {
    lines.push(`AI Arena bots: ${botContext}`)
  }

  return lines.join('\n')
}

const CASUAL_RE = /^(hey|hi|hello|yo|sup|gm|gn|whats up|what's up|how are you|thanks|thank you|thx|cool|nice|ok|okay|lol|haha|bet)\b/i

function pickSuggestedAction(input: CoachChatInput): CoachChatOutput['action'] {
  const q = input.question.trim().toLowerCase()
  if (CASUAL_RE.test(q) && q.split(/\s+/).length <= 5) {
    return undefined
  }
  const solPx = input.solPriceUsd > 0 ? input.solPriceUsd : 80
  const safe1 = safeSolForImpact(input.pool.reserveUsd, solPx, 1)
  const safe2 = safeSolForImpact(input.pool.reserveUsd, solPx, 2)

  if (q.includes('bot') || q.includes('agent')) {
    return { label: 'Open Agents Arena', kind: 'open_agents' }
  }
  if (
    input.position &&
    !input.position.locked &&
    (q.includes('sell') || q.includes('exit') || q.includes('close') || q.includes('profit') || q.includes('stop'))
  ) {
    const pct = input.position.pnlPct >= 0 ? 50 : 100
    return { label: pct === 50 ? 'Lock 50% profit' : 'Close 100% now', kind: 'quick_sell', pct }
  }
  const { isTrap } = getPoolDangerState(input.pool, input.tokenHealth, input.position)
  if (
    !isTrap &&
    safe1 > 0 &&
    (q.includes('size') || q.includes('slip') || q.includes('buy') || q.includes('enter') || input.orderImpactPct >= 4)
  ) {
    const target = input.orderImpactPct >= 4 ? safe2 : safe1
    return { label: `Stage ${target} SOL`, kind: 'set_size', sol: target }
  }
  return undefined
}

function inferTone(input: CoachChatInput): CoachChatOutput['tone'] {
  if (input.pool.risk === 'trap') return 'danger'
  if (input.orderImpactPct >= 5 || (input.top10Pct !== null && input.top10Pct > 50)) return 'warn'
  const total = input.pool.buysH1 + input.pool.sellsH1
  const buyPct = total > 0 ? (input.pool.buysH1 / total) * 100 : 50
  if (buyPct >= 55 && input.pool.reserveUsd >= 15_000) return 'good'
  return 'neutral'
}

/**
 * Parses natural prose from Pip along with optional trailing [[TONE:...]] and [[ACTION:...]]
 * control tags, enforcing strict live safety clamps on any action button.
 */
function parseCoachProseResponse(
  raw: string,
  input: CoachChatInput,
): { text: string; tone: CoachChatOutput['tone']; action?: CoachChatOutput['action'] } | null {
  const toneMatch = raw.match(/\[\[TONE:(good|warn|danger|neutral)\]\]/i)
  const actionMatch = raw.match(/\[\[ACTION:(set_size|quick_sell|open_agents)(?::([0-9.]+))?\]\]/i)

  const text = cleanCoachProse(raw)
  if (!text) return null

  let tone: CoachChatOutput['tone'] = toneMatch
    ? (toneMatch[1].toLowerCase() as CoachChatOutput['tone'])
    : inferTone(input)
  const { isTrap: trapTone } = getPoolDangerState(input.pool, input.tokenHealth, input.position)
  if (trapTone) tone = 'danger'

  let action: CoachChatOutput['action'] = undefined
  if (actionMatch) {
    const kind = actionMatch[1].toLowerCase()
    const val = actionMatch[2] ? Number(actionMatch[2]) : NaN

    if (kind === 'open_agents') {
      action = { label: 'Open Agents Arena', kind: 'open_agents' }
    } else if (kind === 'quick_sell' && input.position && !input.position.locked) {
      const pct = val >= 75 ? 100 : val >= 38 ? 50 : 25
      const label =
        pct === 100
          ? 'Close 100% now'
          : input.position.pnlPct >= 0
            ? `Lock ${pct}% profit`
            : `Trim ${pct}%`
      action = { label, kind: 'quick_sell', pct }
    } else if (kind === 'set_size' && !trapTone && Number.isFinite(val) && val > 0) {
      const solPx = input.solPriceUsd > 0 ? input.solPriceUsd : 80
      const maxSafe = safeSolForImpact(input.pool.reserveUsd, solPx, 2)
      if (maxSafe > 0) {
        const maxAvail = Math.max(0.1, input.walletSummary?.balanceSol ?? 25)
        const clamped = Math.max(
          0.05,
          Number(Math.min(25, maxAvail, Math.max(maxSafe * 1.5, 0.25), val).toFixed(2)),
        )
        action = { label: `Stage ${clamped} SOL`, kind: 'set_size', sol: clamped }
      }
    }
  }

  return { text, tone, action }
}

function buildCoachChatMessages(input: CoachChatInput): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  const briefing = buildPreDigestedBriefing({
    pool: input.pool,
    solPriceUsd: input.solPriceUsd,
    solChange24h: input.solChange24h,
    orderSol: input.orderSol,
    orderImpactPct: input.orderImpactPct,
    top10Pct: input.top10Pct,
    tokenHealth: input.tokenHealth,
    topHolders: input.topHolders,
    arenaAlternatives: input.arenaAlternatives,
    position: input.position,
    recentCandles: input.recentCandles,
    recentTrades: input.recentTrades,
    walletSummary: input.walletSummary,
    botContext: input.botContext,
  })

  const now = new Date()
  const currentDateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
  const currentTimeUtc = now.toISOString().slice(11, 16) + ' UTC'

  const systemPrompt = `You are Pip, a sharp, candid Solana trading co-pilot built into TrenchFun (a zero-risk live Solana paper-trading terminal).
Current date and time: ${currentDateStr}, ${currentTimeUtc}. Always use this live date/time when asked about today's date, time, or how recent a token or event is. Never guess dates from memory.

HOW TO THINK AND TALK:
1. SOUND LIKE A SMART HUMAN TRADER, NEVER A TEMPLATE. Vary how you open and phrase replies naturally. Answer the user's exact question directly with real reasoning instead of parroting a fixed formula.
2. BE BLUNT ABOUT RUGS AND DEAD POOLS. If ${input.pool.symbol} has drained liquidity (< $500), is marked rugged, or is a honeypot trap:
   - The safe size is ALWAYS **0 SOL**. Never suggest 0.1 SOL or any non-zero buy size on a dead or rugged pool.
   - Say plainly that the pool is drained/rugged and why (e.g., no liquidity left, freeze authority, or zero sells). If they already hold it, tell them to close the rugged position to clear it out.
3. PLAIN ENGLISH OVER JARGON. Never use the word "reserves" (say "liquidity" or "pool depth"). Don't dump raw metric labels like "5m RSI 52", "1h flow 59%B", "Vol/Liq 4.2x", or "GT score" unless the user asks for them. Explain what the data actually means for their trade.
4. PROACTIVE ALTERNATIVES: Whenever you tell the user to skip ${input.pool.symbol} (because it's rugged, drained, dead, or a trap) and "Cleaner active pools" are listed in telemetry, briefly suggest 1 specific cleaner pool by symbol with a quick reason (or if they ask "better pool?", recommend 1 or 2 from that list).
5. REMEMBER USER HISTORY: If "User's recent trades on ${input.pool.symbol}" shows they just sold at a loss or already traded it minutes ago, factor that in naturally (e.g. warn against revenge-trading or chasing back in).
6. GENERAL & "WHY" QUESTIONS: For conceptual questions ("what is freeze authority?", "how does slippage work?", "why is impact 40%?"), answer clearly and conversationally in plain English without forcing a buy/sell verdict.
7. CONCISE AND SHARP: Usually 2 to 3 punchy sentences (around 25 to 55 words). Go deeper only when the user asks you to explain or break something down. Never say "Always DYOR", "Not financial advice", or "Let me know if you need anything else." Never mention two conflicting SOL sizes in the same reply.
8. GROUNDED IN LIVE DATA: Base all claims about ${input.pool.symbol} strictly on LIVE TELEMETRY below. Use **bold** sparingly for the key takeaway. Never use em dashes or en dashes.

Optional trailing tags (ONLY at the very end on a new line, NEVER mention them in prose):
- [[TONE:good|warn|danger|neutral]]
- [[ACTION:set_size:X]] ONLY when recommending a buy AND ${input.pool.symbol} is NOT rugged/drained/trap (X must match the exact SOL size you recommended).
- [[ACTION:quick_sell:25|50|100]] ONLY when the user holds an UNLOCKED position in ${input.pool.symbol} and you advise selling.
- [[ACTION:open_agents]] ONLY when comparing with the AI bots.
- Omit ACTION when advising "No", "0 SOL", "Skip", or answering general questions.

LIVE TELEMETRY FOR ${input.pool.symbol}:
${briefing}`

  const historyMessages = (input.recentHistory ?? [])
    .slice(-12)
    .filter((m) => m.content && m.content.trim().length > 0)
    .map((m) => ({
      role: m.role,
      content: m.content.trim(),
    }))

  return [
    { role: 'system', content: systemPrompt },
    ...historyMessages,
    { role: 'user', content: input.question },
  ]
}

function buildFallbackAnswer(input: CoachChatInput): CoachChatOutput {
  const { pool, solPriceUsd, top10Pct, position } = input
  const solPx = solPriceUsd > 0 ? solPriceUsd : 80
  const safe1 = safeSolForImpact(pool.reserveUsd, solPx, 1)
  const safe2 = safeSolForImpact(pool.reserveUsd, solPx, 2)
  const total = pool.buysH1 + pool.sellsH1
  const buyPct = total > 0 ? Math.round((pool.buysH1 / total) * 100) : 50
  const lower = input.question.toLowerCase()
  const action = pickSuggestedAction(input)

  const { isDrained, isHoneypot } = getPoolDangerState(pool, input.tokenHealth, position)
  let text: string
  if (CASUAL_RE.test(lower)) {
    text = isDrained
      ? `Hey! Heads up, **${pool.symbol}** looks rugged (${pool.liq} liquidity left). Better to look at a healthier pool.`
      : isHoneypot
        ? `Hey! Careful with **${pool.symbol}**, it's showing honeypot flags (${pool.buysH1} buys, ${pool.sellsH1} sells).`
        : `Hey! Watching **${pool.symbol}** (${pool.liq} liquidity). Looking for an entry or a quick safety check?`
  } else if (isDrained) {
    text = position
      ? `**0 SOL, this pool is rugged.** Liquidity is drained (${pool.liq}), so don't add more. Use **Close rugged ${pool.symbol}** on the Sell tab to clear it out.`
      : `**0 SOL, stay away.** **${pool.symbol}** has drained liquidity (${pool.liq}), meaning there's nothing left to trade against.`
  } else if (isHoneypot) {
    text = `**0 SOL, skip ${pool.symbol}.** On-chain checks flag it as a honeypot (${pool.buysH1} buys vs ${pool.sellsH1} sells), so exits can get locked.`
  } else if (lower.includes('size') || lower.includes('slip')) {
    text = `**Keep it around ${safe1} to ${safe2} SOL.** With **${pool.liq}** in liquidity, \`${safe1} SOL\` keeps price impact under 1%.`
  } else if (lower.includes('rug') || (lower.includes('safe') && !lower.includes('size')) || lower.includes('holder')) {
    const flags = input.tokenHealth?.onChainFlags?.length ? ` Flags: ${input.tokenHealth.onChainFlags.slice(0, 2).join(', ')}.` : ''
    const clean = pool.risk === 'clean' && (top10Pct == null || top10Pct <= 45)
    text = `${clean ? '**Looks relatively clean.**' : '**Be careful here.**'} Real sells are going through (${pool.buysH1} buys / ${pool.sellsH1} sells)${top10Pct != null ? ` and top 10 wallets hold **${top10Pct}%**` : ''}.${flags}`
  } else if (lower.includes('bot') || lower.includes('agent')) {
    text = input.botContext || `The 3 AI agents are trading live right now. Open the Agents Arena to compare their live positions.`
  } else if (position && (lower.includes('sell') || lower.includes('exit'))) {
    text =
      position.pnlPct >= 0
        ? `**Take 50% profit now.** You're up **+${position.pnlPct.toFixed(1)}%**, so banking half locks the win while keeping upside.`
        : `**Cut it if momentum stays weak.** You're down **${position.pnlPct.toFixed(1)}%** and protecting capital keeps your bankroll intact.`
  } else if (buyPct >= 55 && pool.reserveUsd >= 15_000) {
    text = `**Small starter (\`${safe1} SOL\`) looks reasonable.** Buyers are leading (${buyPct}% of recent swaps) on **${pool.liq}** liquidity, so \`${safe1} SOL\` won't move the price much.`
  } else {
    text = `**I'd wait here.** Sellers still make up ${100 - buyPct}% of recent swaps on **${pool.liq}** liquidity. Let buyers step back in first.`
  }

  return {
    text,
    tone: inferTone(input),
    provider: 'fallback',
    model: 'coingecko-rules',
    action,
  }
}

/**
 * Non-streaming NVIDIA NIM chat completion (fallback & legacy endpoint).
 */
export async function askNvidiaCoach(input: CoachChatInput): Promise<CoachChatOutput> {
  const apiKey = readEnvKey('NVIDIA_API_KEY')
  if (!apiKey) {
    return buildFallbackAnswer(input)
  }

  const messages = buildCoachChatMessages(input)
  const result = await callNvidiaChat({
    apiKey,
    tier: 'chat',
    messages,
    temperature: 0.68,
    topP: 0.9,
    maxTokens: 320,
    timeoutMs: 18_000,
  })

  if (!result) return buildFallbackAnswer(input)
  const parsed = parseCoachProseResponse(result.content, input)
  if (!parsed) return buildFallbackAnswer(input)

  return {
    text: parsed.text,
    tone: parsed.tone,
    provider: 'nvidia',
    model: result.model,
    action: parsed.action,
  }
}

/**
 * True token-by-token streaming from NVIDIA NIM (`stream: true`), calling `onToken`
 * with clean visible text as tokens arrive and returning the final parsed response.
 */
export async function streamNvidiaCoach(
  input: CoachChatInput,
  onToken: (visibleText: string) => void,
  externalSignal?: AbortSignal,
): Promise<CoachChatOutput> {
  const apiKey = readEnvKey('NVIDIA_API_KEY')
  if (!apiKey) {
    const fb = buildFallbackAnswer(input)
    onToken(fb.text)
    return fb
  }

  const messages = buildCoachChatMessages(input)
  const candidates = getModelCandidates('chat')

  for (const model of candidates) {
    if (externalSignal?.aborted) break

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 22_000)
    const onAbort = () => controller.abort()
    externalSignal?.addEventListener('abort', onAbort, { once: true })

    try {
      const payload: Record<string, unknown> = {
        model,
        messages,
        temperature: 0.68,
        top_p: 0.9,
        max_tokens: 320,
        stream: true,
      }
      if (supportsThinkingKwarg(model)) {
        payload.chat_template_kwargs = { enable_thinking: false }
      }

      const res = await fetch(NVIDIA_API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      })

      if (!res.ok || !res.body) {
        clearTimeout(timer)
        externalSignal?.removeEventListener('abort', onAbort)
        const errBody = await res.text().catch(() => '')
        console.warn(`[Pip/NVIDIA stream] ${model} failed (${res.status}): ${errBody.slice(0, 180)}`)
        continue
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let rawAccum = ''
      let lastEmitted = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''

        for (const line of lines) {
          const trimmed = line.trim()
          if (!trimmed.startsWith('data:')) continue
          const dataStr = trimmed.slice(5).trim()
          if (!dataStr || dataStr === '[DONE]') continue
          try {
            const chunk = JSON.parse(dataStr) as {
              choices?: Array<{ delta?: { content?: string } }>
            }
            const delta = chunk.choices?.[0]?.delta?.content
            if (delta) {
              rawAccum += delta
              const visible = cleanStreamingChunk(rawAccum)
              if (visible && visible !== lastEmitted) {
                lastEmitted = visible
                onToken(visible)
              }
            }
          } catch {
            // Ignore partial/malformed SSE frames
          }
        }
      }

      clearTimeout(timer)
      externalSignal?.removeEventListener('abort', onAbort)

      const parsed = parseCoachProseResponse(rawAccum, input)
      if (parsed) {
        return {
          text: parsed.text,
          tone: parsed.tone,
          provider: 'nvidia',
          model,
          action: parsed.action,
        }
      }
    } catch (err) {
      clearTimeout(timer)
      externalSignal?.removeEventListener('abort', onAbort)
      if (externalSignal?.aborted) break
      const reason = err instanceof Error ? err.message : 'unknown error'
      console.warn(`[Pip/NVIDIA stream] ${model} error: ${reason}`)
    }
  }

  const fb = buildFallbackAnswer(input)
  onToken(fb.text)
  return fb
}

/**
 * Optionally enriches a closed trade's coachTip using the fast NIM tier while preserving
 * exact deterministic 4-axis execution scores.
 */
export async function enrichAutopsyWithNvidia(params: {
  symbol: string
  sizeSol: number
  pnlSol: number
  pnlPct: number
  entryImpactPct: number
  exitImpactPct: number
  reserveUsd: number
  autopsy: TradeAutopsy
}): Promise<TradeAutopsy> {
  const apiKey = readEnvKey('NVIDIA_API_KEY')
  if (!apiKey) return params.autopsy

  const dims = params.autopsy.dimensions.map((d) => `${d.label}: ${d.score}/100`).join(', ')
  const result = await callNvidiaChat({
    apiKey,
    tier: 'fast',
    temperature: 0.4,
    maxTokens: 75,
    timeoutMs: 6_500,
    messages: [
      {
        role: 'system',
        content:
          'You are Pip, a sharp Solana trading co-pilot. Write ONE punchy, specific 1-sentence post-trade coaching takeaway (under 24 words) grounded strictly in the numbers provided. No generic cliches, no em dashes or en dashes, no markdown.',
      },
      {
        role: 'user',
        content: `Closed ${params.symbol} (${params.sizeSol.toFixed(2)} SOL) for ${params.pnlSol >= 0 ? '+' : ''}${params.pnlSol.toFixed(3)} SOL (${params.pnlPct >= 0 ? '+' : ''}${params.pnlPct.toFixed(1)}%). Entry impact ${params.entryImpactPct}%, exit impact ${params.exitImpactPct}%, pool reserves $${Math.round(params.reserveUsd)}. Grade ${params.autopsy.grade} (${dims}).`,
      },
    ],
  })

  const tip = cleanSingleLineText(result?.content)
  if (!tip) return params.autopsy
  return { ...params.autopsy, coachTip: tip }
}

export type CoachReactionEvent =
  | { kind: 'pool_open' }
  | { kind: 'trade_fill'; side: 'buy' | 'sell'; sol: number; impactPct: number; pnlSol?: number; pnlPct?: number }
  | { kind: 'pnl_milestone'; pnlSol: number; pnlPct: number }
  | { kind: 'whale_swap'; side: 'buy' | 'sell'; sol: number; wallet: string; price: number }

/**
 * Generates a fast, punchy 1-sentence speech-bubble reaction using the lightweight NIM tier.
 */
export async function reactWithNvidiaCoach(input: {
  event: CoachReactionEvent
  pool: LivePool
  solPriceUsd: number
  solChange24h?: number
  top10Pct: number | null
  tokenHealth?: TokenHealth | null
  topHolders?: TokenHolder[]
  position?: CoachChatInput['position']
  recentCandles?: OhlcvCandle[]
  recentTrades?: PoolTrade[]
  walletSummary?: CoachWalletSummary
}): Promise<CoachChatOutput> {
  const {
    event,
    pool,
    solPriceUsd,
    solChange24h,
    top10Pct,
    tokenHealth,
    topHolders,
    position,
    recentCandles,
    recentTrades,
    walletSummary,
  } = input
  const solPx = solPriceUsd > 0 ? solPriceUsd : 80
  const safe1 = safeSolForImpact(pool.reserveUsd, solPx, 1)
  const totalTx = pool.buysH1 + pool.sellsH1
  const buyPct = totalTx > 0 ? Math.round((pool.buysH1 / totalTx) * 100) : 50
  const briefing = buildPreDigestedBriefing({
    pool,
    solPriceUsd,
    solChange24h,
    top10Pct,
    tokenHealth,
    topHolders,
    position,
    recentCandles,
    recentTrades,
    walletSummary,
  })

  let tone: CoachChatOutput['tone'] = 'neutral'
  let action: CoachChatOutput['action'] = undefined
  let fallbackText = ''
  let eventPrompt = ''

  const { isDrained, isHoneypot, isTrap } = getPoolDangerState(pool, tokenHealth, position)
  const flagsNote =
    tokenHealth?.onChainFlags && tokenHealth.onChainFlags.length > 0
      ? `, flags: ${tokenHealth.onChainFlags.slice(0, 2).join(', ')}`
      : ''

  if (event.kind === 'pool_open') {
    const biggestRecent = (recentTrades ?? [])
      .slice(0, 12)
      .reduce<PoolTrade | null>((best, t) => (!best || t.sol > best.sol ? t : best), null)
    const whaleFocus =
      biggestRecent && biggestRecent.sol >= 3
        ? `A ${biggestRecent.sol.toFixed(1)} SOL whale ${biggestRecent.side} just hit the tape.`
        : null
    const concFocus =
      top10Pct != null && top10Pct >= 50
        ? `Top 10 wallets hold ${top10Pct}% of supply.`
        : null
    const freshFocus =
      pool.age.endsWith('m') || pool.age === '1h'
        ? `Brand-new pool (${fmtAgeLong(pool.age)} old).`
        : null
    const standoutAngle =
      whaleFocus ||
      concFocus ||
      freshFocus ||
      (pool.reserveUsd < 15_000
        ? `Thin liquidity (${pool.liq}), so orders over ${safe1} SOL will suffer heavy slippage.`
        : `${pool.liq} liquidity with ${buyPct}% buyers in the last hour.`)

    if (position?.locked) {
      tone = 'danger'
      fallbackText = `Your ${pool.symbol} position is locked in a honeypot (${pool.buysH1} buys, ${pool.sellsH1} sells). Don't add more.`
    } else if (isDrained) {
      tone = 'danger'
      fallbackText = `${pool.symbol} is rugged with ${pool.liq} liquidity left. Safe size is 0 SOL, stay out.`
    } else if (isHoneypot) {
      tone = 'danger'
      fallbackText = `Skip ${pool.symbol}: honeypot risk (${pool.buysH1} buys, ${pool.sellsH1} sells). Buys go through, sells lock.`
    } else if (pool.reserveUsd < 15_000) {
      tone = 'warn'
      action = safe1 > 0 ? { label: `Set ${safe1} SOL`, kind: 'set_size', sol: safe1 } : undefined
      fallbackText = `Thin liquidity on ${pool.symbol} (${pool.liq}). Keep size near ${safe1} SOL to avoid heavy slippage.`
    } else {
      tone = 'good'
      fallbackText = whaleFocus
        ? `${pool.symbol}: ${whaleFocus}`
        : concFocus
          ? `Heads up on ${pool.symbol}: ${concFocus}`
          : `Watching ${pool.symbol} with you: ${pool.liq} liquidity, ${buyPct}% buyers in the last hour.`
    }
    eventPrompt = position?.locked
      ? `The trader is viewing ${pool.symbol} where their position is LOCKED in a honeypot (${pool.buysH1} buys, ${pool.sellsH1} sells${flagsNote}). Give 1 short, sharp warning (under 18 words). NEVER mention any buy size or SOL amount.`
      : isDrained
        ? `The trader just opened ${pool.symbol}, which is RUGGED / DRAINED (${pool.liq} liquidity left${flagsNote}). Warn them bluntly in 1 short sentence (under 18 words) to stay out. NEVER suggest any SOL buy size.`
        : isHoneypot
          ? `The trader just opened ${pool.symbol}, which is a HONEYPOT / HIGH-RISK TRAP (${pool.buysH1} buys, ${pool.sellsH1} sells${flagsNote}). Warn them bluntly in 1 short sentence (under 18 words) that buys fill while sells lock. NEVER mention any SOL buy size or safe size.`
          : `The trader just opened ${pool.symbol} on ${pool.dex}. Standout signal to focus on: ${standoutAngle} (safe <1% size is ${safe1} SOL). Give 1 natural, human 1-sentence take focusing on that standout signal (under 18 words). Don't repeat a generic 24h%+buy% template.`
  } else if (event.kind === 'trade_fill') {
    if (event.side === 'buy') {
      tone = pool.risk === 'trap' ? 'danger' : event.impactPct >= 4 ? 'warn' : 'good'
      fallbackText =
        event.impactPct >= 4
          ? `Filled ${event.sol} SOL on ${pool.symbol}, but ${event.impactPct.toFixed(1)}% slippage is steep. Aim near ${safe1} SOL next time.`
          : `Clean ${event.sol} SOL entry on ${pool.symbol} (${event.impactPct.toFixed(2)}% impact).`
      eventPrompt = `The trader just BOUGHT ${event.sol} SOL of ${pool.symbol} at ${event.impactPct.toFixed(2)}% slippage (safe <1% size=${safe1} SOL). React in 1 sharp sentence (under 20 words).`
    } else {
      const up = (event.pnlSol ?? 0) >= 0
      tone = up ? 'good' : 'neutral'
      fallbackText = up
        ? `Clean exit on ${pool.symbol}: banked +${(event.pnlSol ?? 0).toFixed(3)} SOL (${(event.pnlPct ?? 0).toFixed(1)}%).`
        : `Closed ${pool.symbol} at ${(event.pnlSol ?? 0).toFixed(3)} SOL (${(event.pnlPct ?? 0).toFixed(1)}%). Cutting losers early protects your edge.`
      eventPrompt = `The trader just SOLD ${event.sol} SOL of ${pool.symbol} for ${(event.pnlSol ?? 0) >= 0 ? '+' : ''}${(event.pnlSol ?? 0).toFixed(3)} SOL (${(event.pnlPct ?? 0) >= 0 ? '+' : ''}${(event.pnlPct ?? 0).toFixed(1)}%). React in 1 sharp sentence (under 20 words).`
    }
  } else if (event.kind === 'pnl_milestone') {
    const up = event.pnlPct >= 0
    tone = up ? 'good' : 'danger'
    action = up
      ? { label: 'Take 50% profit', kind: 'quick_sell', pct: 50 }
      : { label: 'Cut 100% now', kind: 'quick_sell', pct: 100 }
    fallbackText = up
      ? `Up +${event.pnlPct.toFixed(1)}% on ${pool.symbol}. Lock half now?`
      : `${pool.symbol} dropped to ${event.pnlPct.toFixed(1)}%. Cut risk now?`
    eventPrompt = `The trader holds ${pool.symbol} and just crossed ${up ? '+' : ''}${event.pnlPct.toFixed(1)}% (${up ? '+' : ''}${event.pnlSol.toFixed(3)} SOL) while 1h buy share is ${buyPct}%. Give 1 crisp coaching call (under 20 words).`
  } else {
    const isSell = event.side === 'sell'
    tone = isSell ? 'danger' : 'good'
    if (isSell && position && !position.locked) {
      action = { label: 'Sell 50% now', kind: 'quick_sell', pct: 50 }
    }
    fallbackText = isSell
      ? `Whale dump: ${event.wallet} just sold ${event.sol.toFixed(1)} SOL of ${pool.symbol}.`
      : `Whale buy: ${event.wallet} just bought ${event.sol.toFixed(1)} SOL of ${pool.symbol}.`
    eventPrompt = `Live whale swap on ${pool.symbol}: ${event.wallet} ${isSell ? 'SOLD' : 'BOUGHT'} ${event.sol.toFixed(1)} SOL (${pool.liq} liquidity). React in 1 natural sentence (under 20 words).`
  }

  const apiKey = readEnvKey('NVIDIA_API_KEY')
  if (!apiKey) {
    return { text: fallbackText, tone, provider: 'fallback', model: 'coingecko-rules', action }
  }

  const nowDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
  const result = await callNvidiaChat({
    apiKey,
    tier: 'fast',
    temperature: 0.55,
    maxTokens: 70,
    timeoutMs: 6_500,
    messages: [
      {
        role: 'system',
        content: `You are Pip, a sharp, natural-sounding Solana trading co-pilot. Today is ${nowDate} (UTC). Write ONE crisp, human speech-bubble sentence (under 20 words) highlighting the single most useful takeaway right now. Avoid robotic jargon like "clean risk signals" or "reserves". Cite at most 1 key number. No em dashes or en dashes, no quotes, no markdown, no filler.\n\nLIVE TELEMETRY:\n${briefing}`,
      },
      { role: 'user', content: eventPrompt },
    ],
  })

  const content = cleanSingleLineText(result?.content)
  // Hard safety guard: never allow a reaction on a rugged/honeypot pool to suggest a non-zero safe buy size
  const badTrapSize =
    isTrap &&
    event.kind === 'pool_open' &&
    (/\b(?:safe\s*size|buy|enter|size|stage)\b/i.test(content) && /\b[1-9]\d*(?:\.\d+)?\s*sol\b/i.test(content))
  if (!content || !result || badTrapSize) {
    return { text: fallbackText, tone, provider: 'fallback', model: 'coingecko-rules', action }
  }
  return {
    text: content,
    tone,
    provider: 'nvidia',
    model: result.model,
    action,
  }
}

let lastAgentNarrationAt = 0

/**
 * Generates authentic NVIDIA NIM reasoning copy for the 3 autonomous trading agents
 * using the fast model tier (rate-limited to at most once every 10s).
 */
export async function narrateAgentDecisionWithNvidia(params: {
  agentName: string
  persona: string
  action: 'ENTER' | 'EXIT' | 'SKIP'
  symbol: string
  metricsSummary: string
  fallbackWhy: string
}): Promise<string> {
  const apiKey = readEnvKey('NVIDIA_API_KEY')
  const now = Date.now()
  if (!apiKey || now - lastAgentNarrationAt < 10_000) {
    return params.fallbackWhy
  }
  lastAgentNarrationAt = now

  const result = await callNvidiaChat({
    apiKey,
    tier: 'fast',
    temperature: 0.4,
    maxTokens: 75,
    timeoutMs: 6_000,
    messages: [
      {
        role: 'system',
        content: `You are ${params.agentName}, an autonomous Solana paper-trading AI agent (${params.persona}). Write ONE sharp 1-sentence reasoning log (under 24 words) explaining your ${params.action} decision on ${params.symbol} citing ONLY the exact live metrics provided. Never use em dashes or en dashes. No markdown, no surrounding quotes.`,
      },
      {
        role: 'user',
        content: `Decision: ${params.action} ${params.symbol}. Live metrics: ${params.metricsSummary}`,
      },
    ],
  })

  const text = cleanSingleLineText(result?.content)
  return text || params.fallbackWhy
}
