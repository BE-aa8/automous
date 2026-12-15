import { describe, expect, it } from 'vitest';
import { addToJournal, journalRows, letterCounts, lettersCovered, sanitizeJournal, trimJournal, type Journal } from './journal';
import { defaultSave, recordRun, sanitizeSave, type RunSummary } from './storage';

const run = (words: [string, number][], extra: Partial<RunSummary> = {}): RunSummary => ({
  mode: 'endless',
  score: 100,
  highestFloor: 1,
  words: words.map(([word, points]) => ({ word, points })),
  bestCombo: 1,
  victory: false,
  today: '2026-12-15',
  ...extra,
});

describe('word journal', () => {
  it('records new words and counts repeats, keeping the best score', () => {
    const j: Journal = {};
    expect(addToJournal(j, [{ word: 'cat', points: 10 }, { word: 'dog', points: 20 }], '2026-12-14')).toEqual(['cat', 'dog']);
    expect(addToJournal(j, [{ word: 'CAT', points: 40 }, { word: 'emu', points: 5 }], '2026-12-15')).toEqual(['emu']);
    expect(j.cat).toEqual({ n: 2, best: 40, first: '2026-12-14', last: '2026-12-15' });
    expect(j.dog.n).toBe(1);
  });

  it('a word driven twice in one run counts once as new', () => {
    const j: Journal = {};
    expect(addToJournal(j, [{ word: 'cat', points: 10 }, { word: 'cat', points: 12 }], '2026-12-15')).toEqual(['cat']);
    expect(j.cat.n).toBe(2);
  });

  it('recordRun fills the journal, even from practice runs, and reports new words', () => {
    const first = recordRun(defaultSave(), run([['tiger', 30], ['lion', 20]]));
    expect(first.newWords).toEqual(['tiger', 'lion']);
    const second = recordRun(first.save, run([['tiger', 50], ['puma', 25]], { mode: 'daily', practice: true }));
    expect(second.newWords).toEqual(['puma']);
    expect(Object.keys(second.save.journal).sort()).toEqual(['lion', 'puma', 'tiger']);
    expect(second.save.journal.tiger.best).toBe(50);
  });

  it('sanitizes junk and survives a save round trip', () => {
    const j = sanitizeJournal({ ok: { n: 3, best: 12, first: '2026-01-02', last: 'nonsense' }, 'Bad!': { n: 1 }, x: { n: 1 }, fine: 'no' });
    expect(j).toEqual({ ok: { n: 3, best: 12, first: '2026-01-02', last: '' } });
    expect(sanitizeJournal(['a'])).toEqual({});
    const save = recordRun(defaultSave(), run([['zebra', 40]])).save;
    expect(sanitizeSave(JSON.parse(JSON.stringify(save))).journal).toEqual(save.journal);
  });

  it('seeds an older save that predates the journal from its records', () => {
    const old = { totalWords: 30, longestWord: 'library', bestWord: { word: 'quiz', points: 210 } };
    const save = sanitizeSave(old);
    expect(save.journal.quiz).toEqual({ n: 1, best: 210, first: '', last: '' });
    expect(save.journal.library.best).toBe(0);
    // A save that has a journal is left alone, even an empty one.
    expect(sanitizeSave({ ...old, journal: {} }).journal).toEqual({});
  });

  it('trims the least recently driven words past the limit', () => {
    const j: Journal = {
      old: { n: 9, best: 1, first: '2026-01-01', last: '2026-01-01' },
      mid: { n: 1, best: 1, first: '2026-02-01', last: '2026-02-01' },
      new: { n: 1, best: 1, first: '2026-03-01', last: '2026-03-01' },
    };
    expect(Object.keys(trimJournal(j, 2)).sort()).toEqual(['mid', 'new']);
  });

  it('letter coverage and display rows', () => {
    const j: Journal = {};
    addToJournal(j, [{ word: 'apple', points: 20 }, { word: 'axe', points: 60 }, { word: 'bee', points: 5 }], '2026-12-15');
    expect(letterCounts(j).a).toBe(2);
    expect(lettersCovered(j)).toBe(2);
    expect(journalRows(j, { sort: 'best' }).map((r) => r.word)).toEqual(['axe', 'apple', 'bee']);
    expect(journalRows(j, { sort: 'longest' })[0].word).toBe('apple');
    expect(journalRows(j, { sort: 'az', letter: 'a' }).map((r) => r.word)).toEqual(['apple', 'axe']);
    expect(journalRows(j, { sort: 'az', query: 'PP' }).map((r) => r.word)).toEqual(['apple']);
  });
});
