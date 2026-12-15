export type ModeId = 'library' | 'endless';
export type FutureModeId = 'daily' | 'timeTrial' | 'survival' | 'multiplayer';

export interface ModeDefinition {
  id: ModeId | FutureModeId;
  name: string;
  tagline: string;
  available: boolean;
  /** Number of floors before the boss, or null for endless. */
  floors: number | null;
  hasBoss: boolean;
  /** Future modes such as Daily Drive derive a deterministic seed here. */
  seedFor?: (date: Date) => number;
}

export const MODES: readonly ModeDefinition[] = [
  {
    id: 'library',
    name: 'Library Run',
    tagline: 'Five floors, twenty-five challenges, one Head Librarian.',
    available: true,
    floors: 5,
    hasBoss: true,
  },
  {
    id: 'endless',
    name: 'Endless Stacks',
    tagline: 'The shelves never end. How high can you climb?',
    available: true,
    floors: null,
    hasBoss: false,
  },
  { id: 'daily', name: 'Daily Drive', tagline: 'Same shelves for everyone, every day.', available: false, floors: 3, hasBoss: false },
  { id: 'timeTrial', name: 'Time Trial', tagline: 'One long fuse. Spell fast.', available: false, floors: null, hasBoss: false },
];

export function getMode(id: ModeId): ModeDefinition {
  return MODES.find((m) => m.id === id)!;
}
