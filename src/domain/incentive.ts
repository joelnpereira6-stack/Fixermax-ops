/** Daily technician incentive: based on the total billed by that technician in one day (amounts in paise). */
export const INCENTIVE_SLABS: { minPaise: number; rewardPaise: number }[] = [
  { minPaise: 400000, rewardPaise: 30000 },
  { minPaise: 500000, rewardPaise: 40000 },
  { minPaise: 600000, rewardPaise: 50000 },
  { minPaise: 800000, rewardPaise: 60000 },
  { minPaise: 1000000, rewardPaise: 85000 },
];

export function incentiveFor(collectionPaise: number): number {
  let reward = 0;
  for (const s of INCENTIVE_SLABS) if (collectionPaise >= s.minPaise) reward = s.rewardPaise;
  return reward;
}

export type NextLevel = { level: number; nextMinPaise: number | null; nextRewardPaise: number | null; remainingPaise: number; progress: number };

/** Which level (0 = none yet, 5 = top) and how far to the next one. Progress is 0..1 within the current step. */
export function nextLevel(collectionPaise: number): NextLevel {
  const c = Math.max(0, collectionPaise);
  const level = INCENTIVE_SLABS.filter((s) => c >= s.minPaise).length;
  const next = INCENTIVE_SLABS[level];
  if (!next) return { level, nextMinPaise: null, nextRewardPaise: null, remainingPaise: 0, progress: 1 };
  const base = level === 0 ? 0 : INCENTIVE_SLABS[level - 1].minPaise;
  return {
    level,
    nextMinPaise: next.minPaise,
    nextRewardPaise: next.rewardPaise,
    remainingPaise: next.minPaise - c,
    progress: (c - base) / (next.minPaise - base),
  };
}
