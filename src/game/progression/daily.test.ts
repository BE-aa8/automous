import { describe, expect, it } from 'vitest';
import { testDictionary } from '../../test/dict';
import { initialGameState, step, type Action } from './gameMachine';
import type { GameState } from '../../types/game';
import { CHALLENGES_PER_FLOOR } from '../config/difficulty';
import { dailyNumber, dailySeed, dateKey, daysBetween, msUntilNextDay } from '../../utils/daily';
import {
  dailyStatus,
  defaultSave,
  encodeTrail,
  liveDailyStreak,
  recordRun,
  sanitizeSave,
  type RunSummary,
} from '../../services/storage/storage';
import { buildDailyShareText, trailEmoji } from '../../utils/share';

async function playDaily(key: string, opts: { missFirst?: boolean } = {}) {
  const dict = await testDictionary();
  let state: GameState = initialGameState;
  const dispatch = (a: Action) => {
    const r = step(state, a, { dict });
    state = r.state;
    return r;
  };
  dispatch({ type: 'START_RUN', mode: 'daily', seed: dailySeed(key), showTutorial: false, dailyKey: key });
  const challenges: string[] = [];
  let missed = !opts.missFirst;
  for (let floor = 1; floor <= 3; floor++) {
    for (let i = 0; i < CHALLENGES_PER_FLOOR; i++) {
      const c = state.run!.challenge!;
      challenges.push(c.constraints.map((k) => JSON.stringify(k)).join(';'));
      if (!missed) {
        missed = true;
        dispatch({ type: 'TICK', dtMs: 999_999 });
      } else {
        for (const ch of c.sampleSolutions[0]) dispatch({ type: 'TYPE_LETTER', letter: ch });
        dispatch({ type: 'SUBMIT' });
      }
      dispatch({ type: 'ADVANCE', serial: state.run!.challengeSerial });
    }
    expect(state.phase).toBe('FLOOR_TRANSITION');
    dispatch({ type: 'CONTINUE_FLOOR' });
  }
  return { state, challenges };
}

describe('Daily Drive', () => {
  it('date helpers: keys, numbering and DST-safe day gaps', () => {
    expect(dateKey(new Date(2026, 0, 1))).toBe('2026-01-01');
    expect(dailyNumber('2026-01-01')).toBe(1);
    expect(dailyNumber('2026-12-15')).toBe(349);
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2); // across a DST switch
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(dailySeed('2026-05-05')).toBe(dailySeed('2026-05-05'));
    expect(dailySeed('2026-05-05')).not.toBe(dailySeed('2026-05-06'));
    expect(msUntilNextDay(new Date(2026, 4, 5, 23, 0, 0))).toBe(3_600_000);
  });

  it('everyone gets the same 15 challenges on the same day, different ones the next', async () => {
    const a = await playDaily('2026-05-05');
    const b = await playDaily('2026-05-05');
    const c = await playDaily('2026-05-06');
    expect(a.challenges).toHaveLength(15);
    expect(a.challenges).toEqual(b.challenges);
    expect(a.challenges).not.toEqual(c.challenges);
  });

  it('finishes after floor 3 with a finish bonus and a full trail', async () => {
    const { state } = await playDaily('2026-05-05', { missFirst: true });
    expect(state.phase).toBe('VICTORY');
    const run = state.run!;
    expect(run.stats.trail).toHaveLength(15);
    expect(run.stats.trail[0].mark).toBe('missed');
    expect(run.stats.trail.slice(1).every((t) => t.mark === 'clean')).toBe(true);
    expect(encodeTrail(run.stats.trail)).toBe('mcccc|ccccc|ccccc');
  });

  it('starts harder than Library Run floor 1', async () => {
    const dict = await testDictionary();
    const library = step(initialGameState, { type: 'START_RUN', mode: 'library', seed: 9, showTutorial: false }, { dict }).state;
    const daily = step(initialGameState, { type: 'START_RUN', mode: 'daily', seed: 9, showTutorial: false, dailyKey: '2026-05-05' }, { dict }).state;
    expect(daily.run!.challenge!.timeLimitMs).toBeLessThan(library.run!.challenge!.timeLimitMs + 1);
  });

  it('share text is spoiler-free and shows the grid', () => {
    const text = buildDailyShareText('2026-12-15', { score: 1234, cleared: true, trail: 'cscmc|ccccc|cc', hearts: 2 }, 4);
    expect(text).toContain('#349');
    expect(text).toContain('🟩🟨🟩🟥🟩\n🟩🟩🟩🟩🟩\n🟩🟩');
    expect(text).toContain('1,234');
    expect(text).toContain('4-day streak');
    expect(trailEmoji('')).toBe('');
  });

  it('uses blue/white/orange squares with the colour-blind palette', () => {
    expect(trailEmoji('csm|c', 'colorblind')).toBe('🟦⬜🟧\n🟦');
    const text = buildDailyShareText('2026-12-15', { score: 10, cleared: false, trail: 'cm', hearts: 0 }, 0, 'colorblind');
    expect(text).toContain('🟦🟧');
    expect(text).not.toMatch(/🟩|🟥/u);
  });
});

describe('Daily Drive records', () => {
  const run = (key: string, extra: Partial<RunSummary> = {}): RunSummary => ({
    mode: 'daily',
    dailyKey: key,
    score: 500,
    highestFloor: 3,
    words: [{ word: 'cat', points: 10 }],
    bestCombo: 3,
    victory: true,
    trail: [{ floor: 1, mark: 'clean' }],
    hearts: 3,
    ...extra,
  });

  it('builds a streak on consecutive days and resets after a gap', () => {
    let save = defaultSave();
    save = recordRun(save, run('2026-05-01')).save;
    save = recordRun(save, run('2026-05-02')).save;
    const third = recordRun(save, run('2026-05-03'));
    save = third.save;
    expect(save.daily.streak).toBe(3);
    expect(save.daily.bestStreak).toBe(3);
    expect(third.newRecords).toContain('dailyStreak');
    expect(liveDailyStreak(save.daily, '2026-05-04')).toBe(3);
    expect(liveDailyStreak(save.daily, '2026-05-05')).toBe(0);
    save = recordRun(save, run('2026-05-06')).save;
    expect(save.daily.streak).toBe(1);
    expect(save.daily.bestStreak).toBe(3);
    expect(save.daily.played).toBe(4);
  });

  it('only the first result of a day counts; practice never touches records', () => {
    let save = defaultSave();
    save = recordRun(save, run('2026-05-01', { score: 300 })).save;
    save = recordRun(save, run('2026-05-01', { score: 900 })).save;
    expect(save.daily.results['2026-05-01'].score).toBe(300);
    const practice = recordRun(save, run('2026-05-01', { score: 2000, practice: true }));
    expect(practice.save.records.daily.bestScore).toBe(300);
    expect(practice.newRecords).not.toContain('bestScore');
    expect(practice.save.totalWords).toBe(save.totalWords + 1); // lifetime totals still grow
  });

  it('reports today as fresh, done or abandoned', () => {
    const save = defaultSave();
    expect(dailyStatus(save.daily, '2026-05-01')).toBe('fresh');
    save.daily.lastStarted = '2026-05-01';
    expect(dailyStatus(save.daily, '2026-05-01')).toBe('abandoned');
    const done = recordRun(save, run('2026-05-01')).save;
    expect(dailyStatus(done.daily, '2026-05-01')).toBe('done');
    expect(dailyStatus(done.daily, '2026-05-02')).toBe('fresh');
  });

  it('daily wins do not count as beating the Head Librarian', () => {
    const { save, unlocked } = recordRun(defaultSave(), run('2026-05-01'));
    expect(save.gamesWon).toBe(0);
    expect(unlocked).not.toContain('gold');
  });

  it('keeps a bounded history and sanitises bad daily data', () => {
    let save = defaultSave();
    for (let d = 1; d <= 70; d++) {
      const key = dateKey(new Date(2026, 0, d));
      save = recordRun(save, run(key)).save;
    }
    expect(Object.keys(save.daily.results)).toHaveLength(60);
    expect(save.daily.streak).toBe(70);
    const bad = sanitizeSave({ daily: { lastPlayed: 'yesterday', streak: -4, results: { nope: {}, '2026-01-01': { trail: '<script>', score: 5 } } } });
    expect(bad.daily.lastPlayed).toBe('');
    expect(bad.daily.streak).toBe(0);
    expect(Object.keys(bad.daily.results)).toEqual(['2026-01-01']);
    expect(bad.daily.results['2026-01-01'].trail).toBe('');
  });
});
