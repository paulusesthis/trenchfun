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
        initial={reduced ? false : { opacity: 0, y: 8, scale: 0.96 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.45, ease: EASE }}
        className="inline-flex items-center gap-2 rounded-full border border-black/[0.09] bg-paper py-1 pr-3.5 pl-1 shadow-[0_2px_10px_-6px_rgba(0,0,0,0.12)]"
      >
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 font-mono text-[10px] font-semibold text-paper tabular">
          {index}
        </span>
        <span className="text-[12px] font-medium tracking-tight text-ink/80">{label}</span>
      </motion.div>

      <motion.h2
        initial={reduced ? false : { opacity: 0, y: 14, filter: 'blur(5px)' }}
        whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.56, delay: 0.06, ease: EASE }}
        className="mt-4 text-[28px] leading-[1.15] font-semibold tracking-tight text-balance sm:text-4xl lg:whitespace-nowrap"
      >
        {title}
      </motion.h2>

      {subtitle && (
        <motion.p
          initial={reduced ? false : { opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5, delay: 0.13, ease: EASE }}
          className="mx-auto mt-3 max-w-xl text-[14.5px] leading-relaxed text-mute sm:text-[15px]"
        >
          {subtitle}
        </motion.p>
      )}
    </div>
  )
}
