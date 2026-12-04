import React from 'react'
import { motion, useReducedMotion } from 'framer-motion'

const EASE = [0.16, 1, 0.3, 1] as const

export function SectionHeader({
  index,
  label,
  title,
  subtitle,
}: {
  index: string
  label: string
  title: string
  subtitle?: string
}) {
  const reduced = useReducedMotion()

  return (
    <div className="mx-auto max-w-4xl text-center">
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 8 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.48, ease: EASE }}
        className="inline-flex items-center gap-3 font-mono text-[11px] font-medium tracking-[0.14em] text-mute uppercase"
      >
        <motion.span
          initial={reduced ? false : { scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.55, delay: 0.06, ease: EASE }}
          className="h-px w-6 origin-right bg-line"
          aria-hidden="true"
        />
        <span className="text-ink">{index}</span>
        <span className="h-1.5 w-1.5 rounded-[2px] bg-signal" aria-hidden="true" />
        <span>{label}</span>
        <motion.span
          initial={reduced ? false : { scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.55, delay: 0.06, ease: EASE }}
          className="h-px w-6 origin-left bg-line"
          aria-hidden="true"
        />
      </motion.div>
      <motion.h2
        initial={reduced ? false : { opacity: 0, y: 14, filter: 'blur(5px)' }}
        whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.58, delay: 0.06, ease: EASE }}
        className="mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:whitespace-nowrap"
      >
        {title}
      </motion.h2>
      {subtitle && (
        <motion.p
          initial={reduced ? false : { opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.52, delay: 0.14, ease: EASE }}
          className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-mute"
        >
          {subtitle}
        </motion.p>
      )}
    </div>
  )
}
