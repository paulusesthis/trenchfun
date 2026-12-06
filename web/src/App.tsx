import React, { Suspense, lazy, useLayoutEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Wallet } from 'lucide-react'
import { Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import Landing from './landing'
import { TopNav, type Page } from './shared/components/TopNav'
import { WalletDrawer } from './shared/components/WalletDrawer'
import { PipWalkthrough, hasCompletedPipTour } from './shared/components/PipWalkthrough'
import { ErrorBoundary } from './shared/components/ErrorBoundary'
import { MarketProvider, useMarket } from './shared/context/MarketContext'

const Arenas = lazy(() => import('./arenas'))
const Terminal = lazy(() => import('./terminal'))
const Agents = lazy(() => import('./agents'))

function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-paper px-5">
      <div className="inline-flex items-center gap-2.5 rounded-full border border-line bg-paper px-4 py-2 font-mono text-xs text-mute shadow-xs">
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

function TerminalRoute({
  onNavigate,
  walkthroughActive,
}: {
  onNavigate: (page: Page) => void
  walkthroughActive: boolean
}) {
  const navigate = useNavigate()
  const { symbol } = useParams<{ symbol?: string }>()
  const activeQuery = symbol ? decodeURIComponent(symbol) : undefined

  return (
    <Terminal
      key={activeQuery ?? 'default'}
      poolQuery={activeQuery}
      walkthroughActive={walkthroughActive}
      onNavigate={onNavigate}
      onSelectPool={(next) => navigate(`/terminal/${encodeURIComponent(next)}`)}
    />
  )
}

function AppShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const reduced = useReducedMotion()
  const { portfolio, allPools, arenas } = useMarket()
  const [walletOpen, setWalletOpen] = useState(false)
  const [tourActive, setTourActive] = useState(false)
  const walletBtnRef = useRef<HTMLButtonElement>(null)
  const tourTriggeredRef = useRef(false)

  const maybeStartTour = () => {
    if (tourTriggeredRef.current || hasCompletedPipTour()) return
    tourTriggeredRef.current = true
    window.setTimeout(() => {
      if (!hasCompletedPipTour()) setTourActive(true)
    }, 320)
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
  const balanceText = (portfolio?.balanceSol ?? 100).toFixed(2)

  return (
    <div className="min-h-full bg-paper text-ink">
      <ScrollToTop />

      <TopNav
        current={currentPage}
        onNavigate={handleNavigate}
        wide={isTerminal}
        right={
          isTerminal ? (
            <button
              ref={walletBtnRef}
              data-tour="terminal-wallet"
              onClick={() => setWalletOpen((v) => !v)}
              aria-label="Toggle paper wallet"
              aria-expanded={walletOpen}
              className={`flex items-center gap-2 rounded-full border px-3 py-1.5 transition-all duration-150 active:scale-[0.97] ${
                walletOpen
                  ? 'border-ink bg-paper shadow-[0_6px_18px_-8px_rgba(0,0,0,0.2)]'
                  : 'border-line bg-wash/70 hover:border-ink hover:bg-paper'
              }`}
            >
              <Wallet className="h-3.5 w-3.5 text-ink" />
              <span className="font-mono text-[11px] font-medium tabular">{balanceText} SOL</span>
              <span className="rounded-full bg-signal px-1.5 py-0.5 font-mono text-[9px] font-semibold text-ink">
                PAPER
              </span>
            </button>
          ) : undefined
        }
      />

      <WalletDrawer
        open={walletOpen}
        anchorRef={walletBtnRef}
        onClose={() => setWalletOpen(false)}
        onSelectSymbol={handleTrade}
      />

      <PipWalkthrough
        active={tourActive}
        onFinish={() => setTourActive(false)}
        onNavigateArenas={(arena) => navigate(arena ? `/arenas?arena=${arena}` : '/arenas')}
        onNavigateTerminal={(poolAddr) =>
          navigate(poolAddr ? `/terminal/${encodeURIComponent(poolAddr)}` : '/terminal')
        }
        fallbackPoolAddress={arenas?.longtail?.[0]?.poolAddress ?? allPools[0]?.poolAddress}
      />

      <div className="overflow-x-clip">
        <ErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<RouteFallback />}>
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
                  element={<TerminalRoute onNavigate={handleNavigate} walkthroughActive={tourActive} />}
                />
                <Route
                  path="/terminal/:symbol"
                  element={<TerminalRoute onNavigate={handleNavigate} walkthroughActive={tourActive} />}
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
