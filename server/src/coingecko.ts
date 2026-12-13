import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SERVER_DIR = path.resolve(__dirname, '..')
const WORKSPACE_ROOT = path.resolve(SERVER_DIR, '..')

// Load .env reliably regardless of cwd (works with `npm --prefix server run dev` or `cd server && npm run dev`)
const envCandidates = [
  path.join(WORKSPACE_ROOT, '.env'),
  path.join(WORKSPACE_ROOT, 'web', '.env'),
  path.join(SERVER_DIR, '.env'),
]
for (const envPath of envCandidates) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath })
  }
}

const API_KEY = process.env.COINGECKO_API_KEY?.trim() || ''
export function getApiKey(): string {
  return API_KEY
}
if (!API_KEY) {
  console.warn('[CoinGecko] COINGECKO_API_KEY not found in:', envCandidates.join(', '))
} else {
  console.log('[CoinGecko] API key loaded successfully')
}
const BASE_URL = 'https://pro-api.coingecko.com/api/v3'

export type RiskLevel = 'clean' | 'caution' | 'trap'

export type LivePool = {
  id: string
  poolAddress: string
  baseTokenAddress: string
  symbol: string
  name: string
  dex: string
  price: number
  change: number
  liq: string
  reserveUsd: number
  vol: string
  vol24h: number
  mcap: string
  mcapUsd: number
  age: string
  createdAt: string | null
  risk: RiskLevel
  gtScore: number | null
  buysH1: number
  sellsH1: number
  holders: number
  imageUrl: string | null
  spark: number[]
  arena: 'fresh' | 'longtail' | 'rwa'
}

export type OhlcvCandle = {
  t: number
  o: number
  h: number
  l: number
  c: number
  v: number
}

export type PoolTrade = {
  id: string
  side: 'buy' | 'sell'
  sol: number
  usd: number
  price: number
  wallet: string
  timestamp: string
  txHash: string
}

export type RugCheckSummary = {
  rugged: boolean
  isHoneypot: boolean
  freezeAuthority: boolean
  mintAuthority: boolean
  dangerFlags: string[]
  warnFlags: string[]
  scoreNormalised: number | null
}

export type TokenHealth = {
  gtScore: number | null
  top10Pct: number | null
  holdersCount: number | null
  risk: RiskLevel
  rugged?: boolean
  onChainFlags?: string[]
  checks: { label: string; ok: boolean; note?: string }[]
}

export type TokenHolder = {
  rank: number
  address: string
  label: string | null
  amount: number
  percentage: number
  valueUsd: number
  explorerUrl: string
}

// Simple TTL in-memory cache to protect CoinGecko rate limits
const cache = new Map<string, { expires: number; value: unknown }>()

async function cached<T>(key: string, ttlMs: number, fetcher: () => Promise<T>): Promise<T> {
  const hit = cache.get(key)
  if (hit && hit.expires > Date.now()) {
    return hit.value as T
  }
  const value = await fetcher()
  cache.set(key, { expires: Date.now() + ttlMs, value })
  return value
}

async function cgFetch<T>(endpoint: string): Promise<T> {
  if (!API_KEY) {
    console.error('[CoinGecko] COINGECKO_API_KEY is missing in environment')
    throw new Error('Live market data is temporarily unavailable. Please try again shortly.')
  }
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    headers: {
      accept: 'application/json',
      'x-cg-pro-api-key': API_KEY,
    },
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`CoinGecko ${res.status} on ${endpoint}: ${body.slice(0, 200)}`)
  }
  return (await res.json()) as T
}

export function fmtCompactUsd(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '$0'
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`
  return `$${n.toFixed(0)}`
}

export function fmtAge(iso: string | null | undefined): string {
  if (!iso) return '-'
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (diffSec < 60) return `${diffSec}s`
  const m = Math.floor(diffSec / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h`
  const d = Math.floor(h / 24)
  if (d < 365) return `${d}d`
  return `${Math.floor(d / 365)}y`
}

/** Converts compact pool age strings ("2m", "4h", "3d") into unambiguous English for LLM prompts. */
export function fmtAgeLong(age: string | null | undefined): string {
  if (!age || age === '-') return 'unknown age'
  const match = age.trim().match(/^(\d+)\s*(s|m|h|d|y)$/i)
  if (!match) return age
  const n = Number(match[1])
  const unit = match[2].toLowerCase()
  const names: Record<string, [string, string]> = {
    s: ['second', 'seconds'],
    m: ['minute', 'minutes'],
    h: ['hour', 'hours'],
    d: ['day', 'days'],
    y: ['year', 'years'],
  }
  const [singular, plural] = names[unit] ?? [unit, unit]
  return `${n} ${n === 1 ? singular : plural}`
}

function buildSpark(change24h: number, h6: number, h1: number, m5: number): number[] {
  // Construct a clean 12-point shape from real multi-timeframe CoinGecko price changes
  const p0 = 100
  const p3 = p0 * (1 + (change24h - h6) / 100)
  const p7 = p0 * (1 + (change24h - h1) / 100)
  const p10 = p0 * (1 + (change24h - m5) / 100)
  const p11 = p0 * (1 + change24h / 100)
  return [
    p0,
    p0 + (p3 - p0) * 0.35,
    p0 + (p3 - p0) * 0.7,
    p3,
    p3 + (p7 - p3) * 0.25,
    p3 + (p7 - p3) * 0.55,
    p3 + (p7 - p3) * 0.8,
    p7,
    p7 + (p10 - p7) * 0.4,
    p7 + (p10 - p7) * 0.75,
    p10,
    p11,
  ].map((v) => Math.max(1, Number(v.toFixed(2))))
}

function classifyPoolRisk(
  reserveUsd: number,
  buysH1: number,
  sellsH1: number,
  gtScore: number | null,
): RiskLevel {
  // Real heuristic grounded in CoinGecko telemetry:
  // Flag as trap if liquidity is drained/rugged (< $500), GT score is very low,
  // or one-sided buy-only honeypot signature is present.
  if (reserveUsd < 500) return 'trap'
  if (gtScore !== null && gtScore < 40) return 'trap'
  if (buysH1 >= 25 && sellsH1 <= 1) return 'trap'
  if (buysH1 >= 12 && sellsH1 === 0 && reserveUsd < 5_000) return 'trap'
  if (
    reserveUsd < 10_000 ||
    (gtScore !== null && gtScore < 65) ||
    (buysH1 + sellsH1 > 20 && sellsH1 / Math.max(1, buysH1 + sellsH1) < 0.08)
  ) {
    return 'caution'
  }
  return 'clean'
}

type RawPoolResponse = {
  data?: Array<{
    id: string
    attributes: {
      address: string
      name: string
      pool_created_at?: string | null
      base_token_price_usd?: string | null
      fdv_usd?: string | null
      market_cap_usd?: string | null
      reserve_in_usd?: string | null
      volume_usd?: { h24?: string | null }
      price_change_percentage?: { m5?: string; h1?: string; h6?: string; h24?: string }
      transactions?: { h1?: { buys?: number; sells?: number } }
    }
    relationships?: {
      base_token?: { data?: { id?: string } }
      dex?: { data?: { id?: string } }
    }
  }>
  included?: Array<{
    id: string
    type: string
    attributes?: {
      address?: string
      name?: string
      symbol?: string
      image_url?: string | null
      gt_score?: number | null
    }
  }>
}

function mapRawPools(
  raw: RawPoolResponse,
  arena: 'fresh' | 'longtail' | 'rwa',
  options?: { dedupeBySymbol?: boolean },
): LivePool[] {
  const dedupeBySymbol = options?.dedupeBySymbol ?? true
  const includedMap = new Map<string, NonNullable<RawPoolResponse['included']>[number]>()
  for (const item of raw.included ?? []) {
    includedMap.set(`${item.type}:${item.id}`, item)
  }

  const out: LivePool[] = []
  const seenSymbols = new Set<string>()
  const seenPools = new Set<string>()

  for (const p of raw.data ?? []) {
    const a = p.attributes
    if (!a?.address || seenPools.has(a.address)) continue
    const baseTokenId = p.relationships?.base_token?.data?.id ?? ''
    const dexId = p.relationships?.dex?.data?.id ?? ''
    const tokenMeta = includedMap.get(`token:${baseTokenId}`)?.attributes
    const dexMeta = includedMap.get(`dex:${dexId}`)?.attributes

    const symbol = (tokenMeta?.symbol || a.name.split('/')[0] || 'TOKEN').trim().toUpperCase()
    if (dedupeBySymbol && seenSymbols.has(symbol)) continue

    const price = parseFloat(a.base_token_price_usd ?? '0')
    const reserveUsd = parseFloat(a.reserve_in_usd ?? '0')
    if (!Number.isFinite(price) || price <= 0) continue

    seenPools.add(a.address)
    seenSymbols.add(symbol)

    const vol24h = parseFloat(a.volume_usd?.h24 ?? '0') || 0
    const mcapUsd = parseFloat(a.market_cap_usd ?? a.fdv_usd ?? '0') || 0
    const change24h = parseFloat(a.price_change_percentage?.h24 ?? '0') || 0
    const changeH6 = parseFloat(a.price_change_percentage?.h6 ?? '0') || 0
    const changeH1 = parseFloat(a.price_change_percentage?.h1 ?? '0') || 0
    const changeM5 = parseFloat(a.price_change_percentage?.m5 ?? '0') || 0
    const buysH1 = a.transactions?.h1?.buys ?? 0
    const sellsH1 = a.transactions?.h1?.sells ?? 0
    const gtScore = typeof tokenMeta?.gt_score === 'number' ? tokenMeta.gt_score : null
    const baseTokenAddress = tokenMeta?.address || baseTokenId.replace(/^solana_/, '')

    out.push({
      id: p.id,
      poolAddress: a.address,
      baseTokenAddress,
      symbol,
      name: tokenMeta?.name || a.name.split('/')[0]?.trim() || symbol,
      dex: dexMeta?.name || dexId.replace(/-/g, ' ') || 'Solana DEX',
      price,
      change: Number(change24h.toFixed(2)),
      liq: fmtCompactUsd(reserveUsd),
      reserveUsd,
      vol: fmtCompactUsd(vol24h),
      vol24h,
      mcap: fmtCompactUsd(mcapUsd),
      mcapUsd,
      age: fmtAge(a.pool_created_at),
      createdAt: a.pool_created_at ?? null,
      risk: classifyPoolRisk(reserveUsd, buysH1, sellsH1, gtScore),
      gtScore,
      buysH1,
      sellsH1,
      holders: 0,
      imageUrl:
        tokenMeta?.image_url && !tokenMeta.image_url.includes('missing.png') && tokenMeta.image_url.startsWith('http')
          ? tokenMeta.image_url
          : null,
      spark: buildSpark(change24h, changeH6, changeH1, changeM5),
      arena,
    })
  }

  return out
}

export async function getSolPrice(): Promise<{ usd: number; change24h: number }> {
  return cached('sol-price', 15_000, async () => {
    const data = await cgFetch<{ solana?: { usd?: number; usd_24h_change?: number } }>(
      '/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true',
    )
    return {
      usd: data.solana?.usd ?? 0,
      change24h: Number((data.solana?.usd_24h_change ?? 0).toFixed(2)),
    }
  })
}

function mergeRawResponses(responses: RawPoolResponse[]): RawPoolResponse {
  const data: NonNullable<RawPoolResponse['data']> = []
  const included: NonNullable<RawPoolResponse['included']> = []
  for (const r of responses) {
    if (r.data) data.push(...r.data)
    if (r.included) included.push(...r.included)
  }
  return { data, included }
}

async function fetchPages(buildPath: (page: number) => string, pages = 3): Promise<RawPoolResponse> {
  const results = await Promise.all(
    Array.from({ length: pages }, (_, i) =>
      cgFetch<RawPoolResponse>(buildPath(i + 1)).catch(() => ({ data: [], included: [] })),
    ),
  )
  return mergeRawResponses(results)
}

export async function getArenas(): Promise<{
  fresh: LivePool[]
  longtail: LivePool[]
  rwa: LivePool[]
  updatedAt: number
}> {
  return cached('arenas-solana-v2', 15_000, async () => {
    const [freshRaw, trendingRaw, rwaRaw] = await Promise.all([
      fetchPages((p) => `/onchain/networks/solana/new_pools?include=base_token,dex&page=${p}`, 3),
      fetchPages((p) => `/onchain/networks/solana/trending_pools?include=base_token,dex&page=${p}`, 3),
      fetchPages(
        (p) => `/onchain/pools/megafilter?networks=solana&quote_token_preset=rwa_stock&include=base_token,dex&page=${p}`,
        2,
      ),
    ])

    let rwaPools = mapRawPools(rwaRaw, 'rwa')
    // Supplement with deep high-volume Solana pools so Real Yield always has a rich list
    if (rwaPools.length < 25) {
      const topRaw = await fetchPages(
        (p) => `/onchain/networks/solana/pools?include=base_token,dex&sort=h24_volume_usd_desc&page=${p}`,
        3,
      )
      const extra = mapRawPools(topRaw, 'rwa')
      const seen = new Set(rwaPools.map((x) => x.symbol))
      for (const item of extra) {
        if (!seen.has(item.symbol)) {
          seen.add(item.symbol)
          rwaPools.push(item)
        }
      }
    }

    return {
      fresh: mapRawPools(freshRaw, 'fresh').slice(0, 50),
      longtail: mapRawPools(trendingRaw, 'longtail').slice(0, 50),
      rwa: rwaPools.slice(0, 50),
      updatedAt: Date.now(),
    }
  })
}

export async function getPoolOhlcv(
  poolAddress: string,
  tf: string,
  options?: { limit?: number; beforeTimestamp?: number },
): Promise<OhlcvCandle[]> {
  const tfMap: Record<string, { timeframe: string; aggregate: number }> = {
    '1s': { timeframe: 'second', aggregate: 1 },
    '1m': { timeframe: 'minute', aggregate: 1 },
    '5m': { timeframe: 'minute', aggregate: 5 },
    '15m': { timeframe: 'minute', aggregate: 15 },
    '1h': { timeframe: 'hour', aggregate: 1 },
    '4h': { timeframe: 'hour', aggregate: 4 },
    '1d': { timeframe: 'day', aggregate: 1 },
  }
  const spec = tfMap[tf] ?? tfMap['1m']
  const limit = Math.min(1000, Math.max(20, options?.limit ?? 300))
  const before =
    typeof options?.beforeTimestamp === 'number' && Number.isFinite(options.beforeTimestamp) && options.beforeTimestamp > 0
      ? Math.floor(options.beforeTimestamp)
      : null

  const cacheKey = `ohlcv:${poolAddress}:${tf}:${limit}:${before ?? 'latest'}`
  const ttl = before ? 60_000 : 12_000

  return cached(cacheKey, ttl, async () => {
    const beforeParam = before ? `&before_timestamp=${before}` : ''
    const path = `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${spec.timeframe}?aggregate=${spec.aggregate}&limit=${limit}&currency=usd${beforeParam}`
    try {
      const res = await cgFetch<{
        data?: { attributes?: { ohlcv_list?: [number, number, number, number, number, number][] } }
      }>(path)
      const list = res.data?.attributes?.ohlcv_list ?? []
      return list
        .slice()
        .reverse()
        .map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }))
    } catch {
      // Fallback to 1m if 1s REST history is unavailable for older/low-activity pools
      if (tf === '1s') {
        const fallbackRes = await cgFetch<{
          data?: { attributes?: { ohlcv_list?: [number, number, number, number, number, number][] } }
        }>(
          `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/minute?aggregate=1&limit=${Math.min(limit, 120)}&currency=usd${beforeParam}`,
        )
        const list = fallbackRes.data?.attributes?.ohlcv_list ?? []
        return list
          .slice()
          .reverse()
          .map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }))
      }
      throw new Error('Failed to fetch pool OHLCV')
    }
  })
}

export async function getPoolTrades(poolAddress: string, solPriceUsd: number): Promise<PoolTrade[]> {
  return cached(`trades:${poolAddress}`, 8_000, async () => {
    const res = await cgFetch<{
      data?: Array<{
        id: string
        attributes: {
          kind: 'buy' | 'sell'
          volume_in_usd?: string
          price_to_in_usd?: string
          price_from_in_usd?: string
          tx_from_address?: string
          block_timestamp?: string
          tx_hash?: string
        }
      }>
    }>(`/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/trades`)

    return (res.data ?? []).slice(0, 20).map((t) => {
      const a = t.attributes
      const usd = parseFloat(a.volume_in_usd ?? '0') || 0
      const price =
        a.kind === 'buy'
          ? parseFloat(a.price_to_in_usd ?? '0') || 0
          : parseFloat(a.price_from_in_usd ?? '0') || 0
      const addr = a.tx_from_address ?? 'Solana'
      const shortWallet = addr.length > 8 ? `${addr.slice(0, 4)}…${addr.slice(-3)}` : addr

      return {
        id: t.id,
        side: a.kind === 'sell' ? 'sell' : 'buy',
        sol: solPriceUsd > 0 ? Number((usd / solPriceUsd).toFixed(2)) : 0,
        usd,
        price,
        wallet: shortWallet,
        timestamp: a.block_timestamp ?? new Date().toISOString(),
        txHash: a.tx_hash ?? '',
      }
    })
  })
}

export async function getRugCheckSummary(tokenAddress: string): Promise<RugCheckSummary | null> {
  if (!tokenAddress || !SOLANA_BASE58_RE.test(tokenAddress)) return null
  return cached(`rugcheck:${tokenAddress}`, 300_000, async () => {
    type RugCheckResp = {
      score?: number
      score_normalised?: number
      rugged?: boolean
      risks?: Array<{
        name?: string
        description?: string
        level?: string
        score?: number
      }>
    }
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 3500)
    try {
      const res = await fetch(
        `https://api.rugcheck.xyz/v1/tokens/${encodeURIComponent(tokenAddress)}/report/summary`,
        {
          headers: { accept: 'application/json' },
          signal: ctrl.signal,
        },
      )
      if (!res.ok) return null
      const data = (await res.json()) as RugCheckResp
      const risks = Array.isArray(data.risks) ? data.risks : []
      const dangerFlags: string[] = []
      const warnFlags: string[] = []
      let freezeAuthority = false
      let mintAuthority = false
      let transferTrap = false

      for (const r of risks) {
        const name = (r.name || '').trim()
        const lower = `${name} ${r.description || ''}`.toLowerCase()
        const lvl = (r.level || '').toLowerCase()
        if (lower.includes('freeze authority')) freezeAuthority = true
        if (lower.includes('mint authority')) mintAuthority = true
        if (
          lower.includes('honeypot') ||
          lower.includes('transfer fee') ||
          lower.includes('permanent delegate') ||
          lower.includes('non-transferable') ||
          lower.includes('freeze')
        ) {
          if (lvl === 'danger' || lvl === 'critical' || lower.includes('honeypot') || lower.includes('permanent delegate')) {
            transferTrap = true
          }
        }
        if (name) {
          if (lvl === 'danger' || lvl === 'critical') dangerFlags.push(name)
          else if (lvl === 'warn' || lvl === 'warning') warnFlags.push(name)
        }
      }

      const rugged = Boolean(data.rugged)
      const isHoneypot = rugged || freezeAuthority || transferTrap
      const scoreNormalised =
        typeof data.score_normalised === 'number' && Number.isFinite(data.score_normalised)
          ? Math.round(data.score_normalised)
          : null

      return {
        rugged,
        isHoneypot,
        freezeAuthority,
        mintAuthority,
        dangerFlags: dangerFlags.slice(0, 5),
        warnFlags: warnFlags.slice(0, 5),
        scoreNormalised,
      }
    } catch {
      return null
    } finally {
      clearTimeout(timer)
    }
  })
}

export async function getTokenHealth(tokenAddress: string, fallbackRisk: RiskLevel): Promise<TokenHealth> {
  return cached(`health:${tokenAddress}`, 60_000, async () => {
    type TokenInfoResp = {
      data?: {
        attributes?: {
          gt_score?: number | null
          gt_score_details?: {
            pool?: number
            transaction?: number
            creation?: number
            info?: number
            holders?: number
          }
          holders?: {
            count?: number | null
            distribution_percentage?: { top_10?: string | number | null }
          }
        }
      }
    }

    const [info, rug] = await Promise.all([
      cgFetch<TokenInfoResp>(
        `/onchain/networks/solana/tokens/${encodeURIComponent(tokenAddress)}/info`,
      ).catch(() => null),
      getRugCheckSummary(tokenAddress).catch(() => null),
    ])

    const attrs = info?.data?.attributes
    const gtScore = typeof attrs?.gt_score === 'number' ? Math.round(attrs.gt_score) : null
    const top10Raw = attrs?.holders?.distribution_percentage?.top_10
    const top10Pct = top10Raw != null ? Math.round(parseFloat(String(top10Raw))) : null
    const holdersCount = typeof attrs?.holders?.count === 'number' ? attrs.holders.count : null

    const d = attrs?.gt_score_details
    let risk: RiskLevel =
      gtScore !== null
        ? gtScore < 40
          ? 'trap'
          : gtScore < 68 || (top10Pct !== null && top10Pct > 50)
            ? 'caution'
            : 'clean'
        : fallbackRisk

    if (fallbackRisk === 'trap' || rug?.rugged || rug?.isHoneypot) {
      risk = 'trap'
    } else if (rug && (rug.dangerFlags.length > 0 || rug.mintAuthority) && risk === 'clean') {
      risk = 'caution'
    }

    const onChainOk = rug ? !rug.rugged && !rug.isHoneypot && rug.dangerFlags.length === 0 : fallbackRisk !== 'trap'
    const onChainNote = rug
      ? rug.rugged
        ? 'Rugged'
        : rug.freezeAuthority
          ? 'Freeze auth active'
          : rug.dangerFlags[0]
            ? rug.dangerFlags[0]
            : rug.mintAuthority
              ? 'Mint auth active'
              : 'Verified'
      : fallbackRisk === 'trap'
        ? 'High risk'
        : 'Scanning'

    const checks = [
      {
        label: 'On-chain rug check',
        ok: onChainOk,
        note: onChainNote,
      },
      {
        label: 'GT Security Score',
        ok: gtScore === null ? fallbackRisk === 'clean' : gtScore >= 65,
        note: gtScore !== null ? `${gtScore}/100` : 'Pending',
      },
      {
        label: 'Pool liquidity & depth',
        ok: d?.pool != null ? d.pool >= 50 : fallbackRisk !== 'trap',
        note: d?.pool != null ? `${Math.round(d.pool)}/100` : undefined,
      },
      {
        label: 'Swap & tax integrity',
        ok: d?.transaction != null ? d.transaction >= 50 : fallbackRisk !== 'trap',
        note: d?.transaction != null ? `${Math.round(d.transaction)}/100` : undefined,
      },
      {
        label: 'Holder concentration',
        ok: top10Pct === null ? fallbackRisk === 'clean' : top10Pct <= 50,
        note: top10Pct !== null ? `Top 10: ${top10Pct}%` : undefined,
      },
    ]

    return {
      gtScore,
      top10Pct,
      holdersCount,
      risk,
      rugged: rug?.rugged ?? false,
      onChainFlags: rug ? [...rug.dangerFlags, ...rug.warnFlags].slice(0, 4) : [],
      checks,
    }
  })
}

const SOLANA_BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export function isSolanaAddress(value: string): boolean {
  return SOLANA_BASE58_RE.test(value.trim())
}

export async function getPoolByAddress(poolAddress: string): Promise<LivePool | null> {
  const addr = poolAddress.trim()
  if (!addr) return null
  return cached(`pool-addr:${addr}`, 12_000, async () => {
    try {
      const res = await cgFetch<{
        data?: NonNullable<RawPoolResponse['data']>[number]
        included?: RawPoolResponse['included']
      }>(`/onchain/networks/solana/pools/${encodeURIComponent(addr)}?include=base_token,dex`)
      if (!res.data) return null
      const mapped = mapRawPools({ data: [res.data], included: res.included }, 'longtail', {
        dedupeBySymbol: false,
      })
      return mapped[0] ?? null
    } catch {
      return null
    }
  })
}

export async function getTopPoolsForToken(tokenAddress: string): Promise<LivePool[]> {
  const addr = tokenAddress.trim()
  if (!addr) return []
  return cached(`token-pools:${addr}`, 20_000, async () => {
    try {
      const res = await cgFetch<RawPoolResponse>(
        `/onchain/networks/solana/tokens/${encodeURIComponent(addr)}/pools?include=base_token,dex&sort=h24_volume_usd_liquidity_desc`,
      )
      return mapRawPools(res, 'longtail', { dedupeBySymbol: false })
    } catch {
      return []
    }
  })
}

/**
 * Resolves ANY Solana token contract address, pool address, symbol, or token name
 * into live tradable CoinGecko Solana pools.
 */
export async function searchSolanaPools(rawQuery: string): Promise<LivePool[]> {
  const q = rawQuery.trim()
  if (!q) return []

  return cached(`search-solana:${q.toLowerCase()}`, 20_000, async () => {
    if (isSolanaAddress(q)) {
      const lower = q.toLowerCase()

      // 1. Token mint CA -> keep only pools where this CA is the actual base token,
      //    and return the single top liquidity/volume pool so only that token is shown.
      const tokenPools = await getTopPoolsForToken(q)
      const exactBase = tokenPools
        .filter((p) => p.baseTokenAddress.toLowerCase() === lower)
        .sort((a, b) => b.reserveUsd + b.vol24h - (a.reserveUsd + a.vol24h))
      if (exactBase.length > 0) return [exactBase[0]]

      // 2. Otherwise they may have pasted a specific DEX pool address
      const directPool = await getPoolByAddress(q)
      if (directPool) return [directPool]

      // 3. Fallback search restricted strictly to exact CA or pool-address match
      try {
        const res = await cgFetch<RawPoolResponse>(
          `/onchain/search/pools?query=${encodeURIComponent(q)}&network=solana&include=base_token,dex`,
        )
        const mapped = mapRawPools(res, 'longtail', { dedupeBySymbol: false })
        const exact = mapped
          .filter(
            (p) =>
              p.baseTokenAddress.toLowerCase() === lower || p.poolAddress.toLowerCase() === lower,
          )
          .sort((a, b) => b.reserveUsd + b.vol24h - (a.reserveUsd + a.vol24h))
        return exact.length > 0 ? [exact[0]] : []
      } catch {
        return []
      }
    }

    // 4. Name & symbol search across all Solana pools on CoinGecko
    try {
      const res = await cgFetch<RawPoolResponse>(
        `/onchain/search/pools?query=${encodeURIComponent(q)}&network=solana&include=base_token,dex`,
      )
      const mapped = mapRawPools(res, 'longtail', { dedupeBySymbol: false })
      return mapped.sort((a, b) => b.reserveUsd + b.vol24h - (a.reserveUsd + a.vol24h))
    } catch {
      return []
    }
  })
}

export async function getTokenTopHolders(
  tokenAddress: string,
  count = 10,
): Promise<{ holders: TokenHolder[]; lastUpdatedAt: string | null }> {
  const addr = tokenAddress.trim()
  if (!addr) return { holders: [], lastUpdatedAt: null }
  const limit = Math.min(40, Math.max(1, count))

  return cached(`top-holders:${addr}:${limit}`, 60_000, async () => {
    const res = await cgFetch<{
      data?: {
        attributes?: {
          last_updated_at?: string | null
          holders?: Array<{
            rank?: number
            address?: string
            label?: string | null
            amount?: string | number
            percentage?: string | number
            value?: string | number
            explorer_url?: string
          }>
        }
      }
    }>(`/onchain/networks/solana/tokens/${encodeURIComponent(addr)}/top_holders?holders=${limit}`)

    const attrs = res.data?.attributes
    const rawList = attrs?.holders ?? []
    const holders: TokenHolder[] = rawList
      .filter((h) => typeof h.address === 'string' && h.address.length > 0)
      .slice(0, limit)
      .map((h, i) => ({
        rank: typeof h.rank === 'number' ? h.rank : i + 1,
        address: String(h.address),
        label: h.label ? String(h.label) : null,
        amount: Number.parseFloat(String(h.amount ?? '0')) || 0,
        percentage: Number.parseFloat(String(h.percentage ?? '0')) || 0,
        valueUsd: Number.parseFloat(String(h.value ?? '0')) || 0,
        explorerUrl:
          typeof h.explorer_url === 'string' && h.explorer_url.startsWith('http')
            ? h.explorer_url
            : `https://solscan.io/account/${encodeURIComponent(String(h.address))}`,
      }))

    return {
      holders,
      lastUpdatedAt: attrs?.last_updated_at ?? null,
    }
  })
}
