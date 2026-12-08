import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { Compass, Moon, Sun, Wallet } from 'lucide-react'
import { Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import Landing from './landing'
import { TopNav, type Page } from './shared/components/TopNav'
import { WalletDrawer } from './shared/components/WalletDrawer'
import { PipWalkthrough, hasCompletedPipTour } from './shared/components/PipWalkthrough'
import { ErrorBoundary } from './shared/components/ErrorBoundary'
import { MarketProvider, useMarket } from './shared/context/MarketContext'

const loadArenas = () => import('./arenas')
const loadTerminal = () => import('./terminal')
const loadAgents = () => import('./agents')

const Arenas = lazy(loadArenas)
const Terminal = lazy(loadTerminal)
const Agents = lazy(loadAgents)

function RouteFallback({ dark = false }: { dark?: boolean }) {
  return (
    <div
      className={`flex min-h-[calc(100dvh-56px)] items-center justify-center px-5 ${
        dark ? 'bg-[#07080c] text-[#f2f4f8]' : 'bg-paper text-ink'
      }`}
    >
      <div
        className={`inline-flex items-center gap-2.5 rounded-full border px-4 py-2 font-mono text-xs shadow-xs ${
          dark
            ? 'border-rule bg-panel text-dim'
            : 'border-line bg-paper text-mute'
        }`}
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-signal" />
        Loading view...
      </div>
    </div>
  )
}

const PAGE_ROUTES: Record<Page, string> = {
  landing: '/',
  arenas: '/arenas',
  terminal: '/terminal',
  agents: '/agents',
}

const PAGE_ORDER: Record<Page, number> = {
  landing: 0,
  arenas: 1,
  terminal: 2,
  agents: 3,
}

function pageFromPath(pathname: string): Page {
  if (pathname.startsWith('/arenas')) return 'arenas'
  if (pathname.startsWith('/terminal')) return 'terminal'
  if (pathname.startsWith('/agents')) return 'agents'
  return 'landing'
}

function ScrollToTop() {
  const { pathname, search } = useLocation()
  useLayoutEffect(() => {
    // When jumping directly to a selected arena from the landing page, Arenas handles scrolling to #arena-pools
    if (pathname.startsWith('/arenas') && new URLSearchParams(search).has('arena')) return
    window.scrollTo(0, 0)
  }, [pathname, search])
  return null
}

function ArenasRoute({
  onNavigate,
  onTrade,
}: {
  onNavigate: (page: Page) => void
  onTrade: (poolAddressOrSymbol: string) => void
}) {
  const [searchParams] = useSearchParams()
  const raw = searchParams.get('arena')
  const hasExplicitArena = raw === 'fresh' || raw === 'longtail' || raw === 'rwa'
  const arena = hasExplicitArena ? raw : 'fresh'

  return <Arenas arena={arena} scrollToPools={hasExplicitArena} onNavigate={onNavigate} onTrade={onTrade} />
}

const TERMINAL_DARK_KEY = 'trenchfun:terminal_dark_v2'

function readTerminalDark(): boolean {
  try {
    const saved = window.localStorage.getItem(TERMINAL_DARK_KEY)
    return saved === null ? true : saved === '1'
  } catch {
    return true
  }
}

function writeTerminalDark(dark: boolean) {
  try {
    window.localStorage.setItem(TERMINAL_DARK_KEY, dark ? '1' : '0')
  } catch {
    // Ignore storage errors
  }
}

function TerminalRoute({
  onNavigate,
  walkthroughActive,
  dark,
}: {
  onNavigate: (page: Page) => void
  walkthroughActive: boolean
  dark: boolean
}) {
  const navigate = useNavigate()
  const { symbol } = useParams<{ symbol?: string }>()
  const activeQuery = symbol ? decodeURIComponent(symbol) : undefined

  return (
    <Terminal
      key={activeQuery ?? 'default'}
      poolQuery={activeQuery}
      walkthroughActive={walkthroughActive}
      dark={dark}
      onNavigate={onNavigate}
      onSelectPool={(next) => navigate(`/terminal/${encodeURIComponent(next)}`)}
    />
  )
}

function TerminalThemeSwitch({
  dark,
  reduced,
  onToggle,
}: {
  dark: boolean
  reduced: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      onClick={onToggle}
      aria-label={dark ? 'Switch terminal to light mode' : 'Switch terminal to dark mode'}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`group relative flex h-8 w-[62px] shrink-0 items-center rounded-full border p-[3px] transition-colors duration-200 active:scale-[0.97] ${
        dark
          ? 'border-white/[0.11] bg-[#121620] shadow-[inset_0_1px_2px_rgba(0,0,0,0.65)] hover:border-white/[0.2]'
          : 'border-black/[0.09] bg-[#eef0f3] shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)] hover:border-black/[0.18]'
      }`}
    >
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{ x: dark ? 28 : 0 }}
        transition={
          reduced
            ? { duration: 0.1 }
            : { type: 'spring', stiffness: 520, damping: 32, mass: 0.8 }
        }
        className={`pointer-events-none absolute top-[3px] left-[3px] h-[24px] w-[26px] rounded-full transition-shadow duration-200 ${
          dark
            ? 'bg-[#222939] ring-1 ring-white/[0.14] shadow-[0_2px_8px_rgba(0,0,0,0.55),0_0_12px_-3px_rgba(20,241,149,0.35)]'
            : 'bg-white ring-1 ring-black/[0.06] shadow-[0_2px_6px_rgba(0,0,0,0.12)]'
        }`}
      />
      <span className="relative z-10 grid w-[26px] place-items-center">
        <motion.span
          initial={false}
          animate={{
            scale: dark ? 0.86 : 1,
            rotate: dark ? -35 : 0,
          }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className={`flex items-center justify-center transition-colors duration-200 ${
            dark ? 'text-[#647087] group-hover:text-[#96a3ba]' : 'text-[#d97706]'
          }`}
        >
          <Sun className="h-3.5 w-3.5" />
        </motion.span>
      </span>
      <span className="relative z-10 ml-auto grid w-[26px] place-items-center">
        <motion.span
          initial={false}
          animate={{
            scale: dark ? 1 : 0.86,
            rotate: dark ? 0 : 35,
          }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className={`flex items-center justify-center transition-colors duration-200 ${
            dark ? 'text-[#14f195]' : 'text-[#8e95a3] group-hover:text-[#525a66]'
          }`}
        >
          <Moon className="h-3.5 w-3.5" />
        </motion.span>
      </span>
    </button>
  )
}

function AppShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const reduced = useReducedMotion()
  const { portfolio, allPools, arenas } = useMarket()
  const [walletOpen, setWalletOpen] = useState(false)
  const [tourActive, setTourActive] = useState(false)
  const [terminalDark, setTerminalDark] = useState<boolean>(() => readTerminalDark())
  const walletBtnRef = useRef<HTMLButtonElement>(null)
  const tourTriggeredRef = useRef(false)

  const toggleTerminalDark = () => {
    const next = !terminalDark
    writeTerminalDark(next)

    const root = document.documentElement
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> }
    }

    root.classList.add('theme-switching')

    if (reduced || !doc.startViewTransition) {
      flushSync(() => {
        setTerminalDark(next)
      })
      requestAnimationFrame(() => root.classList.remove('theme-switching'))
      return
    }

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        setTerminalDark(next)
      })
    })

    transition.finished.finally(() => {
      root.classList.remove('theme-switching')
    })
  }

  const maybeStartTour = () => {
    if (tourTriggeredRef.current || hasCompletedPipTour()) return
    tourTriggeredRef.current = true
    window.setTimeout(() => {
      if (!hasCompletedPipTour()) setTourActive(true)
    }, 320)
  }

  const startGuidedTour = () => {
    setWalletOpen(false)
    navigate('/arenas?arena=longtail')
    window.setTimeout(() => setTourActive(true), 160)
  }

  const currentPage = pageFromPath(location.pathname)
  const routeKey = currentPage

  const prevPageRef = useRef<Page>(currentPage)
  const directionRef = useRef<number>(1)
  if (prevPageRef.current !== currentPage) {
    directionRef.current = PAGE_ORDER[currentPage] >= PAGE_ORDER[prevPageRef.current] ? 1 : -1
    prevPageRef.current = currentPage
  }
  const dir = directionRef.current

  const handleNavigate = (page: Page) => {
    navigate(PAGE_ROUTES[page])
    if (page === 'arenas') maybeStartTour()
  }

  const handleTrade = (poolOrSymbol: string) => {
    navigate(`/terminal/${encodeURIComponent(poolOrSymbol)}`)
  }

  const isTerminal = currentPage === 'terminal'
  const darkTerminalActive = isTerminal && terminalDark
  const balanceText = (portfolio?.balanceSol ?? 100).toFixed(2)

  // Keep root html/body, color-scheme, and Safari theme-color matched to dark terminal
  useLayoutEffect(() => {
    const topColor = darkTerminalActive ? '#0c0e13' : '#ffffff'
    const bodyBg = darkTerminalActive ? '#07080c' : '#ffffff'
    document.documentElement.classList.toggle('boot-dark', darkTerminalActive)
    document.documentElement.style.backgroundColor = topColor
    document.documentElement.style.colorScheme = darkTerminalActive ? 'dark' : 'light'
    document.body.style.backgroundColor = bodyBg

    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'theme-color'
      document.head.appendChild(meta)
    }
    meta.content = topColor

    return () => {
      document.documentElement.classList.remove('boot-dark')
      document.documentElement.style.backgroundColor = ''
      document.documentElement.style.colorScheme = ''
      document.body.style.backgroundColor = ''
      if (meta) meta.content = '#ffffff'
    }
  }, [darkTerminalActive])

  // Prefetch the terminal chunk in the background so navigating to /terminal is instant
  useEffect(() => {
    if (isTerminal) return
    const timer = window.setTimeout(() => {
      void loadTerminal()
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [isTerminal])

  return (
    <div
      className={`min-h-full transition-colors duration-200 ${
        darkTerminalActive ? 'bg-[#07080c] text-[#f2f4f8]' : 'bg-paper text-ink'
      }`}
    >
      <ScrollToTop />

      <TopNav
        current={currentPage}
        onNavigate={handleNavigate}
        onStartTour={startGuidedTour}
        dark={darkTerminalActive}
        wide={isTerminal}
        right={
          isTerminal ? (
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={startGuidedTour}
                title="Replay guided walkthrough"
                aria-label="Replay guided walkthrough"
                className={`hidden h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors md:inline-flex ${
                  darkTerminalActive
                    ? 'border-rule bg-panel text-dim hover:border-paper/35 hover:text-paper'
                    : 'border-line bg-wash/70 text-mute hover:border-ink hover:bg-paper hover:text-ink'
                }`}
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Tour</span>
              </button>

              <div className="hidden md:block">
                <TerminalThemeSwitch
                  dark={darkTerminalActive}
                  reduced={Boolean(reduced)}
                  onToggle={toggleTerminalDark}
                />
              </div>

              <button
                ref={walletBtnRef}
                data-tour="terminal-wallet"
                onClick={() => setWalletOpen((v) => !v)}
                aria-label="Toggle paper wallet"
                aria-expanded={walletOpen}
                className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 whitespace-nowrap transition-all duration-150 active:scale-[0.97] ${
                  darkTerminalActive
                    ? walletOpen
                      ? 'border-paper/45 bg-panel text-paper shadow-[0_6px_18px_-8px_rgba(0,0,0,0.65)]'
                      : 'border-rule bg-panel text-paper hover:border-paper/35'
                    : walletOpen
                      ? 'border-ink bg-paper shadow-[0_6px_18px_-8px_rgba(0,0,0,0.2)]'
                      : 'border-line bg-wash/70 hover:border-ink hover:bg-paper'
                }`}
              >
                <Wallet className={`h-3.5 w-3.5 shrink-0 ${darkTerminalActive ? 'text-paper' : 'text-ink'}`} />
                <span className="font-mono text-[11px] font-medium whitespace-nowrap tabular">{balanceText} SOL</span>
                <span className="rounded-full bg-signal px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#0a0a0a]">
                  PAPER
                </span>
              </button>
            </div>
          ) : undefined
        }
        mobileFooter={
          isTerminal ? (
            <div className="flex items-center justify-between gap-3 px-2 py-1">
              <div>
                <div className={`text-xs font-semibold ${darkTerminalActive ? 'text-paper' : 'text-ink'}`}>
                  Terminal Theme
                </div>
                <div className={`text-[11px] ${darkTerminalActive ? 'text-dim' : 'text-mute'}`}>
                  {terminalDark ? 'Dark mode' : 'Light mode'}
                </div>
              </div>
              <TerminalThemeSwitch
                dark={darkTerminalActive}
                reduced={Boolean(reduced)}
                onToggle={toggleTerminalDark}
              />
            </div>
          ) : undefined
        }
      />

      <WalletDrawer
        open={walletOpen}
        dark={darkTerminalActive}
        anchorRef={walletBtnRef}
        onClose={() => setWalletOpen(false)}
        onSelectSymbol={handleTrade}
      />

      <PipWalkthrough
        active={tourActive}
        dark={darkTerminalActive}
        onFinish={() => setTourActive(false)}
        onNavigateArenas={(arena) => navigate(arena ? `/arenas?arena=${arena}` : '/arenas')}
        onNavigateTerminal={(poolAddr) =>
          navigate(poolAddr ? `/terminal/${encodeURIComponent(poolAddr)}` : '/terminal')
        }
        fallbackPoolAddress={arenas?.longtail?.[0]?.poolAddress ?? allPools[0]?.poolAddress}
      />

      <div className="overflow-x-clip">
        <ErrorBoundary dark={darkTerminalActive} resetKey={location.pathname}>
          <Suspense fallback={<RouteFallback dark={darkTerminalActive} />}>
            <motion.div
              key={routeKey}
              initial={reduced ? false : { opacity: 0, x: dir * 32 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              <Routes location={location}>
                <Route
                  path="/"
                  element={
                    <Landing
                      onNavigate={handleNavigate}
                      onEnter={(arena) => {
                        navigate(arena ? `/arenas?arena=${arena}` : '/arenas')
                        maybeStartTour()
                      }}
                      onOpenTerminal={(poolAddr) => navigate(poolAddr ? `/terminal/${encodeURIComponent(poolAddr)}` : '/terminal')}
                    />
                  }
                />
                <Route
                  path="/arenas"
                  element={<ArenasRoute onNavigate={handleNavigate} onTrade={handleTrade} />}
                />
                <Route
                  path="/terminal"
                  element={<TerminalRoute onNavigate={handleNavigate} walkthroughActive={tourActive} dark={terminalDark} />}
                />
                <Route
                  path="/terminal/:symbol"
                  element={<TerminalRoute onNavigate={handleNavigate} walkthroughActive={tourActive} dark={terminalDark} />}
                />
                <Route
                  path="/agents"
                  element={<Agents onNavigate={handleNavigate} onChallenge={handleTrade} />}
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </motion.div>
          </Suspense>
        </ErrorBoundary>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <MarketProvider>
      <AppShell />
    </MarketProvider>
  )
}
