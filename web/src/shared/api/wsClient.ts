import { API_BASE, type OhlcvCandle, type PoolTrade } from './trenchApi'

function resolveWsUrl(): string {
  const explicit = ((import.meta.env.VITE_WS_URL as string | undefined) || '').trim()
  if (explicit) return explicit
  if (API_BASE) {
    try {
      const parsed = new URL(API_BASE)
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:'
      return `${wsProto}//${parsed.host}/ws`
    } catch {
      // Fallback to same-origin
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws`
}

export type WsServerEvent =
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

type Listener = (event: WsServerEvent) => void

class TrenchWsClient {
  private ws: WebSocket | null = null
  private listeners = new Set<Listener>()
  private currentWatch: { poolAddress: string; interval: string } | null = null
  private reconnectTimer: number | null = null
  private heartbeatTimer: number | null = null
  private pongTimeoutTimer: number | null = null
  private reconnectDelay = 1500
  private started = false

  public start() {
    if (this.started || typeof window === 'undefined') return
    this.started = true
    window.addEventListener('online', this.handleNetworkResume)
    document.addEventListener('visibilitychange', this.handleVisibilityResume)
    this.connect()
  }

  public subscribe(listener: Listener): () => void {
    this.start()
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  public watchPool(poolAddress: string, interval: string) {
    this.start()
    this.currentWatch = { poolAddress, interval }
    this.send({ type: 'watch_pool', poolAddress, interval })
  }

  public unwatch() {
    this.currentWatch = null
    this.send({ type: 'unwatch' })
  }

  private handleNetworkResume = () => {
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
      this.reconnectDelay = 1500
      if (this.reconnectTimer !== null) {
        window.clearTimeout(this.reconnectTimer)
        this.reconnectTimer = null
      }
      this.connect()
    } else if (this.ws.readyState === WebSocket.OPEN) {
      this.sendHeartbeatPing()
    }
  }

  private handleVisibilityResume = () => {
    if (!document.hidden) {
      this.handleNetworkResume()
    }
  }

  private clearHeartbeat() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = null
    }
    if (this.pongTimeoutTimer !== null) {
      window.clearTimeout(this.pongTimeoutTimer)
      this.pongTimeoutTimer = null
    }
  }

  private sendHeartbeatPing() {
    if (this.ws?.readyState !== WebSocket.OPEN) return
    this.send({ type: 'ping' })
    if (this.pongTimeoutTimer !== null) window.clearTimeout(this.pongTimeoutTimer)
    this.pongTimeoutTimer = window.setTimeout(() => {
      // Stale half-open socket (e.g. mobile Wi-Fi -> 5G drop): force clean reconnect
      this.pongTimeoutTimer = null
      try {
        this.ws?.close()
      } catch {
        // ignore
      }
    }, 10_000)
  }

  private startHeartbeat() {
    this.clearHeartbeat()
    this.heartbeatTimer = window.setInterval(() => {
      if (!document.hidden) {
        this.sendHeartbeatPing()
      }
    }, 25_000)
  }

  private connect() {
    const url = resolveWsUrl()

    try {
      const ws = new WebSocket(url)
      this.ws = ws

      ws.onopen = () => {
        this.reconnectDelay = 1500
        this.startHeartbeat()
        if (this.currentWatch) {
          this.send({
            type: 'watch_pool',
            poolAddress: this.currentWatch.poolAddress,
            interval: this.currentWatch.interval,
          })
        }
      }

      ws.onmessage = (ev) => {
        if (this.pongTimeoutTimer !== null) {
          window.clearTimeout(this.pongTimeoutTimer)
          this.pongTimeoutTimer = null
        }
        try {
          const event = JSON.parse(String(ev.data)) as WsServerEvent | { type: 'pong' }
          if (event.type === 'pong') return
          for (const listener of this.listeners) {
            listener(event)
          }
        } catch {
          // ignore malformed messages
        }
      }

      ws.onclose = () => {
        this.clearHeartbeat()
        for (const listener of this.listeners) {
          listener({ type: 'status', upstreamConnected: false })
        }
        this.scheduleReconnect()
      }

      ws.onerror = () => {
        ws.close()
      }
    } catch {
      this.scheduleReconnect()
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null) return
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null
      this.reconnectDelay = Math.min(10_000, this.reconnectDelay * 1.5)
      this.connect()
    }, this.reconnectDelay)
  }

  private send(payload: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload))
    }
  }
}

export const wsClient = new TrenchWsClient()
