import React, { useId, useState } from 'react'
import { ArrowRight, Check, Loader2, Lock } from 'lucide-react'

import { TrenchMark } from '../shared/components/Logos'
import type { Page } from '../shared/components/TopNav'
import type { TraderLevelSnapshot } from '../shared/api/trenchApi'
import { useAuth } from '../shared/context/AuthContext'
import { useMarket } from '../shared/context/MarketContext'
import { TraderAvatar } from '../shared/data/avatars'

const FALLBACK_LEVELS: TraderLevelSnapshot = {
  currentLevel: 1,
  currentTitle: 'Scout',
  volumeSol: 0,
  totalFundedSol: 100,
  nextLevel: 2,
  nextTitle: 'Trencher',
  nextMinVolumeSol: 15,
  nextRewardSol: 25,
  volumeToNextSol: 15,
  progressPct: 0,
  claimableCount: 0,
  claimableSol: 0,
  tiers: [
    { level: 1, title: 'Scout', minVolumeSol: 0, rewardSol: 0, tagline: 'Starting 100 paper SOL desk', unlocked: true, claimed: true, claimable: false },
    { level: 2, title: 'Trencher', minVolumeSol: 15, rewardSol: 25, tagline: 'Survive your first live entries', unlocked: false, claimed: false, claimable: false },
    { level: 3, title: 'Sniper', minVolumeSol: 50, rewardSol: 50, tagline: 'Consistent sizing across pools', unlocked: false, claimed: false, claimable: false },
    { level: 4, title: 'Degen', minVolumeSol: 150, rewardSol: 100, tagline: 'Battle-tested in thin liquidity', unlocked: false, claimed: false, claimable: false },
    { level: 5, title: 'Shark', minVolumeSol: 400, rewardSol: 200, tagline: 'High-conviction Solana operator', unlocked: false, claimed: false, claimable: false },
    { level: 6, title: 'Whale', minVolumeSol: 1000, rewardSol: 350, tagline: 'Top-tier paper desk capital', unlocked: false, claimed: false, claimable: false },
  ],
}

function fmtVolSol(n: number): string {
  if (n >= 1000) return `${n.toLocaleString('en-US', { maximumFractionDigits: 0 })} SOL`
  if (Number.isInteger(n)) return `${n} SOL`
  if (n > 0 && n < 0.1) return `${n.toFixed(2)} SOL`
  return `${Number(n.toFixed(2))} SOL`
}

/** Sculpted collectible metallic & gem rank crest for each of the 6 Trader Levels. */
function LevelEmblem({ level, unlocked }: { level: number; unlocked: boolean }) {
  const uid = useId().replace(/:/g, '')
  const g1 = `lv-g1-${level}-${uid}`
  const g2 = `lv-g2-${level}-${uid}`
  const g3 = `lv-g3-${level}-${uid}`

  return (
    <div
      className={`relative grid h-12 w-12 shrink-0 place-items-center transition-all duration-200 ${
        unlocked ? '' : 'opacity-45 grayscale-[0.92]'
      }`}
    >
      <svg viewBox="0 0 48 48" className="h-12 w-12 overflow-visible" fill="none" aria-hidden="true">
        {/* LEVEL 1: SCOUT — Beveled Jade-Slate Hexagonal Crest with Faceted Emerald Core */}
        {level === 1 && (
          <>
            <defs>
              <linearGradient id={g1} x1="10%" y1="0%" x2="90%" y2="100%">
                <stop offset="0%" stopColor="#334155" />
                <stop offset="50%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
              <linearGradient id={g2} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#a7f3d0" />
                <stop offset="55%" stopColor="#14f195" />
                <stop offset="100%" stopColor="#059669" />
              </linearGradient>
              <linearGradient id={g3} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Outer beveled hex shield */}
            <path
              d="M24 3 L41 12.5 V31.5 L24 44 L7 31.5 V12.5 Z"
              fill={`url(#${g1})`}
              stroke="#475569"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Inner metallic frame */}
            <path
              d="M24 7 L37 14.4 V29.6 L24 39.5 L11 29.6 V14.4 Z"
              fill="#0b1220"
              stroke="#34d399"
              strokeOpacity="0.45"
              strokeWidth="1.2"
            />
            {/* Top specular sheen */}
            <path d="M24 7 L37 14.4 L24 22 L11 14.4 Z" fill={`url(#${g3})`} />
            {/* Faceted emerald compass gem */}
            <polygon points="24,12 31,23 24,34 17,23" fill={`url(#${g2})`} />
            <polygon points="24,12 31,23 24,23" fill="#ffffff" opacity="0.32" />
            <polygon points="24,34 17,23 24,23" fill="#064e3b" opacity="0.35" />
          </>
        )}

        {/* LEVEL 2: TRENCHER — Armored Cobalt-Cyan Winged Vanguard Crest */}
        {level === 2 && (
          <>
            <defs>
              <linearGradient id={g1} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="50%" stopColor="#0284c7" />
                <stop offset="100%" stopColor="#1e3a8a" />
              </linearGradient>
              <linearGradient id={g2} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#e0f2fe" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
            </defs>
            {/* Side tactical wings */}
            <path d="M9 17 L2 14 L5 24 L11 26 Z" fill="#0284c7" stroke="#0c4a6e" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M39 17 L46 14 L43 24 L37 26 Z" fill="#0284c7" stroke="#0c4a6e" strokeWidth="1.2" strokeLinejoin="round" />
            {/* Armored kite shield */}
            <path
              d="M24 4 L40 11 L37.5 30 L24 44 L10.5 30 L8 11 Z"
              fill={`url(#${g1})`}
              stroke="#bae6fd"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M24 8.5 L35.5 13.8 L33.5 28.5 L24 39 L14.5 28.5 L12.5 13.8 Z" fill="#082f49" />
            {/* Twin glowing vanguard chevrons */}
            <path d="M16 27 L24 19 L32 27" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M16.5 20.5 L24 13 L31.5 20.5" stroke={`url(#${g2})`} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {/* LEVEL 3: SNIPER — Ultraviolet & Plasma Prism Optics Crest */}
        {level === 3 && (
          <>
            <defs>
              <linearGradient id={g1} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#c084fc" />
                <stop offset="50%" stopColor="#7c3aed" />
                <stop offset="100%" stopColor="#3b0764" />
              </linearGradient>
              <linearGradient id={g2} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#67e8f9" />
                <stop offset="100%" stopColor="#e879f9" />
              </linearGradient>
            </defs>
            {/* Precision octagon frame */}
            <polygon
              points="16,4 32,4 44,16 44,32 32,44 16,44 4,32 4,16"
              fill={`url(#${g1})`}
              stroke="#e9d5ff"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <polygon
              points="18,8.5 30,8.5 39.5,18 39.5,30 30,39.5 18,39.5 8.5,30 8.5,18"
              fill="#140826"
            />
            {/* Targeting rings + laser crosshairs */}
            <circle cx="24" cy="24" r="9" stroke={`url(#${g2})`} strokeWidth="1.8" />
            <path d="M24 10 V16 M24 32 V38 M10 24 H16 M32 24 H38" stroke="#67e8f9" strokeWidth="2.1" strokeLinecap="round" />
            {/* Prism optic core */}
            <polygon points="24,18.5 29.5,24 24,29.5 18.5,24" fill={`url(#${g2})`} />
            <circle cx="24" cy="24" r="1.8" fill="#ffffff" />
          </>
        )}

        {/* LEVEL 4: DEGEN — Horned Obsidian & Solar-Amber Voltage Crest */}
        {level === 4 && (
          <>
            <defs>
              <linearGradient id={g1} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="50%" stopColor="#ea580c" />
                <stop offset="100%" stopColor="#7c2d12" />
              </linearGradient>
              <linearGradient id={g2} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="55%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#f97316" />
              </linearGradient>
            </defs>
            {/* Sharp swept crown horns */}
            <path d="M13 13 L6 4 L19 9 Z" fill="#f59e0b" stroke="#7c2d12" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M35 13 L42 4 L29 9 Z" fill="#f59e0b" stroke="#7c2d12" strokeWidth="1.2" strokeLinejoin="round" />
            {/* Shield */}
            <path
              d="M24 6 L40 13 L37 31.5 L24 44.5 L11 31.5 L8 13 Z"
              fill={`url(#${g1})`}
              stroke="#fde68a"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M24 10.5 L35.5 15.8 L33 29.8 L24 39.5 L15 29.8 L12.5 15.8 Z" fill="#18100c" />
            {/* Faceted lightning bolt */}
            <path
              d="M26.5 12.5 L16.2 25.2 H23.5 L21.2 35.8 L32 22.8 H24.6 Z"
              fill={`url(#${g2})`}
              stroke="#fffbeb"
              strokeWidth="0.7"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* LEVEL 5: SHARK — Crimson & Rose-Gold Apex Predator Crest */}
        {level === 5 && (
          <>
            <defs>
              <linearGradient id={g1} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fb7185" />
                <stop offset="50%" stopColor="#e11d48" />
                <stop offset="100%" stopColor="#881337" />
              </linearGradient>
              <linearGradient id={g2} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffe4e6" />
                <stop offset="55%" stopColor="#fda4af" />
                <stop offset="100%" stopColor="#f43f5e" />
              </linearGradient>
            </defs>
            {/* Razor side fins */}
            <path d="M9 14 L2 21 L9 30 Z" fill="#be123c" stroke="#fda4af" strokeWidth="1.1" strokeLinejoin="round" />
            <path d="M39 14 L46 21 L39 30 Z" fill="#be123c" stroke="#fda4af" strokeWidth="1.1" strokeLinejoin="round" />
            {/* Sculpted apex shield */}
            <path
              d="M24 3.5 L39 11 L38 30 L24 44.5 L10 30 L9 11 Z"
              fill={`url(#${g1})`}
              stroke="#fecdd3"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M24 8.5 L34.8 14 L34 28.5 L24 39 L14 28.5 L13.2 14 Z" fill="#1a0910" />
            {/* Sleek shark dorsal blade + wave */}
            <path d="M15.5 29 C19 20.5, 24 14.5, 31 13.5 C29.2 19.5, 30 24.5, 33 29 Z" fill={`url(#${g2})`} />
            <path d="M13 31.5 Q18.5 29 24 31.5 T35 31.5" stroke="#fb7185" strokeWidth="2" strokeLinecap="round" />
          </>
        )}

        {/* LEVEL 6: WHALE — Mythic 24K Gold & Emerald Sovereign Crest */}
        {level === 6 && (
          <>
            <defs>
              <linearGradient id={g1} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fef08a" />
                <stop offset="45%" stopColor="#fbbf24" />
                <stop offset="100%" stopColor="#b45309" />
              </linearGradient>
              <linearGradient id={g2} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#a7f3d0" />
                <stop offset="50%" stopColor="#14f195" />
                <stop offset="100%" stopColor="#047857" />
              </linearGradient>
            </defs>
            {/* Sovereign winged gold starburst */}
            <path d="M10 15 L2 11 L6 24 L11 28 Z" fill={`url(#${g1})`} stroke="#92400e" strokeWidth="1.1" strokeLinejoin="round" />
            <path d="M38 15 L46 11 L42 24 L37 28 Z" fill={`url(#${g1})`} stroke="#92400e" strokeWidth="1.1" strokeLinejoin="round" />
            {/* Crowned top crest */}
            <path
              d="M15 11 L17 4 L21.5 8 L24 2.5 L26.5 8 L31 4 L33 11 Z"
              fill={`url(#${g1})`}
              stroke="#92400e"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            {/* Royal gold shield */}
            <path
              d="M24 8 L40 14 L37.5 32 L24 45 L10.5 32 L8 14 Z"
              fill={`url(#${g1})`}
              stroke="#fef9c3"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M24 12 L35.5 16.5 L33.5 30 L24 40 L14.5 30 L12.5 16.5 Z" fill="#0b1312" />
            {/* Faceted sovereign emerald crystal */}
            <polygon points="24,15 31.5,24.5 24,35.5 16.5,24.5" fill={`url(#${g2})`} />
            <polygon points="24,15 31.5,24.5 24,24.5" fill="#ffffff" opacity="0.38" />
            <polygon points="24,35.5 16.5,24.5 24,24.5" fill="#064e3b" opacity="0.35" />
            <circle cx="24" cy="24.5" r="2.1" fill="#fef08a" />
          </>
        )}
      </svg>
    </div>
  )
}

export default function Levels({ onNavigate }: { onNavigate?: (page: Page) => void }) {
  const { user } = useAuth()
  const { portfolio, claimLevelReward } = useMarket()
  const [claimingLevel, setClaimingLevel] = useState<number | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const portfolioReady = portfolio !== null
  const info = portfolio?.level ?? FALLBACK_LEVELS
  const nextClaimable = portfolioReady ? (info.tiers.find((t) => t.claimable) ?? null) : null

  const handleClaim = async (level: number) => {
    if (claimingLevel !== null) return
    setClaimingLevel(level)
    setError(null)
    setNotice(null)
    try {
      const res = await claimLevelReward(level)
      setNotice(`Added +${res.rewardSol} SOL to your wallet for Level ${res.level} (${res.title}).`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not claim reward right now.')
    } finally {
      setClaimingLevel(null)
    }
  }

  return (
    <main className="min-h-[calc(100dvh-64px)] bg-paper text-ink">
      <div className="mx-auto max-w-3xl px-5 pt-10 pb-20 sm:pt-14">
        {/* Clean Editorial Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.14em] text-mute uppercase">
              <span className="h-1.5 w-1.5 rounded-[2px] bg-signal" aria-hidden="true" />
              Trader progression
            </div>
            <h1
              style={{ fontFamily: 'var(--font-wallet)' }}
              className="mt-2.5 text-3xl leading-[1.08] font-bold tracking-[-0.035em] text-ink sm:text-[38px]"
            >
              Levels
            </h1>
            <p className="mt-2 max-w-md text-[14.5px] leading-relaxed text-mute">
              Every buy and sell counts toward your total SOL volume. Hit milestones to unlock more paper SOL.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate?.('terminal')}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 self-start rounded-full bg-ink px-4 text-[13px] font-semibold text-paper transition-opacity hover:opacity-90 active:scale-[0.98] sm:self-auto"
          >
            <span>Open terminal</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Current Rank Summary Card */}
        <section className="mt-8 rounded-2xl border border-line bg-paper p-5 shadow-[0_2px_12px_-6px_rgba(0,0,0,0.06)] sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3.5">
              {user ? (
                <TraderAvatar
                  avatarId={user.avatar}
                  className="h-12 w-12 shrink-0 rounded-2xl ring-1 ring-inset ring-black/10"
                />
              ) : (
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-line bg-wash/60">
                  <TrenchMark className="h-6 w-6 text-ink" />
                </span>
              )}
              <div className="min-w-0">
                {user && (
                  <div className="truncate text-[12px] leading-none font-medium text-mute">
                    @{user.username}
                  </div>
                )}
                <div className={`flex items-center gap-2 ${user ? 'mt-1' : ''}`}>
                  {portfolioReady ? (
                    <>
                      <h2 className="truncate text-[19px] leading-tight font-bold tracking-[-0.025em] text-ink">
                        {info.currentTitle}
                      </h2>
                      <span className="inline-flex items-center rounded-full border border-black/[0.08] bg-[#f4f5f7] px-2.5 py-0.5 text-[11px] font-semibold text-mute">
                        Level {info.currentLevel}
                      </span>
                    </>
                  ) : (
                    <span
                      aria-label="Loading level"
                      className="inline-block h-5 w-32 animate-pulse rounded-md bg-black/[0.08]"
                    />
                  )}
                </div>
                <p className="mt-1 text-[12.5px] text-mute tabular">
                  {portfolioReady ? (
                    <>
                      <span className="font-medium text-ink">{fmtVolSol(info.volumeSol)}</span> traded ·{' '}
                      <span className="font-medium text-ink">{info.totalFundedSol} SOL</span> total unlocked
                    </>
                  ) : (
                    <span className="inline-block h-3.5 w-44 animate-pulse rounded bg-black/[0.06] align-middle" />
                  )}
                </p>
              </div>
            </div>

            {nextClaimable ? (
              <button
                type="button"
                disabled={claimingLevel !== null}
                onClick={() => void handleClaim(nextClaimable.level)}
                className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[11px] bg-signal px-4 text-[13.5px] font-semibold text-[#0a0a0a] transition-[filter,transform] duration-150 hover:brightness-95 active:scale-[0.98] disabled:opacity-60"
              >
                {claimingLevel === nextClaimable.level ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Claiming...</span>
                  </>
                ) : (
                  <span>Claim +{nextClaimable.rewardSol} SOL</span>
                )}
              </button>
            ) : (
              <div className="text-left sm:text-right">
                <div className="font-mono text-[10.5px] text-mute uppercase">Paper balance</div>
                <div className="mt-0.5 font-mono text-[18px] font-bold tracking-[-0.02em] text-ink tabular">
                  {portfolioReady ? (
                    `${portfolio.balanceSol.toFixed(2)} SOL`
                  ) : (
                    <span
                      aria-label="Loading paper balance"
                      className="inline-block h-5 w-24 animate-pulse rounded-md bg-black/[0.08] align-middle"
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Slim Progress Bar to Next Tier */}
          <div className="mt-5 border-t border-line pt-4">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              {portfolioReady ? (
                <>
                  <span className="font-medium text-mute">
                    {info.nextLevel && info.nextTitle ? (
                      <>
                        Next: <span className="font-semibold text-ink">Level {info.nextLevel} · {info.nextTitle}</span>{' '}
                        <span className="font-semibold text-up">(+{info.nextRewardSol} SOL)</span>
                      </>
                    ) : (
                      <span className="font-semibold text-ink">All levels unlocked</span>
                    )}
                  </span>
                  <span className="font-mono text-[11.5px] font-semibold text-ink tabular">
                    {info.nextMinVolumeSol !== null
                      ? `${fmtVolSol(Math.min(info.volumeSol, info.nextMinVolumeSol))} / ${fmtVolSol(info.nextMinVolumeSol)}`
                      : `${fmtVolSol(info.volumeSol)} traded`}
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-block h-3.5 w-40 animate-pulse rounded bg-black/[0.06]" />
                  <span className="inline-block h-3.5 w-20 animate-pulse rounded bg-black/[0.06]" />
                </>
              )}
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-wash">
              <div
                className="h-full rounded-full bg-ink transition-[width] duration-300"
                style={{ width: `${portfolioReady ? info.progressPct : 0}%` }}
              />
            </div>
          </div>
        </section>

        {/* Feedback banners */}
        {notice && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-up/25 bg-up/[0.08] px-4 py-2.5 text-[13px] font-medium text-up"
          >
            <Check className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-down/25 bg-down/[0.06] px-4 py-2.5 text-[13px] font-medium text-down"
          >
            {error}
          </div>
        )}

        {/* Clear, Scannable Level Rewards List */}
        <section className="mt-6 overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_2px_12px_-6px_rgba(0,0,0,0.05)]">
          <div className="flex items-center justify-between border-b border-line bg-wash/40 px-5 py-3">
            <span className="font-mono text-[10.5px] font-semibold tracking-[0.1em] text-mute uppercase">
              Level rewards
            </span>
            <span className="font-mono text-[10.5px] text-mute">
              Reward · Status
            </span>
          </div>

          <ul className="divide-y divide-line">
            {info.tiers.map((tier) => {
              const isCurrent = portfolioReady && tier.level === info.currentLevel
              const isNext = portfolioReady && tier.level === info.nextLevel
              const remainingSol = Number(
                Math.max(0.01, Math.ceil((tier.minVolumeSol - info.volumeSol) * 100) / 100).toFixed(2),
              )
              const isClaimingThis = claimingLevel === tier.level

              return (
                <li
                  key={tier.level}
                  className={`flex items-center justify-between gap-3 px-4 py-4 transition-colors sm:px-5 ${
                    portfolioReady && tier.claimable ? 'bg-signal/[0.06]' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <LevelEmblem level={tier.level} unlocked={portfolioReady && tier.unlocked} />

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14.5px] font-bold tracking-[-0.015em] text-ink">
                          {tier.title}
                        </span>
                        <span className="font-mono text-[11px] font-medium text-faint">
                          Lv {tier.level}
                        </span>
                        {isCurrent && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#0ecb81]/25 bg-[#0ecb81]/[0.1] px-2 py-0.5 text-[10.5px] leading-none font-semibold text-up">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#0ecb81]" aria-hidden="true" />
                            Current
                          </span>
                        )}
                      </div>

                      <p className="mt-0.5 text-[12px] text-mute tabular">
                        {tier.minVolumeSol === 0
                          ? 'Starting level'
                          : !portfolioReady
                            ? `${fmtVolSol(tier.minVolumeSol)} volume`
                            : tier.unlocked
                              ? `Unlocked at ${fmtVolSol(tier.minVolumeSol)} volume`
                              : `${fmtVolSol(tier.minVolumeSol)} volume (${fmtVolSol(remainingSol)} left)`}
                      </p>

                      {isNext && info.nextMinVolumeSol !== null && (
                        <div className="mt-1.5 h-1.5 w-28 overflow-hidden rounded-full bg-wash sm:w-36">
                          <div
                            className="h-full rounded-full bg-ink transition-[width] duration-300"
                            style={{ width: `${info.progressPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Single clear right-side Reward / Claim column (always visible on mobile & desktop) */}
                  <div className="flex shrink-0 items-center gap-2.5">
                    {!portfolioReady ? (
                      <div className="text-right leading-tight">
                        <div className="font-mono text-[13px] font-bold text-ink tabular">
                          {tier.rewardSol > 0 ? `+${tier.rewardSol} SOL` : '100 SOL'}
                        </div>
                        <div className="mt-1 inline-block h-3 w-12 animate-pulse rounded bg-black/[0.06]" />
                      </div>
                    ) : tier.claimable ? (
                      <button
                        type="button"
                        disabled={claimingLevel !== null}
                        onClick={() => void handleClaim(tier.level)}
                        className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-signal px-3.5 text-[12.5px] font-bold text-[#0a0a0a] transition-[filter,transform] duration-150 hover:brightness-95 active:scale-[0.98] disabled:opacity-60"
                      >
                        {isClaimingThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <span>Claim +{tier.rewardSol} SOL</span>
                        )}
                      </button>
                    ) : tier.claimed ? (
                      <div className="text-right leading-tight">
                        <div className="font-mono text-[13px] font-bold text-ink tabular">
                          {tier.rewardSol > 0 ? `+${tier.rewardSol} SOL` : '100 SOL'}
                        </div>
                        <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10.5px] font-medium text-up">
                          <Check className="h-3 w-3" />
                          <span>Claimed</span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-right leading-tight">
                        <div className="font-mono text-[13px] font-bold text-ink tabular">
                          +{tier.rewardSol} SOL
                        </div>
                        <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10.5px] text-mute">
                          <Lock className="h-2.5 w-2.5" />
                          <span>Locked</span>
                        </div>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </main>
  )
}
