import { SCORING } from '../config/scoring';

export interface ScoreLine {
  label: string;
  points: number;
}

export interface ScoreBreakdown {
  word: string;
  lines: ScoreLine[];
  subtotal: number;
  comboMultiplier: number;
  nitro: boolean;
  total: number;
  exceptional: boolean;
  rareLetters: string[];
}

export interface ScoreInput {
  word: string;
  /** Combo streak *including* this answer. */
  streak: number;
  firstAttempt: boolean;
  usedHint: boolean;
  timeLeftMs: number;
  timeLimitMs: number;
  nitro: boolean;
}

export function lengthPoints(length: number): { points: number; label: string } {
  for (const tier of SCORING.lengthTiers) if (length >= tier.min) return tier;
  return { points: 0, label: 'Too short' };
}

export function rareLettersIn(word: string): string[] {
  return word.split('').filter((c) => (SCORING.rareLetters as readonly string[]).includes(c));
}

/** Combo multiplier for a streak: 1-2 => 1x, 3-4 => 2x, ... capped at 5x. */
export function comboMultiplier(streak: number): number {
  if (streak <= 0) return 1;
  return Math.min(SCORING.maxMultiplier, 1 + Math.floor((streak - 1) / SCORING.streakPerMultiplier));
}

export function isPerfect(input: Pick<ScoreInput, 'firstAttempt' | 'usedHint' | 'timeLeftMs' | 'timeLimitMs'>): boolean {
  return input.firstAttempt && !input.usedHint && input.timeLeftMs >= input.timeLimitMs * SCORING.perfectTimeShare;
}

/** Transparent, line-by-line scoring for a solved challenge. */
export function scoreAnswer(input: ScoreInput): ScoreBreakdown {
  const word = input.word.toLowerCase();
  const lines: ScoreLine[] = [];
  const len = lengthPoints(word.length);
  lines.push({ label: `${len.label} (${word.length})`, points: len.points });

  const rare = rareLettersIn(word);
  if (rare.length) {
    lines.push({ label: `Rare letter${rare.length > 1 ? 's' : ''} ${rare.join('').toUpperCase()}`, points: rare.length * SCORING.rareLetterBonus });
  }
  if (input.firstAttempt) lines.push({ label: 'First try', points: SCORING.firstAttemptBonus });
  if (isPerfect(input)) lines.push({ label: 'Perfect!', points: SCORING.perfectBonus });
  const seconds = Math.floor(Math.max(0, input.timeLeftMs) / 1000);
  const timePoints = Math.floor(seconds / SCORING.secondsPerTimePoint);
  if (timePoints > 0) lines.push({ label: `Speedy (${seconds}s left)`, points: timePoints });

  const subtotal = lines.reduce((sum, l) => sum + l.points, 0);
  const multiplier = comboMultiplier(input.streak);
  const total = subtotal * multiplier * (input.nitro ? SCORING.nitroMultiplier : 1);
  return {
    word,
    lines,
    subtotal,
    comboMultiplier: multiplier,
    nitro: input.nitro,
    total,
    rareLetters: rare,
    exceptional: word.length >= SCORING.exceptionalLength || total >= SCORING.exceptionalPoints,
  };
}

export function floorClearBonus(floor: number, perfect: boolean): ScoreLine[] {
  const lines: ScoreLine[] = [{ label: `Floor ${floor} cleared`, points: floor * SCORING.floorClearBonusPerFloor }];
  if (perfect) lines.push({ label: 'Perfect floor', points: SCORING.perfectFloorBonus });
  return lines;
}
