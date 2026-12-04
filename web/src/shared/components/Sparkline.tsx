import React, { useId } from 'react'
import { useReducedMotion } from 'framer-motion'

export function Sparkline({
  values,
  up = true,
  className = '',
  dark = false,
  live = false,
}: {
  values: number[]
  up?: boolean
  className?: string
  dark?: boolean
  live?: boolean
}) {
  const uid = useId()
  const reduced = useReducedMotion()
  const safeValues = values.length >= 2 ? values : [10, 10]
  const max = Math.max(...safeValues)
  const min = Math.min(...safeValues)
  const span = max - min || 1
  const stroke = up ? (dark ? '#14f195' : '#0a9a58') : '#e5383b'

  if (!live) {
    const pts = safeValues
      .map((v, i) => `${(i / (safeValues.length - 1)) * 100},${30 - ((v - min) / span) * 26 - 2}`)
      .join(' ')
    return (
      <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={className} aria-hidden="true">
        <polyline
          points={pts}
          fill="none"
          stroke={stroke}
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </svg>
    )
  }

  // Smooth cubic path in true aspect ratio so the moving pulse dot stays perfectly circular
  const W = 112
  const H = 36
  const padX = 5
  const padY = 5
  const coords = safeValues.map((v, i) => ({
    x: padX + (i / (safeValues.length - 1)) * (W - padX * 2),
    y: H - padY - ((v - min) / span) * (H - padY * 2),
  }))

  let pathD = `M ${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i]
    const p1 = coords[i + 1]
    const cx = ((p0.x + p1.x) / 2).toFixed(1)
    pathD += ` C ${cx},${p0.y.toFixed(1)} ${cx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`
  }
  const last = coords[coords.length - 1]
  const areaD = `${pathD} L ${last.x.toFixed(1)},${H} L ${coords[0].x.toFixed(1)},${H} Z`
  const gradId = `spark-grad-${uid.replace(/:/g, '')}`

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.16" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>

      <path d={areaD} fill={`url(#${gradId})`} />
      <path d={pathD} fill="none" stroke={stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />

      {/* Steady live endpoint beacon */}
      <circle cx={last.x} cy={last.y} r="2.2" fill={stroke} />

      {/* Smooth traveling pulse dot along the curve */}
      {!reduced && (
        <g>
          <circle r="5" fill={stroke} fillOpacity="0.22">
            <animateMotion dur="3.2s" repeatCount="indefinite" path={pathD} />
          </circle>
          <circle r="2.4" fill={stroke}>
            <animateMotion dur="3.2s" repeatCount="indefinite" path={pathD} />
          </circle>
        </g>
      )}
    </svg>
  )
}
