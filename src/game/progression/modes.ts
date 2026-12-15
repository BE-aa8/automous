export type ModeId = 'library' | 'endless' | 'daily' | 'timeTrial';
export type FutureModeId = 'survival' | 'multiplayer';

export interface ModeDefinition {
  id: ModeId | FutureModeId;
  name: string;
  tagline: string;
  available: boolean;
  /** Number of floors before the boss, or null for endless. */
  floors: number | null;
  hasBoss: boolean;
  /** Added to the floor number when picking difficulty, so short modes skip the warm-up. */
  difficultyOffset: number;
  /** Bonus for reaching the end of a finite mode that has no boss. */
  finishBonus: number;
}

export const MODES: readonly ModeDefinition[] = [
  {
    id: 'library',
    name: 'Library Run',
    tagline: 'Five floors, twenty-five challenges, one Head Librarian.',
    available: true,
    floors: 5,
    hasBoss: true,
    difficultyOffset: 0,
    finishBonus: 0,
  },
  {
    id: 'endless',
    name: 'Endless Stacks',
    tagline: 'The shelves never end. How high can you climb?',
    available: true,
    floors: null,
    hasBoss: false,
    difficultyOffset: 0,
    finishBonus: 0,
  },
  {
    id: 'daily',
    name: 'Daily Drive',
    tagline: 'Fifteen shelves, the same for everyone today.',
    available: true,
    floors: 3,
    hasBoss: false,
    difficultyOffset: 1,
    finishBonus: 250,
  },
  {
    id: 'timeTrial',
    name: 'Time Trial',
    tagline: 'One burning fuse. Every word adds time.',
    available: true,
    floors: null,
    hasBoss: false,
    difficultyOffset: 0,
    finishBonus: 0,
  },
];

export const isModeId = (id: string): id is ModeId => id === 'library' || id === 'endless' || id === 'daily' || id === 'timeTrial';

export function getMode(id: ModeId): ModeDefinition {
  return MODES.find((m) => m.id === id)!;
}
