import { describe, expect, it } from 'vitest';
import { testDictionary } from '../../test/dict';
import { initialGameState, step, type Action } from './gameMachine';
import type { GameState, GhostData } from '../../types/game';
import { ghostProgress, ghostStanding, ghostTimeAt, ghostVerdict, pickDailyGhost, runClockMs } from './ghost';
import { decodeSplits, defaultSave, emptyDaily, encodeSplits, recordRun, sanitizeSave, type DailyResult } from '../../services/storage/storage';
import { dailySeed } from '../../utils/daily';

const ghost = (splits: number[], finished = true): GhostData => ({ label: 'test', splits, finished });
const trail = (...ms: number[]) => ({ stats: { trail: ms.map((m) => ({ floor: 1, boss: false, mark: 'clean' as const, ms: m })) } });
const result = (splits: string, cleared = true): DailyResult => ({ score: 100, cleared, words: 15, trail: 'ccccc', hearts: 3, splits });

describe('ghost car', () => {
  it('replays a run at its own pace, stopping after its last shelf', () => {
    const g = ghost([10_000, 20_000]);
    expect(ghostProgress(g, 0)).toBe(0);
    expect(ghostProgress(g, 5_000)).toBe(0.5);
    expect(ghostProgress(g, 20_000)).toBe(1.5);
    expect(ghostProgress(g, 999_999)).toBe(2);
    expect(ghostTimeAt(g, 1)).toBe(10_000);
    expect(ghostTimeAt(g, 3)).toBeNull();
  });

  it('compares the player and the ghost after each finished shelf', () => {
    const g = ghost([10_000, 20_000], false);
    expect(ghostStanding(g, trail())).toBeNull();
    expect(ghostStanding(g, trail(8_000))).toEqual({ shelves: 1, deltaMs: -2_000 });
    expect(ghostStanding(g, trail(8_000, 25_000))).toEqual({ shelves: 2, deltaMs: 3_000 });
    // That run stalled after two shelves: the player has passed it.
    expect(ghostStanding(g, trail(1, 1, 1))).toEqual({ shelves: 3, ghostStalled: true });
  });

  it('the run clock counts finished shelves plus the live one only while it is live', () => {
    const run = { ...trail(4_000, 6_000), elapsedMs: 1_500 };
    expect(runClockMs(run, 'PLAYING')).toBe(11_500);
    expect(runClockMs(run, 'CHALLENGE_SUCCESS')).toBe(10_000);
    expect(runClockMs(run, 'PAUSED')).toBe(10_000);
  });

  it('splits survive the save in tenths of a second', () => {
    expect(encodeSplits([12_340, 50, 7_000])).toBe('123,1,70');
    expect(decodeSplits('123,1,70')).toEqual([12_300, 100, 7_000]);
    expect(decodeSplits('')).toEqual([]);
  });

  it('practice races today’s official run; otherwise the fastest finished Daily', () => {
    const daily = emptyDaily();
    expect(pickDailyGhost(daily, '2026-12-16', false)).toBeNull();
    daily.results['2026-12-10'] = result('100,100,100'); // 30s
    daily.results['2026-12-12'] = result('50,50,50'); // 15s, fastest
    daily.results['2026-12-13'] = result('10,10', false); // fast but stalled: not a best drive
    daily.results['2026-12-14'] = result(''); // recorded before ghosts
    const best = pickDailyGhost(daily, '2026-12-16', false)!;
    expect(best.splits).toEqual([5_000, 5_000, 5_000]);
    expect(best.label).toContain('#346');
    daily.results['2026-12-16'] = result('20,20', false);
    const own = pickDailyGhost(daily, '2026-12-16', true)!;
    expect(own.label).toBe('your official run');
    expect(own).toMatchObject({ splits: [2_000, 2_000], finished: false });
    // The official attempt never races today's own result.
    expect(pickDailyGhost(daily, '2026-12-16', false)!.splits).toEqual([5_000, 5_000, 5_000]);
  });

  it('a played Daily records every shelf’s active time, and the save keeps it', async () => {
    const dict = await testDictionary();
    let state: GameState = initialGameState;
    const dispatch = (a: Action) => (state = step(state, a, { dict }).state);
    const key = '2026-12-16';
    dispatch({ type: 'START_RUN', mode: 'daily', seed: dailySeed(key), showTutorial: false, dailyKey: key, ghost: ghost([1_000]) });
    expect(state.run!.ghost?.splits).toEqual([1_000]);
    for (let i = 0; i < 3; i++) {
      dispatch({ type: 'TICK', dtMs: 1_000 * (i + 1) });
      for (const ch of state.run!.challenge!.sampleSolutions[0]) dispatch({ type: 'TYPE_LETTER', letter: ch });
      dispatch({ type: 'SUBMIT' });
      // Time on the result card doesn't count.
      dispatch({ type: 'TICK', dtMs: 5_000 });
      dispatch({ type: 'ADVANCE', serial: state.run!.challengeSerial });
    }
    const run = state.run!;
    expect(run.stats.trail.map((t) => t.ms)).toEqual([1_000, 2_000, 3_000]);
    const { save } = recordRun(defaultSave(), {
      mode: 'daily',
      dailyKey: key,
      score: run.score,
      highestFloor: 1,
      words: run.stats.words,
      bestCombo: 1,
      victory: false,
      trail: run.stats.trail,
    });
    expect(save.daily.results[key].splits).toBe('10,20,30');
    expect(sanitizeSave(JSON.parse(JSON.stringify(save))).daily.results[key].splits).toBe('10,20,30');
    expect(sanitizeSave({ daily: { results: { [key]: { splits: '1,x' } } } }).daily.results[key].splits).toBe('');
  });

  it('sums up the race on the results screen', () => {
    const g: GhostData = { label: 'your best drive (#346)', splits: [10_000, 10_000], finished: true };
    expect(ghostVerdict(g, trail(8_000, 9_000), true)).toBe('You beat your best drive (#346) by 3.0s.');
    expect(ghostVerdict(g, trail(15_000, 9_000), true)).toBe('Your best drive (#346) was 4.0s faster.');
    expect(ghostVerdict(g, trail(10_000, 10_050), true)).toBe('Dead heat with your best drive (#346)!');
    expect(ghostVerdict(g, trail(8_000), false)).toBe('Your best drive (#346) got further: 2 shelves to your 1.');
    const stalled: GhostData = { label: 'your official run', splits: [5_000], finished: false };
    expect(ghostVerdict(stalled, trail(1, 1), false)).toBe('You drove further than your official run (2 shelves to 1).');
  });
});
