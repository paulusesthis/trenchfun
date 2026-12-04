import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { fmtAgeLong, type LivePool, type OhlcvCandle, type PoolTrade } from './coingecko.js'
import type { TradeAutopsy } from './autopsy.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const NVIDIA_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions'
const DEFAULT_NVIDIA_MODEL = 'nvidia/nemotron-3.5-lightning-30b-a3b'

function cleanModelText(raw: string | null | undefined): string {
  if (!raw) return ''
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\s*[\u2014\u2013]\s*/g, ', ')
    .replace(/\s*--\s*/g, ', ')
    .replace(/,\s*,+/g, ',')
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ')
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

export type CoachWalletSummary = {
  balanceSol: number
  openPositionsCount: number
  otherOpenSymbols: string[]
  closedTradesCount: number
  winRatePct: number
  riskIq: number
  avgImpactPct: number
  dnaTitle: string
}

export type CoachChatInput = {
  question: string
  pool: LivePool
  solPriceUsd: number
  orderSol: number
  orderImpactPct: number
  top10Pct: number | null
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

function safeSolForImpact(reserveUsd: number, solPx: number, targetPct: number): number {
  const reserveSol = Math.max(1, reserveUsd / 2 / Math.max(1, solPx))
  const ratio = targetPct / 100
  const raw = (reserveSol * ratio) / Math.max(0.01, 1 - ratio)
  return Math.max(0.1, Number(Math.min(25, raw).toFixed(1)))
}

/**
 * Pre-digests raw CoinGecko candles, live tape, pool depth, and wallet history into
 * unambiguous plain-English facts so the 30B model never has to guess or do mental math.
 */
function buildPreDigestedBriefing(params: {
  pool: LivePool
  solPriceUsd: number
  orderSol?: number
  orderImpactPct?: number
  top10Pct: number | null
  position?: CoachChatInput['position']
  recentCandles?: OhlcvCandle[]
  recentTrades?: PoolTrade[]
  walletSummary?: CoachWalletSummary
  botContext?: string
}): string {
  const { pool, solPriceUsd, top10Pct, position, recentCandles, recentTrades, walletSummary, botContext } = params
  const solPx = solPriceUsd > 0 ? solPriceUsd : 80
  const safe1 = safeSolForImpact(pool.reserveUsd, solPx, 1)
  const safe2 = safeSolForImpact(pool.reserveUsd, solPx, 2)
  const totalTx = pool.buysH1 + pool.sellsH1
  const buyPct = totalTx > 0 ? Math.round((pool.buysH1 / totalTx) * 100) : 50

  // 1. Liquidity & sizing read
  const liqTier =
    pool.reserveUsd < 10_000
      ? 'very thin micro-cap book (high slippage danger)'
      : pool.reserveUsd < 35_000
        ? 'thin long-tail pool (requires small position sizing)'
        : pool.reserveUsd < 150_000
          ? 'moderate liquidity'
          : 'deep, liquid pool'

  const lines: string[] = [
    `Coin: ${pool.symbol} (${pool.name}) trading on ${pool.dex}, pool age: ${fmtAgeLong(pool.age)} old. Market cap ${pool.mcap}, 24h volume ${pool.vol}, 24h price change ${pool.change >= 0 ? '+' : ''}${pool.change}%.`,
    `Liquidity verdict: ${pool.liq} reserves, which is a ${liqTier}. Maximum order size to stay under 1% slippage is ${safe1} SOL (under 2% is ${safe2} SOL; smaller orders are always cleaner).`,
  ]

  // 2. Staged order evaluation
  if (typeof params.orderSol === 'number' && params.orderSol > 0) {
    const impact = params.orderImpactPct ?? 0
    if (impact >= 5) {
      lines.push(
        `Staged ticket warning: the user currently has ${params.orderSol} SOL typed in, which is too heavy for this pool and would immediately lose ${impact.toFixed(1)}% to slippage. Trimming down to ${safe2} SOL or less saves that loss.`,
      )
    } else if (impact >= 2) {
      lines.push(
        `Staged ticket note: the user's staged ${params.orderSol} SOL order carries noticeable ${impact.toFixed(1)}% slippage. Around ${safe1} SOL is cleaner.`,
      )
    } else {
      lines.push(
        `Staged ticket note: the user's staged ${params.orderSol} SOL order fits comfortably in this book with minimal ${impact.toFixed(2)}% slippage.`,
      )
    }
  }

  // 3. Short-term chart momentum (5m candles)
  if (recentCandles && recentCandles.length >= 4) {
    const sorted = [...recentCandles].sort((a, b) => a.t - b.t)
    const latest = sorted[sorted.length - 1]
    const bar15m = sorted[Math.max(0, sorted.length - 4)]
    const bar1h = sorted[Math.max(0, sorted.length - 13)]
    const chg15m = bar15m.c > 0 ? ((latest.c - bar15m.c) / bar15m.c) * 100 : 0
    const chg1h = bar1h.c > 0 ? ((latest.c - bar1h.c) / bar1h.c) * 100 : 0
    const high2h = Math.max(...sorted.map((c) => c.h))
    const low2h = Math.min(...sorted.map((c) => c.l))
    const fromHighPct = high2h > 0 ? ((latest.c - high2h) / high2h) * 100 : 0
    const fromLowPct = low2h > 0 ? ((latest.c - low2h) / low2h) * 100 : 0
    const rangePct = low2h > 0 ? ((high2h - low2h) / low2h) * 100 : 0

    let chartMood = 'consolidating sideways'
    if (chg15m >= 8 || (chg1h >= 15 && fromHighPct > -4)) {
      chartMood = 'pumping hard right near its recent 2-hour high (high risk of chasing a local top)'
    } else if (chg15m >= 3) {
      chartMood = 'pushing upward with fresh short-term momentum'
    } else if (chg15m <= -8 || fromHighPct <= -18) {
      chartMood = 'pulling back sharply from its recent 2-hour peak'
    } else if (chg15m <= -3) {
      chartMood = 'drifting lower over the last 15 minutes'
    } else if (rangePct < 3) {
      chartMood = 'moving flat in a tight sideways range'
    }

    lines.push(
      `Short-term chart (5-minute candles): ${chartMood}. Last 15 minutes: ${chg15m >= 0 ? '+' : ''}${chg15m.toFixed(1)}%, last hour: ${chg1h >= 0 ? '+' : ''}${chg1h.toFixed(1)}%. Currently ${Math.abs(fromHighPct).toFixed(1)}% below its 2-hour high and ${fromLowPct.toFixed(1)}% above its 2-hour low.`,
    )
  }

  // 4. 1h order flow + live recent tape + whale activity
  const flowMood =
    totalTx < 6
      ? 'very quiet tape with barely any recent swaps'
      : buyPct >= 62
        ? `buyers clearly in control (${buyPct}% buys across ${totalTx} hourly swaps)`
        : buyPct <= 40
          ? `sellers dominating the tape (only ${buyPct}% buys across ${totalTx} hourly swaps)`
          : `fairly balanced two-way flow (${buyPct}% buys across ${totalTx} hourly swaps)`
  lines.push(`Hourly order flow: ${flowMood}.`)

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
    const tapeLead =
      buySol > sellSol * 1.35
        ? 'recent buyers are outspending sellers'
        : sellSol > buySol * 1.35
          ? 'recent sellers are unloading more SOL than buyers'
          : 'recent buy and sell volume are closely matched'
    const whaleNote =
      biggest && biggest.sol >= 3
        ? ` Largest recent swap was a ${biggest.sol.toFixed(1)} SOL ${biggest.side}.`
        : ''
    lines.push(
      `Live swap tape (last ${sample.length} trades): ${tapeLead} (${buyCount} buys / ${sellCount} sells, ${buySol.toFixed(1)} SOL bought vs ${sellSol.toFixed(1)} SOL sold).${whaleNote}`,
    )
  }

  // 5. Security & whale concentration
  if (pool.risk === 'trap') {
    lines.push(
      `CRITICAL SECURITY WARNING: ${pool.symbol} is flagged as a honeypot or sell-lock trap (${pool.buysH1} buys vs ${pool.sellsH1} sells). Buys go through, but exits lock. NEVER suggest buying or staging an entry.`,
    )
  } else {
    const concNote =
      top10Pct != null
        ? top10Pct > 55
          ? `Top 10 wallets hold ${top10Pct}% of supply, which is concentrated whale risk.`
          : top10Pct > 35
            ? `Top 10 wallets hold ${top10Pct}% of supply (moderate concentration).`
            : `Top 10 wallets hold ${top10Pct}% of supply (healthy spread).`
        : 'Top 10 holder split is not loaded yet.'
    lines.push(
      `Security read: ${pool.risk === 'clean' ? 'looks clean with active two-way selling' : 'caution tier, keep position size disciplined'}${pool.gtScore != null ? ` (GT score ${Math.round(pool.gtScore)}/100)` : ''}. ${concNote}`,
    )
  }

  // 6. User position & wallet habits
  if (position) {
    const posState = position.locked
      ? `LOCKED in a honeypot (${position.costSol.toFixed(2)} SOL stuck)`
      : `${position.pnlPct >= 0 ? 'in profit' : 'underwater'} by ${position.pnlSol >= 0 ? '+' : ''}${position.pnlSol.toFixed(3)} SOL (${position.pnlPct >= 0 ? '+' : ''}${position.pnlPct.toFixed(1)}%) on a ${position.costSol.toFixed(2)} SOL cost basis`
    lines.push(`User's open position in ${pool.symbol}: ${posState}.`)
  } else {
    lines.push(`User's open position in ${pool.symbol}: none yet.`)
  }

  if (walletSummary) {
    const habitParts = [`${walletSummary.balanceSol.toFixed(1)} virtual SOL available`]
    if (walletSummary.otherOpenSymbols.length > 0) {
      habitParts.push(`also holding ${walletSummary.otherOpenSymbols.slice(0, 3).join(', ')}`)
    }
    if (walletSummary.closedTradesCount > 0) {
      habitParts.push(
        `${walletSummary.closedTradesCount} closed trades (${walletSummary.winRatePct}% win rate, Risk IQ ${walletSummary.riskIq}/100)`,
      )
      if (walletSummary.avgImpactPct >= 3) {
        habitParts.push(`habit note: user's recent fills averaged high ${walletSummary.avgImpactPct.toFixed(1)}% slippage`)
      }
    }
    lines.push(`User wallet context: ${habitParts.join('; ')}.`)
  }

  if (botContext) {
    lines.push(`Autonomous bots in this arena: ${botContext}`)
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
  if (
    input.pool.risk !== 'trap' &&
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
 * Safely parses Pip's structured JSON reply and validates/clamps any suggested action
 * against live safety constraints (never allows buying a honeypot or selling without a position).
 */
function parseStructuredCoachResponse(
  raw: string | null | undefined,
  input: CoachChatInput,
): { text: string; tone: CoachChatOutput['tone']; action?: CoachChatOutput['action'] } | null {
  if (!raw) return null
  const stripped = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  if (!stripped) return null

  const jsonMatch = stripped.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    const text = cleanModelText(stripped)
    if (!text) return null
    return { text, tone: inferTone(input), action: undefined }
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]) as {
      reply?: unknown
      tone?: unknown
      action?: { kind?: unknown; sol?: unknown; pct?: unknown } | null
    }
    const text = typeof parsed.reply === 'string' ? cleanModelText(parsed.reply) : ''
    if (!text) return null

    const rawTone = typeof parsed.tone === 'string' ? parsed.tone.toLowerCase() : ''
    let tone: CoachChatOutput['tone'] =
      rawTone === 'good' || rawTone === 'warn' || rawTone === 'danger' || rawTone === 'neutral'
        ? rawTone
        : inferTone(input)
    if (input.pool.risk === 'trap') tone = 'danger'

    let action: CoachChatOutput['action'] = undefined
    if (parsed.action && typeof parsed.action === 'object') {
      const kind = parsed.action.kind
      if (kind === 'open_agents') {
        action = { label: 'Open Agents Arena', kind: 'open_agents' }
      } else if (kind === 'quick_sell' && input.position && !input.position.locked) {
        const rawPct = Number(parsed.action.pct)
        const pct = rawPct >= 75 ? 100 : rawPct >= 38 ? 50 : 25
        const label =
          pct === 100
            ? 'Close 100% now'
            : input.position.pnlPct >= 0
              ? `Lock ${pct}% profit`
              : `Trim ${pct}%`
        action = { label, kind: 'quick_sell', pct }
      } else if (kind === 'set_size' && input.pool.risk !== 'trap') {
        const solPx = input.solPriceUsd > 0 ? input.solPriceUsd : 80
        const maxSafe = safeSolForImpact(input.pool.reserveUsd, solPx, 2)
        const maxAvail = Math.max(0.1, input.walletSummary?.balanceSol ?? 25)
        const rawSol = Number(parsed.action.sol)
        if (Number.isFinite(rawSol) && rawSol > 0) {
          const clamped = Math.max(0.1, Number(Math.min(25, maxAvail, Math.max(maxSafe * 1.5, 0.5), rawSol).toFixed(1)))
          action = { label: `Stage ${clamped} SOL`, kind: 'set_size', sol: clamped }
        }
      }
    }

    return { text, tone, action }
  } catch {
    const text = cleanModelText(stripped)
    if (!text) return null
    return { text, tone: inferTone(input), action: undefined }
  }
}

const FEW_SHOT_BLOCK = `STYLE EXAMPLES (fictional tone & JSON format examples on a fake coin "DEMO"; NEVER copy any numbers or trends from these examples, use ONLY the real LIVE BRIEFING below):
- User: "hey"
  Output: {"reply":"Hey, I'm Pip! I'm keeping an eye on DEMO with you, buyers are leaning in right now. Are you looking for an entry or just watching?","tone":"neutral","action":null}
- User: "how much should I put in?"
  Output: {"reply":"DEMO's book is fairly thin, so keeping your entry around 1.2 SOL avoids giving up extra slippage right off the bat. Want me to stage that size for you?","tone":"neutral","action":{"kind":"set_size","sol":1.2}}
- User: "is this a rug?"
  Output: {"reply":"Real sells are going through on the live tape, so it doesn't look like a sell-lock trap. Just watch the top 10 whale wallets since concentrated holders can dump fast.","tone":"warn","action":null}
- User: "should I take profit?"
  Output: {"reply":"Solid gain so far! Momentum is starting to cool, so locking half now takes your initial risk off the table while letting the rest ride.","tone":"good","action":{"kind":"quick_sell","pct":50}}`

function buildFallbackAnswer(input: CoachChatInput): CoachChatOutput {
  const { pool, solPriceUsd, top10Pct, position } = input
  const solPx = solPriceUsd > 0 ? solPriceUsd : 80
  const safe1 = safeSolForImpact(pool.reserveUsd, solPx, 1)
  const safe2 = safeSolForImpact(pool.reserveUsd, solPx, 2)
  const total = pool.buysH1 + pool.sellsH1
  const buyPct = total > 0 ? Math.round((pool.buysH1 / total) * 100) : 50
  const lower = input.question.toLowerCase()
  const action = pickSuggestedAction(input)

  let text: string
  if (CASUAL_RE.test(lower)) {
    text = `Hey, I'm Pip! I'm keeping an eye on ${pool.symbol} with you right now. Liquidity looks ${pool.reserveUsd >= 25_000 ? 'solid' : 'pretty thin'}, and ${buyPct >= 52 ? 'buyers have the edge' : 'sellers are still leaning on it'}. Want a quick take on entry timing or safe sizing?`
  } else if (pool.risk === 'trap') {
    text = `I'd stay out of ${pool.symbol}. It's showing classic honeypot behavior where buys go through but sells get stuck. Good one to watch from the sidelines.`
  } else if (lower.includes('size') || lower.includes('slip')) {
    text = `With ${pool.liq} in the pool, keeping your order around ${safe1} to ${safe2} SOL lets you get in and out cleanly without moving the price against yourself.`
  } else if (lower.includes('rug') || (lower.includes('safe') && !lower.includes('size')) || lower.includes('holder')) {
    text = `${pool.symbol} looks ${pool.risk === 'clean' ? 'relatively clean' : 'a bit cautious'} right now, with active sells going through${top10Pct != null ? ` and the top 10 wallets holding about ${top10Pct}%` : ''}. Still smart to size calmly.`
  } else if (lower.includes('bot') || lower.includes('agent')) {
    text = input.botContext || `The 3 AI bots are scanning live Solana pools right now, and you can jump to the Agents tab to compare positions.`
  } else if (position && (lower.includes('sell') || lower.includes('exit'))) {
    text = `You're currently ${position.pnlPct >= 0 ? 'in profit' : 'slightly underwater'} on ${pool.symbol}. Taking partial profit on strength or cutting early if momentum fades is how you keep your Risk IQ high.`
  } else {
    text = `${pool.symbol} has ${pool.reserveUsd >= 25_000 ? 'healthy' : 'thin'} depth right now and ${buyPct >= 52 ? 'buyers are showing steady interest' : 'sellers are still dominating the tape'}. If you take a shot, a light ${safe1} SOL starter keeps your risk controlled.`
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
 * Calls NVIDIA NIM Chat Completions grounded in live CoinGecko telemetry.
 * Falls back cleanly if NVIDIA_API_KEY is not configured or the upstream call fails.
 */
export async function askNvidiaCoach(input: CoachChatInput): Promise<CoachChatOutput> {
  const apiKey = readEnvKey('NVIDIA_API_KEY')
  const model = getNvidiaModel()
  if (!apiKey) {
    return buildFallbackAnswer(input)
  }

  const briefing = buildPreDigestedBriefing({
    pool: input.pool,
    solPriceUsd: input.solPriceUsd,
    orderSol: input.orderSol,
    orderImpactPct: input.orderImpactPct,
    top10Pct: input.top10Pct,
    position: input.position,
    recentCandles: input.recentCandles,
    recentTrades: input.recentTrades,
    walletSummary: input.walletSummary,
    botContext: input.botContext,
  })

  const systemPrompt = `You are Pip, a sharp, warm, human-sounding Solana trading co-pilot sitting beside the user while they paper-trade ${input.pool.symbol}.

How to think and speak:
- Sound like an experienced friend on a trading desk. NEVER dump raw metric lists or robotic summaries.
- If the user says something casual ("hey", "yo", "thanks", "whats up"), keep it warm and super brief (2 short sentences, under 30 words) with one quick high-level vibe check on ${input.pool.symbol} and no stat dumps.
- NEVER copy any numbers, chart trends, or prices from the STYLE EXAMPLES. Every fact you state MUST come strictly from the LIVE PRE-DIGESTED BRIEFING below.
- Stay focused on ${input.pool.symbol} and disciplined Solana trading (slippage, liquidity depth, chart trend, whale flow, rug/honeypot safety, taking profits, cutting losses). If asked something unrelated, playfully deflect in a few words and steer back to ${input.pool.symbol}.
- Translate the briefing below into clear plain English. Mention at most 1 or 2 real numbers from the briefing to support your point, and NEVER invent numbers or misread units.
- Keep your reply to 2 or 3 natural sentences (under 65 words). Never use em dashes or en dashes. No markdown, no bullet points, no "not financial advice" disclaimers.

Output STRICTLY valid JSON matching this schema (no extra text outside the JSON):
{"reply": "your plain-English response", "tone": "neutral" | "good" | "warn" | "danger", "action": null | {"kind": "set_size", "sol": number} | {"kind": "quick_sell", "pct": 25 | 50 | 100} | {"kind": "open_agents"}}

Action rules:
- Use action: null for casual greetings, general questions, or whenever you advise waiting or avoiding the trade.
- ONLY use {"kind": "set_size", "sol": X} when you actively recommend a specific smaller/safer buy size AND the coin is NOT a honeypot.
- ONLY use {"kind": "quick_sell", "pct": 25 | 50 | 100} when the user currently holds an UNLOCKED open position in ${input.pool.symbol} and you recommend taking profit or cutting loss.
- Use {"kind": "open_agents"} only when comparing with or checking the autonomous AI bots.

${FEW_SHOT_BLOCK}

LIVE PRE-DIGESTED BRIEFING FOR ${input.pool.symbol} (USE ONLY THESE REAL FACTS):
${briefing}`

  const historyMessages = (input.recentHistory ?? []).slice(-6).map((m) =>
    m.role === 'assistant'
      ? { role: 'assistant' as const, content: JSON.stringify({ reply: m.content, tone: 'neutral', action: null }) }
      : { role: 'user' as const, content: m.content },
  )

  const messages = [
    { role: 'system' as const, content: systemPrompt },
    ...historyMessages,
    { role: 'user' as const, content: input.question },
  ]

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12_000)

    const res = await fetch(NVIDIA_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.55,
        max_tokens: 220,
        chat_template_kwargs: { enable_thinking: false },
      }),
      signal: controller.signal,
    })
    clearTimeout(timer)

    if (!res.ok) {
      return buildFallbackAnswer(input)
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const parsed = parseStructuredCoachResponse(data.choices?.[0]?.message?.content, input)
    if (!parsed) {
      return buildFallbackAnswer(input)
    }

    return {
      text: parsed.text,
      tone: parsed.tone,
      provider: 'nvidia',
      model,
      action: parsed.action,
    }
  } catch {
    return buildFallbackAnswer(input)
  }
}

/**
 * Optionally enriches a closed trade's coachTip using NVIDIA NIM while preserving
 * exact deterministic 4-axis Risk IQ scores.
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

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 6_000)
    const dims = params.autopsy.dimensions.map((d) => `${d.label}: ${d.score}/100`).join(', ')

    const res = await fetch(NVIDIA_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: getNvidiaModel(),
        temperature: 0.4,
        max_tokens: 80,
        chat_template_kwargs: { enable_thinking: false },
        messages: [
          {
            role: 'system',
            content:
              'You are Pip, a sharp Solana AI trade co-pilot. Write ONE punchy, specific 1-sentence post-trade coaching takeaway (under 28 words) grounded strictly in the numbers provided. Never use em dashes or en dashes. No markdown or disclaimers.',
          },
          {
            role: 'user',
            content: `Closed ${params.symbol} (${params.sizeSol.toFixed(2)} SOL) for ${params.pnlSol >= 0 ? '+' : ''}${params.pnlSol.toFixed(3)} SOL (${params.pnlPct >= 0 ? '+' : ''}${params.pnlPct.toFixed(1)}%). Entry impact ${params.entryImpactPct}%, exit impact ${params.exitImpactPct}%, pool reserves $${Math.round(params.reserveUsd)}. Risk IQ ${params.autopsy.riskIq}/100 (${dims}).`,
          },
        ],
      }),
      signal: controller.signal,
    })
    clearTimeout(timer)

    if (!res.ok) return params.autopsy
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const tip = cleanModelText(data.choices?.[0]?.message?.content)
    if (!tip) return params.autopsy
    return { ...params.autopsy, coachTip: tip }
  } catch {
    return params.autopsy
  }
}

export type CoachReactionEvent =
  | { kind: 'pool_open' }
  | { kind: 'trade_fill'; side: 'buy' | 'sell'; sol: number; impactPct: number; pnlSol?: number; pnlPct?: number }
  | { kind: 'pnl_milestone'; pnlSol: number; pnlPct: number }
  | { kind: 'whale_swap'; side: 'buy' | 'sell'; sol: number; wallet: string; price: number }

/**
 * Generates a short, punchy NVIDIA NIM speech-bubble reaction (<= 22 words)
 * written right beside the peeping AI Coach's head when trades or market events happen.
 */
export async function reactWithNvidiaCoach(input: {
  event: CoachReactionEvent
  pool: LivePool
  solPriceUsd: number
  top10Pct: number | null
  position?: CoachChatInput['position']
  recentCandles?: OhlcvCandle[]
  recentTrades?: PoolTrade[]
  walletSummary?: CoachWalletSummary
}): Promise<CoachChatOutput> {
  const { event, pool, solPriceUsd, top10Pct, position, recentCandles, recentTrades, walletSummary } = input
  const solPx = solPriceUsd > 0 ? solPriceUsd : 80
  const safe1 = safeSolForImpact(pool.reserveUsd, solPx, 1)
  const totalTx = pool.buysH1 + pool.sellsH1
  const buyPct = totalTx > 0 ? Math.round((pool.buysH1 / totalTx) * 100) : 50
  const briefing = buildPreDigestedBriefing({
    pool,
    solPriceUsd,
    top10Pct,
    position,
    recentCandles,
    recentTrades,
    walletSummary,
  })

  // Compute default tone, action, and instant fallback text
  let tone: CoachChatOutput['tone'] = 'neutral'
  let action: CoachChatOutput['action'] = undefined
  let fallbackText = ''
  let eventPrompt = ''

  if (event.kind === 'pool_open') {
    if (pool.risk === 'trap') {
      tone = 'danger'
      fallbackText = `Careful on ${pool.symbol}: honeypot flags triggered (${pool.buysH1}B/${pool.sellsH1}S). Sells will lock!`
    } else if (pool.reserveUsd < 15_000) {
      tone = 'warn'
      action = { label: `Set ${safe1} SOL`, kind: 'set_size', sol: safe1 }
      fallbackText = `Thin book on ${pool.symbol} (${pool.liq}). Keep size near ${safe1} SOL to avoid slippage.`
    } else {
      tone = 'good'
      fallbackText = `Watching ${pool.symbol} with you: ${pool.liq} reserves, ${buyPct}% 1h buys. Click me anytime.`
    }
    eventPrompt = `The trader just opened ${pool.symbol} (${pool.dex}, pool age: ${fmtAgeLong(pool.age)} old, ${pool.liq} reserves, ${buyPct}% 1h buys across ${totalTx} swaps, 24h ${pool.change}%, risk=${pool.risk}, GT=${pool.gtScore ?? 'unscored'}, Top10=${top10Pct ?? 'unknown'}%). Safe <1% size is ${safe1} SOL. Give a crisp 1-sentence greeting & immediate risk read.`
  } else if (event.kind === 'trade_fill') {
    if (event.side === 'buy') {
      tone = pool.risk === 'trap' ? 'danger' : event.impactPct >= 4 ? 'warn' : 'good'
      fallbackText =
        event.impactPct >= 4
          ? `Filled ${event.sol} SOL on ${pool.symbol}, but ${event.impactPct.toFixed(1)}% slippage is steep. Aim near ${safe1} SOL next time.`
          : `Clean ${event.sol} SOL entry on ${pool.symbol} (${event.impactPct.toFixed(2)}% impact). I'm tracking live flow with you.`
      eventPrompt = `The trader just BOUGHT ${event.sol} SOL of ${pool.symbol} at ${event.impactPct.toFixed(2)}% slippage (reserves ${pool.liq}, 1h ${buyPct}% buys, risk=${pool.risk}, safe <1% size=${safe1} SOL). React immediately in 1 punchy coaching sentence praising clean execution or critiquing high slippage/risk.`
    } else {
      const up = (event.pnlSol ?? 0) >= 0
      tone = up ? 'good' : 'neutral'
      fallbackText = up
        ? `Nice exit on ${pool.symbol}! Banked +${(event.pnlSol ?? 0).toFixed(3)} SOL (${(event.pnlPct ?? 0).toFixed(1)}%).`
        : `Closed ${pool.symbol} at ${(event.pnlSol ?? 0).toFixed(3)} SOL (${(event.pnlPct ?? 0).toFixed(1)}%). Protecting capital beats holding a rug.`
      eventPrompt = `The trader just SOLD ${event.sol} SOL of ${pool.symbol} for ${(event.pnlSol ?? 0) >= 0 ? '+' : ''}${(event.pnlSol ?? 0).toFixed(3)} SOL (${(event.pnlPct ?? 0) >= 0 ? '+' : ''}${(event.pnlPct ?? 0).toFixed(1)}%, exit impact ${event.impactPct.toFixed(2)}%). React in 1 sharp coaching sentence.`
    }
  } else if (event.kind === 'pnl_milestone') {
    const up = event.pnlPct >= 0
    tone = up ? 'good' : 'danger'
    action = up
      ? { label: 'Take 50% profit', kind: 'quick_sell', pct: 50 }
      : { label: 'Cut 100% now', kind: 'quick_sell', pct: 100 }
    fallbackText = up
      ? `Up +${event.pnlPct.toFixed(1)}% on ${pool.symbol}! Bank half now to lock gains?`
      : `${pool.symbol} slipped to ${event.pnlPct.toFixed(1)}%. Cut risk now to protect your Risk IQ?`
    eventPrompt = `The trader holds ${pool.symbol} and just crossed ${up ? '+' : ''}${event.pnlPct.toFixed(1)}% (${up ? '+' : ''}${event.pnlSol.toFixed(3)} SOL) while 1h buy share is ${buyPct}% and reserves are ${pool.liq}. Give 1 urgent, calm coaching sentence on taking partial profit or cutting the stop.`
  } else {
    const isSell = event.side === 'sell'
    tone = isSell ? 'danger' : 'good'
    if (isSell && position && !position.locked) {
      action = { label: 'Sell 50% now', kind: 'quick_sell', pct: 50 }
    }
    fallbackText = isSell
      ? `Whale dump! ${event.wallet} sold ${event.sol.toFixed(1)} SOL of ${pool.symbol} on live tape.`
      : `Whale buy! ${event.wallet} just aped ${event.sol.toFixed(1)} SOL into ${pool.symbol}.`
    eventPrompt = `Live Solana G2 swap alert on ${pool.symbol}: wallet ${event.wallet} just ${isSell ? 'SOLD' : 'BOUGHT'} ${event.sol.toFixed(1)} SOL at $${event.price} (reserves ${pool.liq}). User ${position ? `holds ${position.costSol.toFixed(2)} SOL (${position.pnlPct >= 0 ? '+' : ''}${position.pnlPct.toFixed(1)}%)` : 'is watching'}. React in 1 sharp sentence.`
  }

  const apiKey = readEnvKey('NVIDIA_API_KEY')
  const model = getNvidiaModel()
  if (!apiKey) {
    return { text: fallbackText, tone, provider: 'fallback', model: 'coingecko-rules', action }
  }

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 7_000)

    const res = await fetch(NVIDIA_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.55,
        max_tokens: 90,
        chat_template_kwargs: { enable_thinking: false },
        messages: [
          {
            role: 'system',
            content: `You are Pip, a friendly, sharp Solana AI trading co-pilot peeping from the side of the terminal. Write ONE natural, easy-to-understand speech-bubble sentence (under 24 words) explaining what matters right now in plain English. Mention at most 1 key number from the briefing, never dump raw stats, and never use em dashes or en dashes. No quotes, no markdown, no disclaimers.\n\nLIVE BRIEFING:\n${briefing}`,
          },
          { role: 'user', content: eventPrompt },
        ],
      }),
      signal: controller.signal,
    })
    clearTimeout(timer)

    if (!res.ok) {
      return { text: fallbackText, tone, provider: 'fallback', model: 'coingecko-rules', action }
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const content = cleanModelText(data.choices?.[0]?.message?.content)
    if (!content) {
      return { text: fallbackText, tone, provider: 'fallback', model: 'coingecko-rules', action }
    }
    return {
      text: content,
      tone,
      provider: 'nvidia',
      model,
      action,
    }
  } catch {
    return { text: fallbackText, tone, provider: 'fallback', model: 'coingecko-rules', action }
  }
}

let lastAgentNarrationAt = 0

/**
 * Generates authentic NVIDIA NIM reasoning copy for the 3 autonomous trading agents
 * (rate-limited to at most once every 10s so it stays crisp and quota-friendly).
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

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 6_000)

    const res = await fetch(NVIDIA_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: getNvidiaModel(),
        temperature: 0.45,
        max_tokens: 85,
        chat_template_kwargs: { enable_thinking: false },
        messages: [
          {
            role: 'system',
            content: `You are ${params.agentName}, an autonomous Solana paper-trading AI agent (${params.persona}). Write ONE sharp 1-sentence reasoning log (under 28 words) explaining your ${params.action} decision on ${params.symbol} citing ONLY the exact live metrics provided. Never use em dashes or en dashes. No markdown, no surrounding quotes.`,
          },
          { role: 'user', content: `Action: ${params.action} ${params.symbol}. Live telemetry: ${params.metricsSummary}` },
        ],
      }),
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!res.ok) return params.fallbackWhy
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const content = cleanModelText(data.choices?.[0]?.message?.content)
    return content || params.fallbackWhy
  } catch {
    return params.fallbackWhy
  }
}
