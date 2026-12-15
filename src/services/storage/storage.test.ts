import { describe, expect, it } from 'vitest';
import { defaultSave, loadSave, recordRun, sanitizeSave, STORAGE_KEY, writeSave, type StorageLike } from './storage';

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe('save system', () => {
  it('round-trips through storage', () => {
    const store = memoryStorage();
    const save = defaultSave();
    save.records.library.bestScore = 1234;
    save.settings.musicVolume = 0.2;
    expect(writeSave(save, store)).toBe(true);
    const loaded = loadSave(store);
    expect(loaded.records.library.bestScore).toBe(1234);
    expect(loaded.settings.musicVolume).toBe(0.2);
  });

  it('survives corrupted or partial data', () => {
    const store = memoryStorage();
    store.setItem(STORAGE_KEY, '{not json');
    expect(loadSave(store)).toEqual(defaultSave());
    const partial = sanitizeSave({ records: { library: { bestScore: 'lots' } }, settings: { sfxVolume: 9, carColor: 'pink' } });
    expect(partial.records.library.bestScore).toBe(0);
    expect(partial.settings.sfxVolume).toBe(1);
    expect(partial.settings.carColor).toBe('red');
    expect(partial.unlockedCars).toEqual(['red']);
  });

  it('works when storage is unavailable', () => {
    expect(loadSave(null)).toEqual(defaultSave());
    expect(writeSave(defaultSave(), null)).toBe(false);
    const throwing: StorageLike = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
    expect(loadSave(throwing)).toEqual(defaultSave());
    expect(writeSave(defaultSave(), throwing)).toBe(false);
  });

  it('records personal bests, totals and unlocks', () => {
    let save = defaultSave();
    const first = recordRun(save, { mode: 'library', score: 500, highestFloor: 3, words: [{ word: 'extra', points: 40 }, { word: 'quizzed', points: 120 }], bestCombo: 4, victory: false });
    save = first.save;
    expect(first.newRecords).toEqual(expect.arrayContaining(['bestScore', 'longestWord', 'bestWord', 'bestCombo']));
    expect(first.unlocked).toEqual(['mint']);
    expect(save.totalWords).toBe(2);
    expect(save.longestWord).toBe('quizzed');
    const second = recordRun(save, { mode: 'library', score: 100, highestFloor: 1, words: [], bestCombo: 1, victory: false });
    expect(second.newRecords).toEqual([]);
    expect(second.save.records.library.bestScore).toBe(500);
    expect(second.save.gamesPlayed).toBe(2);
    const win = recordRun(second.save, { mode: 'library', score: 3000, highestFloor: 5, words: [], bestCombo: 9, victory: true });
    expect(win.save.gamesWon).toBe(1);
    expect(win.unlocked).toContain('gold');
  });
});
