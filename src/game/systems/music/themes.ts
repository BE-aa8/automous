/**
 * Music for every floor, written as plain data so it is easy to read, tweak
 * and test. Each theme is a short loop: one chord per bar, a melody in note
 * names (one token per eighth note), and bass, comping, arpeggio and drum
 * patterns. The sequencer (sequencer.ts) turns them into sound.
 *
 * Notation
 *   melody  "E5 . G5 - | ..."   note, '.' rest, '-' hold the previous note;
 *                               8 tokens (eighths) per bar, '|' between bars
 *   bass    "R . 5 . 8 - 3 ."   chord root, 3rd, 5th, 7th, octave; same grid
 *   rhythms "x..o x... ...."    16 steps (sixteenths): x hit, o soft hit
 *   arp     "0 1 2 1 ..."       16 steps of chord-tone indexes, '.' rest
 */

export type Voice = 'keys' | 'musicbox' | 'marimba' | 'pluck' | 'flute' | 'pad' | 'bell' | 'organ' | 'stab';
export type DrumKind = 'snare' | 'brush' | 'clap' | 'rim' | 'shaker';

export interface MusicTheme {
  id: string;
  /** A name for the tune, shown nowhere but handy in tests and previews. */
  title: string;
  tempo: number;
  /** 0 = straight; ~0.2 = lazy swing on the off-beat eighths. */
  swing: number;
  /** One chord symbol per bar, e.g. "Fmaj7", "C#m7b5", "G/B" is not supported. */
  chords: string[];
  melody?: { voice: Voice; notes: string; vol: number; /** Rest the melody every Nth time round. */ restEvery?: number };
  arp?: { voice: Voice; pattern: string; octave: number; vol: number };
  comp?: { voice: Voice; rhythm: string; /** Note length in sixteenths. */ len: number; octave: number; vol: number };
  bass: { voice: 'sub' | 'saw'; pattern: string; vol: number };
  drums: {
    kick?: string;
    snare?: string;
    snareKind?: DrumKind;
    hat?: string;
    perc?: string;
    percKind?: DrumKind;
    /** A little snare run into the top of the loop. */
    fill?: boolean;
  };
  /** Low-pass cutoff on the whole mix: lower is darker and further away. */
  filterHz: number;
  /** Echo on the melody, arpeggio and comping. */
  echo: { steps: number; feedback: number; mix: number };
  /** Vinyl crackle level (0 for none). */
  crackle: number;
}

/* ------------------------------------------------------------------ */
/* The tunes                                                           */
/* ------------------------------------------------------------------ */

/** Floor 1, Children's Corner: a bouncy music-box tune in C. */
const CRAYON_ROADS: MusicTheme = {
  id: 'floor1',
  title: 'Crayon Roads',
  tempo: 98,
  swing: 0.14,
  chords: ['C', 'Am', 'F', 'G7'],
  melody: {
    voice: 'musicbox',
    vol: 0.07,
    restEvery: 4,
    notes: `
      E5 . G5 . C6 . G5 . | A5 . G5 E5 - . C5 . | F5 . A5 . C6 . A5 G5 | G5 - F5 . D5 . B4 . |
      E5 . G5 . C6 . D6 . | E6 - D6 C6 A5 . . . | F5 A5 C6 A5 G5 . E5 . | D5 . G5 . C5 - - . `,
  },
  comp: { voice: 'marimba', rhythm: 'x.....x...x.....', len: 3, octave: 0, vol: 0.035 },
  bass: { voice: 'sub', pattern: 'R . 5 . R . 5 .', vol: 0.15 },
  drums: {
    kick: 'x.....x.x.......',
    snare: '....x.......x...',
    snareKind: 'clap',
    hat: '..o...o...o...o.',
    perc: 'o.o.o.o.o.o.o.o.',
    percKind: 'shaker',
    fill: true,
  },
  filterHz: 4600,
  echo: { steps: 3, feedback: 0.22, mix: 0.12 },
  crackle: 0,
};

/** Floor 2, The Reading Room: the cozy lo-fi loop, soft keys and brushes. */
const GREEN_LAMPS: MusicTheme = {
  id: 'floor2',
  title: 'Green Lamps',
  tempo: 76,
  swing: 0.2,
  chords: ['Fmaj7', 'Em7', 'Dm7', 'Cmaj7'],
  melody: {
    voice: 'keys',
    vol: 0.04,
    restEvery: 3,
    notes: `
      A5 . . G5 - . E5 . | . . D5 . E5 . G5 - | F5 . . E5 . D5 C5 . | E5 - - . . . . . |
      C6 . . A5 - . G5 . | . . B5 . A5 . G5 - | A5 . . G5 . E5 D5 . | C5 - - . . . . . `,
  },
  comp: { voice: 'keys', rhythm: 'x...............', len: 15, octave: 1, vol: 0.045 },
  bass: { voice: 'sub', pattern: 'R . . . 5 . . .', vol: 0.16 },
  drums: {
    kick: 'x.........x.....',
    snare: '....x.......x...',
    snareKind: 'brush',
    hat: 'o.o.o.o.o.o.o.o.',
  },
  filterHz: 2200,
  echo: { steps: 3, feedback: 0.25, mix: 0.14 },
  crackle: 0.006,
};

/** Floor 3, The Reference Wing: a stately harpsichord piece in D minor. */
const LADDERS_AND_GLOBES: MusicTheme = {
  id: 'floor3',
  title: 'Ladders & Globes',
  tempo: 88,
  swing: 0,
  chords: ['Dm', 'Gm', 'C', 'F', 'Bb', 'Gm', 'A7', 'Dm'],
  melody: {
    voice: 'flute',
    vol: 0.045,
    restEvery: 3,
    notes: `
      A5 - - . F5 . D5 . | G5 - - . A5 . Bb5 . | C6 - Bb5 . A5 . G5 . | A5 - - - . . . . |
      D6 - - . C6 . Bb5 . | Bb5 - A5 . G5 . F5 . | E5 - - . G5 . C#6 . | D6 - - - . . . . `,
  },
  arp: { voice: 'pluck', pattern: '0 1 2 1 3 1 2 1 0 1 2 1 3 2 1 2', octave: 1, vol: 0.035 },
  bass: { voice: 'sub', pattern: 'R . R . 5 . 5 .', vol: 0.14 },
  drums: {
    kick: 'x.......o.......',
    hat: '....o.......o...',
    perc: '..o...o...o...o.',
    percKind: 'rim',
  },
  filterHz: 3400,
  echo: { steps: 2, feedback: 0.2, mix: 0.16 },
  crackle: 0.003,
};

/** Floor 4, The Forbidden Archives: candlelit and a little spooky, in A minor. */
const CHAINED_BOOKS: MusicTheme = {
  id: 'floor4',
  title: 'Chained Books',
  tempo: 66,
  swing: 0.1,
  chords: ['Am', 'F', 'Dm', 'E7'],
  melody: {
    voice: 'bell',
    vol: 0.05,
    restEvery: 3,
    notes: `
      E5 - - - . . C5 . | A4 - - . . . . . | D5 - F5 - E5 - D5 . | G#4 - - - B4 - - . |
      E5 - - - . . A5 . | C6 - - . B5 . A5 . | F5 - - - E5 - D5 . | E5 - - - - - - . `,
  },
  comp: { voice: 'pad', rhythm: 'x...............', len: 16, octave: 0, vol: 0.036 },
  bass: { voice: 'sub', pattern: 'R - - - . . R .', vol: 0.15 },
  drums: {
    kick: 'x..x............',
    snare: '........o.......',
    snareKind: 'rim',
    hat: '..o...o...o...o.',
  },
  filterHz: 1400,
  echo: { steps: 6, feedback: 0.45, mix: 0.3 },
  crackle: 0.01,
};

/** Floor 5, The Infinite Stacks: dreamy Lydian pads and starry bells. */
const SHELVES_MEET_STARS: MusicTheme = {
  id: 'floor5',
  title: 'Where Shelves Meet Stars',
  tempo: 82,
  swing: 0,
  chords: ['Fmaj7', 'G6', 'Em7', 'Am9'],
  melody: {
    voice: 'flute',
    vol: 0.04,
    restEvery: 3,
    notes: `
      C6 - - - B5 - G5 - | A5 - - - - - . . | G5 - - - E5 - B5 - | A5 - - - - - - . |
      E6 - - - D6 - C6 - | B5 - - - G5 - A5 - | B5 - - - - - G5 - | E5 - - - - - - . `,
  },
  arp: { voice: 'musicbox', pattern: '0 2 1 3 2 4 3 1 0 2 1 3 . 4 . 2', octave: 2, vol: 0.017 },
  comp: { voice: 'pad', rhythm: 'x...............', len: 16, octave: 0, vol: 0.026 },
  bass: { voice: 'sub', pattern: 'R - - - 5 - - -', vol: 0.13 },
  drums: {
    kick: 'x...........o...',
    hat: '..o...o...o...o.',
  },
  filterHz: 3800,
  echo: { steps: 3, feedback: 0.45, mix: 0.26 },
  crackle: 0,
};

/** The Head Librarian: urgent, driving, still a bit cheeky. */
const OVERDUE: MusicTheme = {
  id: 'boss',
  title: 'Overdue!',
  tempo: 112,
  swing: 0,
  chords: ['Am', 'F', 'G', 'E7'],
  melody: {
    voice: 'organ',
    vol: 0.035,
    restEvery: 4,
    notes: `
      A5 . C6 . E6 . D6 C6 | C6 . A5 . F5 . A5 . | B5 . D6 . G6 . F6 E6 | G#5 - - . B5 . E6 . |
      A5 . C6 . E6 . A6 . | F6 - E6 . C6 . A5 . | G5 . B5 . D6 . F6 . | E6 - - - G#5 - B5 . `,
  },
  comp: { voice: 'stab', rhythm: 'x..x..x...x..x..', len: 1, octave: 1, vol: 0.03 },
  bass: { voice: 'saw', pattern: 'R R 8 R R R 8 R', vol: 0.11 },
  drums: {
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    snareKind: 'snare',
    hat: 'x.o.x.o.x.o.x.o.',
    fill: true,
  },
  filterHz: 4200,
  echo: { steps: 3, feedback: 0.15, mix: 0.08 },
  crackle: 0,
};

/** Main menu: library hours, just keys and a soft pulse. */
const LIBRARY_HOURS: MusicTheme = {
  id: 'menu',
  title: 'Library Hours',
  tempo: 72,
  swing: 0.18,
  chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
  melody: {
    voice: 'keys',
    vol: 0.035,
    restEvery: 2,
    notes: `
      G5 - - . E5 . . . | . . C5 . E5 . A5 - | A5 . . G5 - . F5 . | D5 - - . . . . . `,
  },
  comp: { voice: 'keys', rhythm: 'x.......x.......', len: 7, octave: 1, vol: 0.04 },
  bass: { voice: 'sub', pattern: 'R . . . . . . .', vol: 0.13 },
  drums: {
    kick: 'x...............',
    hat: '....o.......o...',
  },
  filterHz: 2000,
  echo: { steps: 3, feedback: 0.3, mix: 0.16 },
  crackle: 0.006,
};

export const FLOOR_THEMES: readonly MusicTheme[] = [CRAYON_ROADS, GREEN_LAMPS, LADDERS_AND_GLOBES, CHAINED_BOOKS, SHELVES_MEET_STARS];
export const BOSS_THEME = OVERDUE;
export const MENU_THEME = LIBRARY_HOURS;
export const ALL_THEMES: readonly MusicTheme[] = [...FLOOR_THEMES, BOSS_THEME, MENU_THEME];

/** A floor's theme. Endless floors past 5 cycle round again, a touch faster each lap. */
export function floorTheme(floor: number): MusicTheme {
  const i = Math.max(0, floor - 1);
  const base = FLOOR_THEMES[i % FLOOR_THEMES.length];
  const lap = Math.floor(i / FLOOR_THEMES.length);
  return lap === 0 ? base : { ...base, id: `${base.id}+${lap}`, tempo: base.tempo + Math.min(12, lap * 4) };
}

/* ------------------------------------------------------------------ */
/* Notation parsers                                                    */
/* ------------------------------------------------------------------ */

const PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C4" is middle C (60). Accepts sharps and flats: "C#5", "Bb4". */
export function noteToMidi(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`Bad note "${name}"`);
  return 12 * (Number(m[3]) + 1) + PITCH[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '9': [0, 4, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  m9: [0, 3, 7, 10, 14],
  add9: [0, 4, 7, 14],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  dim: [0, 3, 6],
  m7b5: [0, 3, 6, 10],
};

/** Chord tones as MIDI notes, root in the octave below middle C (48–59). */
export function chordNotes(symbol: string): number[] {
  const m = /^([A-G])(#|b)?(.*)$/.exec(symbol);
  if (!m || !(m[3] in QUALITIES)) throw new Error(`Bad chord "${symbol}"`);
  const root = 48 + ((PITCH[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12);
  return QUALITIES[m[3]].map((i) => root + i);
}

export interface NoteEvent {
  /** Sixteenth-note step from the start of the phrase. */
  step: number;
  midi: number;
  /** Length in sixteenths. */
  len: number;
}

const bars = (text: string) =>
  text
    .split('|')
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => b.split(/\s+/));

/** Melody string → note events. Throws on a bar without exactly 8 tokens. */
export function parseMelody(text: string): { events: NoteEvent[]; bars: number } {
  const all = bars(text);
  const events: NoteEvent[] = [];
  all.forEach((tokens, b) => {
    if (tokens.length !== 8) throw new Error(`Melody bar ${b + 1} has ${tokens.length} eighths, not 8`);
    tokens.forEach((tok, i) => {
      const step = (b * 8 + i) * 2;
      if (tok === '.') return;
      if (tok === '-') {
        const last = events[events.length - 1];
        if (last && last.step + last.len === step) last.len += 2;
        return;
      }
      events.push({ step, midi: noteToMidi(tok), len: 2 });
    });
  });
  return { events, bars: all.length };
}

export type BassDegree = 'R' | '3' | '5' | '7' | '8';

/** One bar of bass: eighth-note tokens → events with chord degrees. */
export function parseBass(pattern: string): { step: number; degree: BassDegree; len: number }[] {
  const tokens = pattern.trim().split(/\s+/);
  if (tokens.length !== 8) throw new Error(`Bass pattern needs 8 eighths, got ${tokens.length}`);
  const out: { step: number; degree: BassDegree; len: number }[] = [];
  tokens.forEach((tok, i) => {
    if (tok === '.') return;
    if (tok === '-') {
      const last = out[out.length - 1];
      if (last && last.step + last.len === i * 2) last.len += 2;
      return;
    }
    if (!['R', '3', '5', '7', '8'].includes(tok)) throw new Error(`Bad bass token "${tok}"`);
    out.push({ step: i * 2, degree: tok as BassDegree, len: 2 });
  });
  return out;
}

/** A 16-step rhythm → velocity per step (1 hit, 0.5 soft, 0 none). */
export function parseRhythm(pattern: string): number[] {
  const steps = pattern.replace(/\s+/g, '').split('');
  if (steps.length !== 16) throw new Error(`Rhythm needs 16 steps, got ${steps.length}: "${pattern}"`);
  return steps.map((c) => {
    if (c === 'x') return 1;
    if (c === 'o') return 0.5;
    if (c === '.') return 0;
    throw new Error(`Bad rhythm step "${c}"`);
  });
}

/** 16 arpeggio steps → chord-tone index per step (null = rest). */
export function parseArp(pattern: string): (number | null)[] {
  const tokens = pattern.trim().split(/\s+/);
  if (tokens.length !== 16) throw new Error(`Arpeggio needs 16 steps, got ${tokens.length}`);
  return tokens.map((t) => {
    if (t === '.') return null;
    const n = Number(t);
    if (!Number.isInteger(n) || n < 0) throw new Error(`Bad arpeggio step "${t}"`);
    return n;
  });
}

/** Bass degree → MIDI note for a chord, in the bass register. */
export function bassNote(chord: number[], degree: BassDegree): number {
  const root = chord[0] - 12;
  switch (degree) {
    case 'R':
      return root;
    case '3':
      return chord[1] - 12;
    case '5':
      return chord[2] - 12;
    case '7':
      return (chord[3] ?? chord[0] + 10) - 12;
    case '8':
      return root + 12;
  }
}

/** Chord tone `i` of a chord, climbing octaves past the top tone. */
export function chordTone(chord: number[], i: number): number {
  return chord[i % chord.length] + 12 * Math.floor(i / chord.length);
}
