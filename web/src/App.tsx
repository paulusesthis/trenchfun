import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { Award, ChevronDown, Image as ImageIcon, KeyRound, LogOut, Moon, Sun, Wallet } from 'lucide-react'
import { Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import AuthPage from './auth/AuthPage'
import Landing from './landing'
import { AvatarPickerModal } from './shared/components/AvatarPickerModal'
import { LogoutConfirmModal } from './shared/components/LogoutConfirmModal'
import { RecoveryCodeModal } from './shared/components/RecoveryCodeModal'
import { TopNav, type Page } from './shared/components/TopNav'
import { WalletDrawer } from './shared/components/WalletDrawer'
import { ErrorBoundary } from './shared/components/ErrorBoundary'
import { AuthProvider, useAuth } from './shared/context/AuthContext'
import { MarketProvider, useMarket } from './shared/context/MarketContext'
import { TraderAvatar } from './shared/data/avatars'

const CHUNK_RELOAD_KEY = 'trenchfun:chunk_reload_v1'

function lazyWithRetry<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
) {
  return lazy(() =>
    loader()
      .then((mod) => {
        try {
          window.sessionStorage.removeItem(CHUNK_RELOAD_KEY)
        } catch {}
        return mod
      })
      .catch((err) => {
        try {
          if (!window.sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
            window.sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
            window.location.reload()
          }
        } catch {}
        throw err
      }),
  )
}

const loadArenas = () => import('./arenas')
const loadTerminal = () => import('./terminal')
const loadAgents = () => import('./agents')
const loadLeaderboard = () => import('./leaderboard')
const loadLevels = () => import('./levels')

const Arenas = lazyWithRetry(loadArenas)
const Terminal = lazyWithRetry(loadTerminal)
const Agents = lazyWithRetry(loadAgents)
const Leaderboard = lazyWithRetry(loadLeaderboard)
const Levels = lazyWithRetry(loadLevels)

function RouteFallback({ dark = false }: { dark?: boolean }) {
  return (
    <div
      className={`flex min-h-[calc(100dvh-64px)] items-center justify-center px-5 ${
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
  leaderboard: '/leaderboard',
  levels: '/levels',
  login: '/login',
  signup: '/signup',
}

const PAGE_ORDER: Record<Page, number> = {
  landing: 0,
  arenas: 1,
  terminal: 2,
  agents: 3,
  leaderboard: 4,
  levels: 5,
  login: 6,
  signup: 7,
}

function pageFromPath(pathname: string): Page {
  if (pathname.startsWith('/arenas')) return 'arenas'
  if (pathname.startsWith('/terminal')) return 'terminal'
  if (pathname.startsWith('/agents')) return 'agents'
  if (pathname.startsWith('/leaderboard')) return 'leaderboard'
  if (pathname.startsWith('/levels')) return 'levels'
  if (pathname.startsWith('/login')) return 'login'
  if (pathname.startsWith('/signup')) return 'signup'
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

const TERMINAL_DARK_KEY = 'trenchfun:terminal_dark_v3'

function readTerminalDark(): boolean {
  try {
    return window.localStorage.getItem(TERMINAL_DARK_KEY) === '1'
  } catch {
    return false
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
  dark,
}: {
  onNavigate: (page: Page) => void
  dark: boolean
}) {
  const navigate = useNavigate()
  const { symbol } = useParams<{ symbol?: string }>()
  const activeQuery = symbol ? decodeURIComponent(symbol) : undefined

  return (
    <Terminal
      key={activeQuery ?? 'default'}
      poolQuery={activeQuery}
      dark={dark}
      onNavigate={onNavigate}
      onSelectPool={(next) => navigate(`/terminal/${encodeURIComponent(next)}`)}
    />
  )
}

function DarkModeSwitch({
  dark,
  reduced,
  onToggle,
  showLabel = true,
}: {
  dark: boolean
  reduced: boolean
  onToggle: () => void
  showLabel?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      onClick={onToggle}
      aria-label={dark ? 'Disable dark mode' : 'Enable dark mode'}
      className="group inline-flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-md px-1 select-none"
    >
      <span
        aria-hidden="true"
        className={`relative flex h-[20px] w-[34px] shrink-0 items-center rounded-[7px] p-[2px] transition-colors duration-200 ${
          dark
            ? 'bg-white group-hover:bg-white/90'
            : 'bg-[#d4d7dd] group-hover:bg-[#c2c7d0]'
        }`}
      >
        <motion.span
          initial={false}
          animate={{ x: dark ? 14 : 0 }}
          transition={
            reduced
              ? { duration: 0.1 }
              : { type: 'spring', stiffness: 520, damping: 34, mass: 0.7 }
          }
          className={`block h-[16px] w-[16px] rounded-[5px] transition-colors duration-200 ${
            dark
              ? 'bg-[#0a0c10]'
              : 'bg-white shadow-[0_1px_2px_rgba(0,0,0,0.16)]'
          }`}
        />
      </span>
      {showLabel && (
        <span
          className={`text-[12.5px] leading-none font-medium whitespace-nowrap transition-colors duration-150 ${
            dark
              ? 'text-paper/85 group-hover:text-paper'
              : 'text-ink/80 group-hover:text-ink'
          }`}
        >
          Dark mode
        </span>
      )}
    </button>
  )
}

function AccountMenuButton({
  username,
  avatarId,
  level,
  claimableSol = 0,
  dark,
  showDarkModeToggle = false,
  reduced = false,
  onToggleDarkMode,
  onOpenLevels,
  onEditAvatar,
  onOpenRecovery,
  onLogout,
}: {
  username: string
  avatarId: string
  level?: number
  claimableSol?: number
  dark: boolean
  showDarkModeToggle?: boolean
  reduced?: boolean
  onToggleDarkMode?: () => void
  onOpenLevels: () => void
  onEditAvatar: () => void
  onOpenRecovery: () => void
  onLogout: () => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Account menu for ${username}`}
        className={`inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border pr-2.5 pl-1.5 text-[12.5px] font-medium transition-colors duration-150 ${
          dark
            ? open
              ? 'border-white/25 bg-white/[0.08] text-paper'
              : 'border-white/[0.1] bg-transparent text-paper hover:border-white/[0.2] hover:bg-white/[0.04]'
            : open
              ? 'border-ink/35 bg-black/[0.03] text-ink'
              : 'border-black/[0.09] bg-transparent text-ink hover:border-black/[0.22] hover:bg-black/[0.02]'
        }`}
      >
        <TraderAvatar
          avatarId={avatarId}
          className={`h-[22px] w-[22px] rounded-[6px] ring-1 ring-inset ${
            dark ? 'ring-white/15' : 'ring-black/10'
          }`}
        />
        <span className="max-w-[96px] truncate">{username}</span>
      </button>

      {open && (
        <div
          className={`absolute right-0 z-50 mt-1.5 w-56 overflow-hidden rounded-xl border p-1.5 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.28)] ${
            dark
              ? 'border-white/[0.1] bg-[#12161f] text-paper'
              : 'border-black/[0.08] bg-white text-ink'
          }`}
        >
          <div className={`flex items-center gap-2.5 border-b px-2 py-2 ${dark ? 'border-white/[0.08]' : 'border-black/[0.06]'}`}>
            <TraderAvatar
              avatarId={avatarId}
              className="h-8 w-8 rounded-lg ring-1 ring-inset ring-black/10"
            />
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-semibold">@{username}</div>
              <div className={`text-[11px] ${dark ? 'text-dim' : 'text-mute'}`}>Paper trading account</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onOpenLevels()
            }}
            className={`mt-1 flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-medium transition-colors ${
              dark
                ? 'text-dim hover:bg-white/[0.06] hover:text-paper'
                : 'text-mute hover:bg-black/[0.04] hover:text-ink'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Award className="h-3.5 w-3.5" />
              <span>Levels</span>
            </span>
            {claimableSol > 0 ? (
              <span className="rounded bg-signal/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-up">
                +{claimableSol} SOL
              </span>
            ) : (
              <span className="font-mono text-[10.5px] opacity-70">Lv {level ?? 1}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onEditAvatar()
            }}
            className={`mt-0.5 flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-medium transition-colors ${
              dark
                ? 'text-dim hover:bg-white/[0.06] hover:text-paper'
                : 'text-mute hover:bg-black/[0.04] hover:text-ink'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Change avatar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onOpenRecovery()
            }}
            className={`mt-0.5 flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-medium transition-colors ${
              dark
                ? 'text-dim hover:bg-white/[0.06] hover:text-paper'
                : 'text-mute hover:bg-black/[0.04] hover:text-ink'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Recovery code</span>
          </button>

          {showDarkModeToggle && onToggleDarkMode && (
            <div
              className={`mt-0.5 flex items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-[12.5px] font-medium ${
                dark ? 'text-dim' : 'text-mute'
              }`}
            >
              <span>Dark mode</span>
              <DarkModeSwitch
                dark={dark}
                reduced={reduced}
                onToggle={onToggleDarkMode}
                showLabel={false}
              />
            </div>
          )}

          <div className={`my-1 border-t ${dark ? 'border-white/[0.08]' : 'border-black/[0.06]'}`} />

          <button
            type="button"
            onClick={() => {
              setOpen(false)
              onLogout()
            }}
            className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-medium transition-colors ${
              dark
                ? 'text-dim hover:bg-white/[0.06] hover:text-paper'
                : 'text-mute hover:bg-black/[0.04] hover:text-ink'
            }`}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Log out</span>
          </button>
        </div>
      )}
    </div>
  )
}

function AppShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const reduced = useReducedMotion()
  const { user, initializing, updateAvatar, regenerateRecoveryCode, logout } = useAuth()
  const { portfolio } = useMarket()
  const [walletOpen, setWalletOpen] = useState(false)
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false)
  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false)
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [terminalDark, setTerminalDark] = useState<boolean>(() => readTerminalDark())
  const walletBtnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setWalletOpen(false)
  }, [location.pathname])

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

  const currentPage = pageFromPath(location.pathname)
  const routeKey = currentPage === 'login' || currentPage === 'signup' ? 'auth' : currentPage

  const prevPageRef = useRef<Page>(currentPage)
  const directionRef = useRef<number>(1)
  if (prevPageRef.current !== currentPage) {
    directionRef.current = PAGE_ORDER[currentPage] >= PAGE_ORDER[prevPageRef.current] ? 1 : -1
    prevPageRef.current = currentPage
  }
  const dir = directionRef.current

  const handleNavigate = (page: Page) => {
    navigate(PAGE_ROUTES[page])
  }

  const handleTrade = (poolOrSymbol: string) => {
    navigate(`/terminal/${encodeURIComponent(poolOrSymbol)}`)
  }

  const isTerminal = currentPage === 'terminal'
  const isAuthPage = currentPage === 'login' || currentPage === 'signup'
  const isAppPage =
    currentPage === 'arenas' ||
    currentPage === 'terminal' ||
    currentPage === 'agents' ||
    currentPage === 'leaderboard' ||
    currentPage === 'levels'
  const darkTerminalActive = isTerminal && terminalDark
  const balanceText = portfolio ? portfolio.totalEquitySol.toFixed(2) : null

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

      {!isAuthPage && (
        <TopNav
          current={currentPage}
          onNavigate={handleNavigate}
          dark={darkTerminalActive}
          wide={isTerminal}
          right={
            isAppPage ? (
            <div className="flex shrink-0 items-center gap-2">
              <button
                ref={walletBtnRef}
                onClick={() => setWalletOpen((v) => !v)}
                aria-label="Toggle paper wallet"
                aria-expanded={walletOpen}
                className={`group flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-2.5 whitespace-nowrap transition-colors duration-150 ${
                  darkTerminalActive
                    ? walletOpen
                      ? 'border-white/25 bg-white/[0.08] text-paper'
                      : 'border-white/[0.1] bg-transparent text-paper hover:border-white/[0.2] hover:bg-white/[0.04]'
                    : walletOpen
                      ? 'border-ink/35 bg-black/[0.03] text-ink'
                      : 'border-black/[0.09] bg-transparent text-ink hover:border-black/[0.22] hover:bg-black/[0.02]'
                }`}
              >
                <Wallet className={`h-3.5 w-3.5 shrink-0 ${darkTerminalActive ? 'text-dim' : 'text-mute'}`} />
                <span className="font-mono text-[12px] font-medium tracking-[-0.01em] whitespace-nowrap tabular">
                  {balanceText !== null ? (
                    <>
                      {balanceText}{' '}
                      <span className={darkTerminalActive ? 'text-dim' : 'text-mute'}>SOL</span>
                    </>
                  ) : (
                    <span
                      aria-label="Loading balance"
                      className={`inline-block h-3 w-12 animate-pulse rounded align-middle ${
                        darkTerminalActive ? 'bg-white/15' : 'bg-black/10'
                      }`}
                    />
                  )}
                </span>
                <span
                  className={`hidden rounded px-1.5 py-0.5 font-mono text-[9.5px] font-medium tracking-wider uppercase sm:inline ${
                    darkTerminalActive
                      ? 'bg-white/[0.07] text-dim'
                      : 'bg-black/[0.05] text-mute'
                  }`}
                >
                  Paper
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                    darkTerminalActive ? 'text-dim group-hover:text-paper' : 'text-mute group-hover:text-ink'
                  } ${walletOpen ? 'rotate-180' : ''}`}
                />
              </button>

              <div className="hidden md:flex md:items-center md:gap-2">
                {user ? (
                  <AccountMenuButton
                    username={user.username}
                    avatarId={user.avatar}
                    level={portfolio?.level?.currentLevel}
                    claimableSol={portfolio?.level?.claimableSol}
                    dark={darkTerminalActive}
                    showDarkModeToggle={isTerminal}
                    reduced={Boolean(reduced)}
                    onToggleDarkMode={toggleTerminalDark}
                    onOpenLevels={() => handleNavigate('levels')}
                    onEditAvatar={() => setAvatarPickerOpen(true)}
                    onOpenRecovery={() => setRecoveryModalOpen(true)}
                    onLogout={() => setLogoutConfirmOpen(true)}
                  />
                ) : (
                  <>
                    {isTerminal && (
                      <button
                        type="button"
                        onClick={toggleTerminalDark}
                        aria-label={darkTerminalActive ? 'Switch terminal to light mode' : 'Switch terminal to dark mode'}
                        title={darkTerminalActive ? 'Light mode' : 'Dark mode'}
                        className={`grid h-8 w-8 cursor-pointer place-items-center rounded-lg border transition-colors duration-150 ${
                          darkTerminalActive
                            ? 'border-white/[0.1] text-dim hover:border-white/[0.2] hover:bg-white/[0.05] hover:text-paper'
                            : 'border-black/[0.09] text-mute hover:border-black/[0.22] hover:bg-black/[0.03] hover:text-ink'
                        }`}
                      >
                        {darkTerminalActive ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate('/login', { state: { from: location.pathname } })}
                      className={`inline-flex h-8 cursor-pointer items-center rounded-lg px-2.5 text-[12.5px] font-medium whitespace-nowrap transition-colors duration-150 ${
                        darkTerminalActive
                          ? 'text-dim hover:bg-white/[0.05] hover:text-paper'
                          : 'text-mute hover:bg-black/[0.04] hover:text-ink'
                      }`}
                    >
                      Log in
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              {user ? (
                <AccountMenuButton
                  username={user.username}
                  avatarId={user.avatar}
                  level={portfolio?.level?.currentLevel}
                  claimableSol={portfolio?.level?.claimableSol}
                  dark={false}
                  onOpenLevels={() => handleNavigate('levels')}
                  onEditAvatar={() => setAvatarPickerOpen(true)}
                  onOpenRecovery={() => setRecoveryModalOpen(true)}
                  onLogout={() => setLogoutConfirmOpen(true)}
                />
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="inline-flex h-7 cursor-pointer items-center rounded-[7px] px-2 text-[12px] font-medium whitespace-nowrap text-mute transition-colors duration-150 hover:bg-black/[0.04] hover:text-ink sm:h-8 sm:rounded-lg sm:px-3 sm:text-[13px]"
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/signup')}
                    className="inline-flex h-7 cursor-pointer items-center rounded-[7px] bg-ink px-2.5 text-[12px] font-medium whitespace-nowrap text-paper transition-opacity duration-150 hover:opacity-90 sm:h-8 sm:rounded-lg sm:px-3.5 sm:text-[13px]"
                  >
                    Sign up
                  </button>
                </>
              )}
            </div>
          )
        }
        mobileFooter={(closeMenu) => (
          <div className="space-y-2.5">
            {isTerminal && (
              <div className="flex items-center justify-between gap-3 px-2 py-1">
                <div className={`text-xs font-medium ${darkTerminalActive ? 'text-paper' : 'text-ink'}`}>
                  Dark mode
                </div>
                <DarkModeSwitch
                  dark={darkTerminalActive}
                  reduced={Boolean(reduced)}
                  onToggle={toggleTerminalDark}
                  showLabel={false}
                />
              </div>
            )}
            {user ? (
              <div className="flex items-center justify-between gap-2 px-2 py-1">
                <button
                  type="button"
                  onClick={() => {
                    closeMenu()
                    setAvatarPickerOpen(true)
                  }}
                  className="flex min-w-0 cursor-pointer items-center gap-2.5 text-left"
                >
                  <TraderAvatar
                    avatarId={user.avatar}
                    className="h-8 w-8 rounded-lg ring-1 ring-inset ring-black/10"
                  />
                  <div className="min-w-0">
                    <div className={`truncate text-xs font-semibold ${darkTerminalActive ? 'text-paper' : 'text-ink'}`}>
                      @{user.username}
                    </div>
                    <div className={`text-[11px] ${darkTerminalActive ? 'text-dim' : 'text-mute'}`}>
                      Tap to change avatar
                    </div>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      handleNavigate('levels')
                    }}
                    aria-label="Trader levels"
                    title="Trader levels"
                    className={`grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg border transition-colors ${
                      (portfolio?.level?.claimableSol ?? 0) > 0
                        ? 'border-signal/50 bg-signal/15 text-up'
                        : darkTerminalActive
                          ? 'border-white/[0.1] text-dim hover:text-paper'
                          : 'border-black/[0.1] text-mute hover:text-ink'
                    }`}
                  >
                    <Award className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setRecoveryModalOpen(true)
                    }}
                    aria-label="Recovery code"
                    title="Recovery code"
                    className={`grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg border transition-colors ${
                      darkTerminalActive
                        ? 'border-white/[0.1] text-dim hover:text-paper'
                        : 'border-black/[0.1] text-mute hover:text-ink'
                    }`}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu()
                      setLogoutConfirmOpen(true)
                    }}
                    className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                      darkTerminalActive
                        ? 'border-white/[0.1] text-dim hover:text-paper'
                        : 'border-black/[0.1] text-mute hover:text-ink'
                    }`}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Log out
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 px-1 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    closeMenu()
                    handleNavigate('login')
                  }}
                  className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border text-xs font-medium transition-colors ${
                    darkTerminalActive
                      ? 'border-white/[0.12] text-paper hover:bg-white/[0.05]'
                      : 'border-black/[0.1] text-ink hover:bg-black/[0.03]'
                  }`}
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeMenu()
                    handleNavigate('signup')
                  }}
                  className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-xl text-xs font-semibold transition-opacity hover:opacity-90 ${
                    darkTerminalActive ? 'bg-paper text-void' : 'bg-ink text-paper'
                  }`}
                >
                  Sign up
                </button>
              </div>
            )}
          </div>
        )}
        />
      )}

      <WalletDrawer
        open={walletOpen}
        dark={darkTerminalActive}
        anchorRef={walletBtnRef}
        onClose={() => setWalletOpen(false)}
        onTrade={() => {
          if (isTerminal) {
            window.dispatchEvent(new CustomEvent('trenchfun:open-trade'))
          } else {
            handleNavigate('terminal')
          }
        }}
        onSelectSymbol={handleTrade}
        onOpenLevels={() => handleNavigate('levels')}
      />

      {user && (
        <>
          <AvatarPickerModal
            open={avatarPickerOpen}
            username={user.username}
            currentAvatar={user.avatar}
            dark={darkTerminalActive}
            onSave={async (nextAvatar) => {
              await updateAvatar(nextAvatar)
            }}
            onClose={() => setAvatarPickerOpen(false)}
          />
          <RecoveryCodeModal
            open={recoveryModalOpen}
            username={user.username}
            dark={darkTerminalActive}
            onRegenerate={regenerateRecoveryCode}
            onClose={() => setRecoveryModalOpen(false)}
          />
          <LogoutConfirmModal
            open={logoutConfirmOpen}
            username={user.username}
            avatarId={user.avatar}
            dark={darkTerminalActive}
            onConfirm={() => {
              setLogoutConfirmOpen(false)
              logout()
            }}
            onClose={() => setLogoutConfirmOpen(false)}
          />
        </>
      )}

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
                      onEnter={(arena) => navigate(arena ? `/arenas?arena=${arena}` : '/arenas')}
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
                  element={<TerminalRoute onNavigate={handleNavigate} dark={terminalDark} />}
                />
                <Route
                  path="/terminal/:symbol"
                  element={<TerminalRoute onNavigate={handleNavigate} dark={terminalDark} />}
                />
                <Route
                  path="/agents"
                  element={<Agents onNavigate={handleNavigate} onChallenge={handleTrade} />}
                />
                <Route path="/leaderboard" element={<Leaderboard />} />
                <Route
                  path="/levels"
                  element={
                    user ? (
                      <Levels onNavigate={handleNavigate} />
                    ) : initializing ? (
                      <RouteFallback dark={false} />
                    ) : (
                      <Navigate to="/login" state={{ from: '/levels' }} replace />
                    )
                  }
                />
                <Route path="/login" element={<AuthPage key="auth-page" mode="login" />} />
                <Route path="/signup" element={<AuthPage key="auth-page" mode="signup" />} />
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
    <AuthProvider>
      <MarketProvider>
        <AppShell />
      </MarketProvider>
    </AuthProvider>
  )
}
