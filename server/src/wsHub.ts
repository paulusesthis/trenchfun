import type { Server as HttpServer } from 'node:http'
import WebSocket, { WebSocketServer } from 'ws'

import { getApiKey, type OhlcvCandle, type PoolTrade } from './coingecko.js'

const CG_WS_URL = 'wss://stream.coingecko.com/v1'
const VALID_INTERVALS = new Set(['1s', '1m', '5m', '15m', '1h', '4h', '1d'])

type ClientWatch = {
  poolAddress: string
  interval: string
}

type ServerEvent =
  | { type: 'status'; upstreamConnected: boolean }
  | { type: 'sol_price'; usd: number; change24h: number }
  | { type: 'trade'; poolAddress: string; trade: PoolTrade }
  | { type: 'ohlcv'; poolAddress: string; interval: string; candle: OhlcvCandle }
  | {
      type: 'pool_stats'
      poolAddress: string
      buysH1: number
      sellsH1: number
      buysM5: number
      sellsM5: number
    }

const CH_PRICE = JSON.stringify({ channel: 'CGSimplePrice' })
const CH_TRADE = JSON.stringify({ channel: 'OnchainTrade' })
const CH_OHLCV = JSON.stringify({ channel: 'OnchainOHLCV' })
const CH_STATS = JSON.stringify({ channel: 'OnchainPoolStats' })

export class CoinGeckoWsHub {
  private wss: WebSocketServer
  private upstream: WebSocket | null = null
  private upstreamReady = false
  private confirmedChannels = new Set<string>()
  private clients = new Map<WebSocket, ClientWatch | null>()

  // Reference counts for active upstream subscriptions
  private poolCounts = new Map<string, number>() // poolAddress -> count
  private ohlcvCounts = new Map<string, number>() // `${poolAddress}|${interval}` -> count

  private latestSolPrice = 0
  private latestSolChange = 0
  private reconnectTimer: NodeJS.Timeout | null = null
  private heartbeatTimer: NodeJS.Timeout | null = null
  private reconnectDelayMs = 2000
  private onTradeCallback?: (poolAddress: string, trade: PoolTrade) => void

  constructor(
    httpServer: HttpServer,
    initialSolPrice = 0,
    onTrade?: (poolAddress: string, trade: PoolTrade) => void,
  ) {
    this.latestSolPrice = initialSolPrice
    this.onTradeCallback = onTrade
    this.wss = new WebSocketServer({ server: httpServer, path: '/ws' })

    this.wss.on('connection', (ws) => {
      this.clients.set(ws, null)
      this.sendToClient(ws, { type: 'status', upstreamConnected: this.upstreamReady })
      if (this.latestSolPrice > 0) {
        this.sendToClient(ws, {
          type: 'sol_price',
          usd: this.latestSolPrice,
          change24h: this.latestSolChange,
        })
      }

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            type?: string
            poolAddress?: string
            interval?: string
          }
          if (msg.type === 'ping') {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }))
            }
          } else if (msg.type === 'watch_pool' && typeof msg.poolAddress === 'string' && msg.poolAddress.trim()) {
            const interval = VALID_INTERVALS.has(String(msg.interval)) ? String(msg.interval) : '1m'
            this.setClientWatch(ws, { poolAddress: msg.poolAddress.trim(), interval })
          } else if (msg.type === 'unwatch') {
            this.setClientWatch(ws, null)
          }
        } catch {
          // Ignore malformed client messages
        }
      })

      ws.on('close', () => {
        this.setClientWatch(ws, null)
        this.clients.delete(ws)
      })
    })

    this.connectUpstream()
  }

  public getLatestSolPrice(): number {
    return this.latestSolPrice
  }

  public isUpstreamConnected(): boolean {
    return this.upstreamReady
  }

  private setClientWatch(ws: WebSocket, next: ClientWatch | null) {
    const prev = this.clients.get(ws) ?? null
    if (prev && next && prev.poolAddress === next.poolAddress && prev.interval === next.interval) {
      return
    }

    if (prev) {
      this.decrementPool(prev.poolAddress)
      this.decrementOhlcv(prev.poolAddress, prev.interval)
    }

    this.clients.set(ws, next)

    if (next) {
      this.incrementPool(next.poolAddress)
      this.incrementOhlcv(next.poolAddress, next.interval)
    }
  }

  private incrementPool(poolAddress: string) {
    const count = (this.poolCounts.get(poolAddress) ?? 0) + 1
    this.poolCounts.set(poolAddress, count)
    if (count === 1) {
      this.sendSetPool(CH_TRADE, poolAddress, 'set_pools')
      this.sendSetPool(CH_STATS, poolAddress, 'set_pools')
    }
  }

  private decrementPool(poolAddress: string) {
    const count = (this.poolCounts.get(poolAddress) ?? 1) - 1
    if (count <= 0) {
      this.poolCounts.delete(poolAddress)
      this.sendSetPool(CH_TRADE, poolAddress, 'unset_pools')
      this.sendSetPool(CH_STATS, poolAddress, 'unset_pools')
    } else {
      this.poolCounts.set(poolAddress, count)
    }
  }

  private incrementOhlcv(poolAddress: string, interval: string) {
    const key = `${poolAddress}|${interval}`
    const count = (this.ohlcvCounts.get(key) ?? 0) + 1
    this.ohlcvCounts.set(key, count)
    if (count === 1) {
      this.sendSetOhlcv(poolAddress, interval, 'set_pools')
    }
  }

  private decrementOhlcv(poolAddress: string, interval: string) {
    const key = `${poolAddress}|${interval}`
    const count = (this.ohlcvCounts.get(key) ?? 1) - 1
    if (count <= 0) {
      this.ohlcvCounts.delete(key)
      this.sendSetOhlcv(poolAddress, interval, 'unset_pools')
    } else {
      this.ohlcvCounts.set(key, count)
    }
  }

  private connectUpstream() {
    const apiKey = getApiKey()
    if (!apiKey) {
      console.warn('[CoinGecko WS] Skipping upstream connection: COINGECKO_API_KEY missing')
      return
    }

    if (this.upstream) {
      try {
        this.upstream.removeAllListeners()
        this.upstream.terminate()
      } catch {
        // ignore
      }
      this.upstream = null
    }

    this.confirmedChannels.clear()
    this.upstreamReady = false

    const ws = new WebSocket(CG_WS_URL, {
      headers: { 'x-cg-pro-api-key': apiKey },
    })
    this.upstream = ws

    ws.on('open', () => {
      console.log('[CoinGecko WS] Connected to wss://stream.coingecko.com/v1')
      this.reconnectDelayMs = 2000
      this.upstreamReady = true
      this.broadcastAll({ type: 'status', upstreamConnected: true })

      // Subscribe to all 4 CoinGecko channels
      for (const identifier of [CH_PRICE, CH_TRADE, CH_OHLCV, CH_STATS]) {
        this.sendUpstream({ command: 'subscribe', identifier })
      }

      // 10-second WebSocket ping/pong heartbeat
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = setInterval(() => {
        if (this.upstream?.readyState === WebSocket.OPEN) {
          this.upstream.ping()
        }
      }, 10_000)
    })

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>
        this.handleUpstreamMessage(msg)
      } catch {
        // Ignore unparseable frames
      }
    })

    ws.on('error', (err) => {
      console.warn('[CoinGecko WS] Upstream error:', err.message)
    })

    ws.on('close', (code) => {
      console.warn(`[CoinGecko WS] Upstream closed (code ${code}), reconnecting in ${this.reconnectDelayMs}ms`)
      this.upstreamReady = false
      this.confirmedChannels.clear()
      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer)
        this.heartbeatTimer = null
      }
      this.broadcastAll({ type: 'status', upstreamConnected: false })
      this.scheduleReconnect()
    })
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.reconnectDelayMs = Math.min(15_000, this.reconnectDelayMs * 1.5)
      this.connectUpstream()
    }, this.reconnectDelayMs)
  }

  private handleUpstreamMessage(msg: Record<string, unknown>) {
    // Channel subscription confirmations
    if (msg.type === 'confirm_subscription' && typeof msg.identifier === 'string') {
      this.confirmedChannels.add(msg.identifier)

      if (msg.identifier === CH_PRICE) {
        this.sendUpstream({
          command: 'message',
          identifier: CH_PRICE,
          data: JSON.stringify({ coin_id: ['solana'], vs_currencies: ['usd'], action: 'set_tokens' }),
        })
      } else if (msg.identifier === CH_TRADE || msg.identifier === CH_STATS) {
        for (const poolAddress of this.poolCounts.keys()) {
          this.sendSetPool(msg.identifier, poolAddress, 'set_pools')
        }
      } else if (msg.identifier === CH_OHLCV) {
        for (const key of this.ohlcvCounts.keys()) {
          const [poolAddress, interval] = key.split('|')
          this.sendSetOhlcv(poolAddress, interval, 'set_pools')
        }
      }
      return
    }

    // Ignore pings / welcome / ack status codes
    if (msg.type === 'ping' || msg.type === 'welcome' || typeof msg.code === 'number') {
      return
    }

    // C1: CGSimplePrice
    if (msg.c === 'C1' && msg.i === 'solana' && typeof msg.p === 'number') {
      this.latestSolPrice = msg.p
      this.latestSolChange = typeof msg.pp === 'number' ? Number(msg.pp.toFixed(2)) : this.latestSolChange
      this.broadcastAll({
        type: 'sol_price',
        usd: this.latestSolPrice,
        change24h: this.latestSolChange,
      })
      return
    }

    // G2: OnchainTrade (0.1s live swaps)
    if (msg.c === 'G2' && typeof msg.pa === 'string') {
      const poolAddress = msg.pa
      const usd = Number(msg.vo ?? 0) || 0
      const price = Number(msg.pu ?? 0) || 0
      const addr = typeof msg.txf === 'string' ? msg.txf : 'Solana'
      const shortWallet = addr.length > 8 ? `${addr.slice(0, 4)}…${addr.slice(-3)}` : addr
      const solAmt = this.latestSolPrice > 0 ? Number((usd / this.latestSolPrice).toFixed(2)) : Number(msg.toq ?? 0) || 0

      const trade: PoolTrade = {
        id: `${String(msg.tx ?? Date.now())}-${String(msg.t ?? Math.random())}`,
        side: msg.ty === 's' ? 'sell' : 'buy',
        sol: solAmt,
        usd,
        price,
        wallet: shortWallet,
        timestamp: typeof msg.t === 'number' ? new Date(msg.t).toISOString() : new Date().toISOString(),
        txHash: typeof msg.tx === 'string' ? msg.tx : '',
      }

      this.onTradeCallback?.(poolAddress, trade)
      this.broadcastToPool(poolAddress, { type: 'trade', poolAddress, trade })
      return
    }

    // G3: OnchainOHLCV (real-time candlesticks)
    if (msg.ch === 'G3' && typeof msg.pa === 'string' && typeof msg.i === 'string') {
      const poolAddress = msg.pa
      const interval = msg.i
      const candle: OhlcvCandle = {
        t: Number(msg.t ?? Math.floor(Date.now() / 1000)),
        o: Number(msg.o ?? 0),
        h: Number(msg.h ?? 0),
        l: Number(msg.l ?? 0),
        c: Number(msg.c ?? 0),
        v: Number(msg.v ?? 0),
      }
      if (candle.c > 0) {
        this.broadcastToPool(poolAddress, { type: 'ohlcv', poolAddress, interval, candle }, interval)
      }
      return
    }

    // G5: OnchainPoolStats (rolling buy/sell momentum)
    if (msg.c === 'G5' && typeof msg.pa === 'string') {
      const poolAddress = msg.pa
      const h1 = (msg.h1 ?? {}) as { b?: number; s?: number }
      const m5 = (msg.m5 ?? {}) as { b?: number; s?: number }
      this.broadcastToPool(poolAddress, {
        type: 'pool_stats',
        poolAddress,
        buysH1: Number(h1.b ?? 0),
        sellsH1: Number(h1.s ?? 0),
        buysM5: Number(m5.b ?? 0),
        sellsM5: Number(m5.s ?? 0),
      })
    }
  }

  private sendSetPool(identifier: string, poolAddress: string, action: 'set_pools' | 'unset_pools') {
    if (!this.confirmedChannels.has(identifier)) return
    this.sendUpstream({
      command: 'message',
      identifier,
      data: JSON.stringify({
        'network_id:pool_addresses': [`solana:${poolAddress}`],
        action,
      }),
    })
  }

  private sendSetOhlcv(poolAddress: string, interval: string, action: 'set_pools' | 'unset_pools') {
    if (!this.confirmedChannels.has(CH_OHLCV)) return
    this.sendUpstream({
      command: 'message',
      identifier: CH_OHLCV,
      data: JSON.stringify({
        'network_id:pool_addresses': [`solana:${poolAddress}`],
        interval,
        token: 'base',
        action,
      }),
    })
  }

  private sendUpstream(payload: unknown) {
    if (this.upstream?.readyState === WebSocket.OPEN) {
      this.upstream.send(JSON.stringify(payload))
    }
  }

  private sendToClient(ws: WebSocket, event: ServerEvent) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event))
    }
  }

  private broadcastAll(event: ServerEvent) {
    const raw = JSON.stringify(event)
    for (const ws of this.clients.keys()) {
      if (ws.readyState === WebSocket.OPEN) ws.send(raw)
    }
  }

  private broadcastToPool(poolAddress: string, event: ServerEvent, interval?: string) {
    const raw = JSON.stringify(event)
    const target = poolAddress.toLowerCase()
    for (const [ws, watch] of this.clients.entries()) {
      if (!watch || ws.readyState !== WebSocket.OPEN) continue
      if (watch.poolAddress.toLowerCase() !== target) continue
      if (interval && watch.interval !== interval) continue
      ws.send(raw)
    }
  }

  public getStats() {
    let activeWatchers = 0
    for (const [ws, watch] of this.clients.entries()) {
      if (ws.readyState === WebSocket.OPEN && watch) activeWatchers += 1
    }
    return {
      connectedClients: this.clients.size,
      activeWatchers,
      upstreamConnected: this.upstreamReady,
      subscribedPools: this.poolCounts.size,
      confirmedChannels: this.confirmedChannels.size,
      latestSolPrice: this.latestSolPrice,
    }
  }
}
