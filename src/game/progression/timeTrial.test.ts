import { describe, expect, it } from 'vitest';
import { testDictionary } from '../../test/dict';
import { initialGameState, step, type Action, type Effect } from './gameMachine';
import type { GameState } from '../../types/game';
import { TIME_TRIAL, refuelFor } from '../config/timeTrial';
import { CHALLENGES_PER_FLOOR } from '../config/difficulty';
import type { Constraint } from '../../types/challenge';
import { lengthBounds, satisfies } from '../challenges/constraints';

async function harness(seed = 3) {
  const dict = await testDictionary();
  let state: GameState = initialGameState;
  let effects: Effect[] = [];
  const dispatch = (a: Action) => {
    const r = step(state, a, { dict });
    state = r.state;
    effects = r.effects;
    return r;
  };
  const type = (w: string) => {
    dispatch({ type: 'CLEAR_ANSWER' });
    for (const ch of w) dispatch({ type: 'TYPE_LETTER', letter: ch });
  };
  const solve = () => {
    type(state.run!.challenge!.sampleSolutions[0]);
    dispatch({ type: 'SUBMIT' });
  };
  const advance = () => dispatch({ type: 'ADVANCE', serial: state.run!.challengeSerial });
  dispatch({ type: 'START_RUN', mode: 'timeTrial', seed, showTutorial: false });
  return { dict, dispatch, type, solve, advance, get state() { return state; }, get effects() { return effects; } };
}

/** A real word that breaks one of the challenge's rules, if we can find one. */
function ruleBreaker(dict: Awaited<ReturnType<typeof testDictionary>>, constraints: Constraint[]): string | null {
  const [min, max] = lengthBounds(constraints);
  const lengthRules = constraints.filter((c) => c.type === 'minLength' || c.type === 'exactLength' || c.type === 'pattern');
  for (const { word } of dict.fair) {
    if (word.length < Math.max(3, min) || word.length > Math.min(max, 9)) continue;
    if (!lengthRules.every((c) => satisfies(word, c))) continue;
    if (!constraints.every((c) => satisfies(word, c))) return word;
  }
  return null;
}

describe('Time Trial', () => {
  it('starts with one shared fuse that carries across shelves', async () => {
    const h = await harness();
    expect(h.state.run!.timeLeftMs).toBe(TIME_TRIAL.startMs);
    h.dispatch({ type: 'TICK', dtMs: 7000 });
    const word = h.state.run!.challenge!.sampleSolutions[0];
    h.solve();
    expect(h.state.phase).toBe('CHALLENGE_SUCCESS');
    const expected = Math.min(TIME_TRIAL.capMs, TIME_TRIAL.startMs - 7000 + refuelFor(word));
    expect(h.state.run!.timeLeftMs).toBe(expected);
    const result = h.state.run!.lastResult;
    expect(result?.kind === 'success' && result.fuelMs).toBe(expected - (TIME_TRIAL.startMs - 7000));
    h.advance();
    expect(h.state.phase).toBe('PLAYING');
    expect(h.state.run!.timeLeftMs).toBe(expected); // not reset by the new shelf
  });

  it('never banks more than the cap', async () => {
    const h = await harness();
    for (let i = 0; i < 4; i++) {
      h.solve();
      h.advance();
    }
    expect(h.state.run!.timeLeftMs).toBeLessThanOrEqual(TIME_TRIAL.capMs);
    h.dispatch({ type: 'USE_ITEM', item: 'coffee' });
    expect(h.state.run!.timeLeftMs).toBeLessThanOrEqual(TIME_TRIAL.capMs);
    expect(h.state.run!.stats.itemsUsed).toBe(1);
  });

  it('skipping costs fuse, breaks the combo and moves on without losing hearts', async () => {
    const h = await harness();
    h.solve();
    h.advance();
    const before = h.state.run!.timeLeftMs;
    const serial = h.state.run!.challengeSerial;
    h.dispatch({ type: 'SKIP' });
    expect(h.state.phase).toBe('PLAYING');
    expect(h.state.run!.challengeSerial).toBe(serial + 1);
    expect(h.state.run!.timeLeftMs).toBe(before - TIME_TRIAL.skipPenaltyMs);
    expect(h.state.run!.streak).toBe(0);
    expect(h.state.run!.hearts).toBe(3);
    expect(h.state.run!.stats.trail.map((t) => t.mark)).toEqual(['clean', 'missed']);
  });

  it('skip is ignored outside Time Trial', async () => {
    const dict = await testDictionary();
    const s = step(initialGameState, { type: 'START_RUN', mode: 'library', seed: 1, showTutorial: false }, { dict }).state;
    expect(step(s, { type: 'SKIP' }, { dict }).state).toBe(s);
  });

  it('a rule-breaking word costs fuse, not a heart; a bookmark blocks it', async () => {
    for (let seed = 1; seed < 60; seed++) {
      const h = await harness(seed);
      const word = ruleBreaker(h.dict, h.state.run!.challenge!.constraints);
      if (!word || h.state.run!.challenge!.tiles) continue;
      const before = h.state.run!.timeLeftMs;
      h.type(word);
      h.dispatch({ type: 'SUBMIT' });
      expect(h.state.run!.hearts).toBe(3);
      expect(h.state.run!.timeLeftMs).toBe(before - TIME_TRIAL.ruleBreakPenaltyMs);
      h.state.run!.items.bookmark = 1;
      h.dispatch({ type: 'USE_ITEM', item: 'bookmark' });
      h.type(word);
      h.dispatch({ type: 'SUBMIT' });
      expect(h.state.run!.timeLeftMs).toBe(before - TIME_TRIAL.ruleBreakPenaltyMs);
      expect(h.state.run!.shield).toBe(false);
      return;
    }
    throw new Error('no seed produced a rules challenge with a breakable start letter');
  });

  it('ends the run when the fuse burns out', async () => {
    const h = await harness();
    h.dispatch({ type: 'TICK', dtMs: 999_999 });
    expect(h.state.phase).toBe('CHALLENGE_FAILURE');
    expect(h.state.run!.hearts).toBe(3);
    expect(h.state.run!.stats.trail.map((t) => t.mark)).toEqual(['missed']);
    expect(h.state.run!.stats.challengesFailed).toBe(1);
    h.advance();
    expect(h.state.phase).toBe('GAME_OVER');
    expect(h.effects.some((e) => e.type === 'runEnded')).toBe(true);
  });

  it('a skip that empties the fuse marks the shelf once', async () => {
    const h = await harness();
    h.dispatch({ type: 'TICK', dtMs: TIME_TRIAL.startMs - 1000 });
    h.dispatch({ type: 'SKIP' });
    expect(h.state.phase).toBe('CHALLENGE_FAILURE');
    expect(h.state.run!.stats.trail.map((t) => t.mark)).toEqual(['missed']);
  });

  it('a perfect floor tops up the fuse instead of healing', async () => {
    const h = await harness();
    for (let i = 0; i < CHALLENGES_PER_FLOOR; i++) {
      h.dispatch({ type: 'TICK', dtMs: 9000 }); // keep the fuse well under the cap
      h.solve();
      h.advance();
    }
    expect(h.state.phase).toBe('FLOOR_TRANSITION');
    const summary = h.state.run!.floorSummary!;
    expect(summary.perfect).toBe(true);
    expect(summary.healed).toBe(false);
    expect(summary.fuelMs).toBeGreaterThan(0);
    expect(h.state.run!.stats.perfectFloors).toBe(1);
    h.dispatch({ type: 'CONTINUE_FLOOR' });
    expect(h.state.run!.floor).toBe(2);
  });

  it('speed bonus is judged per shelf, not from the shared fuse', async () => {
    const h = await harness();
    h.dispatch({ type: 'TICK', dtMs: 1000 });
    h.solve();
    const r = h.state.run!.lastResult;
    if (r?.kind !== 'success') throw new Error('expected success');
    const speedy = r.breakdown.lines.find((l) => l.label.startsWith('Speedy'));
    const limitSecs = h.state.run!.challenge!.timeLimitMs / 1000;
    expect(speedy?.label).toBe(`Speedy (${Math.floor(limitSecs - 1)}s left)`);
  });
});
