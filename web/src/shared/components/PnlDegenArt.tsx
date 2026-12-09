import React from 'react'

export type DegenArtItem = {
  id: string
  label: string
  kind: 'image'
  mood: 'win' | 'loss'
  src: string
}

export const WIN_ARTS: DegenArtItem[] = [
  { id: 'pepe-01', label: 'Champagne Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-01.jpg' },
  { id: 'pepe-02', label: 'Shades Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-02.jpg' },
  { id: 'pepe-03', label: 'Crown Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-03.jpg' },
  { id: 'pepe-04', label: 'Chef Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-04.jpg' },
  { id: 'pepe-05', label: 'Laser Eyes Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-05.jpg' },
  { id: 'pepe-06', label: 'Diamond Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-06.jpg' },
  { id: 'pepe-07', label: 'Big Brain Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-07.jpg' },
  { id: 'pepe-08', label: 'Supercar Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-08.jpg' },
  { id: 'pepe-09', label: 'Sniper Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-09.jpg' },
  { id: 'pepe-11', label: 'Money Guns Pepe', kind: 'image', mood: 'win', src: '/pnl-pepe/pepe-11.jpg' },
]

export const LOSS_ARTS: DegenArtItem[] = [
  { id: 'sad-01', label: 'Rain Cloud Pepe', kind: 'image', mood: 'loss', src: '/pnl-pepe/sad-01.jpg' },
  { id: 'sad-02', label: 'Burger Shift Pepe', kind: 'image', mood: 'loss', src: '/pnl-pepe/sad-02.jpg' },
  { id: 'sad-03', label: 'Empty Wallet Pepe', kind: 'image', mood: 'loss', src: '/pnl-pepe/sad-03.jpg' },
  { id: 'sad-04', label: 'Red Candle Pepe', kind: 'image', mood: 'loss', src: '/pnl-pepe/sad-04.jpg' },
  { id: 'sad-05', label: 'Clown Wig Pepe', kind: 'image', mood: 'loss', src: '/pnl-pepe/sad-05.jpg' },
  { id: 'sad-06', label: 'Waterfalls Pepe', kind: 'image', mood: 'loss', src: '/pnl-pepe/sad-06.jpg' },
  { id: 'sad-07', label: 'Rugged Pepe', kind: 'image', mood: 'loss', src: '/pnl-pepe/sad-07.jpg' },
  { id: 'sad-08', label: 'Instant Ramen Pepe', kind: 'image', mood: 'loss', src: '/pnl-pepe/sad-08.jpg' },
  { id: 'sad-09', label: 'Blanket Cope Pepe', kind: 'image', mood: 'loss', src: '/pnl-pepe/sad-09.jpg' },
  { id: 'sad-10', label: 'Funeral Rose Pepe', kind: 'image', mood: 'loss', src: '/pnl-pepe/sad-10.jpg' },
]

export const DEGEN_ARTS: DegenArtItem[] = [...WIN_ARTS, ...LOSS_ARTS]

const imageCache = new Map<string, HTMLImageElement>()
const decodedUrls = new Set<string>()
const inflightLoads = new Map<string, Promise<HTMLImageElement | null>>()
let warmStarted = false

/** Returns true when the raster Pepe image is already loaded and decoded in memory. */
export function isPnlArtReady(src?: string): boolean {
  if (!src) return true
  if (decodedUrls.has(src)) return true
  const cached = imageCache.get(src)
  return Boolean(cached && cached.complete && cached.naturalWidth > 0)
}

/** Returns the cached HTMLImageElement if already loaded so canvas exports avoid re-fetching. */
export function getCachedPnlArtImage(src: string): HTMLImageElement | null {
  const cached = imageCache.get(src)
  if (cached && cached.complete && cached.naturalWidth > 0) return cached
  return null
}

/** Downloads and decodes a single Pepe raster image into memory so it paints on frame 1. */
export function preloadPnlArt(src: string): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined') return Promise.resolve(null)
  const existing = getCachedPnlArtImage(src)
  if (existing && decodedUrls.has(src)) return Promise.resolve(existing)

  const pending = inflightLoads.get(src)
  if (pending) return pending

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = imageCache.get(src) ?? new Image()
    img.decoding = 'async'
    const finish = (ok: boolean) => {
      inflightLoads.delete(src)
      if (!ok) {
        resolve(null)
        return
      }
      imageCache.set(src, img)
      if (typeof img.decode === 'function') {
        img
          .decode()
          .catch(() => {})
          .finally(() => {
            decodedUrls.add(src)
            resolve(img)
          })
      } else {
        decodedUrls.add(src)
        resolve(img)
      }
    }
    img.onload = () => finish(true)
    img.onerror = () => finish(false)
    if (!img.src) img.src = src
    if (img.complete && img.naturalWidth > 0) {
      finish(true)
    }
  })

  inflightLoads.set(src, promise)
  return promise
}

/** Preloads and decodes all raster Pepe assets during browser idle time so PnL cards paint instantaneously. */
export function warmPnlPepeCache(): void {
  if (warmStarted || typeof window === 'undefined') return
  warmStarted = true

  const srcs = DEGEN_ARTS.map((a) => a.src)
  const run = () => {
    srcs.forEach((src) => {
      void preloadPnlArt(src)
    })
  }

  const w = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
  }
  if (typeof w.requestIdleCallback === 'function') {
    w.requestIdleCallback(run, { timeout: 1500 })
  } else {
    window.setTimeout(run, 400)
  }
}

/** Inline React renderer for the selected Pepe graphic (exact same image used for PNG export). */
export function PnlDegenArt({ art, className = '' }: { art: DegenArtItem; className?: string }) {
  return (
    <img
      src={art.src}
      alt=""
      aria-hidden="true"
      loading="eager"
      decoding="sync"
      style={{
        WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 18%, black 100%)',
        maskImage: 'linear-gradient(to right, transparent 0%, black 18%, black 100%)',
      }}
      className={`pointer-events-none select-none ${className}`}
    />
  )
}
