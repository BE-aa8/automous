import type { ChallengeKind } from '../../types/challenge';

/**
 * All difficulty tuning lives here. The generator reads these values; nothing
 * else hard-codes difficulty. Solution counts are measured against the "fair"
 * dictionary pool (common words only), so a challenge with many restrictions
 * is not considered hard if it still has hundreds of easy answers.
 */

export type RuleTemplate =
  | 'startsWith1'
  | 'startsWith2'
  | 'startsWith3'
  | 'endsWith1'
  | 'endsWith2'
  | 'contains1'
  | 'contains2'
  | 'containsRare'
  | 'containsSeq'
  | 'forbid1'
  | 'forbid2'
  | 'vowelCount'
  | 'noRepeat'
  | 'doubleLetter';

export type LengthRule = 'none' | 'min' | 'exact';
type Range = readonly [number, number];

export interface FloorDifficulty {
  /** Base seconds on the clock for this floor. */
  timerSeconds: number;
  /** Extra seconds per challenge kind, and per extra restriction. */
  timerBonus: Record<ChallengeKind, number>;
  perRuleBonusSeconds: number;
  kindWeights: Record<ChallengeKind, number>;
  /** 1 = only very common words count as fair; 2 = common words too. */
  fairTier: 1 | 2;
  /** At least this many answers must be very common (tier-1) words, so a
   * shelf is never only solvable with vocabulary most players lack. */
  minCommon: number;
  rareLetterChance: number;
  letterBank: {
    seedLength: Range;
    extraLetters: Range;
    /** Required minimum length, relative to the seed word length. */
    minLengthBelowSeed: Range;
    absoluteMinLength: number;
    /** Chance of an extra rule on top of the bank (e.g. "must use the X"). */
    extraRuleChance: number;
    solutions: Range;
  };
  rules: {
    seedLength: Range;
    restrictions: Range;
    templates: readonly (readonly [RuleTemplate, number])[];
    lengthRule: readonly (readonly [LengthRule, number])[];
    solutions: Range;
  };
  pattern: {
    length: Range;
    revealed: Range;
    extraRuleChance: number;
    solutions: Range;
  };
}

const T = (t: RuleTemplate, w = 1) => [t, w] as const;

export const FLOOR_DIFFICULTY: readonly FloorDifficulty[] = [
  // Floor 1 - Children's Corner (beginner)
  {
    timerSeconds: 25,
    timerBonus: { letterBank: 0, rules: 0, pattern: 0 },
    perRuleBonusSeconds: 0,
    kindWeights: { letterBank: 5, rules: 4, pattern: 0 },
    fairTier: 1,
    minCommon: 2,
    rareLetterChance: 0,
    letterBank: {
      seedLength: [4, 4],
      extraLetters: [1, 2],
      minLengthBelowSeed: [1, 1],
      absoluteMinLength: 3,
      extraRuleChance: 0,
      solutions: [5, 400],
    },
    rules: {
      seedLength: [3, 4],
      restrictions: [1, 1],
      templates: [T('startsWith1', 3), T('endsWith1', 2), T('contains1', 2)],
      lengthRule: [['exact', 1]],
      solutions: [12, 2000],
    },
    pattern: { length: [3, 4], revealed: [2, 2], extraRuleChance: 0, solutions: [4, 200] },
  },
  // Floor 2 - The Reading Room (easy)
  {
    timerSeconds: 22,
    timerBonus: { letterBank: 2, rules: 0, pattern: 0 },
    perRuleBonusSeconds: 2,
    kindWeights: { letterBank: 4, rules: 4, pattern: 2 },
    fairTier: 1,
    minCommon: 3,
    rareLetterChance: 0.15,
    letterBank: {
      seedLength: [5, 5],
      extraLetters: [1, 2],
      minLengthBelowSeed: [1, 1],
      absoluteMinLength: 4,
      extraRuleChance: 0,
      solutions: [4, 200],
    },
    rules: {
      seedLength: [4, 5],
      restrictions: [1, 2],
      templates: [
        T('startsWith1', 2),
        T('startsWith2', 2),
        T('endsWith1', 2),
        T('endsWith2', 1),
        T('contains2', 2),
        T('forbid1', 1),
        T('doubleLetter', 1),
        T('containsRare', 1),
      ],
      lengthRule: [['exact', 2], ['min', 1]],
      solutions: [8, 600],
    },
    pattern: { length: [4, 5], revealed: [2, 2], extraRuleChance: 0, solutions: [4, 120] },
  },
  // Floor 3 - The Reference Wing (intermediate)
  {
    timerSeconds: 18,
    timerBonus: { letterBank: 4, rules: 1, pattern: 1 },
    perRuleBonusSeconds: 2,
    kindWeights: { letterBank: 4, rules: 4, pattern: 2 },
    fairTier: 2,
    minCommon: 4,
    rareLetterChance: 0.25,
    letterBank: {
      seedLength: [6, 7],
      extraLetters: [1, 2],
      minLengthBelowSeed: [1, 2],
      absoluteMinLength: 5,
      extraRuleChance: 0.2,
      solutions: [4, 120],
    },
    rules: {
      seedLength: [5, 7],
      restrictions: [2, 2],
      templates: [
        T('startsWith2', 2),
        T('startsWith3', 1),
        T('endsWith1', 2),
        T('endsWith2', 2),
        T('contains2', 2),
        T('containsSeq', 2),
        T('forbid1', 2),
        T('vowelCount', 1),
        T('noRepeat', 1),
        T('doubleLetter', 1),
        T('containsRare', 1),
      ],
      lengthRule: [['min', 2], ['exact', 1]],
      solutions: [6, 160],
    },
    pattern: { length: [5, 6], revealed: [2, 3], extraRuleChance: 0.3, solutions: [3, 60] },
  },
  // Floor 4 - The Forbidden Archives (advanced)
  {
    timerSeconds: 15,
    timerBonus: { letterBank: 5, rules: 2, pattern: 2 },
    perRuleBonusSeconds: 2,
    kindWeights: { letterBank: 4, rules: 4, pattern: 2 },
    fairTier: 2,
    minCommon: 3,
    rareLetterChance: 0.5,
    letterBank: {
      seedLength: [7, 7],
      extraLetters: [1, 2],
      minLengthBelowSeed: [1, 2],
      absoluteMinLength: 5,
      extraRuleChance: 0.5,
      solutions: [3, 60],
    },
    rules: {
      seedLength: [6, 8],
      restrictions: [2, 3],
      templates: [
        T('startsWith2', 2),
        T('startsWith3', 2),
        T('endsWith2', 2),
        T('contains2', 2),
        T('containsSeq', 2),
        T('containsRare', 3),
        T('forbid1', 1),
        T('forbid2', 2),
        T('vowelCount', 2),
        T('noRepeat', 1),
        T('doubleLetter', 1),
      ],
      lengthRule: [['min', 2], ['exact', 1]],
      solutions: [4, 60],
    },
    pattern: { length: [6, 7], revealed: [2, 3], extraRuleChance: 0.5, solutions: [2, 40] },
  },
  // Floor 5 - The Infinite Stacks (expert)
  {
    timerSeconds: 12,
    timerBonus: { letterBank: 7, rules: 3, pattern: 3 },
    perRuleBonusSeconds: 2,
    kindWeights: { letterBank: 4, rules: 4, pattern: 2 },
    fairTier: 2,
    minCommon: 2,
    rareLetterChance: 0.6,
    letterBank: {
      seedLength: [7, 8],
      extraLetters: [1, 1],
      minLengthBelowSeed: [0, 1],
      absoluteMinLength: 6,
      extraRuleChance: 0.6,
      solutions: [2, 30],
    },
    rules: {
      seedLength: [6, 9],
      restrictions: [3, 3],
      templates: [
        T('startsWith2', 2),
        T('startsWith3', 2),
        T('endsWith1', 1),
        T('endsWith2', 2),
        T('contains2', 2),
        T('containsSeq', 2),
        T('containsRare', 3),
        T('forbid2', 2),
        T('vowelCount', 2),
        T('noRepeat', 2),
        T('doubleLetter', 1),
      ],
      lengthRule: [['min', 3], ['exact', 1]],
      solutions: [3, 30],
    },
    pattern: { length: [7, 8], revealed: [2, 3], extraRuleChance: 0.7, solutions: [2, 25] },
  },
];

/** The Head Librarian's three decrees. Generous clocks, tough rules. */
export const BOSS_DIFFICULTY = {
  stages: 3,
  timerSeconds: 30,
  stageKinds: ['letterBank', 'rules', 'pattern'] as const satisfies readonly ChallengeKind[],
  base: {
    ...FLOOR_DIFFICULTY[4],
    minCommon: 2,
    rareLetterChance: 0.9,
    letterBank: { ...FLOOR_DIFFICULTY[4].letterBank, seedLength: [8, 9], minLengthBelowSeed: [1, 1], absoluteMinLength: 7, extraRuleChance: 1, solutions: [2, 15] },
    rules: { ...FLOOR_DIFFICULTY[4].rules, seedLength: [7, 9], restrictions: [3, 4], solutions: [2, 15] },
    pattern: { ...FLOOR_DIFFICULTY[4].pattern, length: [8, 9], revealed: [3, 3], extraRuleChance: 1, solutions: [2, 12] },
  } satisfies FloorDifficulty,
} as const;

export const MIN_TIMER_SECONDS = 9;

/** Difficulty for any floor. Beyond floor 5 (Endless Stacks) the clock keeps
 * tightening down to a floor value. */
export function getFloorDifficulty(floor: number): FloorDifficulty {
  const idx = Math.max(0, Math.min(FLOOR_DIFFICULTY.length - 1, floor - 1));
  const base = FLOOR_DIFFICULTY[idx];
  if (floor <= FLOOR_DIFFICULTY.length) return base;
  const extra = floor - FLOOR_DIFFICULTY.length;
  return {
    ...base,
    timerSeconds: Math.max(MIN_TIMER_SECONDS, base.timerSeconds - extra * 0.5),
    rareLetterChance: Math.min(0.85, base.rareLetterChance + extra * 0.05),
  };
}

export const CHALLENGES_PER_FLOOR = 5;
