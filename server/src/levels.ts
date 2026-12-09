export const STARTING_FUNDED_SOL = 100

export type TraderLevelDef = {
  level: number
  title: string
  minVolumeSol: number
  rewardSol: number
  tagline: string
}

export const TRADER_LEVELS: readonly TraderLevelDef[] = [
  {
    level: 1,
    title: 'Scout',
    minVolumeSol: 0,
    rewardSol: 0,
    tagline: 'Starting 100 paper SOL desk',
  },
  {
    level: 2,
    title: 'Trencher',
    minVolumeSol: 15,
    rewardSol: 25,
    tagline: 'Survive your first live entries',
  },
  {
    level: 3,
    title: 'Sniper',
    minVolumeSol: 50,
    rewardSol: 50,
    tagline: 'Consistent sizing across pools',
  },
  {
    level: 4,
    title: 'Degen',
    minVolumeSol: 150,
    rewardSol: 100,
    tagline: 'Battle-tested in thin liquidity',
  },
  {
    level: 5,
    title: 'Shark',
    minVolumeSol: 400,
    rewardSol: 200,
    tagline: 'High-conviction Solana operator',
  },
  {
    level: 6,
    title: 'Whale',
    minVolumeSol: 1000,
    rewardSol: 350,
    tagline: 'Top-tier paper desk capital',
  },
] as const

export type TraderLevelTierSnapshot = {
  level: number
  title: string
  minVolumeSol: number
  rewardSol: number
  tagline: string
  unlocked: boolean
  claimed: boolean
  claimable: boolean
}

export type TraderLevelSnapshot = {
  currentLevel: number
  currentTitle: string
  volumeSol: number
  totalFundedSol: number
  nextLevel: number | null
  nextTitle: string | null
  nextMinVolumeSol: number | null
  nextRewardSol: number | null
  volumeToNextSol: number
  progressPct: number
  claimableCount: number
  claimableSol: number
  tiers: TraderLevelTierSnapshot[]
}

export function buildLevelSnapshot(params: {
  totalVolumeSol: number
  claimedLevels: number[]
  totalFundedSol: number
}): TraderLevelSnapshot {
  const rawVolume = Math.max(0, Number.isFinite(params.totalVolumeSol) ? params.totalVolumeSol : 0)
  // Floor display volume to 2 decimals so rounding never shows a threshold reached before rawVolume unlocks it
  const volume = Math.floor(rawVolume * 100) / 100
  const claimedSet = new Set(params.claimedLevels)
  claimedSet.add(1)

  let current = TRADER_LEVELS[0]
  for (const tier of TRADER_LEVELS) {
    if (rawVolume >= tier.minVolumeSol) {
      current = tier
    }
  }

  const next = TRADER_LEVELS.find((t) => t.level === current.level + 1) ?? null
  const floorVol = current.minVolumeSol
  const ceilVol = next ? next.minVolumeSol : current.minVolumeSol
  const progressPct = next
    ? Math.min(100, Math.max(0, Math.round(((rawVolume - floorVol) / Math.max(1, ceilVol - floorVol)) * 100)))
    : 100

  const tiers: TraderLevelTierSnapshot[] = TRADER_LEVELS.map((t) => {
    const unlocked = rawVolume >= t.minVolumeSol
    const claimed = t.level === 1 || claimedSet.has(t.level)
    const claimable = unlocked && !claimed && t.rewardSol > 0
    return {
      level: t.level,
      title: t.title,
      minVolumeSol: t.minVolumeSol,
      rewardSol: t.rewardSol,
      tagline: t.tagline,
      unlocked,
      claimed,
      claimable,
    }
  })

  const claimableTiers = tiers.filter((t) => t.claimable)
  const claimableSol = claimableTiers.reduce((sum, t) => sum + t.rewardSol, 0)
  const volumeToNextSol = next
    ? Number(Math.max(0.01, Math.ceil((next.minVolumeSol - rawVolume) * 100) / 100).toFixed(2))
    : 0

  return {
    currentLevel: current.level,
    currentTitle: current.title,
    volumeSol: volume,
    totalFundedSol: Number(params.totalFundedSol.toFixed(2)),
    nextLevel: next?.level ?? null,
    nextTitle: next?.title ?? null,
    nextMinVolumeSol: next?.minVolumeSol ?? null,
    nextRewardSol: next?.rewardSol ?? null,
    volumeToNextSol,
    progressPct,
    claimableCount: claimableTiers.length,
    claimableSol,
    tiers,
  }
}
