/** Time Trial tuning. One shared fuse for the whole run. */
export const TIME_TRIAL = {
  startMs: 60_000,
  /** The fuse can't be banked beyond this. */
  capMs: 90_000,
  /** Fuel for a correct word: base + per letter beyond three. */
  refuelBaseMs: 4_000,
  refuelPerExtraLetterMs: 1_000,
  /** A real word that breaks a rule burns this much fuse (a bookmark blocks it). */
  ruleBreakPenaltyMs: 5_000,
  /** Skipping a shelf costs this much fuse. */
  skipPenaltyMs: 5_000,
  /** A floor with no misses tops the fuse up by this much. */
  perfectFloorFuelMs: 10_000,
} as const;

export function refuelFor(word: string): number {
  return TIME_TRIAL.refuelBaseMs + Math.max(0, word.length - 3) * TIME_TRIAL.refuelPerExtraLetterMs;
}
