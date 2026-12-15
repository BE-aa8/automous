import { describe, expect, it } from 'vitest';
import { newStamps, STAMPS, type StampRun } from './stamps';
import { defaultSave, recordRun, sanitizeSave, type RunSummary } from '../../services/storage/storage';

const baseRun = (extra: Partial<StampRun> = {}): StampRun => ({
  mode: 'library',
  practice: false,
  victory: false,
  hearts: 1,
  highestFloor: 1,
  bestCombo: 1,
  words: [{ word: 'cat', points: 10 }],
  trail: [{ mark: 'clean' }],
  itemsUsed: 2,
  perfectFloors: 0,
  ...extra,
});
const totals = { totalWords: 1, dailyStreak: 0, journalWords: 1, journalLetters: 1 };

describe('library-card stamps', () => {
  it('have unique ids', () => {
    expect(new Set(STAMPS.map((s) => s.id)).size).toBe(STAMPS.length);
  });

  it('a first word earns First Edition and nothing grand', () => {
    expect(newStamps(baseRun(), totals, {})).toEqual(['firstWord']);
    expect(newStamps(baseRun(), totals, { firstWord: '2026-01-01' })).toEqual([]);
  });

  it('word-based stamps', () => {
    const got = newStamps(baseRun({ words: [{ word: 'quizzical', points: 320 }] }), totals, {});
    expect(got).toEqual(expect.arrayContaining(['rare', 'long9', 'bigWord']));
  });

  it('boss stamps need a Library Run victory; flawless and no-items are separate', () => {
    expect(newStamps(baseRun({ victory: true, hearts: 3, itemsUsed: 0, highestFloor: 5 }), totals, {})).toEqual(
      expect.arrayContaining(['boss', 'bossFlawless', 'noItems', 'floor3']),
    );
    const hurt = newStamps(baseRun({ victory: true, hearts: 1, itemsUsed: 3 }), totals, {});
    expect(hurt).toContain('boss');
    expect(hurt).not.toContain('bossFlawless');
    expect(hurt).not.toContain('noItems');
    expect(newStamps(baseRun({ mode: 'daily', victory: true, hearts: 3, itemsUsed: 0 }), totals, {})).not.toContain('boss');
  });

  it('daily stamps ignore practice runs; a green grid needs every shelf clean', () => {
    const clean = Array.from({ length: 15 }, () => ({ mark: 'clean' as const }));
    expect(newStamps(baseRun({ mode: 'daily', victory: true, trail: clean }), totals, {})).toEqual(expect.arrayContaining(['daily', 'dailyGreen']));
    expect(newStamps(baseRun({ mode: 'daily', victory: true, trail: clean, practice: true }), totals, {})).not.toContain('daily');
    const oneMiss = [...clean.slice(1), { mark: 'solved' as const }];
    expect(newStamps(baseRun({ mode: 'daily', victory: true, trail: oneMiss }), totals, {})).not.toContain('dailyGreen');
  });

  it('streak and lifetime stamps read the save totals', () => {
    expect(newStamps(baseRun(), { ...totals, totalWords: 500, dailyStreak: 7 }, {})).toEqual(expect.arrayContaining(['words500', 'streak3', 'streak7']));
    expect(newStamps(baseRun(), { ...totals, journalWords: 100, journalLetters: 20 }, {})).toEqual(
      expect.arrayContaining(['journal100', 'alphabet']),
    );
    expect(newStamps(baseRun(), { ...totals, journalWords: 99, journalLetters: 19 }, {})).not.toEqual(
      expect.arrayContaining(['journal100']),
    );
  });

  it('recordRun awards stamps once, dated, and they survive a reload', () => {
    const run: RunSummary = { mode: 'timeTrial', score: 900, highestFloor: 4, words: Array.from({ length: 20 }, () => ({ word: 'cat', points: 10 })), bestCombo: 9, victory: false, today: '2026-12-15', perfectFloors: 1 };
    const first = recordRun(defaultSave(), run);
    expect(first.stamps).toEqual(expect.arrayContaining(['firstWord', 'trial20', 'combo5', 'perfectFloor']));
    expect(first.save.stamps.trial20).toBe('2026-12-15');
    expect(recordRun(first.save, run).stamps).toEqual([]);
    const reloaded = sanitizeSave(JSON.parse(JSON.stringify(first.save)));
    expect(reloaded.stamps).toEqual(first.save.stamps);
    expect(sanitizeSave({ stamps: { fake: '2026-01-01', boss: 'yesterday', rare: '2026-02-02' } }).stamps).toEqual({ rare: '2026-02-02' });
  });
});
