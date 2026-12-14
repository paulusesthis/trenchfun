import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Bot, CandlestickChart, Layers, Trophy } from 'lucide-react'

import { LogoLockup } from './Logos'

export type Page = 'landing' | 'arenas' | 'terminal' | 'agents' | 'leaderboard' | 'levels' | 'login' | 'signup'

const NAV_ITEMS: {
  page: Page
  label: string
  desc: string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  { page: 'arenas', label: 'Arenas', desc: 'Fresh Mints, Long Tail & Real Yield pools', icon: Layers },
  { page: 'terminal', label: 'Terminal', desc: 'Live CoinGecko charts, depth & paper fills', icon: CandlestickChart },
  { page: 'agents', label: 'Agents', desc: 'Compete against 3 autonomous bots live', icon: Bot },
  { page: 'leaderboard', label: 'Leaderboard', desc: 'Season rankings & USDC rewards', icon: Trophy },
]

/**
 * One persistent nav for every page.
 */
export function TopNav({
  current,
  onNavigate,
  dark = false,
  wide = false,
  right,
  mobileFooter,
}: {
  current: Page
  onNavigate?: (page: Page) => void
  dark?: boolean
  wide?: boolean
  right?: React.ReactNode
  mobileFooter?: React.ReactNode | ((closeMenu: () => void) => React.ReactNode)
}) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLElement>(null)
  const toggleBtnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setOpen(false)
  }, [current])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (menuRef.current?.contains(target)) return
      if (toggleBtnRef.current?.contains(target)) return
      setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  const c = dark
    ? {
        bar: 'border-white/[0.08] bg-[#0a0c10]/95',
        divider: 'bg-white/[0.1]',
        on: 'bg-white/[0.08] text-paper font-medium',
        off: 'text-dim hover:bg-white/[0.04] hover:text-paper',
        toggle: 'border-white/[0.1] text-paper hover:bg-white/[0.05]',
      }
    : {
        bar: 'border-black/[0.08] bg-white/95',
        divider: 'bg-black/[0.1]',
        on: 'bg-black/[0.055] text-ink font-medium',
        off: 'text-mute hover:bg-black/[0.03] hover:text-ink',
        toggle: 'border-black/[0.1] text-ink hover:bg-black/[0.04]',
      }

  const go = (page: Page) => {
    setOpen(false)
    onNavigate?.(page)
  }

  return (
    <header
      className={`sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] backdrop-blur-md transition-colors duration-200 ${c.bar}`}
    >
      <div
        className={`relative mx-auto flex h-16 items-center justify-between gap-4 px-4 transition-[max-width] duration-200 sm:px-5 ${
          wide ? 'max-w-[1640px]' : 'max-w-6xl'
        }`}
      >
        <div className="flex min-w-0 items-center">
          {/* Compact menu toggle for mobile */}
          <button
            ref={toggleBtnRef}
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            className={`relative mr-2.5 flex h-8 w-8 shrink-0 cursor-pointer flex-col items-center justify-center rounded-lg border transition-colors duration-150 md:hidden ${c.toggle}`}
          >
            <motion.span
              animate={open ? { y: 0, rotate: 45, width: 13 } : { y: -2.5, rotate: 0, width: 14 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="absolute block h-[1.5px] rounded-full bg-current"
            />
            <motion.span
              animate={open ? { y: 0, rotate: -45, width: 13 } : { y: 2.5, rotate: 0, width: 10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="absolute block h-[1.5px] rounded-full bg-current"
            />
          </button>

          <button
            onClick={() => go('landing')}
            aria-label="TrenchFun home"
            className="inline-flex h-8 shrink-0 cursor-pointer items-center transition-opacity duration-150 hover:opacity-80"
          >
            <LogoLockup dark={dark} />
          </button>

          <span aria-hidden="true" className={`mr-1.5 ml-4 hidden h-4 w-px shrink-0 md:block ${c.divider}`} />

          {/* Clean typographic navigation */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const active = current === item.page
              return (
                <button
                  key={item.page}
                  onClick={() => onNavigate?.(item.page)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex h-7 cursor-pointer items-center rounded-md px-2.5 text-[13px] leading-none transition-colors duration-150 ${
                    active ? c.on : c.off
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </nav>
        </div>

        {right ?? null}
      </div>

      {/* Curved Mobile Command-Sheet Drawer (portaled to body so header backdrop-blur never clips it on iOS Safari) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                key="mobile-nav-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, pointerEvents: 'auto' }}
                exit={{ opacity: 0, pointerEvents: 'none', transition: { duration: 0.16 } }}
                className="fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] bottom-0 z-40 md:hidden"
              >
                {/* Soft backdrop */}
                <div
                  onClick={() => setOpen(false)}
                  className={`absolute inset-0 backdrop-blur-[2px] ${dark ? 'bg-black/55' : 'bg-ink/25'}`}
                />

                {/* Floating curved menu card */}
                <motion.nav
                  ref={menuRef}
                  initial={{ opacity: 0, y: -12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.98 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className={`relative mx-3 mt-2.5 overflow-hidden rounded-3xl border p-3 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.38)] ${
                    dark ? 'border-rule bg-panel text-paper' : 'border-line bg-paper text-ink'
                  }`}
                >
                  <div
                    className={`px-2 pt-1 pb-2 font-mono text-[10px] font-medium tracking-[0.14em] uppercase ${
                      dark ? 'text-dim' : 'text-mute'
                    }`}
                  >
                    Navigation
                  </div>

                  <div className="space-y-1">
                    {NAV_ITEMS.map((item, idx) => {
                      const Icon = item.icon
                      const active = current === item.page
                      return (
                        <motion.button
                          key={item.page}
                          initial={{ opacity: 0, x: -6 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.18, delay: idx * 0.04 }}
                          onClick={() => go(item.page)}
                          className={`group flex w-full items-center gap-3.5 rounded-2xl p-3 text-left transition-colors duration-150 ${
                            active
                              ? dark
                                ? 'bg-paper text-void'
                                : 'bg-ink text-paper'
                              : dark
                                ? 'hover:bg-white/[0.06]'
                                : 'hover:bg-wash'
                          }`}
                        >
                          <span
                            className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors ${
                              active
                                ? dark
                                  ? 'bg-void text-signal'
                                  : 'bg-signal text-ink'
                                : dark
                                  ? 'border border-rule bg-void text-paper'
                                  : 'border border-line bg-paper text-ink'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-semibold">{item.label}</div>
                            <div
                              className={`mt-0.5 truncate text-xs ${
                                active ? (dark ? 'text-void/70' : 'text-paper/65') : dark ? 'text-dim' : 'text-mute'
                              }`}
                            >
                              {item.desc}
                            </div>
                          </div>
                          <ArrowUpRight
                            className={`h-4 w-4 shrink-0 ${
                              active
                                ? dark
                                  ? 'text-void'
                                  : 'text-signal'
                                : dark
                                  ? 'text-dim group-hover:text-paper'
                                  : 'text-faint group-hover:text-ink'
                            }`}
                          />
                        </motion.button>
                      )
                    })}
                  </div>

                  {mobileFooter && (
                    <div className={`mt-2.5 border-t pt-2.5 ${dark ? 'border-rule' : 'border-line'}`}>
                      {typeof mobileFooter === 'function' ? mobileFooter(() => setOpen(false)) : mobileFooter}
                    </div>
                  )}
                </motion.nav>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </header>
  )
}
