import type { ModeId } from '../../game/progression/modes';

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
  onScreenKeyboard: OnScreenKeyboard;
  carColor: CarColor;
}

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
  settings: Settings;
}

export const STORAGE_KEY = 'automous.save.v1';

const emptyRecords = (): ModeRecords => ({ bestScore: 0, highestFloor: 0, gamesPlayed: 0 });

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
    onScreenKeyboard: 'auto',
    carColor: 'red',
  };
}

export function defaultSave(): SaveData {
  return {
    version: 1,
    records: { library: emptyRecords(), endless: emptyRecords() },
    totalWords: 0,
    longestWord: '',
    bestWord: null,
    bestCombo: 0,
    gamesPlayed: 0,
    gamesWon: 0,
    unlockedCars: ['red'],
    tutorialSeen: false,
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
    records: { library: rec('library'), endless: rec('endless') },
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
    settings: {
      sfxVolume: num(s.sfxVolume, d.settings.sfxVolume, 0, 1),
      musicVolume: num(s.musicVolume, d.settings.musicVolume, 0, 1),
      sfxEnabled: bool(s.sfxEnabled, d.settings.sfxEnabled),
      musicEnabled: bool(s.musicEnabled, d.settings.musicEnabled),
      reducedMotion: bool(s.reducedMotion, d.settings.reducedMotion),
      onScreenKeyboard: (['auto', 'always', 'never'] as const).includes(s.onScreenKeyboard as OnScreenKeyboard)
        ? (s.onScreenKeyboard as OnScreenKeyboard)
        : 'auto',
      carColor: CARS.includes(s.carColor as CarColor) ? (s.carColor as CarColor) : 'red',
    },
  };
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
export function recordRun(save: SaveData, run: RunSummary): { save: SaveData; newRecords: RecordKey[]; unlocked: CarColor[] } {
  const next: SaveData = structuredClone(save);
  const newRecords: RecordKey[] = [];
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
  next.gamesPlayed += 1;
  if (run.victory) next.gamesWon += 1;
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
  if (run.victory) unlock('gold');
  return { save: next, newRecords, unlocked };
}
