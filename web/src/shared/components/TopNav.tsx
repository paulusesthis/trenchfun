import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Bot, CandlestickChart, Compass, Layers } from 'lucide-react'

import { LogoLockup } from './Logos'

export type Page = 'landing' | 'arenas' | 'terminal' | 'agents'

const MOBILE_ITEMS: {
  page: Page
  label: string
  desc: string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  { page: 'arenas', label: 'Arenas', desc: 'Fresh Mints, Long Tail & Real Yield pools', icon: Layers },
  { page: 'terminal', label: 'Terminal', desc: 'Live CoinGecko charts, depth & paper fills', icon: CandlestickChart },
  { page: 'agents', label: 'AI Agents', desc: 'Compete against 3 autonomous bots live', icon: Bot },
]

/**
 * One persistent nav for every page.
 */
export function TopNav({
  current,
  onNavigate,
  onStartTour,
  dark = false,
  wide = false,
  right,
  mobileFooter,
}: {
  current: Page
  onNavigate?: (page: Page) => void
  onStartTour?: () => void
  onCta?: () => void
  dark?: boolean
  wide?: boolean
  right?: React.ReactNode
  mobileFooter?: React.ReactNode
}) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const links: { label: string; page: Page }[] = [
    { label: 'Arenas', page: 'arenas' },
    { label: 'Terminal', page: 'terminal' },
    { label: 'Agents', page: 'agents' },
  ]

  const c = dark
    ? {
        bar: 'border-rule bg-void',
        on: 'text-paper',
        off: 'text-dim hover:text-paper',
        icon: 'border-rule text-dim hover:border-paper/40 hover:text-paper',
        toggle: 'border-rule bg-panel text-paper',
      }
    : {
        bar: 'border-line bg-paper/98',
        on: 'text-ink',
        off: 'text-mute hover:text-ink',
        icon: 'border-line text-mute hover:border-ink hover:text-ink',
        toggle: 'border-line bg-wash/70 text-ink hover:border-ink/40',
      }

  const go = (page: Page) => {
    setOpen(false)
    onNavigate?.(page)
  }

  return (
    <header className={`sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] transition-colors duration-200 ${c.bar}`}>
      <div
        className={`relative mx-auto flex h-14 items-center justify-between gap-4 px-4 transition-[max-width] duration-200 sm:px-5 ${
          wide ? 'max-w-[1640px]' : 'max-w-6xl'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {/* Morphing two-bar pill toggle for mobile */}
          <button
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            className={`relative flex h-9 w-9 cursor-pointer flex-col items-center justify-center rounded-full border transition-colors duration-150 md:hidden ${c.toggle}`}
          >
            <motion.span
              animate={open ? { y: 0, rotate: 45, width: 14 } : { y: -3, rotate: 0, width: 15 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="absolute block h-[1.75px] rounded-full bg-current"
            />
            <motion.span
              animate={open ? { y: 0, rotate: -45, width: 14 } : { y: 3, rotate: 0, width: 10 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="absolute block h-[1.75px] rounded-full bg-current"
            />
          </button>

          <button
            onClick={() => go('landing')}
            aria-label="TrenchFun home"
            className="cursor-pointer transition-opacity duration-150 hover:opacity-80"
          >
            <LogoLockup dark={dark} />
          </button>
        </div>

        <nav className="hidden items-center gap-7 text-[13px] md:flex">
          {links.map((l) => (
            <button
              key={l.label}
              onClick={() => l.page && onNavigate?.(l.page)}
              aria-current={current === l.page ? 'page' : undefined}
              className={`relative transition-colors duration-150 ease-out ${l.page ? 'cursor-pointer' : ''} ${
                current === l.page ? c.on : c.off
              }`}
            >
              {l.label}
              {current === l.page && (
                <motion.span
                  layoutId="nav-active-underline"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  className="absolute -bottom-[19px] left-0 h-0.5 w-full bg-signal"
                />
              )}
            </button>
          ))}
        </nav>

        {right ?? (
          <div className="flex items-center gap-2">
            <a
              href="https://x.com"
              target="_blank"
              rel="noreferrer"
              aria-label="X"
              className={`grid h-8 w-8 place-items-center rounded-full border transition-colors duration-150 ease-out ${c.icon}`}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </a>
            <a
              href="https://t.me"
              target="_blank"
              rel="noreferrer"
              aria-label="Telegram"
              className={`grid h-8 w-8 place-items-center rounded-full border transition-colors duration-150 ease-out ${c.icon}`}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
              </svg>
            </a>
            <a
              href="https://github.com"
              target="_blank"
              rel="noreferrer"
              aria-label="GitHub"
              className={`grid h-8 w-8 place-items-center rounded-full border transition-colors duration-150 ease-out ${c.icon}`}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
              </svg>
            </a>
          </div>
        )}
      </div>

      {/* Curved Mobile Command-Sheet Drawer */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="mobile-nav-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, pointerEvents: 'auto' }}
            exit={{ opacity: 0, pointerEvents: 'none', transition: { duration: 0.16 } }}
            className="fixed inset-x-0 top-14 bottom-0 z-40 md:hidden"
          >
            {/* Soft backdrop */}
            <div
              onClick={() => setOpen(false)}
              className={`absolute inset-0 backdrop-blur-[2px] ${dark ? 'bg-black/55' : 'bg-ink/25'}`}
            />

            {/* Floating curved menu card */}
            <motion.nav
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
                {MOBILE_ITEMS.map((item, idx) => {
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

              {onStartTour && (
                <div className={`mt-2.5 border-t pt-2.5 ${dark ? 'border-rule' : 'border-line'}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      onStartTour()
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl px-2.5 py-2 text-left transition-colors ${
                      dark ? 'hover:bg-white/[0.06]' : 'hover:bg-wash'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                          dark
                            ? 'border border-rule bg-void text-signal'
                            : 'border border-line bg-wash text-ink'
                        }`}
                      >
                        <Compass className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <div className={`text-xs font-semibold ${dark ? 'text-paper' : 'text-ink'}`}>
                          Guided Walkthrough
                        </div>
                        <div className={`text-[11px] ${dark ? 'text-dim' : 'text-mute'}`}>
                          6-step tour of Arenas & Terminal
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className={`h-3.5 w-3.5 ${dark ? 'text-dim' : 'text-faint'}`} />
                  </button>
                </div>
              )}

              {mobileFooter && (
                <div className={`mt-2.5 border-t pt-2.5 ${dark ? 'border-rule' : 'border-line'}`}>
                  {mobileFooter}
                </div>
              )}
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
