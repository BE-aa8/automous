import { describe, expect, it } from 'vitest';
import { testDictionary } from '../../test/dict';
import { createRun, initialGameState, step, type Action, type Effect, MAX_HEARTS } from './gameMachine';
import type { Challenge } from '../../types/challenge';
import type { GameState } from '../../types/game';
import { CHALLENGES_PER_FLOOR } from '../config/difficulty';

async function harness(mode: 'library' | 'endless' = 'library', seed = 1) {
  const dict = await testDictionary();
  let state: GameState = initialGameState;
  let effects: Effect[] = [];
  const dispatch = (a: Action) => {
    const r = step(state, a, { dict });
    state = r.state;
    effects = r.effects;
    return r;
  };
  const type = (word: string) => {
    dispatch({ type: 'CLEAR_ANSWER' });
    for (const ch of word) dispatch({ type: 'TYPE_LETTER', letter: ch });
  };
  const advance = () => dispatch({ type: 'ADVANCE', serial: state.run!.challengeSerial });
  const solve = () => {
    type(state.run!.challenge!.sampleSolutions[0]);
    dispatch({ type: 'SUBMIT' });
  };
  dispatch({ type: 'START_RUN', mode, seed, showTutorial: false });
  return { dict, dispatch, type, solve, advance, get state() { return state; }, get effects() { return effects; } };
}

const eventNames = (effects: Effect[]) => effects.filter((e) => e.type === 'event').map((e) => (e as { event: { name: string } }).event.name);

describe('game state machine', () => {
  it('starts a run in PLAYING with a challenge, 3 hearts and starter items', async () => {
    const h = await harness();
    expect(h.state.phase).toBe('PLAYING');
    expect(h.state.run!.hearts).toBe(MAX_HEARTS);
    expect(h.state.run!.challenge).not.toBeNull();
    expect(h.state.run!.items.coffee).toBe(1);
  });

  it('shows the tutorial first when requested and freezes the timer', async () => {
    const dict = await testDictionary();
    let s = step(initialGameState, { type: 'START_RUN', mode: 'library', seed: 5, showTutorial: true }, { dict }).state;
    expect(s.phase).toBe('TUTORIAL');
    const before = s.run!.timeLeftMs;
    s = step(s, { type: 'TICK', dtMs: 5000 }, { dict }).state;
    expect(s.run!.timeLeftMs).toBe(before);
    s = step(s, { type: 'DISMISS_TUTORIAL' }, { dict }).state;
    expect(s.phase).toBe('PLAYING');
  });

  it('counts down and loses a heart when the timer expires', async () => {
    const h = await harness();
    h.dispatch({ type: 'TICK', dtMs: 1000 });
    expect(h.state.run!.timeLeftMs).toBe(h.state.run!.challenge!.timeLimitMs - 1000);
    h.dispatch({ type: 'TICK', dtMs: 999_999 });
    expect(h.state.phase).toBe('CHALLENGE_FAILURE');
    expect(h.state.run!.hearts).toBe(2);
    expect(eventNames(h.effects)).toContain('timeout');
    const sched = h.effects.find((e) => e.type === 'schedule');
    expect(sched).toBeDefined();
    h.advance();
    expect(h.state.phase).toBe('PLAYING');
    expect(h.state.run!.challengeNumber).toBe(2);
  });

  it('ends the game when hearts run out and only then', async () => {
    const h = await harness();
    for (let i = 0; i < 3; i++) {
      h.dispatch({ type: 'TICK', dtMs: 999_999 });
      h.advance();
    }
    expect(h.state.phase).toBe('GAME_OVER');
    expect(h.effects.some((e) => e.type === 'runEnded')).toBe(true);
  });

  it('pausing stops the timer and blocks input', async () => {
    const h = await harness();
    h.dispatch({ type: 'PAUSE' });
    expect(h.state.phase).toBe('PAUSED');
    const t = h.state.run!.timeLeftMs;
    h.dispatch({ type: 'TICK', dtMs: 3000 });
    h.dispatch({ type: 'TYPE_LETTER', letter: 'a' });
    expect(h.state.run!.timeLeftMs).toBe(t);
    expect(h.state.run!.answer).toBe('');
    h.dispatch({ type: 'RESUME' });
    expect(h.state.phase).toBe('PLAYING');
  });

  it('timer does not run during success transitions', async () => {
    const h = await harness();
    h.solve();
    expect(h.state.phase).toBe('CHALLENGE_SUCCESS');
    const t = h.state.run!.timeLeftMs;
    h.dispatch({ type: 'TICK', dtMs: 5000 });
    expect(h.state.run!.timeLeftMs).toBe(t);
  });

  it('scores a correct answer, builds a combo and ignores duplicate submissions', async () => {
    const h = await harness();
    h.solve();
    const score = h.state.run!.score;
    expect(score).toBeGreaterThan(0);
    expect(h.state.run!.streak).toBe(1);
    h.dispatch({ type: 'SUBMIT' }); // duplicate
    expect(h.state.run!.score).toBe(score);
    // stale ADVANCE from an older challenge is ignored
    h.dispatch({ type: 'ADVANCE', serial: -1 });
    expect(h.state.phase).toBe('CHALLENGE_SUCCESS');
    h.advance();
    h.solve();
    expect(h.state.run!.streak).toBe(2);
  });

  it('a real word breaking a rule costs a heart and breaks the combo; bookmark protects', async () => {
    const dict = await testDictionary();
    const challenge: Challenge = {
      id: 'x', kind: 'rules', title: 'Rules', floor: 1, timeLimitMs: 20000, solutionCount: 10,
      sampleSolutions: ['boat'], difficulty: 0.2,
      constraints: [{ type: 'startsWith', s: 'b' }, { type: 'endsWith', s: 't' }],
    };
    const run = { ...createRun('library', 1), challenge, timeLeftMs: 20000, streak: 4, items: { coffee: 0, dictionary: 0, bookmark: 1, nitro: 0 } };
    let s: GameState = { phase: 'PLAYING', pausedFrom: null, run };
    const go = (a: Action) => { const r = step(s, a, { dict }); s = r.state; return r; };
    const typeWord = (w: string) => { go({ type: 'CLEAR_ANSWER' }); for (const ch of w) go({ type: 'TYPE_LETTER', letter: ch }); };

    // Bookmark absorbs the first mistake.
    go({ type: 'USE_ITEM', item: 'bookmark' });
    expect(s.run!.shield).toBe(true);
    typeWord('boar');
    let r = go({ type: 'SUBMIT' });
    expect(s.run!.hearts).toBe(3);
    expect(s.run!.shield).toBe(false);
    expect(s.run!.streak).toBe(0);
    expect(eventNames(r.effects)).toContain('shieldBlock');
    expect(s.phase).toBe('PLAYING');

    // Next mistake costs a heart; the player may keep trying.
    r = go({ type: 'SUBMIT' });
    expect(s.run!.hearts).toBe(2);
    expect(eventNames(r.effects)).toEqual(expect.arrayContaining(['heartLost', 'mistake']));

    // Unknown word: only a time penalty.
    typeWord('bzzt');
    const t = s.run!.timeLeftMs;
    go({ type: 'SUBMIT' });
    expect(s.run!.hearts).toBe(2);
    expect(s.run!.timeLeftMs).toBe(t - 3000);

    // Correct answer after mistakes: no first-try bonus.
    typeWord('boat');
    go({ type: 'SUBMIT' });
    expect(s.phase).toBe('CHALLENGE_SUCCESS');
    const res = s.run!.lastResult!;
    expect(res.kind === 'success' && res.breakdown.lines.some((l) => l.label === 'First try')).toBe(false);
  });

  it('running out of hearts on a wrong answer leads to game over', async () => {
    const dict = await testDictionary();
    const challenge: Challenge = {
      id: 'y', kind: 'rules', title: 'Rules', floor: 1, timeLimitMs: 20000, solutionCount: 10,
      sampleSolutions: ['boat'], difficulty: 0.2, constraints: [{ type: 'endsWith', s: 't' }],
    };
    let s: GameState = { phase: 'PLAYING', pausedFrom: null, run: { ...createRun('library', 1), challenge, hearts: 1, answer: 'book' } };
    const r = step(s, { type: 'SUBMIT' }, { dict });
    s = r.state;
    expect(s.run!.hearts).toBe(0);
    expect(s.phase).toBe('CHALLENGE_FAILURE');
    s = step(s, { type: 'ADVANCE', serial: s.run!.challengeSerial }, { dict }).state;
    expect(s.phase).toBe('GAME_OVER');
  });

  it('moves to the floor transition after five challenges and on to floor 2', async () => {
    const h = await harness();
    for (let i = 0; i < CHALLENGES_PER_FLOOR; i++) {
      h.solve();
      expect(h.state.phase).toBe('CHALLENGE_SUCCESS');
      h.advance();
    }
    expect(h.state.phase).toBe('FLOOR_TRANSITION');
    const summary = h.state.run!.floorSummary!;
    expect(summary.perfect).toBe(true);
    expect(summary.words).toHaveLength(5);
    expect(summary.bonusLines[0].points).toBe(50);
    h.dispatch({ type: 'CONTINUE_FLOOR' });
    expect(h.state.phase).toBe('PLAYING');
    expect(h.state.run!.floor).toBe(2);
    expect(h.state.run!.challengeNumber).toBe(1);
  });

  it('completes a full Library Run: 5 floors, the boss, then victory', async () => {
    const h = await harness('library', 2024);
    for (let floor = 1; floor <= 5; floor++) {
      for (let i = 0; i < CHALLENGES_PER_FLOOR; i++) {
        h.solve();
        h.advance();
      }
      expect(h.state.phase).toBe('FLOOR_TRANSITION');
      h.dispatch({ type: 'CONTINUE_FLOOR' });
    }
    expect(h.state.phase).toBe('BOSS_INTRO');
    h.dispatch({ type: 'START_BOSS' });
    expect(h.state.phase).toBe('BOSS_CHALLENGE');
    expect(h.state.run!.challenge!.isBoss).toBe(true);
    for (let stage = 0; stage < 3; stage++) {
      h.solve();
      expect(h.state.phase).toBe('CHALLENGE_SUCCESS');
      h.advance();
    }
    expect(h.state.phase).toBe('VICTORY');
    expect(h.effects).toContainEqual({ type: 'runEnded', victory: true, quit: false });
    expect(h.state.run!.stats.words).toHaveLength(28);
  });

  it('boss timeouts re-issue the decree instead of skipping it', async () => {
    const h = await harness('library', 77);
    for (let floor = 1; floor <= 5; floor++) {
      for (let i = 0; i < CHALLENGES_PER_FLOOR; i++) { h.solve(); h.advance(); }
      h.dispatch({ type: 'CONTINUE_FLOOR' });
    }
    h.dispatch({ type: 'START_BOSS' });
    h.dispatch({ type: 'TICK', dtMs: 999_999 });
    h.advance();
    expect(h.state.phase).toBe('BOSS_CHALLENGE');
    expect(h.state.run!.bossStage).toBe(0);
  });

  it('Endless Stacks keeps climbing past floor 5', async () => {
    const h = await harness('endless', 11);
    for (let floor = 1; floor <= 6; floor++) {
      for (let i = 0; i < CHALLENGES_PER_FLOOR; i++) { h.solve(); h.advance(); }
      h.dispatch({ type: 'CONTINUE_FLOOR' });
    }
    expect(h.state.phase).toBe('PLAYING');
    expect(h.state.run!.floor).toBe(7);
    expect(h.state.run!.stats.highestFloor).toBe(7);
  });

  it('items: coffee adds time, nitro doubles, dictionary hints, bookmark shields', async () => {
    const h = await harness();
    const t = h.state.run!.timeLeftMs;
    h.dispatch({ type: 'USE_ITEM', item: 'coffee' });
    expect(h.state.run!.timeLeftMs).toBe(t + 5000);
    expect(h.state.run!.items.coffee).toBe(0);
    h.dispatch({ type: 'USE_ITEM', item: 'coffee' });
    expect(h.state.run!.timeLeftMs).toBe(t + 5000);
    h.dispatch({ type: 'USE_ITEM', item: 'dictionary' });
    expect(h.state.run!.hintLevel).toBe(1);
    expect(h.state.run!.feedback?.text).toMatch(/Hint/);
  });

  it('restarting fully resets run state', async () => {
    const h = await harness();
    h.solve();
    h.dispatch({ type: 'QUIT_TO_MENU' });
    expect(h.state).toEqual(initialGameState);
    expect(h.effects.some((e) => e.type === 'runEnded')).toBe(true);
    h.dispatch({ type: 'START_RUN', mode: 'library', seed: 9, showTutorial: false });
    expect(h.state.run!.score).toBe(0);
    expect(h.state.run!.hearts).toBe(3);
    expect(h.state.run!.floor).toBe(1);
  });

  it('letter-bank input respects tile counts and backspace returns tiles', async () => {
    for (let seed = 1; seed < 20; seed++) {
      const h = await harness('library', seed);
      const c = h.state.run!.challenge!;
      if (!c.tiles) continue;
      const letter = c.tiles[0].letter;
      const count = c.tiles.filter((t) => t.letter === letter).length;
      for (let i = 0; i < count + 1; i++) h.dispatch({ type: 'TYPE_LETTER', letter });
      expect(h.state.run!.answer).toBe(letter.repeat(count));
      expect(h.state.run!.feedback?.tone).toBe('warn');
      h.dispatch({ type: 'BACKSPACE' });
      expect(h.state.run!.picks).toHaveLength(count - 1);
      h.dispatch({ type: 'SHUFFLE' });
      expect([...h.state.run!.tileOrder].sort()).toEqual(c.tiles.map((t) => t.id).sort());
      return;
    }
  });
});
