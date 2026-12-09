import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Check, Copy, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'

import { useAuth } from '../shared/context/AuthContext'
import { DEFAULT_AVATAR_ID, TRADER_AVATARS, TraderAvatar, getTraderAvatar } from '../shared/data/avatars'

const EASE = [0.22, 1, 0.36, 1] as const
const USERNAME_RE = /^[a-zA-Z0-9_-]{3,24}$/

type AuthStep = 'login' | 'signup' | 'forgot' | 'avatar' | 'recovery'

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

        <path
          d="M3.2 4.5H21.4L19.8 8.3H2.2L3.2 4.5Z"
          fill="currentColor"
          className={reduced ? '' : 'tf-auth-top'}
        />
        <path
          d="M9.2 7.9H13.2L10.4 19.5H6.4L9.2 7.9Z"
          fill="currentColor"
          className={reduced ? '' : 'tf-auth-stem'}
        />
        {!reduced && (
          <g clipPath="url(#tf-auth-bars-clip)">
            <g className="tf-auth-sheen">
              <polygon points="0,2 7,2 2,22 -5,22" fill="url(#tf-auth-sheen)" />
            </g>
          </g>
        )}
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
  const { user, login, signup, resetPassword, updateAvatar } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const reduced = useReducedMotion()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [recoveryInput, setRecoveryInput] = useState('')
  const [avatar, setAvatar] = useState<string>(DEFAULT_AVATAR_ID)
  const [pickingAvatar, setPickingAvatar] = useState(false)
  const [savingAvatar, setSavingAvatar] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [forgotMode, setForgotMode] = useState(false)
  const [issuedRecovery, setIssuedRecovery] = useState<{ code: string; reason: 'signup' | 'reset' } | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const usernameRef = useRef<HTMLInputElement>(null)
  const holdRedirectRef = useRef(false)

  const fromPath =
    (location.state as { from?: string } | null)?.from &&
    typeof (location.state as { from?: string }).from === 'string' &&
    !(location.state as { from?: string }).from!.startsWith('/login') &&
    !(location.state as { from?: string }).from!.startsWith('/signup')
      ? (location.state as { from?: string }).from!
      : '/terminal'

  useEffect(() => {
    if (user && !holdRedirectRef.current && !pickingAvatar && !issuedRecovery) {
      navigate(fromPath, { replace: true })
    }
  }, [user, pickingAvatar, issuedRecovery, fromPath, navigate])

  useEffect(() => {
    setError(null)
    setPassword('')
    setRecoveryInput('')
    setForgotMode(false)
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 768px) and (pointer: fine)').matches) {
      usernameRef.current?.focus()
    }
  }, [mode])

  const step: AuthStep = pickingAvatar
    ? 'avatar'
    : issuedRecovery
      ? 'recovery'
      : forgotMode
        ? 'forgot'
        : mode
  const isSignup = step === 'signup'
  const isForgot = step === 'forgot'
  const slideDir = step === 'login' ? -1 : 1

  const handleCopyCode = async () => {
    if (!issuedRecovery) return
    let copied = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(issuedRecovery.code)
        copied = true
      }
    } catch {
      copied = false
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea')
        ta.value = issuedRecovery.code
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        copied = document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        copied = false
      }
    }
    if (copied) {
      setCopiedCode(true)
      window.setTimeout(() => setCopiedCode(false), 1800)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return

    const trimmed = username.trim()
    if (isForgot) {
      if (!trimmed || recoveryInput.trim().length < 8) {
        setError('Enter your username and full recovery code.')
        return
      }
      if (password.length < 6) {
        setError('New password must be at least 6 characters.')
        return
      }
    } else if (isSignup) {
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
      if (isForgot) {
        holdRedirectRef.current = true
        const res = await resetPassword(trimmed, recoveryInput.trim(), password)
        if (res.recoveryCode) {
          setIssuedRecovery({ code: res.recoveryCode, reason: 'reset' })
          setCopiedCode(false)
        } else {
          holdRedirectRef.current = false
          navigate(fromPath, { replace: true })
        }
      } else if (isSignup) {
        holdRedirectRef.current = true
        const res = await signup(trimmed, password)
        setAvatar(res.user.avatar || DEFAULT_AVATAR_ID)
        if (res.recoveryCode) {
          setIssuedRecovery({ code: res.recoveryCode, reason: 'signup' })
          setCopiedCode(false)
        }
        setPickingAvatar(true)
      } else {
        await login(trimmed, password)
        navigate(fromPath, { replace: true })
      }
    } catch (err) {
      holdRedirectRef.current = false
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const finishAvatarStep = async (skip = false) => {
    if (savingAvatar) return
    setError(null)
    if (!skip && avatar !== (user?.avatar ?? DEFAULT_AVATAR_ID)) {
      setSavingAvatar(true)
      try {
        await updateAvatar(avatar)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save avatar. Please try again.')
        setSavingAvatar(false)
        return
      }
      setSavingAvatar(false)
    }
    setPickingAvatar(false)
    if (!issuedRecovery) {
      holdRedirectRef.current = false
      navigate(fromPath, { replace: true })
    }
  }

  if (user && !holdRedirectRef.current && !pickingAvatar && !issuedRecovery) {
    return <Navigate to={fromPath} replace />
  }

  const backTarget =
    (location.state as { from?: string } | null)?.from &&
    typeof (location.state as { from?: string }).from === 'string' &&
    !(location.state as { from?: string }).from!.startsWith('/login') &&
    !(location.state as { from?: string }).from!.startsWith('/signup')
      ? (location.state as { from?: string }).from!
      : '/'

  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-x-clip bg-paper px-5 py-14 text-ink">
      {step !== 'avatar' && step !== 'recovery' && (
        <Link
          to={backTarget}
          className="fixed top-[max(1.25rem,env(safe-area-inset-top))] left-5 z-20 inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-mute transition-colors duration-150 hover:bg-black/[0.04] hover:text-ink sm:top-7 sm:left-7"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back</span>
        </Link>
      )}

      <div className="w-full max-w-[356px]">
        {/* Anchored kinetic TrenchFun mark (non-navigating during onboarding so recovery code isn't lost) */}
        <div className="flex justify-center">
          {step === 'avatar' || step === 'recovery' ? (
            <div className="inline-flex items-center justify-center rounded-xl p-1 text-ink">
              <AnimatedTrenchMark reduced={Boolean(reduced)} />
            </div>
          ) : (
            <Link
              to="/"
              aria-label="TrenchFun home"
              className="inline-flex items-center justify-center rounded-xl p-1 text-ink transition-transform duration-150 active:scale-95"
            >
              <AnimatedTrenchMark reduced={Boolean(reduced)} />
            </Link>
          )}
        </div>

        {/* Smooth horizontal slide transition between Login, Sign Up, Forgot Password, and Recovery Code */}
        <AnimatePresence mode="wait" initial={false} custom={slideDir}>
          <motion.div
            key={step}
            custom={slideDir}
            variants={reduced ? undefined : slideVariants}
            initial={reduced ? false : 'enter'}
            animate="center"
            exit={reduced ? undefined : 'exit'}
            transition={{ duration: 0.2, ease: EASE }}
          >
            {step === 'avatar' ? (
              <div>
                <div className="mt-5 text-center">
                  <h1 className="text-[26px] leading-[1.14] font-bold tracking-[-0.03em] text-ink sm:text-[29px]">
                    Choose your pilot
                  </h1>
                  <p className="mx-auto mt-2.5 max-w-[300px] text-[13.5px] leading-[1.55] text-mute">
                    Pick an avatar for <span className="font-medium text-ink">@{user?.username ?? username.trim()}</span>. You can change it anytime.
                  </p>
                </div>

                <div className="mt-6 grid grid-cols-4 gap-2.5">
                  {TRADER_AVATARS.map((av) => {
                    const active = av.id === avatar
                    return (
                      <button
                        key={av.id}
                        type="button"
                        disabled={savingAvatar}
                        onClick={() => setAvatar(av.id)}
                        aria-label={`Select ${av.label} avatar`}
                        aria-pressed={active}
                        className={`group flex cursor-pointer flex-col items-center rounded-2xl border p-2 transition-all duration-150 disabled:opacity-60 ${
                          active
                            ? 'border-signal bg-signal/[0.09]'
                            : 'border-black/[0.07] bg-[#f7f8fa] hover:border-black/[0.2] hover:bg-white'
                        }`}
                      >
                        <div className="relative">
                          <TraderAvatar
                            avatarId={av.id}
                            className="h-12 w-12 rounded-xl ring-1 ring-inset ring-black/10 transition-transform duration-150 group-hover:scale-[1.04]"
                          />
                          {active && (
                            <span
                              aria-hidden="true"
                              className="absolute -right-0.5 -bottom-0.5 grid h-4 w-4 place-items-center rounded-full bg-signal text-[#0a0a0a] ring-2 ring-white"
                            >
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                        <span
                          className={`mt-1.5 w-full truncate text-center text-[10.5px] font-medium ${
                            active ? 'text-ink' : 'text-mute'
                          }`}
                        >
                          {av.label}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {error && (
                  <div
                    role="alert"
                    className="mt-3 rounded-[10px] border border-down/20 bg-down/[0.06] px-3 py-2 text-[12.5px] leading-snug font-medium text-down"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  disabled={savingAvatar}
                  onClick={() => void finishAvatarStep(false)}
                  className="mt-5 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[11px] bg-signal px-4 text-[14px] font-semibold text-[#0a0a0a] transition-[filter,transform,opacity] duration-150 hover:brightness-95 active:scale-[0.99] disabled:opacity-60"
                >
                  {savingAvatar ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Saving pilot...</span>
                    </>
                  ) : (
                    <>
                      <span>Continue as {getTraderAvatar(avatar).label}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={savingAvatar}
                  onClick={() => void finishAvatarStep(true)}
                  className="mt-2 inline-flex h-9 w-full cursor-pointer items-center justify-center rounded-[10px] text-[13px] font-medium text-mute transition-colors hover:text-ink disabled:opacity-50"
                >
                  Skip for now
                </button>
              </div>
            ) : step === 'recovery' && issuedRecovery ? (
              <div>
                <div className="mt-5 text-center">
                  <h1 className="text-[26px] leading-[1.14] font-bold tracking-[-0.03em] text-ink sm:text-[29px]">
                    {issuedRecovery.reason === 'reset' ? 'Password updated' : 'Save your recovery code'}
                  </h1>
                  <p className="mx-auto mt-2.5 max-w-[310px] text-[13.5px] leading-[1.55] text-mute">
                    {issuedRecovery.reason === 'reset'
                      ? 'Your previous code was rotated. Save this new recovery code somewhere safe.'
                      : 'Keep this code somewhere safe. It is only shown once and lets you reset a forgotten password.'}
                  </p>
                </div>

                <div className="mt-6 rounded-[14px] border border-black/[0.08] bg-[#f4f5f7] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-mute">
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Recovery code</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-black/[0.08] bg-white px-2.5 text-[11.5px] font-semibold text-ink transition-colors hover:border-black/25"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="h-3 w-3 text-[#0bb874]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="mt-2.5 select-all rounded-[9px] bg-white px-3 py-2.5 text-center font-mono text-[15px] font-semibold tracking-[0.08em] text-ink ring-1 ring-black/[0.06]">
                    {issuedRecovery.code}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    holdRedirectRef.current = false
                    setIssuedRecovery(null)
                    navigate(fromPath, { replace: true })
                  }}
                  className="mt-4 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[11px] bg-signal px-4 text-[14px] font-semibold text-[#0a0a0a] transition-[filter,transform] duration-150 hover:brightness-95 active:scale-[0.99]"
                >
                  <span>Continue to TrenchFun</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div>
                {/* Heading & subtitle */}
                <div className="mt-5 text-center">
                  <h1 className="text-[28px] leading-[1.12] font-bold tracking-[-0.03em] text-ink sm:text-[31px]">
                    {isForgot ? (
                      <>
                        Reset your
                        <br />
                        password
                      </>
                    ) : isSignup ? (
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
                    {isForgot
                      ? 'Enter your username, saved recovery code, and a new password.'
                      : isSignup
                        ? 'Create your paper-trading account in seconds. Pick a username and password below.'
                        : 'Welcome back. Enter your username and password to continue trading.'}
                  </p>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="mt-7 space-y-2.5" noValidate>
                  <div className="group relative">
                    <label htmlFor="auth-username" className="sr-only">
                      Username
                    </label>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[16px] font-medium transition-colors duration-150 sm:text-[14px] ${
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
                      className="h-11 w-full rounded-[11px] border border-transparent bg-[#f2f3f5] pr-3.5 pl-8 text-[16px] text-ink placeholder:text-[#8b919c] transition-colors duration-150 focus:border-black/20 focus:bg-white focus:outline-none disabled:opacity-60 sm:text-[14px]"
                    />
                  </div>

                  {isForgot && (
                    <div>
                      <label htmlFor="auth-recovery" className="sr-only">
                        Recovery code
                      </label>
                      <input
                        id="auth-recovery"
                        type="text"
                        value={recoveryInput}
                        onChange={(e) => {
                          setRecoveryInput(e.target.value.toUpperCase())
                          if (error) setError(null)
                        }}
                        placeholder="Recovery code (TF-XXXX-XXXX-XXXX)"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={24}
                        disabled={submitting}
                        className="h-11 w-full rounded-[11px] border border-transparent bg-[#f2f3f5] px-3.5 font-mono text-[16px] tracking-[0.04em] text-ink placeholder:font-sans placeholder:tracking-normal placeholder:text-[#8b919c] transition-colors duration-150 focus:border-black/20 focus:bg-white focus:outline-none disabled:opacity-60 sm:text-[13.5px]"
                      />
                    </div>
                  )}

                  <div className="relative">
                    <label htmlFor="auth-password" className="sr-only">
                      {isForgot ? 'New password' : 'Password'}
                    </label>
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value)
                        if (error) setError(null)
                      }}
                      placeholder={
                        isForgot
                          ? 'New password (min. 6 characters)'
                          : isSignup
                            ? 'Password (min. 6 characters)'
                            : 'Password'
                      }
                      autoComplete={isSignup || isForgot ? 'new-password' : 'current-password'}
                      maxLength={128}
                      disabled={submitting}
                      className="h-11 w-full rounded-[11px] border border-transparent bg-[#f2f3f5] pr-10 pl-3.5 text-[16px] text-ink placeholder:text-[#8b919c] transition-colors duration-150 focus:border-black/20 focus:bg-white focus:outline-none disabled:opacity-60 sm:text-[14px]"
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

                  {!isSignup && !isForgot && (
                    <div className="flex justify-end px-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setError(null)
                          setPassword('')
                          setForgotMode(true)
                        }}
                        className="cursor-pointer text-[12px] font-medium text-mute transition-colors hover:text-ink"
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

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
                        <span>
                          {isForgot ? 'Resetting password...' : isSignup ? 'Creating account...' : 'Logging in...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>{isForgot ? 'Reset password' : isSignup ? 'Create account' : 'Log in'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>

                {/* Bottom switch */}
                <div className="mt-6 text-center text-[13px] text-mute">
                  {isForgot ? (
                    <button
                      type="button"
                      onClick={() => {
                        setError(null)
                        setPassword('')
                        setForgotMode(false)
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-ink transition-opacity hover:opacity-75"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Back to log in</span>
                    </button>
                  ) : isSignup ? (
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
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </main>
  )
}
