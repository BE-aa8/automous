/** Scoring constants. All point values live here. */
export const SCORING = {
  lengthTiers: [
    { min: 9, points: 50, label: '9+ letter word' },
    { min: 7, points: 35, label: '7–8 letter word' },
    { min: 5, points: 20, label: '5–6 letter word' },
    { min: 3, points: 10, label: '3–4 letter word' },
  ],
  rareLetters: ['q', 'x', 'z', 'j'] as const,
  rareLetterBonus: 10,
  firstAttemptBonus: 15,
  perfectBonus: 25,
  /** A perfect challenge: first try, no hint, at least this share of the clock left. */
  perfectTimeShare: 0.5,
  /** A small speed bonus: points per full two seconds left on the clock. */
  secondsPerTimePoint: 2,
  maxMultiplier: 5,
  /** Streak length needed per +1x multiplier. */
  streakPerMultiplier: 2,
  nitroMultiplier: 2,
  floorClearBonusPerFloor: 50,
  perfectFloorBonus: 100,
  bossStageBonus: 75,
  victoryBonus: 500,
  /** Words at least this long, or that score this much, get the special effect. */
  exceptionalLength: 8,
  exceptionalPoints: 150,
  invalidWordPenaltyMs: 3000,
} as const;
