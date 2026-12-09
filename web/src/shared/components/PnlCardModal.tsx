import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Download, Loader2, X } from 'lucide-react'

import type { ClosedTrade } from '../api/trenchApi'
import { fmtPrice } from '../data/tokens'
import { TrenchMark } from './Logos'
import {
  LOSS_ARTS,
  PnlDegenArt,
  WIN_ARTS,
  getCachedPnlArtImage,
  isPnlArtReady,
  preloadPnlArt,
  warmPnlPepeCache,
  type DegenArtItem,
} from './PnlDegenArt'

const CARD_BG = '#090b0d'

/** Deterministic random graphic seeded from the trade id, matched to profit (happy) vs loss (sad) mood. */
export function pickArtForTrade(tradeId: string, isProfit: boolean): DegenArtItem {
  const pool = isProfit ? WIN_ARTS : LOSS_ARTS
  let hash = 2166136261
  for (let i = 0; i < tradeId.length; i += 1) {
    hash ^= tradeId.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return pool[Math.abs(hash) % pool.length] ?? pool[0]
}

function getTrenchFunLink(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname
    if (host && host !== 'localhost' && host !== '127.0.0.1' && !host.startsWith('192.168.')) {
      return host
    }
  }
  return 'trenchfun.vercel.app'
}

function fmtSignedPct(n: number): string {
  const sign = n >= 0 ? '+' : ''
  const abs = Math.abs(n)
  if (abs >= 1000) return `${sign}${n.toFixed(0)}%`
  return `${sign}${n.toFixed(1)}%`
}

function fmtSignedSol(n: number): string {
  const sign = n >= 0 ? '+' : '-'
  const abs = Math.abs(n)
  const digits = abs >= 10 ? 2 : 3
  return `${sign}${abs.toFixed(digits)} SOL`
}

function loadImage(src: string, crossOrigin?: string, timeoutMs = 2500): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    if (crossOrigin) img.crossOrigin = crossOrigin
    let done = false
    const finish = (result: HTMLImageElement | null) => {
      if (done) return
      done = true
      window.clearTimeout(timer)
      resolve(result)
    }
    const timer = window.setTimeout(() => finish(null), timeoutMs)
    img.onload = () => finish(img)
    img.onerror = () => finish(null)
    img.src = src
  })
}

/**
 * Renders a crisp 1200x1040 PNG of the black TrenchFun PnL Card
 * with airy editorial spacing, crisp typography, and subtle emerald ambient light.
 */
async function renderPnlCardCanvas(
  trade: ClosedTrade,
  art: DegenArtItem,
  tokenLogoUrl: string | null,
): Promise<HTMLCanvasElement> {
  const W = 1200
  const H = 960
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  const up = trade.pnlSol >= 0
  const pnlColor = up ? '#14f195' : '#f24957'
  const linkHost = getTrenchFunLink()

  // 1. Pure obsidian-black backdrop
  ctx.fillStyle = CARD_BG
  ctx.fillRect(0, 0, W, H)

  // 2. Draw the chosen Pepe graphic crisply on the right side
  const pepeImg = getCachedPnlArtImage(art.src) ?? (await preloadPnlArt(art.src)) ?? (await loadImage(art.src))
  if (pepeImg) {
    const size = 600
    const off = document.createElement('canvas')
    off.width = size
    off.height = size
    const octx = off.getContext('2d')!
    octx.drawImage(pepeImg, 0, 0, size, size)

    // Softly feather left and top edges so the image dissolves seamlessly into #090b0d
    octx.globalCompositeOperation = 'destination-in'
    const hMask = octx.createLinearGradient(0, 0, size, 0)
    hMask.addColorStop(0, 'rgba(0,0,0,0)')
    hMask.addColorStop(0.18, 'rgba(0,0,0,1)')
    hMask.addColorStop(1, 'rgba(0,0,0,1)')
    octx.fillStyle = hMask
    octx.fillRect(0, 0, size, size)

    const vMask = octx.createLinearGradient(0, 0, 0, size)
    vMask.addColorStop(0, 'rgba(0,0,0,0)')
    vMask.addColorStop(0.08, 'rgba(0,0,0,1)')
    vMask.addColorStop(1, 'rgba(0,0,0,1)')
    octx.fillStyle = vMask
    octx.fillRect(0, 0, size, size)

    ctx.drawImage(off, W - size - 14, H - size - 6)
  }

  // 3. Subtle touch of TrenchFun emerald-green (profit) or coral-red (loss) ambient glow around the graphic
  const glowRgb = up ? '20, 241, 149' : '242, 73, 87'
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  const rightGlow = ctx.createRadialGradient(W * 0.78, H * 0.62, 20, W * 0.78, H * 0.62, 390)
  rightGlow.addColorStop(0, `rgba(${glowRgb}, 0.16)`)
  rightGlow.addColorStop(0.5, `rgba(${glowRgb}, 0.05)`)
  rightGlow.addColorStop(1, 'rgba(9, 11, 13, 0)')
  ctx.fillStyle = rightGlow
  ctx.fillRect(0, 0, W, H)

  const floorGlow = ctx.createRadialGradient(W * 0.78, H * 0.90, 10, W * 0.78, H * 0.90, 240)
  floorGlow.addColorStop(0, `rgba(${glowRgb}, 0.12)`)
  floorGlow.addColorStop(1, 'rgba(9, 11, 13, 0)')
  ctx.fillStyle = floorGlow
  ctx.fillRect(W * 0.48, H * 0.64, W * 0.52, H * 0.36)
  ctx.restore()

  const padX = 78

  // 4. Top-left TrenchFun Logo Lockup
  ctx.save()
  ctx.translate(padX, 68)
  ctx.scale(1.85, 1.85)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(3.2, 4.5)
  ctx.lineTo(21.4, 4.5)
  ctx.lineTo(19.8, 8.3)
  ctx.lineTo(2.2, 8.3)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(9.2, 7.9)
  ctx.lineTo(13.2, 7.9)
  ctx.lineTo(10.4, 19.5)
  ctx.lineTo(6.4, 19.5)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#0ecb81'
  ctx.beginPath()
  ctx.moveTo(14.1, 11.4)
  ctx.lineTo(20.4, 11.4)
  ctx.lineTo(19.1, 14.8)
  ctx.lineTo(12.8, 14.8)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  ctx.fillStyle = '#ffffff'
  ctx.font = '700 34px Inter, system-ui, sans-serif'
  ctx.fillText('Trench', padX + 54, 102)
  const trenchW = ctx.measureText('Trench').width
  ctx.fillStyle = 'rgba(255,255,255,0.46)'
  ctx.font = '500 34px Inter, system-ui, sans-serif'
  ctx.fillText('Fun', padX + 54 + trenchW, 102)

  // 5. Generous gap -> Token row: circular avatar + SYMBOL + single Paper SOL pill
  const tokenY = 232
  const avatarR = 21
  const tokenImg = tokenLogoUrl ? await loadImage(tokenLogoUrl, 'anonymous', 900) : null
  if (tokenImg) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(padX + avatarR, tokenY - 11, avatarR, 0, Math.PI * 2)
    ctx.closePath()
    ctx.clip()
    ctx.drawImage(tokenImg, padX, tokenY - 11 - avatarR, avatarR * 2, avatarR * 2)
    ctx.restore()
  } else {
    ctx.fillStyle = '#f5a524'
    ctx.beginPath()
    ctx.arc(padX + avatarR, tokenY - 11, avatarR, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#090b0c'
    ctx.font = '800 18px "JetBrains Mono", monospace'
    const initials = trade.symbol.slice(0, 2).toUpperCase()
    const iw = ctx.measureText(initials).width
    ctx.fillText(initials, padX + avatarR - iw / 2, tokenY - 5)
  }

  const symText = trade.symbol.toUpperCase()
  ctx.fillStyle = '#ffffff'
  ctx.font = '700 34px Inter, system-ui, sans-serif'
  const symX = padX + avatarR * 2 + 16
  ctx.fillText(symText, symX, tokenY)
  const symW = ctx.measureText(symText).width

  const badgeText = 'Paper SOL'
  ctx.font = '600 21px Inter, system-ui, sans-serif'
  const badgeTw = ctx.measureText(badgeText).width
  const badgeX = symX + symW + 18
  const badgeW = badgeTw + 28
  const badgeH = 38
  ctx.fillStyle = 'rgba(20, 241, 149, 0.14)'
  ctx.beginPath()
  ctx.roundRect(badgeX, tokenY - 30, badgeW, badgeH, 9)
  ctx.fill()
  ctx.fillStyle = '#14f195'
  ctx.fillText(badgeText, badgeX + 14, tokenY - 4)

  // 6. Hero PnL Percentage + Realized SOL
  const pctStr = fmtSignedPct(trade.pnlPct)
  const heroFontSize = pctStr.length >= 7 ? 96 : 112
  ctx.fillStyle = pnlColor
  ctx.font = `700 ${heroFontSize}px Inter, system-ui, sans-serif`
  ctx.fillText(pctStr, padX - 3, 384)

  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.font = '600 34px Inter, system-ui, sans-serif'
  ctx.fillText(fmtSignedSol(trade.pnlSol), padX, 450)

  // 7. Clean break -> Entry / Exit / Size aligned rows
  const rowStartY = 564
  const rowGap = 56
  const labelW = 132

  const rows: Array<[string, string]> = [
    ['Entry', fmtPrice(trade.entryPrice)],
    ['Exit', fmtPrice(trade.exitPrice)],
    ['Size', `${trade.sizeSol.toFixed(2)} SOL`],
  ]

  rows.forEach(([k, v], idx) => {
    const y = rowStartY + idx * rowGap
    ctx.fillStyle = 'rgba(255,255,255,0.45)'
    ctx.font = '500 28px Inter, system-ui, sans-serif'
    ctx.fillText(k, padX, y)

    ctx.fillStyle = '#ffffff'
    ctx.font = '600 28px "JetBrains Mono", monospace'
    ctx.fillText(v, padX + labelW, y)
  })

  // 8. Clean bottom-left TrenchFun link & zero-risk note
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.font = '600 25px Inter, system-ui, sans-serif'
  ctx.fillText(linkHost, padX, 836)

  ctx.fillStyle = 'rgba(255,255,255,0.46)'
  ctx.font = '400 21px Inter, system-ui, sans-serif'
  ctx.fillText('Trade live Solana pools, risk zero SOL.', padX, 874)

  return canvas
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png')
    } catch {
      resolve(null)
    }
  })
}

async function renderPnlCardExport(
  trade: ClosedTrade,
  art: DegenArtItem,
  tokenLogoUrl: string | null,
): Promise<{ blob: Blob; file: File; filename: string } | null> {
  const safeSym = trade.symbol.toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'token'
  const filename = `trenchfun-${safeSym}-pnl.png`
  const canvas = await renderPnlCardCanvas(trade, art, tokenLogoUrl)
  let blob = await canvasToPngBlob(canvas)
  // Retry without external token logo if a cross-origin CDN image tainted the canvas
  if (!blob && tokenLogoUrl) {
    const fallbackCanvas = await renderPnlCardCanvas(trade, art, null)
    blob = await canvasToPngBlob(fallbackCanvas)
  }
  if (!blob) return null
  const file = new File([blob], filename, { type: 'image/png' })
  return { blob, file, filename }
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
}

/**
 * Compact dark-and-emerald Shareable PnL Card Modal shown when closing a trade
 * and accessible from every closed trade in History and the Wallet Drawer.
 */
export function PnlCardModal({
  trade,
  tokenLogoUrl,
  onClose,
}: {
  trade: ClosedTrade | null
  tokenLogoUrl?: string | null
  onClose: () => void
}) {
  const [downloaded, setDownloaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const [logoFailed, setLogoFailed] = useState(false)
  const preparedRef = useRef<{ tradeId: string; blob: Blob; file: File; filename: string } | null>(null)
  const downloadedTimerRef = useRef<number | null>(null)

  const clearDownloadedTimer = () => {
    if (downloadedTimerRef.current !== null) {
      window.clearTimeout(downloadedTimerRef.current)
      downloadedTimerRef.current = null
    }
  }

  useEffect(() => {
    return () => clearDownloadedTimer()
  }, [])

  useEffect(() => {
    clearDownloadedTimer()
    if (!trade) {
      preparedRef.current = null
      setPreparing(false)
      return
    }
    setDownloaded(false)
    setLogoFailed(false)
    preparedRef.current = null
  }, [trade?.id])

  useEffect(() => {
    if (!trade) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [trade, onClose])

  const up = (trade?.pnlSol ?? 0) >= 0
  const art = useMemo(
    () => (trade ? pickArtForTrade(trade.id, up) : WIN_ARTS[0]),
    [trade?.id, up],
  )
  const artSrc = art.kind === 'image' ? art.src : undefined
  const [readyTradeId, setReadyTradeId] = useState<string | null>(() =>
    trade && (!artSrc || isPnlArtReady(artSrc)) ? trade.id : null,
  )

  useEffect(() => {
    warmPnlPepeCache()
  }, [])

  useEffect(() => {
    if (!trade) {
      setReadyTradeId(null)
      return
    }
    if (!artSrc || isPnlArtReady(artSrc)) {
      setReadyTradeId(trade.id)
      return
    }
    let cancelled = false
    const timeout = window.setTimeout(() => {
      if (!cancelled) setReadyTradeId(trade.id)
    }, 1200)
    void preloadPnlArt(artSrc).then(() => {
      if (cancelled) return
      window.clearTimeout(timeout)
      setReadyTradeId(trade.id)
    })
    return () => {
      cancelled = true
      window.clearTimeout(timeout)
    }
  }, [trade?.id, artSrc])

  const showModal = Boolean(trade && (!artSrc || isPnlArtReady(artSrc) || readyTradeId === trade.id))
  const resolvedLogo = !logoFailed ? trade?.imageUrl ?? tokenLogoUrl ?? null : null
  const linkHost = useMemo(() => getTrenchFunLink(), [])

  const isMobile = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
        (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches)),
    [],
  )

  // Pre-render PNG file as soon as the modal opens so mobile iOS/Android navigator.share()
  // fires synchronously inside the user's tap gesture without dropping user activation.
  useEffect(() => {
    if (!showModal || !trade) return
    let cancelled = false
    setPreparing(true)
    void renderPnlCardExport(trade, art, resolvedLogo)
      .then((exported) => {
        if (!cancelled && exported) {
          preparedRef.current = { tradeId: trade.id, ...exported }
        }
      })
      .finally(() => {
        if (!cancelled) setPreparing(false)
      })
    return () => {
      cancelled = true
    }
  }, [showModal, trade, art, resolvedLogo])

  const flashDownloaded = () => {
    clearDownloadedTimer()
    setDownloaded(true)
    downloadedTimerRef.current = window.setTimeout(() => {
      setDownloaded(false)
      downloadedTimerRef.current = null
    }, 1800)
  }

  const handleDownload = async () => {
    if (!trade || busy) return
    setBusy(true)
    try {
      const prepared =
        preparedRef.current && preparedRef.current.tradeId === trade.id
          ? preparedRef.current
          : await renderPnlCardExport(trade, art, resolvedLogo)

      if (!prepared) return
      preparedRef.current = { tradeId: trade.id, ...prepared }

      const canNativeShareFile =
        isMobile &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [prepared.file] })

      if (canNativeShareFile) {
        try {
          // Pass only { files } so iOS Safari's native sheet includes "Save Image"
          await navigator.share({ files: [prepared.file] })
          flashDownloaded()
          return
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return
          }
          // Fall through to standard download if share sheet fails
        }
      }

      triggerBlobDownload(prepared.blob, prepared.filename)
      flashDownloaded()
    } finally {
      setBusy(false)
    }
  }

  if (!showModal || !trade) return null

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${trade.symbol} PnL card`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-snap w-full max-w-[440px] overflow-hidden rounded-[22px] border border-[var(--t-elevated-border)] bg-[var(--t-elevated)] text-ink shadow-[0_28px_80px_-20px_rgba(0,0,0,0.72)]"
      >
            {/* Slim modal header */}
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-ink">Share PnL</span>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close PnL card"
                className="grid h-7 w-7 place-items-center rounded-full border border-line bg-paper text-mute transition-colors hover:border-ink hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="px-3.5 pb-3.5">
              {/* Compact Landscape Pure-Black PnL Card with balanced proportions and crisp alignment */}
              <div
                style={{ backgroundColor: CARD_BG }}
                className="relative flex min-h-[300px] w-full flex-col justify-between overflow-hidden rounded-[18px] p-5 text-white ring-1 ring-white/[0.08] select-none sm:min-h-[326px] sm:p-6"
              >
                {/* Right-side random Pepe graphic */}
                <PnlDegenArt
                  art={art}
                  className="absolute right-0 bottom-0 aspect-square w-[50%] max-w-[205px] object-contain"
                />

                {/* Soft touch of TrenchFun emerald green (win) or coral red (loss) glow around right-side graphic */}
                <div
                  aria-hidden="true"
                  style={{
                    background: up
                      ? 'radial-gradient(circle at 78% 62%, rgba(20, 241, 149, 0.16) 0%, rgba(20, 241, 149, 0.05) 36%, rgba(9, 11, 13, 0) 68%)'
                      : 'radial-gradient(circle at 78% 62%, rgba(242, 73, 87, 0.16) 0%, rgba(242, 73, 87, 0.05) 36%, rgba(9, 11, 13, 0) 68%)',
                  }}
                  className="pointer-events-none absolute inset-0 mix-blend-screen"
                />

                {/* Top content block */}
                <div className="relative z-10 max-w-[64%]">
                  {/* Brand lockup */}
                  <div className="flex items-center gap-1.5 text-white">
                    <TrenchMark className="h-[15px] w-[15px] shrink-0 text-white" />
                    <span className="text-[13.5px] leading-none tracking-[-0.025em]">
                      <span className="font-bold text-white">Trench</span>
                      <span className="font-medium text-white/45">Fun</span>
                    </span>
                  </div>

                  {/* Clean break -> Token + single Paper SOL badge */}
                  <div className="mt-5 flex items-center gap-2 sm:mt-6">
                    {resolvedLogo ? (
                      <img
                        src={resolvedLogo}
                        alt={trade.symbol}
                        onError={() => setLogoFailed(true)}
                        className="h-5 w-5 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                      />
                    ) : (
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#f5a524] font-mono text-[9px] font-extrabold text-[#090b0c]">
                        {trade.symbol.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <span className="truncate text-[13.5px] leading-none font-bold tracking-[0.01em] text-white">
                      {trade.symbol.toUpperCase()}
                    </span>
                    <span className="shrink-0 rounded-[5px] bg-[#14f195]/14 px-1.5 py-[3px] text-[10px] leading-none font-semibold text-[#14f195]">
                      Paper SOL
                    </span>
                  </div>

                  {/* Hero PnL % + realized SOL */}
                  <div
                    className={`mt-2.5 text-[34px] leading-[1.02] font-bold tracking-[-0.03em] tabular sm:text-[38px] ${
                      up ? 'text-[#14f195]' : 'text-[#f24957]'
                    }`}
                  >
                    {fmtSignedPct(trade.pnlPct)}
                  </div>
                  <div className="mt-1.5 text-[13px] leading-none font-semibold tracking-[-0.01em] text-white/90 tabular sm:text-[13.5px]">
                    {fmtSignedSol(trade.pnlSol)}
                  </div>

                  {/* Clean break -> Grid-aligned Entry / Exit / Size */}
                  <dl className="mt-4 space-y-1.5 text-[12px] leading-tight sm:mt-5">
                    <div className="grid grid-cols-[44px_minmax(0,1fr)] items-baseline gap-2">
                      <dt className="font-medium text-white/45">Entry</dt>
                      <dd className="truncate font-mono font-semibold text-white tabular">{fmtPrice(trade.entryPrice)}</dd>
                    </div>
                    <div className="grid grid-cols-[44px_minmax(0,1fr)] items-baseline gap-2">
                      <dt className="font-medium text-white/45">Exit</dt>
                      <dd className="truncate font-mono font-semibold text-white tabular">{fmtPrice(trade.exitPrice)}</dd>
                    </div>
                    <div className="grid grid-cols-[44px_minmax(0,1fr)] items-baseline gap-2">
                      <dt className="font-medium text-white/45">Size</dt>
                      <dd className="truncate font-mono font-semibold text-white tabular">{trade.sizeSol.toFixed(2)} SOL</dd>
                    </div>
                  </dl>
                </div>

                {/* Bottom TrenchFun link */}
                <div className="relative z-10 mt-5 max-w-[62%] sm:mt-6">
                  <div className="text-[11px] leading-tight font-semibold text-white/90">{linkHost}</div>
                  <div className="mt-0.5 text-[10px] leading-snug text-white/45">
                    Trade live Solana pools, risk zero SOL.
                  </div>
                </div>
              </div>

              {/* Single full-width Download action (opens native Save Image sheet on iOS/mobile) */}
              <div className="mt-3">
                <button
                  type="button"
                  disabled={busy || (isMobile && preparing)}
                  onClick={() => void handleDownload()}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-xs font-semibold whitespace-nowrap text-paper transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : isMobile && preparing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Preparing...</span>
                    </>
                  ) : downloaded ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-signal" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </>
                  )}
                </button>
              </div>
            </div>
      </div>
    </div>
  )
}
