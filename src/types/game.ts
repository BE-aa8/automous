import type { Challenge } from './challenge';
import type { ScoreBreakdown, ScoreLine } from '../game/scoring/score';
import type { ModeId } from '../game/progression/modes';

export type Phase =
  | 'MAIN_MENU'
  | 'TUTORIAL'
  | 'PLAYING'
  | 'CHALLENGE_SUCCESS'
  | 'CHALLENGE_FAILURE'
  | 'FLOOR_TRANSITION'
  | 'BOSS_INTRO'
  | 'BOSS_CHALLENGE'
  | 'GAME_OVER'
  | 'VICTORY'
  | 'PAUSED';

export type ItemId = 'coffee' | 'dictionary' | 'bookmark' | 'nitro';
export const ITEM_IDS: readonly ItemId[] = ['coffee', 'dictionary', 'bookmark', 'nitro'];

export type FeedbackTone = 'info' | 'warn' | 'bad' | 'good';
export interface Feedback {
  id: number;
  tone: FeedbackTone;
  text: string;
}

export interface SolvedWord {
  word: string;
  points: number;
  floor: number;
}

export type ChallengeResult =
  | { kind: 'success'; breakdown: ScoreBreakdown; itemEarned: ItemId | null; fuelMs?: number }
  | { kind: 'failure'; reason: 'timeout' | 'out_of_hearts'; message: string; samples: string[]; shielded: boolean };

export interface FloorSummary {
  floor: number;
  points: number;
  words: string[];
  mistakes: number;
  perfect: boolean;
  bonusLines: ScoreLine[];
  reward: ItemId | null;
  healed: boolean;
  /** Time Trial: fuse added for a perfect floor. */
  fuelMs?: number;
}

/** How each challenge went, for the spoiler-free share grid. */
export type TrailMark = 'clean' | 'solved' | 'missed';
export interface TrailEntry {
  floor: number;
  boss: boolean;
  mark: TrailMark;
  /** Active time spent on the shelf (the ghost car's pace). */
  ms: number;
}

/** A recorded Daily Drive raced as a translucent ghost car. */
export interface GhostData {
  /** Whose run it is, e.g. "today's official run". */
  label: string;
  /** Active ms spent on each shelf, in order. */
  splits: number[];
  /** True if that run crossed the finish line; otherwise it stalls after its last split. */
  finished: boolean;
}

export interface RunStats {
  words: SolvedWord[];
  bestWord: SolvedWord | null;
  longestWord: string;
  bestCombo: number;
  challengesFailed: number;
  highestFloor: number;
  reachedBoss: boolean;
  trail: TrailEntry[];
  itemsUsed: number;
  perfectFloors: number;
}

export interface RunState {
  mode: ModeId;
  seed: number;
  /** The ghost car raced in this run (Daily Drive only), or null. */
  ghost: GhostData | null;
  /** Daily Drive date (YYYY-MM-DD), or null for other modes. */
  dailyKey: string | null;
  /** A replay that doesn't count towards records (e.g. a second daily attempt). */
  practice: boolean;
  rngState: number;
  floor: number;
  /** 1..5 within the current floor. */
  challengeNumber: number;
  inBoss: boolean;
  bossStage: number;
  challenge: Challenge | null;
  challengeSerial: number;
  timeLeftMs: number;
  /** Time spent on the current challenge (Time Trial scores speed from this). */
  elapsedMs: number;
  hearts: number;
  maxHearts: number;
  score: number;
  streak: number;
  items: Record<ItemId, number>;
  shield: boolean;
  nitroArmed: boolean;
  // Current answer
  answer: string;
  /** Tile ids picked, in order, for letter-bank challenges. */
  picks: number[];
  /** Display order of tile ids (shuffle changes this). */
  tileOrder: number[];
  // Per-challenge tracking
  wrongAttempts: number;
  invalidAttempts: number;
  hintLevel: number;
  hintWord: string;
  lastResult: ChallengeResult | null;
  feedback: Feedback | null;
  floorStats: { points: number; words: string[]; mistakes: number };
  floorSummary: FloorSummary | null;
  stats: RunStats;
  usedKeys: string[];
  usedSeeds: string[];
  /** Records broken this run; filled in by the engine after saving. */
  newRecords: string[];
}

export interface GameState {
  phase: Phase;
  pausedFrom: Phase | null;
  run: RunState | null;
}
