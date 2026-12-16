import type { ModeId } from '../../game/progression/modes';
import type { TrailMark } from '../../types/game';
import { daysBetween } from '../../utils/daily';
import { newStamps, STAMP_IDS } from '../../game/progression/stamps';
import { addToJournal, lettersCovered, sanitizeJournal, type Journal } from './journal';

/** Everything persisted in localStorage. Versioned so it can be migrated. */
export interface ModeRecords {
  bestScore: number;
  highestFloor: number;
  gamesPlayed: number;
}

export type CarColor = 'red' | 'mint' | 'midnight' | 'gold';
export type OnScreenKeyboard = 'auto' | 'always' | 'never';

export interface Settings {
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxEnabled: boolean;
  musicEnabled: boolean;
  reducedMotion: boolean;
  /** Blue/orange in place of green/red, for red-green colour blindness. */
  colorblind: boolean;
  /** Race a ghost car on the Daily Drive. */
  ghostCar: boolean;
  onScreenKeyboard: OnScreenKeyboard;
  carColor: CarColor;
}

/** One day's official Daily Drive result. The trail is a compact string:
 * one character per challenge (c = clean, s = solved, m = missed), with
 * '|' between floors. */
export interface DailyResult {
  score: number;
  cleared: boolean;
  words: number;
  trail: string;
  hearts: number;
  /** Active time per shelf in tenths of a second, comma separated ('' if not recorded). */
  splits: string;
}

export interface DailyRecords {
  /** Date key of the last official attempt that was started. */
  lastStarted: string;
  /** Date key of the last official attempt that finished. */
  lastPlayed: string;
  streak: number;
  bestStreak: number;
  played: number;
  cleared: number;
  /** Recent results by date key (most recent ~60 kept). */
  results: Record<string, DailyResult>;
}

export const DAILY_HISTORY_LIMIT = 60;

export interface SaveData {
  version: 1;
  records: Record<ModeId, ModeRecords>;
  totalWords: number;
  longestWord: string;
  bestWord: { word: string; points: number } | null;
  bestCombo: number;
  gamesPlayed: number;
  gamesWon: number;
  unlockedCars: CarColor[];
  tutorialSeen: boolean;
  daily: DailyRecords;
  /** Modes whose first-time intro card has been shown. */
  modesSeen: Partial<Record<ModeId, boolean>>;
  /** Earned library-card stamps: id -> date key earned. */
  stamps: Record<string, string>;
  /** Every distinct word driven (see journal.ts). */
  journal: Journal;
  settings: Settings;
}

export const STORAGE_KEY = 'automous.save.v1';

const emptyRecords = (): ModeRecords => ({ bestScore: 0, highestFloor: 0, gamesPlayed: 0 });
export const emptyDaily = (): DailyRecords => ({
  lastStarted: '',
  lastPlayed: '',
  streak: 0,
  bestStreak: 0,
  played: 0,
  cleared: 0,
  results: {},
});

export function defaultSettings(): Settings {
  const prefersReduced =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  return {
    sfxVolume: 0.7,
    musicVolume: 0.45,
    sfxEnabled: true,
    musicEnabled: true,
    reducedMotion: prefersReduced,
    colorblind: false,
    ghostCar: true,
    onScreenKeyboard: 'auto',
    carColor: 'red',
  };
}

export function defaultSave(): SaveData {
  return {
    version: 1,
    records: { library: emptyRecords(), endless: emptyRecords(), daily: emptyRecords(), timeTrial: emptyRecords() },
    totalWords: 0,
    longestWord: '',
    bestWord: null,
    bestCombo: 0,
    gamesPlayed: 0,
    gamesWon: 0,
    unlockedCars: ['red'],
    tutorialSeen: false,
    daily: emptyDaily(),
    modesSeen: {},
    stamps: {},
    journal: {},
    settings: defaultSettings(),
  };
}

const num = (v: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
const CARS: CarColor[] = ['red', 'mint', 'midnight', 'gold'];

/** Defensive parse: any missing or corrupted field falls back to its default. */
export function sanitizeSave(raw: unknown): SaveData {
  const save = sanitizeFields(raw);
  // Saves from before the journal: start it with the words the records kept.
  if (raw && typeof raw === 'object' && !('journal' in raw)) {
    for (const w of [save.bestWord?.word, save.longestWord]) {
      const word = w?.toLowerCase();
      if (word && /^[a-z]{2,24}$/.test(word) && !save.journal[word]) {
        save.journal[word] = { n: 1, best: save.bestWord && save.bestWord.word === w ? save.bestWord.points : 0, first: '', last: '' };
      }
    }
  }
  return save;
}

function sanitizeFields(raw: unknown): SaveData {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  const o = raw as Record<string, unknown>;
  const recs = (o.records ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const rec = (m: ModeId): ModeRecords => ({
    bestScore: num(recs[m]?.bestScore, 0),
    highestFloor: num(recs[m]?.highestFloor, 0),
    gamesPlayed: num(recs[m]?.gamesPlayed, 0),
  });
  const s = (o.settings ?? {}) as Record<string, unknown>;
  const bw = o.bestWord as Record<string, unknown> | null | undefined;
  return {
    version: 1,
    records: { library: rec('library'), endless: rec('endless'), daily: rec('daily'), timeTrial: rec('timeTrial') },
    totalWords: num(o.totalWords, 0),
    longestWord: str(o.longestWord, ''),
    bestWord: bw && typeof bw.word === 'string' ? { word: bw.word, points: num(bw.points, 0) } : null,
    bestCombo: num(o.bestCombo, 0),
    gamesPlayed: num(o.gamesPlayed, 0),
    gamesWon: num(o.gamesWon, 0),
    unlockedCars: Array.isArray(o.unlockedCars)
      ? [...new Set(['red', ...o.unlockedCars.filter((c): c is CarColor => CARS.includes(c as CarColor))])] as CarColor[]
      : ['red'],
    tutorialSeen: bool(o.tutorialSeen, false),
    daily: sanitizeDaily(o.daily),
    modesSeen: sanitizeModesSeen(o.modesSeen),
    stamps: sanitizeStamps(o.stamps),
    journal: sanitizeJournal(o.journal),
    settings: {
      sfxVolume: num(s.sfxVolume, d.settings.sfxVolume, 0, 1),
      musicVolume: num(s.musicVolume, d.settings.musicVolume, 0, 1),
      sfxEnabled: bool(s.sfxEnabled, d.settings.sfxEnabled),
      musicEnabled: bool(s.musicEnabled, d.settings.musicEnabled),
      reducedMotion: bool(s.reducedMotion, d.settings.reducedMotion),
      colorblind: bool(s.colorblind, d.settings.colorblind),
      ghostCar: bool(s.ghostCar, d.settings.ghostCar),
      onScreenKeyboard: (['auto', 'always', 'never'] as const).includes(s.onScreenKeyboard as OnScreenKeyboard)
        ? (s.onScreenKeyboard as OnScreenKeyboard)
        : 'auto',
      carColor: CARS.includes(s.carColor as CarColor) ? (s.carColor as CarColor) : 'red',
    },
  };
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const TRAIL = /^[csm|]{0,64}$/;

function sanitizeDaily(raw: unknown): DailyRecords {
  const d = emptyDaily();
  if (!raw || typeof raw !== 'object') return d;
  const o = raw as Record<string, unknown>;
  const key = (v: unknown) => (typeof v === 'string' && DATE_KEY.test(v) ? v : '');
  const results: Record<string, DailyResult> = {};
  const rawResults = (o.results ?? {}) as Record<string, Record<string, unknown> | undefined>;
  if (rawResults && typeof rawResults === 'object') {
    for (const [k, v] of Object.entries(rawResults)) {
      if (!DATE_KEY.test(k) || !v || typeof v !== 'object') continue;
      results[k] = {
        score: num(v.score, 0),
        cleared: bool(v.cleared, false),
        words: num(v.words, 0),
        trail: typeof v.trail === 'string' && TRAIL.test(v.trail) ? v.trail : '',
        hearts: num(v.hearts, 0, 0, 9),
        splits: typeof v.splits === 'string' && SPLITS.test(v.splits) ? v.splits : '',
      };
    }
  }
  return {
    lastStarted: key(o.lastStarted),
    lastPlayed: key(o.lastPlayed),
    streak: num(o.streak, 0),
    bestStreak: num(o.bestStreak, 0),
    played: num(o.played, 0),
    cleared: num(o.cleared, 0),
    results,
  };
}

function sanitizeModesSeen(raw: unknown): Partial<Record<ModeId, boolean>> {
  const out: Partial<Record<ModeId, boolean>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const m of ['library', 'endless', 'daily', 'timeTrial'] as const) {
    if ((raw as Record<string, unknown>)[m] === true) out[m] = true;
  }
  return out;
}

function sanitizeStamps(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, when] of Object.entries(raw as Record<string, unknown>)) {
    if (STAMP_IDS.includes(id) && typeof when === 'string' && (when === '' || DATE_KEY.test(when))) out[id] = when;
  }
  return out;
}

/** Up to 64 shelves of up to 9999.9 seconds each. */
const SPLITS = /^\d{1,5}(,\d{1,5}){0,63}$/;

/** Ghost splits <-> the compact save form: tenths of a second, comma separated. */
export function encodeSplits(splits: readonly number[]): string {
  return splits.map((ms) => Math.min(99999, Math.max(1, Math.round(ms / 100)))).join(',');
}
export function decodeSplits(text: string): number[] {
  return text ? text.split(',').map((n) => Number(n) * 100) : [];
}

const MARK_CHAR: Record<TrailMark, string> = { clean: 'c', solved: 's', missed: 'm' };

/** Compact trail string: one char per challenge, '|' between floors. */
export function encodeTrail(trail: { floor: number; mark: TrailMark }[]): string {
  let out = '';
  trail.forEach((t, i) => {
    if (i > 0 && trail[i - 1].floor !== t.floor) out += '|';
    out += MARK_CHAR[t.mark];
  });
  return out;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null; // e.g. privacy mode
  }
}

export function loadSave(storage: StorageLike | null = defaultStorage()): SaveData {
  if (!storage) return defaultSave();
  try {
    const text = storage.getItem(STORAGE_KEY);
    return text ? sanitizeSave(JSON.parse(text)) : defaultSave();
  } catch {
    return defaultSave();
  }
}

export function writeSave(data: SaveData, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false; // quota exceeded / blocked: the game keeps working
  }
}

export function clearSave(storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export interface RunSummary {
  mode: ModeId;
  /** Practice runs update lifetime totals but never mode records or the daily streak. */
  practice?: boolean;
  dailyKey?: string | null;
  trail?: { floor: number; mark: TrailMark; ms?: number }[];
  hearts?: number;
  itemsUsed?: number;
  perfectFloors?: number;
  /** Date key used to stamp newly earned stamps (defaults to the daily key or ''). */
  today?: string;
  score: number;
  highestFloor: number;
  words: { word: string; points: number }[];
  bestCombo: number;
  victory: boolean;
}

export const RECORD_LABELS = {
  bestScore: 'Best score',
  highestFloor: 'Highest floor',
  longestWord: 'Longest word',
  bestWord: 'Best word',
  bestCombo: 'Best combo',
  dailyStreak: 'Daily streak',
} as const;
export type RecordKey = keyof typeof RECORD_LABELS;

export interface CarUnlock {
  color: CarColor;
  label: string;
  requirement: string;
}

export const CAR_UNLOCKS: readonly CarUnlock[] = [
  { color: 'red', label: 'Classic Red', requirement: 'Your trusty roadster' },
  { color: 'mint', label: 'Mint Cruiser', requirement: 'Reach floor 3' },
  { color: 'midnight', label: 'Midnight Edition', requirement: 'Reach floor 7 in Endless Stacks' },
  { color: 'gold', label: 'Golden Bookend', requirement: 'Defeat the Head Librarian' },
];

/** Merges a finished run into the save. Returns the new save, the records
 * that were broken, and any newly unlocked cosmetics. */
export function recordRun(
  save: SaveData,
  run: RunSummary,
): { save: SaveData; newRecords: RecordKey[]; unlocked: CarColor[]; stamps: string[]; newWords: string[] } {
  const next: SaveData = structuredClone(save);
  const newRecords: RecordKey[] = [];
  // A day's Daily Drive is only ever scored once, whatever the caller says.
  const repeatDaily = run.mode === 'daily' && !!run.dailyKey && !!next.daily.results[run.dailyKey];
  if (!run.practice && !repeatDaily) {
    const rec = next.records[run.mode];
    rec.gamesPlayed += 1;
    if (run.score > rec.bestScore && run.score > 0) {
      rec.bestScore = run.score;
      newRecords.push('bestScore');
    }
    if (run.highestFloor > rec.highestFloor) {
      if (rec.highestFloor > 0) newRecords.push('highestFloor');
      rec.highestFloor = run.highestFloor;
    }
    if (run.mode === 'daily' && run.dailyKey && recordDaily(next.daily, run)) newRecords.push('dailyStreak');
  }
  next.gamesPlayed += 1;
  if (run.victory && run.mode === 'library') next.gamesWon += 1;
  next.totalWords += run.words.length;
  for (const w of run.words) {
    if (w.word.length > next.longestWord.length) {
      next.longestWord = w.word;
      if (!newRecords.includes('longestWord')) newRecords.push('longestWord');
    }
    if (!next.bestWord || w.points > next.bestWord.points) {
      next.bestWord = { word: w.word, points: w.points };
      if (!newRecords.includes('bestWord')) newRecords.push('bestWord');
    }
  }
  if (run.bestCombo > next.bestCombo) {
    next.bestCombo = run.bestCombo;
    newRecords.push('bestCombo');
  }
  const unlocked: CarColor[] = [];
  const unlock = (c: CarColor) => {
    if (!next.unlockedCars.includes(c)) {
      next.unlockedCars.push(c);
      unlocked.push(c);
    }
  };
  if (run.highestFloor >= 3) unlock('mint');
  if (run.mode === 'endless' && run.highestFloor >= 7) unlock('midnight');
  if (run.victory && run.mode === 'library') unlock('gold');

  const today = run.today ?? run.dailyKey ?? '';
  const newWords = addToJournal(next.journal, run.words, today);
  const stamps = newStamps(
    {
      mode: run.mode,
      practice: !!run.practice,
      victory: run.victory,
      hearts: run.hearts ?? 0,
      highestFloor: run.highestFloor,
      bestCombo: run.bestCombo,
      words: run.words,
      trail: run.trail ?? [],
      itemsUsed: run.itemsUsed ?? 0,
      perfectFloors: run.perfectFloors ?? 0,
    },
    {
      totalWords: next.totalWords,
      dailyStreak: next.daily.streak,
      journalWords: Object.keys(next.journal).length,
      journalLetters: lettersCovered(next.journal),
    },
    next.stamps,
  );
  for (const id of stamps) next.stamps[id] = today;
  return { save: next, newRecords, unlocked, stamps, newWords };
}

/** Folds an official daily result into the daily records. Returns true when
 * the streak beat the previous best. Mutates `daily`. */
function recordDaily(daily: DailyRecords, run: RunSummary): boolean {
  const key = run.dailyKey!;
  daily.results[key] = {
    score: run.score,
    cleared: run.victory,
    words: run.words.length,
    trail: encodeTrail(run.trail ?? []),
    hearts: run.hearts ?? 0,
    splits: encodeSplits((run.trail ?? []).map((t) => t.ms ?? 0)),
  };
  // Keep only the most recent results.
  const keys = Object.keys(daily.results).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - DAILY_HISTORY_LIMIT))) delete daily.results[k];

  daily.streak = daily.lastPlayed && daysBetween(daily.lastPlayed, key) === 1 ? daily.streak + 1 : 1;
  daily.lastPlayed = key;
  daily.played += 1;
  if (run.victory) daily.cleared += 1;
  const beat = daily.streak > daily.bestStreak && daily.bestStreak > 0;
  daily.bestStreak = Math.max(daily.bestStreak, daily.streak);
  return beat;
}

/** The current streak as the player would see it today: a streak only
 * survives if yesterday (or today) was played. */
export function liveDailyStreak(daily: DailyRecords, today: string): number {
  if (!daily.lastPlayed) return 0;
  const gap = daysBetween(daily.lastPlayed, today);
  return gap <= 1 ? daily.streak : 0;
}

/** Today's official status for the daily. */
export function dailyStatus(daily: DailyRecords, today: string): 'fresh' | 'done' | 'abandoned' {
  if (daily.results[today]) return 'done';
  if (daily.lastStarted === today) return 'abandoned';
  return 'fresh';
}
