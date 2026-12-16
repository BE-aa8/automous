import { describe, expect, it } from 'vitest';
import {
  ALL_THEMES,
  BOSS_THEME,
  FLOOR_THEMES,
  MENU_THEME,
  bassNote,
  chordNotes,
  chordTone,
  floorTheme,
  noteToMidi,
  parseArp,
  parseBass,
  parseMelody,
  parseRhythm,
} from './themes';
import { parseTheme } from './sequencer';

describe('music notation', () => {
  it('reads note names', () => {
    expect(noteToMidi('C4')).toBe(60);
    expect(noteToMidi('A4')).toBe(69);
    expect(noteToMidi('C#5')).toBe(73);
    expect(noteToMidi('Bb3')).toBe(58);
    expect(() => noteToMidi('H2')).toThrow();
  });

  it('builds chords', () => {
    expect(chordNotes('C')).toEqual([48, 52, 55]);
    expect(chordNotes('Am7')).toEqual([57, 60, 64, 67]);
    expect(chordNotes('Fmaj7')).toEqual([53, 57, 60, 64]);
    expect(chordNotes('Bb')).toEqual([58, 62, 65]);
    expect(() => chordNotes('Cfoo')).toThrow();
  });

  it('parses melodies with holds and rests', () => {
    const m = parseMelody('C5 - . E5 - - G5 . | C6 . . . . . . .');
    expect(m.bars).toBe(2);
    expect(m.events).toEqual([
      { step: 0, midi: 72, len: 4 },
      { step: 6, midi: 76, len: 6 },
      { step: 12, midi: 79, len: 2 },
      { step: 16, midi: 84, len: 2 },
    ]);
    expect(() => parseMelody('C5 D5 E5')).toThrow(/3 eighths, not 8/);
  });

  it('parses bass, rhythm and arpeggio patterns', () => {
    expect(parseBass('R - . 5 . . 8 .')).toEqual([
      { step: 0, degree: 'R', len: 4 },
      { step: 6, degree: '5', len: 2 },
      { step: 12, degree: '8', len: 2 },
    ]);
    expect(parseRhythm('x.o.x.o.x.o.x.o.')[2]).toBe(0.5);
    expect(() => parseRhythm('x...')).toThrow();
    expect(parseArp('0 1 . 2 0 1 . 2 0 1 . 2 0 1 . 2')[2]).toBeNull();
  });

  it('places bass and arpeggio notes from the chord', () => {
    const c = chordNotes('C');
    expect(bassNote(c, 'R')).toBe(36);
    expect(bassNote(c, '5')).toBe(43);
    expect(bassNote(c, '8')).toBe(48);
    expect(chordTone(c, 3)).toBe(60);
  });
});

describe('themes', () => {
  it('every theme parses', () => {
    for (const t of ALL_THEMES) expect(() => parseTheme(t), t.id).not.toThrow();
  });

  it('each floor has its own tune, and the boss and menu differ too', () => {
    const ids = new Set(ALL_THEMES.map((t) => t.id));
    expect(ids.size).toBe(ALL_THEMES.length);
    const melodies = new Set(ALL_THEMES.map((t) => t.melody?.notes));
    expect(melodies.size).toBe(ALL_THEMES.length);
    expect(FLOOR_THEMES).toHaveLength(5);
    expect(BOSS_THEME.tempo).toBeGreaterThan(Math.max(...FLOOR_THEMES.map((t) => t.tempo)));
    expect(MENU_THEME.id).toBe('menu');
  });

  it('melodies line up with the chord loop', () => {
    for (const t of ALL_THEMES) {
      if (!t.melody) continue;
      const bars = parseMelody(t.melody.notes).bars;
      const long = Math.max(bars, t.chords.length);
      expect(long % Math.min(bars, t.chords.length), t.id).toBe(0);
    }
  });

  it('keeps settings in sensible ranges', () => {
    for (const t of ALL_THEMES) {
      expect(t.tempo).toBeGreaterThanOrEqual(50);
      expect(t.tempo).toBeLessThanOrEqual(140);
      expect(t.swing).toBeGreaterThanOrEqual(0);
      expect(t.swing).toBeLessThan(0.34);
      expect(t.echo.feedback).toBeLessThan(0.7);
      expect(t.filterHz).toBeGreaterThan(500);
    }
  });

  it('endless floors cycle the five tunes, a little faster each lap', () => {
    expect(floorTheme(1)).toBe(FLOOR_THEMES[0]);
    expect(floorTheme(5)).toBe(FLOOR_THEMES[4]);
    const six = floorTheme(6);
    expect(six.title).toBe(FLOOR_THEMES[0].title);
    expect(six.tempo).toBe(FLOOR_THEMES[0].tempo + 4);
    expect(six.id).not.toBe(FLOOR_THEMES[0].id);
    expect(floorTheme(0)).toBe(FLOOR_THEMES[0]);
  });
});
