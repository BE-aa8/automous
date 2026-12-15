import type { IconName } from '../../components/PixelIcon';
import type { ModeId } from './modes';
import type { TrailMark } from '../../types/game';

/**
 * Library-card stamps: achievements earned through play. Each one is a pure
 * check over the finished run and the updated save, so they are easy to test
 * and never depend on timing.
 */
export interface StampRun {
  mode: ModeId;
  practice: boolean;
  victory: boolean;
  hearts: number;
  highestFloor: number;
  bestCombo: number;
  words: { word: string; points: number }[];
  trail: { mark: TrailMark }[];
  itemsUsed: number;
  perfectFloors: number;
}

export interface StampTotals {
  totalWords: number;
  dailyStreak: number;
  /** Distinct words in the journal. */
  journalWords: number;
  /** Distinct first letters among journal words. */
  journalLetters: number;
}

export interface StampDef {
  id: string;
  name: string;
  description: string;
  icon: IconName;
  earned: (run: StampRun, totals: StampTotals) => boolean;
}

const hasRare = (w: string) => /[qxzj]/.test(w);

export const STAMPS: readonly StampDef[] = [
  { id: 'firstWord', name: 'First Edition', description: 'Solve your first shelf.', icon: 'dictionary', earned: (r) => r.words.length > 0 },
  { id: 'rare', name: 'Quill & Quartz', description: 'Drive a word with Q, X, Z or J.', icon: 'star', earned: (r) => r.words.some((w) => hasRare(w.word)) },
  { id: 'long9', name: 'Long Haul', description: 'Drive a word of 9 letters or more.', icon: 'nitro', earned: (r) => r.words.some((w) => w.word.length >= 9) },
  { id: 'bigWord', name: 'Showstopper', description: 'Score 300 points with a single word.', icon: 'flame', earned: (r) => r.words.some((w) => w.points >= 300) },
  { id: 'combo5', name: 'Turbo Reader', description: 'Reach a ×5 combo (a streak of 9).', icon: 'flame', earned: (r) => r.bestCombo >= 9 },
  { id: 'perfectFloor', name: 'Spotless Shelf', description: 'Clear a floor without a single bump.', icon: 'bookmark', earned: (r) => r.perfectFloors > 0 },
  { id: 'floor3', name: 'Reference Material', description: 'Reach floor 3 in Library Run or Endless Stacks.', icon: 'star', earned: (r) => (r.mode === 'library' || r.mode === 'endless') && r.highestFloor >= 3 },
  { id: 'boss', name: 'Library Card', description: 'Defeat the Head Librarian.', icon: 'trophy', earned: (r) => r.mode === 'library' && r.victory },
  { id: 'bossFlawless', name: 'Not a Scratch', description: 'Defeat the Head Librarian with all three hearts.', icon: 'heart', earned: (r) => r.mode === 'library' && r.victory && r.hearts >= 3 },
  { id: 'noItems', name: 'Old School', description: 'Defeat the Head Librarian without using an item.', icon: 'coffee', earned: (r) => r.mode === 'library' && r.victory && r.itemsUsed === 0 },
  { id: 'endless10', name: 'Lost in the Stacks', description: 'Reach floor 10 in Endless Stacks.', icon: 'dictionary', earned: (r) => r.mode === 'endless' && r.highestFloor >= 10 },
  { id: 'daily', name: 'Daily Reader', description: 'Cross the finish line of a Daily Drive.', icon: 'star', earned: (r) => r.mode === 'daily' && r.victory && !r.practice },
  { id: 'dailyGreen', name: 'Green Grid', description: 'Finish a Daily Drive with every shelf on the first try.', icon: 'star', earned: (r) => r.mode === 'daily' && !r.practice && r.victory && r.trail.length > 0 && r.trail.every((t) => t.mark === 'clean') },
  { id: 'streak3', name: 'Regular Patron', description: 'Play the Daily Drive three days in a row.', icon: 'flame', earned: (_r, t) => t.dailyStreak >= 3 },
  { id: 'streak7', name: 'Bookworm', description: 'Play the Daily Drive seven days in a row.', icon: 'flame', earned: (_r, t) => t.dailyStreak >= 7 },
  { id: 'trial20', name: 'Speed Reader', description: 'Drive 20 words in one Time Trial.', icon: 'nitro', earned: (r) => r.mode === 'timeTrial' && r.words.length >= 20 },
  { id: 'journal100', name: 'Card Catalogue', description: 'Collect 100 different words in your journal.', icon: 'dictionary', earned: (_r, t) => t.journalWords >= 100 },
  { id: 'alphabet', name: 'Alphabet Soup', description: 'Collect words starting with 20 different letters.', icon: 'star', earned: (_r, t) => t.journalLetters >= 20 },
  { id: 'words500', name: 'Well Read', description: 'Drive 500 words in total.', icon: 'trophy', earned: (_r, t) => t.totalWords >= 500 },
];

export const STAMP_IDS = STAMPS.map((s) => s.id);

/** Ids of stamps this run earns that the player doesn't already have. */
export function newStamps(run: StampRun, totals: StampTotals, owned: Readonly<Record<string, string>>): string[] {
  return STAMPS.filter((s) => !owned[s.id] && s.earned(run, totals)).map((s) => s.id);
}

export function getStamp(id: string): StampDef | undefined {
  return STAMPS.find((s) => s.id === id);
}
