import type { Dictionary } from '../../services/dictionary/dictionary';
import type { ChallengeResult, FeedbackTone, FloorSummary, GameState, GhostData, ItemId, Phase, RunState, TrailMark } from '../../types/game';
import { ITEM_IDS } from '../../types/game';
import type { Challenge } from '../../types/challenge';
import { createRng, type Rng } from '../../utils/rng';
import { generateChallenge } from '../challenges/generator';
import { lengthBounds } from '../challenges/constraints';
import { BOSS_DIFFICULTY, CHALLENGES_PER_FLOOR, getFloorDifficulty } from '../config/difficulty';
import { SCORING } from '../config/scoring';
import { validateAnswer } from '../../services/validation/validator';
import { floorClearBonus, scoreAnswer, type ScoreBreakdown } from '../scoring/score';
import { getMode, type ModeId } from './modes';
import { refuelFor, TIME_TRIAL } from '../config/timeTrial';

/* ------------------------------------------------------------------------ */
/* Actions & effects                                                         */
/* ------------------------------------------------------------------------ */

export type Action =
  | {
      type: 'START_RUN';
      mode: ModeId;
      seed: number;
      showTutorial: boolean;
      dailyKey?: string | null;
      practice?: boolean;
      ghost?: GhostData | null;
    }
  | { type: 'DISMISS_TUTORIAL' }
  | { type: 'TICK'; dtMs: number }
  | { type: 'TYPE_LETTER'; letter: string }
  | { type: 'PICK_TILE'; tileId: number }
  | { type: 'BACKSPACE' }
  | { type: 'CLEAR_ANSWER' }
  | { type: 'SHUFFLE' }
  | { type: 'SUBMIT' }
  /** Time Trial only: give up on this shelf for a fuse penalty. */
  | { type: 'SKIP' }
  | { type: 'USE_ITEM'; item: ItemId }
  | { type: 'ADVANCE'; serial: number }
  | { type: 'CONTINUE_FLOOR' }
  | { type: 'START_BOSS' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'QUIT_TO_MENU' }
  | { type: 'RECORDS_UPDATED'; newRecords: string[] };

export type GameEventName =
  | 'runStart'
  | 'floorEnter'
  | 'challengeStart'
  | 'type'
  | 'tileDenied'
  | 'erase'
  | 'shuffle'
  | 'nudge'
  | 'invalid'
  | 'mistake'
  | 'heartLost'
  | 'shieldBlock'
  | 'comboBreak'
  | 'success'
  | 'exceptional'
  | 'nitroBoost'
  | 'itemEarned'
  | 'itemUsed'
  | 'timeout'
  | 'floorComplete'
  | 'bossIntro'
  | 'bossStart'
  | 'bossHit'
  | 'gameOver'
  | 'victory'
  | 'skip'
  | 'refuel'
  | 'pause'
  | 'resume'
  | 'menu';

export interface GameEvent {
  name: GameEventName;
  /** Seconds of fuse gained or lost (Time Trial). */
  fuelMs?: number;
  breakdown?: ScoreBreakdown;
  item?: ItemId;
  floor?: number;
}

export type Effect =
  | { type: 'event'; event: GameEvent }
  | { type: 'schedule'; action: Action; delayMs: number }
  | { type: 'runEnded'; victory: boolean; quit: boolean };

export interface StepResult {
  state: GameState;
  effects: Effect[];
}

export interface MachineContext {
  dict: Dictionary;
}

export const TIMINGS = {
  successPauseMs: 1900,
  failurePauseMs: 2600,
  fatalPauseMs: 1600,
};

export const INITIAL_ITEMS: Record<ItemId, number> = { coffee: 1, dictionary: 1, bookmark: 0, nitro: 0 };
export const MAX_ITEMS = 3;
export const MAX_HEARTS = 3;
const ITEM_STREAK_INTERVAL = 3;

export const initialGameState: GameState = { phase: 'MAIN_MENU', pausedFrom: null, run: null };

const ACTIVE: ReadonlySet<Phase> = new Set(['PLAYING', 'BOSS_CHALLENGE']);
export const isActivePhase = (phase: Phase) => ACTIVE.has(phase);

/* ------------------------------------------------------------------------ */
/* The state machine                                                         */
/* ------------------------------------------------------------------------ */

/**
 * Pure game-state transition: (state, action) -> (state, effects).
 * All randomness comes from the run's seeded RNG state, so runs are
 * reproducible. Side effects (sound, visuals, timers, saving) are returned
 * as data for the engine to perform.
 */
export function step(state: GameState, action: Action, ctx: MachineContext): StepResult {
  const fx: Effect[] = [];
  const emit = (event: GameEvent) => fx.push({ type: 'event', event });
  const next = reduce(state, action, ctx, fx, emit);
  return { state: next, effects: fx };
}

function reduce(
  state: GameState,
  action: Action,
  ctx: MachineContext,
  fx: Effect[],
  emit: (e: GameEvent) => void,
): GameState {
  const { run, phase } = state;

  switch (action.type) {
    case 'START_RUN': {
      const newRun = createRun(action.mode, action.seed, {
        dailyKey: action.dailyKey ?? null,
        practice: action.practice ?? false,
        ghost: action.ghost ?? null,
      });
      startChallenge(newRun, ctx);
      emit({ name: 'runStart' });
      emit({ name: 'floorEnter', floor: 1 });
      return { phase: action.showTutorial ? 'TUTORIAL' : 'PLAYING', pausedFrom: null, run: newRun };
    }

    case 'DISMISS_TUTORIAL':
      if (phase !== 'TUTORIAL' || !run) return state;
      emit({ name: 'challengeStart' });
      return { ...state, phase: 'PLAYING' };

    case 'QUIT_TO_MENU': {
      if (run && phase !== 'GAME_OVER' && phase !== 'VICTORY') {
        fx.push({ type: 'runEnded', victory: false, quit: true });
      }
      emit({ name: 'menu' });
      return initialGameState;
    }

    case 'PAUSE':
      if (!isActivePhase(phase)) return state;
      emit({ name: 'pause' });
      return { ...state, phase: 'PAUSED', pausedFrom: phase };

    case 'RESUME':
      if (phase !== 'PAUSED' || !state.pausedFrom) return state;
      emit({ name: 'resume' });
      return { ...state, phase: state.pausedFrom, pausedFrom: null };

    case 'RECORDS_UPDATED':
      if (!run) return state;
      return { ...state, run: { ...run, newRecords: action.newRecords } };
  }

  if (!run) return state;
  const r: RunState = { ...run };

  switch (action.type) {
    case 'TICK': {
      if (!isActivePhase(phase) || !r.challenge) return state;
      r.timeLeftMs = Math.max(0, r.timeLeftMs - action.dtMs);
      r.elapsedMs += action.dtMs;
      if (r.timeLeftMs > 0) return { ...state, run: r };
      return handleTimeout(state, r, fx, emit);
    }

    case 'TYPE_LETTER': {
      if (!isActivePhase(phase) || !r.challenge) return state;
      const letter = action.letter.toLowerCase();
      if (!/^[a-z]$/.test(letter)) return state;
      if (r.challenge.tiles) {
        const tile = r.tileOrder
          .map((id) => r.challenge!.tiles![id])
          .find((t) => t.letter === letter && !r.picks.includes(t.id));
        if (!tile) {
          r.feedback = feedback(r, 'warn', `No more ${letter.toUpperCase()}s on the shelf`);
          emit({ name: 'tileDenied' });
          return { ...state, run: r };
        }
        r.picks = [...r.picks, tile.id];
      } else {
        const [, max] = lengthBounds(r.challenge.constraints);
        if (r.answer.length >= max) return state;
      }
      r.answer += letter;
      emit({ name: 'type' });
      return { ...state, run: r };
    }

    case 'PICK_TILE': {
      if (!isActivePhase(phase) || !r.challenge?.tiles) return state;
      const tile = r.challenge.tiles[action.tileId];
      if (!tile) return state;
      if (r.picks.includes(tile.id)) {
        // Tapping the most recent tile again takes it back.
        if (r.picks[r.picks.length - 1] !== tile.id) return state;
        r.picks = r.picks.slice(0, -1);
        r.answer = r.answer.slice(0, -1);
        emit({ name: 'erase' });
        return { ...state, run: r };
      }
      r.picks = [...r.picks, tile.id];
      r.answer += tile.letter;
      emit({ name: 'type' });
      return { ...state, run: r };
    }

    case 'BACKSPACE':
      if (!isActivePhase(phase) || !r.answer) return state;
      r.answer = r.answer.slice(0, -1);
      r.picks = r.picks.slice(0, -1);
      emit({ name: 'erase' });
      return { ...state, run: r };

    case 'CLEAR_ANSWER':
      if (!isActivePhase(phase) || !r.answer) return state;
      r.answer = '';
      r.picks = [];
      emit({ name: 'erase' });
      return { ...state, run: r };

    case 'SHUFFLE': {
      if (!isActivePhase(phase) || !r.challenge?.tiles) return state;
      const rng = rngFor(r);
      r.tileOrder = rng.shuffle(r.tileOrder);
      r.rngState = rng.state();
      emit({ name: 'shuffle' });
      return { ...state, run: r };
    }

    case 'SUBMIT':
      if (!isActivePhase(phase) || !r.challenge) return state;
      return handleSubmit(state, r, ctx, fx, emit);

    case 'USE_ITEM':
      if (!isActivePhase(phase) || !r.challenge) return state;
      return handleItem(state, r, action.item, emit);

    case 'SKIP': {
      if (r.mode !== 'timeTrial' || !isActivePhase(phase) || !r.challenge) return state;
      addTrail(r, 'missed');
      breakCombo(r, emit);
      r.floorStats = { ...r.floorStats, mistakes: r.floorStats.mistakes + 1 };
      r.stats = { ...r.stats, challengesFailed: r.stats.challengesFailed + 1 };
      r.timeLeftMs = Math.max(0, r.timeLeftMs - TIME_TRIAL.skipPenaltyMs);
      emit({ name: 'skip', fuelMs: -TIME_TRIAL.skipPenaltyMs });
      if (r.timeLeftMs <= 0) return fuseOut(state, r, fx, emit);
      return nextChallenge(state, r, ctx, emit);
    }

    case 'ADVANCE': {
      if (action.serial !== r.challengeSerial) return state; // stale timer
      if (phase !== 'CHALLENGE_SUCCESS' && phase !== 'CHALLENGE_FAILURE') return state;
      return handleAdvance(state, r, ctx, fx, emit);
    }

    case 'CONTINUE_FLOOR': {
      if (phase !== 'FLOOR_TRANSITION') return state;
      const mode = getMode(r.mode);
      if (!mode.hasBoss && mode.floors !== null && r.floor >= mode.floors) {
        // Finish line for short modes such as Daily Drive.
        r.floorSummary = null;
        r.score += mode.finishBonus;
        emit({ name: 'victory' });
        fx.push({ type: 'runEnded', victory: true, quit: false });
        return { ...state, phase: 'VICTORY', run: r };
      }
      if (mode.hasBoss && mode.floors !== null && r.floor >= mode.floors) {
        r.inBoss = true;
        r.stats = { ...r.stats, reachedBoss: true };
        r.floorSummary = null;
        emit({ name: 'bossIntro' });
        return { ...state, phase: 'BOSS_INTRO', run: r };
      }
      r.floor += 1;
      r.challengeNumber = 1;
      r.floorStats = { points: 0, words: [], mistakes: 0 };
      r.floorSummary = null;
      r.stats = { ...r.stats, highestFloor: Math.max(r.stats.highestFloor, r.floor) };
      startChallenge(r, ctx);
      emit({ name: 'floorEnter', floor: r.floor });
      return { ...state, phase: 'PLAYING', run: r };
    }

    case 'START_BOSS': {
      if (phase !== 'BOSS_INTRO') return state;
      r.bossStage = 0;
      startChallenge(r, ctx);
      emit({ name: 'bossStart' });
      return { ...state, phase: 'BOSS_CHALLENGE', run: r };
    }
  }
  return state;
}

/* ------------------------------------------------------------------------ */
/* Helpers                                                                   */
/* ------------------------------------------------------------------------ */

export function createRun(
  mode: ModeId,
  seed: number,
  opts: { dailyKey?: string | null; practice?: boolean; ghost?: GhostData | null } = {},
): RunState {
  return {
    mode,
    seed,
    ghost: opts.ghost ?? null,
    dailyKey: opts.dailyKey ?? null,
    practice: opts.practice ?? false,
    rngState: seed,
    floor: 1,
    challengeNumber: 1,
    inBoss: false,
    bossStage: 0,
    challenge: null,
    challengeSerial: 0,
    timeLeftMs: mode === 'timeTrial' ? TIME_TRIAL.startMs : 0,
    elapsedMs: 0,
    hearts: MAX_HEARTS,
    maxHearts: MAX_HEARTS,
    score: 0,
    streak: 0,
    items: { ...INITIAL_ITEMS },
    shield: false,
    nitroArmed: false,
    answer: '',
    picks: [],
    tileOrder: [],
    wrongAttempts: 0,
    invalidAttempts: 0,
    hintLevel: 0,
    hintWord: '',
    lastResult: null,
    feedback: null,
    floorStats: { points: 0, words: [], mistakes: 0 },
    floorSummary: null,
    stats: { words: [], bestWord: null, longestWord: '', bestCombo: 0, challengesFailed: 0, highestFloor: 1, reachedBoss: false, trail: [], itemsUsed: 0, perfectFloors: 0 },
    usedKeys: [],
    usedSeeds: [],
    newRecords: [],
  };
}

function rngFor(r: RunState): Rng {
  return createRng(r.rngState);
}

let feedbackCounter = 0;
function feedback(_r: RunState, tone: FeedbackTone, text: string) {
  feedbackCounter += 1;
  return { id: feedbackCounter, tone, text };
}

/** Generates the next challenge into the (mutable copy of the) run. */
function startChallenge(r: RunState, ctx: MachineContext): void {
  const rng = rngFor(r);
  const usedKeys = new Set(r.usedKeys);
  const usedSeeds = new Set(r.usedSeeds);
  r.challengeSerial += 1;
  const id = `${r.mode}-${r.seed}-${r.challengeSerial}`;
  let challenge: Challenge;
  if (r.inBoss) {
    challenge = generateChallenge({
      floor: r.floor,
      difficulty: BOSS_DIFFICULTY.base,
      kind: BOSS_DIFFICULTY.stageKinds[r.bossStage % BOSS_DIFFICULTY.stageKinds.length],
      timerSeconds: BOSS_DIFFICULTY.timerSeconds,
      isBoss: true,
      rng,
      dict: ctx.dict,
      usedKeys,
      usedSeeds,
      id,
    });
  } else {
    challenge = generateChallenge({
      floor: r.floor,
      difficulty: getFloorDifficulty(r.floor + getMode(r.mode).difficultyOffset),
      previousKind: r.challenge?.kind,
      rng,
      dict: ctx.dict,
      usedKeys,
      usedSeeds,
      id,
    });
  }
  r.challenge = challenge;
  r.tileOrder = challenge.tiles ? challenge.tiles.map((t) => t.id) : [];
  r.rngState = rng.state();
  r.usedKeys = [...usedKeys];
  r.usedSeeds = [...usedSeeds];
  if (r.mode !== 'timeTrial') r.timeLeftMs = challenge.timeLimitMs;
  r.elapsedMs = 0;
  r.answer = '';
  r.picks = [];
  r.wrongAttempts = 0;
  r.invalidAttempts = 0;
  r.hintLevel = 0;
  r.hintWord = challenge.sampleSolutions[0] ?? '';
  r.lastResult = null;
  r.feedback = null;
}

function loseHeart(r: RunState, emit: (e: GameEvent) => void): boolean {
  if (r.shield) {
    r.shield = false;
    emit({ name: 'shieldBlock' });
    return true;
  }
  r.hearts = Math.max(0, r.hearts - 1);
  emit({ name: 'heartLost' });
  return false;
}

function breakCombo(r: RunState, emit: (e: GameEvent) => void) {
  if (r.streak > 0) emit({ name: 'comboBreak' });
  r.streak = 0;
}

function addTrail(r: RunState, mark: TrailMark) {
  r.stats = { ...r.stats, trail: [...r.stats.trail, { floor: r.floor, boss: r.inBoss, mark, ms: r.elapsedMs }] };
}

/** Time Trial: the shared fuse has burned out, which ends the run. */
function fuseOut(state: GameState, r: RunState, fx: Effect[], emit: (e: GameEvent) => void): GameState {
  breakCombo(r, emit);
  r.lastResult = {
    kind: 'failure',
    reason: 'timeout',
    message: 'The fuse burned out!',
    samples: r.challenge?.sampleSolutions.slice(0, 4) ?? [],
    shielded: false,
  };
  emit({ name: 'timeout' });
  fx.push({ type: 'schedule', action: { type: 'ADVANCE', serial: r.challengeSerial }, delayMs: TIMINGS.failurePauseMs });
  return { ...state, phase: 'CHALLENGE_FAILURE', run: r };
}

function handleTimeout(state: GameState, r: RunState, fx: Effect[], emit: (e: GameEvent) => void): GameState {
  addTrail(r, 'missed');
  if (r.mode === 'timeTrial') {
    // The fuse ran out mid-shelf: that shelf counts as missed, and the run ends.
    r.stats = { ...r.stats, challengesFailed: r.stats.challengesFailed + 1 };
    return fuseOut(state, r, fx, emit);
  }
  const shielded = loseHeart(r, emit);
  breakCombo(r, emit);
  r.floorStats = { ...r.floorStats, mistakes: r.floorStats.mistakes + 1 };
  r.stats = { ...r.stats, challengesFailed: r.stats.challengesFailed + 1 };
  const result: ChallengeResult = {
    kind: 'failure',
    reason: r.hearts === 0 ? 'out_of_hearts' : 'timeout',
    message: shielded ? 'Out of time — your bookmark saved you!' : 'Out of time!',
    samples: r.challenge?.sampleSolutions.slice(0, 4) ?? [],
    shielded,
  };
  r.lastResult = result;
  emit({ name: 'timeout' });
  fx.push({ type: 'schedule', action: { type: 'ADVANCE', serial: r.challengeSerial }, delayMs: TIMINGS.failurePauseMs });
  return { ...state, phase: 'CHALLENGE_FAILURE', run: r };
}

function handleSubmit(
  state: GameState,
  r: RunState,
  ctx: MachineContext,
  fx: Effect[],
  emit: (e: GameEvent) => void,
): GameState {
  const challenge = r.challenge!;
  const result = validateAnswer(r.answer, challenge.constraints, ctx.dict);

  switch (result.status) {
    case 'empty':
    case 'incomplete':
      r.feedback = feedback(r, 'info', result.message);
      emit({ name: 'nudge' });
      return { ...state, run: r };

    case 'not_a_word':
      r.invalidAttempts += 1;
      r.timeLeftMs = Math.max(0, r.timeLeftMs - SCORING.invalidWordPenaltyMs);
      r.feedback = feedback(r, 'warn', `${result.message} (−${SCORING.invalidWordPenaltyMs / 1000}s)`);
      emit({ name: 'invalid' });
      if (r.timeLeftMs <= 0) return handleTimeout(state, r, fx, emit);
      return { ...state, run: r };

    case 'rule_broken': {
      r.wrongAttempts += 1;
      if (r.mode === 'timeTrial') {
        breakCombo(r, emit);
        r.floorStats = { ...r.floorStats, mistakes: r.floorStats.mistakes + 1 };
        emit({ name: 'mistake' });
        if (r.shield) {
          r.shield = false;
          emit({ name: 'shieldBlock' });
          r.feedback = feedback(r, 'bad', `${result.message}: bookmark saved your fuse!`);
          return { ...state, run: r };
        }
        r.timeLeftMs = Math.max(0, r.timeLeftMs - TIME_TRIAL.ruleBreakPenaltyMs);
        r.feedback = feedback(r, 'bad', `${result.message} (−${TIME_TRIAL.ruleBreakPenaltyMs / 1000}s)`);
        if (r.timeLeftMs <= 0) return fuseOut(state, r, fx, emit);
        return { ...state, run: r };
      }
      const shielded = loseHeart(r, emit);
      breakCombo(r, emit);
      r.floorStats = { ...r.floorStats, mistakes: r.floorStats.mistakes + 1 };
      emit({ name: 'mistake' });
      if (r.hearts === 0) {
        addTrail(r, 'missed');
        r.lastResult = {
          kind: 'failure',
          reason: 'out_of_hearts',
          message: result.message,
          samples: challenge.sampleSolutions.slice(0, 4),
          shielded: false,
        };
        fx.push({ type: 'schedule', action: { type: 'ADVANCE', serial: r.challengeSerial }, delayMs: TIMINGS.fatalPauseMs });
        return { ...state, phase: 'CHALLENGE_FAILURE', run: r };
      }
      r.feedback = feedback(r, 'bad', shielded ? `${result.message} — bookmark saved you!` : `${result.message} — engine sputters!`);
      return { ...state, run: r };
    }

    case 'valid':
      return handleSuccess(state, r, result.word, fx, emit);
  }
}

function handleSuccess(state: GameState, r: RunState, word: string, fx: Effect[], emit: (e: GameEvent) => void): GameState {
  const challenge = r.challenge!;
  r.streak += 1;
  const breakdown = scoreAnswer({
    word,
    streak: r.streak,
    firstAttempt: r.wrongAttempts === 0 && r.invalidAttempts === 0,
    usedHint: r.hintLevel > 0,
    // Time Trial has one shared fuse, so speed is judged per shelf instead.
    timeLeftMs: r.mode === 'timeTrial' ? Math.max(0, challenge.timeLimitMs - r.elapsedMs) : r.timeLeftMs,
    timeLimitMs: challenge.timeLimitMs,
    nitro: r.nitroArmed,
  });
  if (challenge.isBoss) {
    breakdown.lines.push({ label: 'Decree fulfilled', points: SCORING.bossStageBonus });
    breakdown.total += SCORING.bossStageBonus;
  }
  r.nitroArmed = false;
  r.score += breakdown.total;
  addTrail(r, r.wrongAttempts === 0 && r.invalidAttempts === 0 && r.hintLevel === 0 ? 'clean' : 'solved');

  const solved = { word, points: breakdown.total, floor: r.floor };
  const stats = { ...r.stats };
  stats.words = [...stats.words, solved];
  if (!stats.bestWord || solved.points > stats.bestWord.points) stats.bestWord = solved;
  if (word.length > stats.longestWord.length) stats.longestWord = word;
  stats.bestCombo = Math.max(stats.bestCombo, r.streak);
  r.stats = stats;
  r.floorStats = {
    ...r.floorStats,
    points: r.floorStats.points + breakdown.total,
    words: [...r.floorStats.words, word],
  };

  let itemEarned: ItemId | null = null;
  if (r.streak % ITEM_STREAK_INTERVAL === 0) {
    itemEarned = awardItem(r);
    if (itemEarned) emit({ name: 'itemEarned', item: itemEarned });
  }

  let fuelMs: number | undefined;
  if (r.mode === 'timeTrial') {
    const before = r.timeLeftMs;
    r.timeLeftMs = Math.min(TIME_TRIAL.capMs, r.timeLeftMs + refuelFor(word));
    fuelMs = r.timeLeftMs - before;
    if (fuelMs > 0) emit({ name: 'refuel', fuelMs });
  }

  r.lastResult = { kind: 'success', breakdown, itemEarned, fuelMs };
  r.feedback = null;
  emit({ name: 'success', breakdown });
  if (breakdown.exceptional) emit({ name: 'exceptional', breakdown });
  if (breakdown.nitro || breakdown.rareLetters.length) emit({ name: 'nitroBoost' });
  if (challenge.isBoss) emit({ name: 'bossHit' });
  fx.push({ type: 'schedule', action: { type: 'ADVANCE', serial: r.challengeSerial }, delayMs: TIMINGS.successPauseMs });
  return { ...state, phase: 'CHALLENGE_SUCCESS', run: r };
}

/** Grants a random item the player has room for. Returns null if all full. */
function awardItem(r: RunState): ItemId | null {
  const options = ITEM_IDS.filter((id) => r.items[id] < MAX_ITEMS);
  if (!options.length) return null;
  const rng = rngFor(r);
  const item = rng.pick(options);
  r.rngState = rng.state();
  r.items = { ...r.items, [item]: r.items[item] + 1 };
  return item;
}

function handleItem(state: GameState, r: RunState, item: ItemId, emit: (e: GameEvent) => void): GameState {
  if (r.items[item] <= 0) {
    r.feedback = feedback(r, 'info', 'None left — earn more with combos and floor clears');
    return { ...state, run: r };
  }
  switch (item) {
    case 'coffee':
      r.timeLeftMs += 5000;
      if (r.mode === 'timeTrial') r.timeLeftMs = Math.min(TIME_TRIAL.capMs, r.timeLeftMs);
      r.feedback = feedback(r, 'good', '+5 seconds. Fresh coffee!');
      break;
    case 'dictionary': {
      const maxHint = Math.min(3, Math.max(1, r.hintWord.length - 2));
      if (!r.hintWord || r.hintLevel >= maxHint) {
        r.feedback = feedback(r, 'info', 'The dictionary has nothing more to say');
        return { ...state, run: r };
      }
      r.hintLevel += 1;
      const shown = r.hintWord.slice(0, r.hintLevel).toUpperCase();
      r.feedback = feedback(r, 'good', `Hint: try a ${r.hintWord.length}-letter word starting ${shown}…`);
      break;
    }
    case 'bookmark':
      if (r.shield) {
        r.feedback = feedback(r, 'info', 'A bookmark is already protecting you');
        return { ...state, run: r };
      }
      r.shield = true;
      r.feedback = feedback(r, 'good', 'Bookmark set: your next mistake is forgiven');
      break;
    case 'nitro':
      if (r.nitroArmed) {
        r.feedback = feedback(r, 'info', 'Nitro is already primed');
        return { ...state, run: r };
      }
      r.nitroArmed = true;
      r.feedback = feedback(r, 'good', 'Nitro primed: double points on your next word!');
      break;
  }
  r.items = { ...r.items, [item]: r.items[item] - 1 };
  r.stats = { ...r.stats, itemsUsed: r.stats.itemsUsed + 1 };
  emit({ name: 'itemUsed', item });
  return { ...state, run: r };
}

function handleAdvance(
  state: GameState,
  r: RunState,
  ctx: MachineContext,
  fx: Effect[],
  emit: (e: GameEvent) => void,
): GameState {
  const succeeded = state.phase === 'CHALLENGE_SUCCESS';

  if (r.hearts <= 0 || (r.mode === 'timeTrial' && r.timeLeftMs <= 0)) {
    emit({ name: 'gameOver' });
    fx.push({ type: 'runEnded', victory: false, quit: false });
    return { ...state, phase: 'GAME_OVER', run: r };
  }

  if (r.inBoss) {
    if (succeeded) r.bossStage += 1;
    if (r.bossStage >= BOSS_DIFFICULTY.stages) {
      r.score += SCORING.victoryBonus;
      emit({ name: 'victory' });
      fx.push({ type: 'runEnded', victory: true, quit: false });
      return { ...state, phase: 'VICTORY', run: r };
    }
    // Next decree (or a fresh one after a timeout).
    startChallenge(r, ctx);
    emit({ name: 'challengeStart' });
    return { ...state, phase: 'BOSS_CHALLENGE', run: r };
  }

  return nextChallenge(state, r, ctx, emit);
}

/** The next shelf on this floor, or the floor-complete screen. */
function nextChallenge(state: GameState, r: RunState, ctx: MachineContext, emit: (e: GameEvent) => void): GameState {
  if (r.challengeNumber >= CHALLENGES_PER_FLOOR) {
    r.floorSummary = completeFloor(r);
    emit({ name: 'floorComplete', floor: r.floor, item: r.floorSummary.reward ?? undefined });
    return { ...state, phase: 'FLOOR_TRANSITION', run: r };
  }

  r.challengeNumber += 1;
  startChallenge(r, ctx);
  emit({ name: 'challengeStart' });
  return { ...state, phase: 'PLAYING', run: r };
}

function completeFloor(r: RunState): FloorSummary {
  const perfect = r.floorStats.mistakes === 0;
  if (perfect) r.stats = { ...r.stats, perfectFloors: r.stats.perfectFloors + 1 };
  const bonusLines = floorClearBonus(r.floor, perfect);
  const bonus = bonusLines.reduce((s, l) => s + l.points, 0);
  r.score += bonus;
  const reward = awardItem(r);
  let healed = false;
  let fuelMs: number | undefined;
  if (r.mode === 'timeTrial') {
    if (perfect) {
      const before = r.timeLeftMs;
      r.timeLeftMs = Math.min(TIME_TRIAL.capMs, r.timeLeftMs + TIME_TRIAL.perfectFloorFuelMs);
      fuelMs = r.timeLeftMs - before;
    }
  } else if (perfect && r.hearts < r.maxHearts) {
    r.hearts += 1;
    healed = true;
  }
  return {
    floor: r.floor,
    points: r.floorStats.points + bonus,
    words: r.floorStats.words,
    mistakes: r.floorStats.mistakes,
    perfect,
    bonusLines,
    reward,
    healed,
    fuelMs,
  };
}
