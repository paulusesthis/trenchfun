import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Check, Eye, EyeOff, Loader2 } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { useAuth } from '../shared/context/AuthContext'
import { DEFAULT_AVATAR_ID, TRADER_AVATARS, TraderAvatar, getTraderAvatar } from '../shared/data/avatars'

const EASE = [0.22, 1, 0.36, 1] as const
const USERNAME_RE = /^[a-zA-Z0-9_-]{3,24}$/

/**
 * Self-running kinetic TrenchFun TF mark for the auth pages:
 * the 3 geometric parallelograms gently float, unlock/expand in harmonic precision,
 * flare the emerald F-bar, lock back together, and catch a diagonal specular sheen.
 */
function AnimatedTrenchMark({ reduced }: { reduced: boolean }) {
  return (
    <div className={reduced ? '' : 'tf-auth-float'}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="h-11 w-11 overflow-visible text-ink"
        aria-hidden="true"
      >
        <defs>
          <clipPath id="tf-auth-bars-clip">
            <path d="M3.2 4.5H21.4L19.8 8.3H2.2L3.2 4.5Z" />
            <path d="M9.2 7.9H13.2L10.4 19.5H6.4L9.2 7.9Z" />
          </clipPath>
          <linearGradient id="tf-auth-sheen" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.65" />
            <stop offset="58%" stopColor="#14f195" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Top crossbar */}
        <path
          d="M3.2 4.5H21.4L19.8 8.3H2.2L3.2 4.5Z"
          fill="currentColor"
          className={reduced ? '' : 'tf-auth-top'}
        />

        {/* Forward-leaning vertical stem */}
        <path
          d="M9.2 7.9H13.2L10.4 19.5H6.4L9.2 7.9Z"
          fill="currentColor"
          className={reduced ? '' : 'tf-auth-stem'}
        />

        {/* Diagonal glossy light sweep across the locked TF bars */}
        {!reduced && (
          <g clipPath="url(#tf-auth-bars-clip)">
            <g className="tf-auth-sheen">
              <polygon points="0,2 7,2 2,22 -5,22" fill="url(#tf-auth-sheen)" />
            </g>
          </g>
        )}

        {/* Emerald F-bar with synced kinetic push + glow flare */}
        <path
          d="M14.1 11.4H20.4L19.1 14.8H12.8L14.1 11.4Z"
          fill="#0ecb81"
          className={reduced ? '' : 'tf-auth-fbar'}
        />
      </svg>
    </div>
  )
}

const slideVariants = {
  enter: (dir: number) => ({
    x: dir * 28,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (dir: number) => ({
    x: dir * -28,
    opacity: 0,
  }),
}

export default function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { user, login, signup } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const reduced = useReducedMotion()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [avatar, setAvatar] = useState<string>(DEFAULT_AVATAR_ID)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const usernameRef = useRef<HTMLInputElement>(null)

  const isSignup = mode === 'signup'
  // Slide left when advancing login -> signup (+1), right when returning signup -> login (-1)
  const slideDir = isSignup ? 1 : -1
  const fromPath =
    (location.state as { from?: string } | null)?.from &&
    typeof (location.state as { from?: string }).from === 'string' &&
    !(location.state as { from?: string }).from!.startsWith('/login') &&
    !(location.state as { from?: string }).from!.startsWith('/signup')
      ? (location.state as { from?: string }).from!
      : '/terminal'

  useEffect(() => {
    if (user) {
      navigate(fromPath, { replace: true })
    }
  }, [user, fromPath, navigate])

  useEffect(() => {
    setError(null)
    setPassword('')
    usernameRef.current?.focus()
  }, [mode])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return

    const trimmed = username.trim()
    if (isSignup) {
      if (!USERNAME_RE.test(trimmed)) {
        setError('Username must be 3 to 24 characters (letters, numbers, underscores, or hyphens).')
        return
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.')
        return
      }
    } else {
      if (!trimmed || !password) {
        setError('Enter both your username and password.')
        return
      }
    }

    setError(null)
    setSubmitting(true)
    try {
      if (isSignup) {
        await signup(trimmed, password, avatar)
      } else {
        await login(trimmed, password)
      }
      navigate(fromPath, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-[calc(100dvh-64px)] items-center justify-center overflow-x-clip bg-paper px-5 py-12 text-ink">
      <div className="w-full max-w-[356px]">
        {/* Anchored kinetic TrenchFun mark */}
        <div className="flex justify-center">
          <Link
            to="/"
            aria-label="TrenchFun home"
            className="inline-flex items-center justify-center rounded-xl p-1 text-ink transition-transform duration-150 active:scale-95"
          >
            <AnimatedTrenchMark reduced={Boolean(reduced)} />
          </Link>
        </div>

        {/* Smooth horizontal slide transition between Login and Sign Up */}
        <AnimatePresence mode="wait" initial={false} custom={slideDir}>
          <motion.div
            key={mode}
            custom={slideDir}
            variants={reduced ? undefined : slideVariants}
            initial={reduced ? false : 'enter'}
            animate="center"
            exit={reduced ? undefined : 'exit'}
            transition={{ duration: 0.2, ease: EASE }}
          >
            {/* Heading & subtitle */}
            <div className="mt-5 text-center">
              <h1 className="text-[28px] leading-[1.12] font-bold tracking-[-0.03em] text-ink sm:text-[31px]">
                {isSignup ? (
                  <>
                    Get started with
                    <br />
                    TrenchFun
                  </>
                ) : (
                  <>
                    Log in to
                    <br />
                    TrenchFun
                  </>
                )}
              </h1>
              <p className="mx-auto mt-3 max-w-[300px] text-[13.5px] leading-[1.55] text-mute">
                {isSignup
                  ? 'Create your paper-trading account in seconds. Pick a username and password below.'
                  : 'Welcome back. Enter your username and password to continue trading.'}
              </p>
            </div>

            {/* Username + password form */}
            <form onSubmit={handleSubmit} className="mt-6 space-y-2.5" noValidate>
              {isSignup && (
                <div className="pb-1">
                  <div className="mb-2 flex items-center justify-between px-0.5 text-[12px]">
                    <span className="font-medium text-mute">Pick an avatar</span>
                    <span className="font-medium text-ink">{getTraderAvatar(avatar).label}</span>
                  </div>
                  <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-0.5 py-1">
                    {TRADER_AVATARS.map((av) => {
                      const active = av.id === avatar
                      return (
                        <button
                          key={av.id}
                          type="button"
                          onClick={() => setAvatar(av.id)}
                          aria-label={`Select ${av.label} avatar`}
                          aria-pressed={active}
                          title={av.label}
                          className={`relative shrink-0 cursor-pointer rounded-xl transition-transform duration-150 active:scale-95 ${
                            active
                              ? 'scale-[1.04] ring-2 ring-signal ring-offset-2 ring-offset-paper'
                              : 'opacity-75 hover:scale-[1.04] hover:opacity-100'
                          }`}
                        >
                          <TraderAvatar
                            avatarId={av.id}
                            className="h-10 w-10 rounded-xl ring-1 ring-inset ring-black/10"
                          />
                          {active && (
                            <span
                              aria-hidden="true"
                              className="absolute -right-0.5 -bottom-0.5 grid h-4 w-4 place-items-center rounded-full bg-signal text-[#0a0a0a] ring-2 ring-paper"
                            >
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="group relative">
                <label htmlFor="auth-username" className="sr-only">
                  Username
                </label>
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[14px] font-medium transition-colors duration-150 ${
                    username ? 'text-ink/70' : 'text-[#8b919c] group-focus-within:text-ink/70'
                  }`}
                >
                  @
                </span>
                <input
                  ref={usernameRef}
                  id="auth-username"
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value.replace(/^@+/, ''))
                    if (error) setError(null)
                  }}
                  placeholder={isSignup ? 'Choose a username' : 'Username'}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={24}
                  disabled={submitting}
                  className="h-11 w-full rounded-[11px] border border-transparent bg-[#f2f3f5] pr-3.5 pl-8 text-[14px] text-ink placeholder:text-[#8b919c] transition-colors duration-150 focus:border-black/20 focus:bg-white focus:outline-none disabled:opacity-60"
                />
              </div>

              <div className="relative">
                <label htmlFor="auth-password" className="sr-only">
                  Password
                </label>
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (error) setError(null)
                  }}
                  placeholder={isSignup ? 'Password (min. 6 characters)' : 'Password'}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  maxLength={128}
                  disabled={submitting}
                  className="h-11 w-full rounded-[11px] border border-transparent bg-[#f2f3f5] pr-10 pl-3.5 text-[14px] text-ink placeholder:text-[#8b919c] transition-colors duration-150 focus:border-black/20 focus:bg-white focus:outline-none disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                  className="absolute top-1/2 right-2.5 grid h-7 w-7 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-[#8b919c] transition-colors hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-[10px] border border-down/20 bg-down/[0.06] px-3 py-2 text-[12.5px] leading-snug font-medium text-down"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[11px] bg-signal px-4 text-[14px] font-semibold text-[#0a0a0a] transition-[filter,transform,opacity] duration-150 hover:brightness-95 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{isSignup ? 'Creating account...' : 'Logging in...'}</span>
                  </>
                ) : (
                  <>
                    <span>{isSignup ? 'Create account' : 'Log in'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            {/* Bottom switch */}
            <div className="mt-6 text-center text-[13px] text-mute">
              {isSignup ? (
                <>
                  Already have an account?{' '}
                  <Link
                    to="/login"
                    state={location.state}
                    className="font-medium text-ink underline decoration-black/25 underline-offset-4 transition-colors hover:decoration-ink"
                  >
                    Log in
                  </Link>
                </>
              ) : (
                <>
                  Don&apos;t have an account?{' '}
                  <Link
                    to="/signup"
                    state={location.state}
                    className="font-medium text-ink underline decoration-black/25 underline-offset-4 transition-colors hover:decoration-ink"
                  >
                    Create an account
                  </Link>
                </>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </main>
  )
}
