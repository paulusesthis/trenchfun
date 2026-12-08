import React, { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Download, Share2, Sparkles, X } from 'lucide-react'

import type { ClosedTrade } from '../../shared/api/trenchApi'
import { fmtPrice } from '../../shared/data/tokens'

const EASE = [0.22, 1, 0.36, 1] as const

/** Renders a crisp 1200x630 PNG Shareable PnL & Trader DNA Card for X/Twitter. */
function downloadTraderDnaPng(trade: ClosedTrade) {
  const autopsy = trade.autopsy
  if (!autopsy) return

  const W = 1200
  const H = 630
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  // Clean dark obsidian share card with signature TrenchFun #14f195 accent
  ctx.fillStyle = '#090b0c'
  ctx.fillRect(0, 0, W, H)

  // Subtle top-right radial glow
  const grad = ctx.createRadialGradient(W - 140, 90, 20, W - 140, 90, 420)
  grad.addColorStop(0, trade.pnlSol >= 0 ? 'rgba(20, 241, 149, 0.22)' : 'rgba(229, 56, 59, 0.22)')
  grad.addColorStop(1, 'rgba(9, 11, 12, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)

  // Inner subtle frame
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(28, 28, W - 56, H - 56, 28)
  ctx.stroke()

  // Brand header (freestanding sleek TrenchFun TF mark, no background box)
  ctx.save()
  ctx.translate(66, 65)
  ctx.scale(1.5, 1.5)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(3.2, 4.5)
  ctx.lineTo(21.4, 4.5)
  ctx.lineTo(19.8, 8.3)
  ctx.lineTo(2.2, 8.3)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(9.1, 8.3)
  ctx.lineTo(13.1, 8.3)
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
  ctx.font = '600 26px "DM Sans", Inter, system-ui, sans-serif'
  ctx.fillText('TrenchFun', 112, 93)

  ctx.fillStyle = 'rgba(255,255,255,0.52)'
  ctx.font = '500 16px "JetBrains Mono", monospace'
  ctx.fillText('AI TRADE AUTOPSY · LIVE SOLANA SIMULATION', 274, 92)

  // DNA Pill top-right
  const dnaText = `DNA: ${autopsy.dnaTitle.toUpperCase()}`
  ctx.font = '600 15px "JetBrains Mono", monospace'
  const dnaW = ctx.measureText(dnaText).width + 36
  ctx.fillStyle = 'rgba(20, 241, 149, 0.14)'
  ctx.beginPath()
  ctx.roundRect(W - 68 - dnaW, 66, dnaW, 38, 19)
  ctx.fill()
  ctx.strokeStyle = 'rgba(20, 241, 149, 0.45)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = '#14f195'
  ctx.fillText(dnaText, W - 68 - dnaW + 18, 91)

  // Left hero: Symbol + PnL
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.font = '500 20px "JetBrains Mono", monospace'
  ctx.fillText(`${trade.symbol}/SOL · ${trade.sizeSol.toFixed(2)} SOL POSITION`, 68, 178)

  const up = trade.pnlSol >= 0
  ctx.fillStyle = up ? '#14f195' : '#ff5a5f'
  ctx.font = '700 84px "JetBrains Mono", monospace'
  const pnlStr = `${up ? '+' : ''}${trade.pnlSol.toFixed(3)} SOL`
  ctx.fillText(pnlStr, 68, 272)

  ctx.fillStyle = '#ffffff'
  ctx.font = '600 28px "JetBrains Mono", monospace'
  ctx.fillText(`${up ? '+' : ''}${trade.pnlPct.toFixed(1)}% return`, 68, 322)

  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = '500 17px "JetBrains Mono", monospace'
  ctx.fillText(
    `Entry ${fmtPrice(trade.entryPrice)}  →  Exit ${fmtPrice(trade.exitPrice)}`,
    68,
    364,
  )

  // Coach tip box bottom-left
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  ctx.beginPath()
  ctx.roundRect(68, 412, 590, 140, 18)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.1)'
  ctx.stroke()

  ctx.fillStyle = '#14f195'
  ctx.font = '600 13px "JetBrains Mono", monospace'
  ctx.fillText('PIP TAKEAWAY', 92, 446)

  ctx.fillStyle = 'rgba(255,255,255,0.88)'
  ctx.font = '400 19px "DM Sans", Inter, system-ui, sans-serif'
  wrapText(ctx, autopsy.coachTip, 92, 480, 540, 27)

  // Right card: Risk IQ + 4 dimensions
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  ctx.beginPath()
  ctx.roundRect(700, 150, 432, 402, 22)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.12)'
  ctx.stroke()

  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.font = '500 14px "JetBrains Mono", monospace'
  ctx.fillText('RISK IQ SCORE', 732, 192)

  ctx.fillStyle = '#ffffff'
  ctx.font = '700 62px "JetBrains Mono", monospace'
  ctx.fillText(`${autopsy.riskIq}`, 732, 260)

  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.font = '500 24px "JetBrains Mono", monospace'
  ctx.fillText('/ 100', 835, 260)

  // Grade pill
  ctx.fillStyle = '#14f195'
  ctx.beginPath()
  ctx.roundRect(1038, 196, 62, 62, 16)
  ctx.fill()
  ctx.fillStyle = '#090b0c'
  ctx.font = '700 32px "JetBrains Mono", monospace'
  ctx.fillText(autopsy.grade, 1058, 238)

  // 4 dimension bars
  autopsy.dimensions.forEach((d, idx) => {
    const y = 312 + idx * 58
    ctx.fillStyle = 'rgba(255,255,255,0.78)'
    ctx.font = '500 16px "DM Sans", Inter, system-ui, sans-serif'
    ctx.fillText(d.label, 732, y)

    ctx.fillStyle = '#ffffff'
    ctx.font = '600 16px "JetBrains Mono", monospace'
    const scoreTxt = `${d.score}`
    ctx.fillText(scoreTxt, 1100 - ctx.measureText(scoreTxt).width, y)

    // Track
    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.beginPath()
    ctx.roundRect(732, y + 12, 368, 10, 5)
    ctx.fill()

    // Bar
    ctx.fillStyle = d.score >= 75 ? '#14f195' : d.score >= 55 ? '#f5a524' : '#e5383b'
    ctx.beginPath()
    ctx.roundRect(732, y + 12, Math.max(12, (368 * d.score) / 100), 10, 5)
    ctx.fill()
  })

  // Footer stamp
  ctx.fillStyle = 'rgba(255,255,255,0.38)'
  ctx.font = '500 13px "JetBrains Mono", monospace'
  ctx.fillText('Powered by CoinGecko On-Chain API · Risk zero SOL at TrenchFun', 68, 586)

  const link = document.createElement('a')
  link.download = `trenchfun-${trade.symbol.toLowerCase()}-iq${autopsy.riskIq}.png`
  link.href = canvas.toDataURL('image/png')
  link.click()
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const words = text.split(' ')
  let line = ''
  let curY = y
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, curY)
      line = word
      curY += lineHeight
    } else {
      line = test
    }
  }
  if (line) ctx.fillText(line, x, curY)
}

/** Crisp 4-dimension AI Trade Autopsy + Risk IQ (0-100) + Shareable Trader DNA Card modal. */
export function TradeAutopsyModal({
  trade,
  onClose,
}: {
  trade: ClosedTrade | null
  onClose: () => void
}) {
  const [downloaded, setDownloaded] = useState(false)
  const autopsy = trade?.autopsy

  const handleDownload = () => {
    if (!trade) return
    downloadTraderDnaPng(trade)
    setDownloaded(true)
    window.setTimeout(() => setDownloaded(false), 1800)
  }

  const shareUrl = trade && autopsy
    ? `https://x.com/intent/tweet?text=${encodeURIComponent(
        `Just closed ${trade.symbol}/SOL on @TrenchFun for ${trade.pnlSol >= 0 ? '+' : ''}${trade.pnlSol.toFixed(3)} SOL (${trade.pnlPct >= 0 ? '+' : ''}${trade.pnlPct.toFixed(1)}%).\n\nRisk IQ: ${autopsy.riskIq}/100 (Grade ${autopsy.grade}) · Trader DNA: ${autopsy.dnaTitle}\n\nPaper-trading live Solana pools powered by @coingecko.`,
      )}`
    : '#'

  return (
    <AnimatePresence>
      {trade && autopsy && (
        <motion.div
          key="autopsy-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: EASE }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-3xl border border-[var(--t-elevated-border)] bg-[var(--t-elevated)] text-ink shadow-[0_32px_90px_-20px_rgba(0,0,0,0.62)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-line bg-wash/50 px-6 py-5">
              <div>
                <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-mute uppercase">
                  <Sparkles className="h-3 w-3 text-up" />
                  AI Trade Autopsy · {trade.symbol}/SOL
                </div>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span
                    className={`font-mono text-2xl font-semibold tracking-tight tabular ${
                      trade.pnlSol >= 0 ? 'text-up' : 'text-down'
                    }`}
                  >
                    {trade.pnlSol >= 0 ? '+' : ''}
                    {trade.pnlSol.toFixed(3)} SOL
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-xs font-medium tabular ${
                      trade.pnlPct >= 0 ? 'bg-up/10 text-up' : 'bg-down/10 text-down'
                    }`}
                  >
                    {trade.pnlPct >= 0 ? '+' : ''}
                    {trade.pnlPct.toFixed(1)}%
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-2 rounded-2xl border border-line bg-paper px-3 py-1.5">
                  <div className="text-right">
                    <div className="font-mono text-[9px] text-mute uppercase">Risk IQ</div>
                    <div className="font-mono text-base leading-none font-bold text-ink tabular">
                      {autopsy.riskIq}
                      <span className="text-[10px] font-normal text-mute">/100</span>
                    </div>
                  </div>
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#0a0a0a] font-mono text-sm font-bold text-signal ring-1 ring-white/10">
                    {autopsy.grade}
                  </span>
                </div>
                <button
                  onClick={onClose}
                  aria-label="Close trade autopsy"
                  className="grid h-8 w-8 place-items-center rounded-full border border-line bg-paper text-mute transition-colors hover:border-ink hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-6">
              {/* Trader DNA strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0a0a0a] px-4 py-2.5 text-white ring-1 ring-white/10">
                <span className="font-mono text-[10px] tracking-wider text-white/65 uppercase">Trader DNA</span>
                <span className="font-mono text-xs font-semibold text-signal">{autopsy.dnaTitle}</span>
              </div>

              {/* 4 graded dimensions */}
              <div className="mt-5 space-y-3.5">
                {autopsy.dimensions.map((d) => {
                  const barCls =
                    d.score >= 75
                      ? 'bg-gradient-to-r from-[#0bb86a] to-[#14f195]'
                      : d.score >= 55
                        ? 'bg-gradient-to-r from-[#f59e0b] to-[#fb923c]'
                        : 'bg-gradient-to-r from-[#f97316] to-[#e5383b]'
                  return (
                    <div key={d.key}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-ink">{d.label}</span>
                        <span className="font-mono font-semibold text-ink tabular">{d.score}/100</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-wash p-0.5">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${d.score}%` }}
                          transition={{ duration: 0.45, ease: EASE }}
                          className={`h-full rounded-full ${barCls}`}
                        />
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-mute">{d.note}</p>
                    </div>
                  )
                })}
              </div>

              {/* Coach takeaway */}
              <div className="mt-5 rounded-xl border border-line bg-wash/50 px-3.5 py-3 text-xs leading-relaxed text-ink">
                <span className="font-semibold">Pip: </span>
                <span className="text-mute">{autopsy.coachTip}</span>
              </div>

              {/* Shareable PnL & Trader DNA Card actions */}
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <button
                  onClick={handleDownload}
                  className="flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-4 text-xs font-semibold text-paper transition-opacity hover:opacity-92"
                >
                  {downloaded ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-up" /> Saved PNG Share Card
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5 text-up" /> Download Trader DNA Card
                    </>
                  )}
                </button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-line bg-paper px-4 text-xs font-medium text-ink transition-colors hover:border-ink"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share on X
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
