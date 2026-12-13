import React, { useLayoutEffect, useRef, useState } from 'react'

/** Shared set of image URLs already decoded into the browser cache during this session. */
const decodedUrls = new Set<string>()

/** Warms the browser image cache for a list of token image URLs (idempotent). */
export function preloadTokenImages(urls: Array<string | null | undefined>, maxBatch = 48) {
  if (typeof window === 'undefined') return
  let count = 0
  for (const raw of urls) {
    if (count >= maxBatch) break
    const url = raw?.trim()
    if (!url || decodedUrls.has(url)) continue
    decodedUrls.add(url)
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    count++
  }
}

/**
 * Renders a token logo with:
 * - Zero blank-box flash (shows crisp initials fallback until the image is decoded)
 * - Instant 0ms display for already-cached URLs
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
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden bg-ink font-bold text-paper ${sizeClass} ${roundedClass} ${
        isLoaded ? `${borderClass} bg-paper` : ''
      }`}
    >
      {!isLoaded && <span className={`leading-none select-none ${textClass}`}>{initials}</span>}
      {showImg && cleanSrc && (
        <img
          key={cleanSrc}
          ref={imgRef}
          src={cleanSrc}
          alt={symbol}
          loading={priority ? 'eager' : 'lazy'}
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
