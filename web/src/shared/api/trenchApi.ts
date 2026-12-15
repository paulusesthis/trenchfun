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

export type ArenasResponse = {
  fresh: LivePool[]
  longtail: LivePool[]
  rwa: LivePool[]
  updatedAt: number
  solPriceUsd: number
  solChange24h: number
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

export type EnrichedPosition = {
  symbol: string
  name?: string
  imageUrl?: string | null
  poolAddress: string
  baseTokenAddress: string
  tokens: number
  costSol: number
  entryPrice: number
  markPrice: number
  valueSol: number
  pnlSol: number
  pnlPct: number
  locked: boolean
  openedAt: string
}

export type AutopsyDimension = {
  key: 'entryTiming' | 'liquidityAwareness' | 'rugAvoidance' | 'exitDiscipline'
  label: string
  score: number
  note: string
}

export type TradeAutopsy = {
  score?: number
  grade: 'S' | 'A' | 'B' | 'C' | 'D'
  dnaTitle: string
  summary: string
  coachTip: string
  dimensions: AutopsyDimension[]
}

export type SessionCoachSummary = {
  score?: number
  grade: 'S' | 'A' | 'B' | 'C' | 'D'
  dnaTitle: string
  dnaTagline: string
  trapsTriggered: number
  solSavedFromTraps: number
  avgImpactPct: number
  dimensions: {
    entryTiming: number
    liquidityAwareness: number
    rugAvoidance: number
    exitDiscipline: number
  }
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
  timestamp: number
}

export type TraderLevelTierSnapshot = {
  level: number
  title: string
  minVolumeSol: number
  rewardSol: number
  tagline: string
  unlocked: boolean
  claimed: boolean
  claimable: boolean
}

export type TraderLevelSnapshot = {
  currentLevel: number
  currentTitle: string
  volumeSol: number
  totalFundedSol: number
  nextLevel: number | null
  nextTitle: string | null
  nextMinVolumeSol: number | null
  nextRewardSol: number | null
  volumeToNextSol: number
  progressPct: number
  claimableCount: number
  claimableSol: number
  tiers: TraderLevelTierSnapshot[]
}

export type LevelClaimRecord = {
  id: string
  level: number
  title: string
  rewardSol: number
  claimedAt: string
}

export type BotDuelSnapshot = {
  id: string
  rivalId: LiveAgentId
  rivalName: string
  startedAt: number
  endsAt: number
  userStartPnl: number
  rivalStartPnl: number
  userCurrentPnl: number
  rivalCurrentPnl: number
  userDelta: number
  rivalDelta: number
  qualifyingTrades: number
  minTradeSol: number
  rewardSol: number
  claimed: boolean
}

export type DuelBountyInfo = {
  name: string
  rewardSol: number
  difficulty: 'Easy' | 'Medium' | 'Hard'
}

export type PortfolioResponse = {
  balanceSol: number
  totalFundedSol?: number
  inPositionsSol: number
  unrealizedSol: number
  totalEquitySol: number
  solPriceUsd: number
  positions: EnrichedPosition[]
  history: ClosedTrade[]
  levelClaims?: LevelClaimRecord[]
  fills?: TradeFillRecord[]
  coachSummary?: SessionCoachSummary
  level?: TraderLevelSnapshot
  activeDuel?: BotDuelSnapshot | null
  duelWins?: number
}

export type TradeResult = {
  ok: boolean
  trapped?: boolean
  lockedSol?: number
  symbol?: string
  gtScore?: number | null
  buysH1?: number
  sellsH1?: number
  liq?: string
  error?: string
  message?: string
  impactPct?: number
  execPrice?: number
  pnlSol?: number
  pnlPct?: number
  autopsy?: TradeAutopsy
  closedTrade?: ClosedTrade
}

export type LiveAgentId = 'quant' | 'degen' | 'whale'

export type LiveAgentPosition = {
  poolAddress: string
  symbol: string
  name: string
  dex: string
  entryPrice: number
  markPrice: number
  peakPct?: number
  sizeSol: number
  tokens: number
  pnlSol: number
  pnlPct: number
  openedAt: number
}

export type AgentTradeFill = {
  id: string
  agent: LiveAgentId
  poolAddress: string
  symbol: string
  side: 'buy' | 'sell'
  sol: number
  price: number
  pnlSol?: number
  pnlPct?: number
  timestamp: number
  why: string
}

export type LiveAgentSnapshot = {
  id: LiveAgentId
  name: string
  glyph: string
  style: string
  rules?: string[]
  status: 'In position' | 'Scanning' | 'Exiting'
  balanceSol: number
  equitySol: number
  pnlSol: number
  pnlPct: number
  winRate: number
  trades: number
  avgImpactPct?: number
  positions: LiveAgentPosition[]
  curve: number[]
}

export type AgentReasoningEntry = {
  id: string
  timestamp: number
  time: string
  agent: LiveAgentId
  action: 'ENTER' | 'EXIT' | 'SKIP'
  poolAddress: string
  symbol: string
  price: number
  why: string
  metrics: string[]
  sizeSol?: number
  impactPct?: number
  confidence?: number
  pnlSol?: number
  pnlPct?: number
  ruleTag?: string
}

export type ContestedPool = {
  poolAddress: string
  symbol: string
  name: string
  dex: string
  price: number
  change: number
  liq: string
  imageUrl: string | null
  agents: LiveAgentId[]
}

export type LeaderboardRow = {
  id: 'you' | LiveAgentId
  name: string
  isUser: boolean
  pnlSol: number
  equitySol: number
  winRate: number
  trades: number
  dnaTitle: string
}

export type AgentsResponse = {
  agents: LiveAgentSnapshot[]
  feed: AgentReasoningEntry[]
  fills?: AgentTradeFill[]
  contestedPools: ContestedPool[]
  leaderboard: LeaderboardRow[]
  userPnlSol: number
  activeDuel?: BotDuelSnapshot | null
  duelWins?: number
  duelCooldowns?: Partial<Record<LiveAgentId, number>>
  duelBounties?: Record<LiveAgentId, DuelBountyInfo>
  updatedAt: number
}

export type CoachChatResponse = {
  text: string
  tone: 'neutral' | 'good' | 'warn' | 'danger'
  provider: 'nvidia' | 'fallback'
  model: string
  action?:
    | { label: string; kind: 'set_size'; sol: number }
    | { label: string; kind: 'quick_sell'; pct: number }
    | { label: string; kind: 'open_agents' }
}

export type AuthUser = {
  id: string
  username: string
  avatar: string
  createdAt: string
}

export type AuthResponse = {
  ok: true
  user: AuthUser
  token: string
  recoveryCode?: string
}

const RAW_API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || ''
export const API_BASE = RAW_API_BASE.trim().replace(/\/+$/, '')

const SESSION_ID_KEY = 'trenchfun:guest_session_v1'
const AUTH_TOKEN_KEY = 'trenchfun:auth_token_v1'

function isTokenUnexpired(token: string): boolean {
  const dot = token.indexOf('.')
  if (dot <= 0) return false
  try {
    let b64 = token.slice(0, dot).replace(/-/g, '+').replace(/_/g, '/')
    while (b64.length % 4) b64 += '='
    const payload = JSON.parse(window.atob(b64)) as { exp?: unknown }
    return typeof payload?.exp === 'number' && payload.exp > Date.now()
  } catch {
    return false
  }
}

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const t = window.localStorage.getItem(AUTH_TOKEN_KEY)?.trim()
    if (!t) return null
    if (!isTokenUnexpired(t)) {
      window.localStorage.removeItem(AUTH_TOKEN_KEY)
      return null
    }
    return t
  } catch {
    return null
  }
}

export function setAuthToken(token: string | null): void {
  if (typeof window === 'undefined') return
  try {
    if (token && token.trim()) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token.trim())
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}

/** Tab-scoped guest session ID (resets when browser session closes; permanent progress requires an account). */
export function getSessionId(): string {
  if (typeof window === 'undefined') return 'default'
  try {
    let id = window.sessionStorage.getItem(SESSION_ID_KEY)
    if (!id || !/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
      id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `tf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      window.sessionStorage.setItem(SESSION_ID_KEY, id)
    }
    return id
  } catch {
    return 'default'
  }
}

/** Rotates the guest session ID (called after signup migration or logout so old guest state is never reused). */
export function resetGuestSessionId(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(SESSION_ID_KEY)
  } catch {
    // Ignore storage errors
  }
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`
}

function withSessionHeaders(headers?: HeadersInit): Headers {
  const merged = new Headers(headers)
  merged.set('X-Trench-Session', getSessionId())
  const token = getAuthToken()
  if (token && !merged.has('Authorization')) {
    merged.set('Authorization', `Bearer ${token}`)
  }
  return merged
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      ...init,
      headers: withSessionHeaders(init?.headers),
      signal: init?.signal ?? controller.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Connection timed out. Please try again in a moment.')
    }
    throw err
  } finally {
    window.clearTimeout(timer)
  }
}

async function apiJson<T>(path: string, init?: RequestInit, timeoutMs = 22_000): Promise<T> {
  const res = await fetchWithTimeout(apiUrl(path), init, timeoutMs)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`)
  }
  return data as T
}

export const trenchApi = {
  getHealth: () =>
    apiJson<{
      ok: boolean
      wsUpstreamConnected?: boolean
      nvidiaConfigured?: boolean
      nvidiaModel?: string
      timestamp?: number
    }>('/api/health'),
  getArenas: () => apiJson<ArenasResponse>('/api/arenas', undefined, 35_000),
  searchPools: (q: string) =>
    apiJson<{ pools: LivePool[] }>(`/api/pools/search?q=${encodeURIComponent(q)}`),
  resolvePool: (q: string) =>
    apiJson<{ pool: LivePool }>(`/api/pools/resolve?q=${encodeURIComponent(q)}`),
  getOhlcv: (poolAddress: string, tf: string, opts?: { limit?: number; before?: number }) => {
    const params = new URLSearchParams({ tf })
    if (opts?.limit) params.set('limit', String(opts.limit))
    if (opts?.before) params.set('before', String(opts.before))
    return apiJson<{ candles: OhlcvCandle[] }>(
      `/api/pools/${encodeURIComponent(poolAddress)}/ohlcv?${params.toString()}`,
    )
  },
  getTrades: (poolAddress: string) =>
    apiJson<{ trades: PoolTrade[] }>(`/api/pools/${encodeURIComponent(poolAddress)}/trades`),
  getTokenHealth: (tokenAddress: string, fallbackRisk: RiskLevel) =>
    apiJson<TokenHealth>(`/api/tokens/${encodeURIComponent(tokenAddress)}/health?risk=${fallbackRisk}`),
  getTokenHolders: (tokenAddress: string, count = 10) =>
    apiJson<{ holders: TokenHolder[]; lastUpdatedAt: string | null }>(
      `/api/tokens/${encodeURIComponent(tokenAddress)}/holders?holders=${count}`,
    ),
  getPortfolio: () => apiJson<PortfolioResponse>('/api/portfolio'),
  getAgents: () => apiJson<AgentsResponse>('/api/agents'),
  askCoach: (body: {
    poolAddress: string
    symbol: string
    question: string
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
    recentHistory?: Array<{ role: 'user' | 'assistant'; content: string }>
  }) =>
    apiJson<CoachChatResponse>(
      '/api/coach/chat',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      35_000,
    ),
  streamCoach: async (
    body: {
      poolAddress: string
      symbol: string
      question: string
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
      recentHistory?: Array<{ role: 'user' | 'assistant'; content: string }>
    },
    onToken: (text: string) => void,
    signal?: AbortSignal,
  ): Promise<CoachChatResponse> => {
    const res = await fetch(apiUrl('/api/coach/stream'), {
      method: 'POST',
      headers: withSessionHeaders({
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      }),
      body: JSON.stringify(body),
      signal,
    })

    if (!res.ok || !res.body) {
      const errData = await res.json().catch(() => ({}))
      throw new Error((errData as { error?: string }).error || `Stream failed (${res.status})`)
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let finalResp: CoachChatResponse | null = null
    let lastText = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const packets = buffer.split('\n\n')
      buffer = packets.pop() ?? ''

      for (const packet of packets) {
        const lines = packet.split('\n')
        let eventType = 'message'
        let dataLine = ''
        for (const line of lines) {
          if (line.startsWith('event:')) eventType = line.slice(6).trim()
          else if (line.startsWith('data:')) dataLine += line.slice(5).trim()
        }
        if (!dataLine) continue
        try {
          const parsed = JSON.parse(dataLine) as Record<string, unknown>
          if (eventType === 'token' && typeof parsed.text === 'string') {
            lastText = parsed.text
            onToken(lastText)
          } else if (eventType === 'done') {
            finalResp = parsed as unknown as CoachChatResponse
          } else if (eventType === 'error') {
            throw new Error(typeof parsed.error === 'string' ? parsed.error : 'Stream interrupted')
          }
        } catch (err) {
          if (eventType === 'error') throw err
        }
      }
    }

    if (finalResp) return finalResp
    if (lastText) {
      return { text: lastText, tone: 'neutral', provider: 'nvidia', model: 'stream' }
    }
    throw new Error('Empty coach stream response')
  },
  reactCoach: (body: {
    poolAddress: string
    symbol: string
    event:
      | { kind: 'pool_open' }
      | { kind: 'trade_fill'; side: 'buy' | 'sell'; sol: number; impactPct: number; pnlSol?: number; pnlPct?: number }
      | { kind: 'pnl_milestone'; pnlSol: number; pnlPct: number }
      | { kind: 'whale_swap'; side: 'buy' | 'sell'; sol: number; wallet: string; price: number }
    top10Pct: number | null
    position?: {
      costSol: number
      valueSol: number
      pnlSol: number
      pnlPct: number
      entryPrice: number
      locked: boolean
    } | null
  }) =>
    apiJson<CoachChatResponse>('/api/coach/react', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  executeTrade: async (body: {
    poolAddress: string
    symbol: string
    side: 'buy' | 'sell'
    amountSol: number
    slippagePct: number
    forceExit?: boolean
  }): Promise<TradeResult> => {
    const res = await fetchWithTimeout(
      apiUrl('/api/trade'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      25_000,
    )
    return (await res.json()) as TradeResult
  },
  claimLevelReward: (level: number) =>
    apiJson<{
      ok: true
      level: number
      title: string
      rewardSol: number
      portfolio: PortfolioResponse
    }>('/api/levels/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level }),
    }),
  startDuel: (rivalId: LiveAgentId) =>
    apiJson<{
      ok: true
      duel: BotDuelSnapshot
      duelWins: number
      duelCooldowns: Partial<Record<LiveAgentId, number>>
    }>('/api/duel/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rivalId }),
    }),
  claimDuel: () =>
    apiJson<{
      ok: true
      rivalId: LiveAgentId
      rivalName: string
      rewardSol: number
      balanceSol: number
      duelWins: number
      userDelta: number
      rivalDelta: number
    }>('/api/duel/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
  clearDuel: () =>
    apiJson<{ ok: true }>('/api/duel/clear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
  signup: async (username: string, password: string, avatar?: string): Promise<AuthResponse> => {
    const res = await fetchWithTimeout(
      apiUrl('/api/auth/signup'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, avatar }),
      },
      15_000,
    )
    const body = (await res.json().catch(() => ({}))) as Partial<AuthResponse> & { error?: string }
    if (!res.ok || !body.ok || !body.user || !body.token) {
      throw new Error(body.error || 'Could not create your account.')
    }
    return body as AuthResponse
  },
  updateAvatar: async (avatar: string): Promise<AuthUser> => {
    const res = await fetchWithTimeout(
      apiUrl('/api/auth/profile'),
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatar }),
      },
      12_000,
    )
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; user?: AuthUser; error?: string }
    if (!res.ok || !body.ok || !body.user) {
      throw new Error(body.error || 'Could not update your avatar.')
    }
    return body.user
  },
  login: async (username: string, password: string): Promise<AuthResponse> => {
    const res = await fetchWithTimeout(
      apiUrl('/api/auth/login'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      },
      15_000,
    )
    const body = (await res.json().catch(() => ({}))) as Partial<AuthResponse> & { error?: string }
    if (!res.ok || !body.ok || !body.user || !body.token) {
      throw new Error(body.error || 'Invalid username or password.')
    }
    return body as AuthResponse
  },
  resetPassword: async (
    username: string,
    recoveryCode: string,
    newPassword: string,
  ): Promise<AuthResponse> => {
    const res = await fetchWithTimeout(
      apiUrl('/api/auth/reset-password'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, recoveryCode, newPassword }),
      },
      15_000,
    )
    const body = (await res.json().catch(() => ({}))) as Partial<AuthResponse> & { error?: string }
    if (!res.ok || !body.ok || !body.user || !body.token) {
      throw new Error(body.error || 'Could not reset your password.')
    }
    return body as AuthResponse
  },
  regenerateRecoveryCode: async (): Promise<{ recoveryCode: string }> => {
    const res = await fetchWithTimeout(
      apiUrl('/api/auth/recovery-code'),
      { method: 'POST' },
      12_000,
    )
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean
      recoveryCode?: string
      error?: string
    }
    if (!res.ok || !body.ok || !body.recoveryCode) {
      throw new Error(body.error || 'Could not generate a new recovery code.')
    }
    return { recoveryCode: body.recoveryCode }
  },
  getMe: async (): Promise<{ user: AuthUser | null; unauthorized: boolean }> => {
    const res = await fetchWithTimeout(apiUrl('/api/auth/me'), undefined, 10_000)
    if (res.status === 401) return { user: null, unauthorized: true }
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = (await res.json()) as { ok?: boolean; user?: AuthUser }
    return { user: body.user ?? null, unauthorized: false }
  },
  logout: () =>
    fetchWithTimeout(apiUrl('/api/auth/logout'), { method: 'POST' }, 8_000).catch(() => undefined),
}
