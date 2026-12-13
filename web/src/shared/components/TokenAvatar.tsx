import React, { useLayoutEffect, useRef, useState } from 'react'

/** URLs that have actually finished loading and decoding in the browser. */
const decodedUrls = new Set<string>()
/** URLs whose background preload has already been started (prevents duplicate requests). */
const preloadingUrls = new Set<string>()

/**
 * Lightly warms the top visible token logos in the background without saturating
 * mobile LTE connections. Only marks a URL as decoded once img.onload actually fires.
 */
export function preloadTokenImages(urls: Array<string | null | undefined>, maxBatch = 10) {
  if (typeof window === 'undefined') return
  let count = 0
  for (const raw of urls) {
    if (count >= maxBatch) break
    const url = raw?.trim()
    if (!url || decodedUrls.has(url) || preloadingUrls.has(url)) continue
    preloadingUrls.add(url)
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      decodedUrls.add(url)
    }
    img.src = url
    count++
  }
}

/**
 * Renders a token logo with:
 * - Instant 0ms display for images that have genuinely finished decoding
 * - Clean initials fallback while downloading (never an empty white square)
 * - No stale previous-token image lingering when switching tokens
 */
export function TokenAvatar({
  src,
  symbol,
  sizeClass = 'h-9 w-9',
  roundedClass = 'rounded-xl',
  textClass = 'text-[12px]',
  borderClass = 'border border-[var(--t-border)]',
  priority = false,
}: {
  src?: string | null
  symbol: string
  sizeClass?: string
  roundedClass?: string
  textClass?: string
  borderClass?: string
  priority?: boolean
}) {
  const cleanSrc = src?.trim() || null
  const imgRef = useRef<HTMLImageElement>(null)
  const [loadedSrc, setLoadedSrc] = useState<string | null>(() =>
    cleanSrc && decodedUrls.has(cleanSrc) ? cleanSrc : null,
  )
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  useLayoutEffect(() => {
    if (!cleanSrc) return
    const el = imgRef.current
    if (el && el.complete && el.naturalWidth > 0) {
      decodedUrls.add(cleanSrc)
      setLoadedSrc(cleanSrc)
    }
  }, [cleanSrc])

  const isLoaded = Boolean(cleanSrc && loadedSrc === cleanSrc)
  const isFailed = Boolean(cleanSrc && failedSrc === cleanSrc)
  const showImg = Boolean(cleanSrc && !isFailed)
  const initials = (symbol || '?').slice(0, 2).toUpperCase()

  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden font-bold ${sizeClass} ${roundedClass} ${
        isLoaded
          ? `${borderClass} bg-paper text-paper`
          : 'bg-[var(--t-well-alt)] text-[var(--t-muted)] ring-1 ring-inset ring-[var(--t-border-soft)]'
      }`}
    >
      {!isLoaded && <span className={`leading-none select-none ${textClass}`}>{initials}</span>}
      {showImg && cleanSrc && (
        <img
          key={cleanSrc}
          ref={imgRef}
          src={cleanSrc}
          alt={symbol}
          loading="eager"
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
          onLoad={() => {
            decodedUrls.add(cleanSrc)
            setLoadedSrc(cleanSrc)
          }}
          onError={() => {
            setFailedSrc(cleanSrc)
          }}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </span>
  )
}
