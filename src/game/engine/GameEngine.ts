import type { Dictionary } from '../../services/dictionary/dictionary';
import type { GameState } from '../../types/game';
import { initialGameState, isActivePhase, step, type Action, type Effect } from '../progression/gameMachine';
import type { ModeId } from '../progression/modes';
import { pickDailyGhost } from '../progression/ghost';
import { dailySeed, dateKey } from '../../utils/daily';
import {
  clearSave,
  dailyStatus,
  defaultSave,
  loadSave,
  recordRun,
  writeSave,
  type CarColor,
  type SaveData,
  type Settings,
} from '../../services/storage/storage';
import { randomSeed } from '../../utils/rng';
import { bus } from './bus';

type Listener = () => void;
const TICK_MS = 100;

/**
 * Owns the live game state. Wraps the pure state machine with real-world
 * concerns: the clock, scheduled transitions, persistence and event fan-out.
 */
export class GameEngine {
  private state: GameState = initialGameState;
  private save: SaveData;
  private listeners = new Set<Listener>();
  private saveListeners = new Set<Listener>();
  private timeouts = new Set<ReturnType<typeof setTimeout>>();
  private interval: ReturnType<typeof setInterval> | null = null;
  private lastTick = 0;
  /** Cars unlocked by the most recent run (shown on the results screen). */
  lastUnlocks: CarColor[] = [];
  /** Stamps earned by the most recent run. */
  lastStamps: string[] = [];
  /** Words the most recent run added to the journal for the first time. */
  lastNewWords: string[] = [];

  /** 1 common, 2 everyday, 3 rare; 0 if unknown (or rare words still loading). */
  wordTier(word: string): 0 | 1 | 2 | 3 {
    return this.dict.tierOf(word);
  }

  constructor(private readonly dict: Dictionary) {
    this.save = loadSave();
    bus.emit('settings', this.save.settings);
  }

  // ---- subscription API (useSyncExternalStore-friendly) ----
  getState = (): GameState => this.state;
  getSave = (): SaveData => this.save;
  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  subscribeSave = (fn: Listener) => {
    this.saveListeners.add(fn);
    return () => this.saveListeners.delete(fn);
  };

  dispatch = (action: Action): void => {
    if (action.type === 'START_RUN' || action.type === 'QUIT_TO_MENU') this.clearTimers();
    const { state, effects } = step(this.state, action, { dict: this.dict });
    const changed = state !== this.state;
    this.state = state;
    if (changed) this.listeners.forEach((fn) => fn());
    this.runEffects(effects);
    this.syncClock();
  };

  startRun(mode: ModeId, seed = randomSeed()): void {
    if (mode === 'daily') return this.startDaily();
    this.dispatch({ type: 'START_RUN', mode, seed, showTutorial: this.needsIntro(mode) });
  }

  /** The Library Run tutorial, or a mode's one-card intro, until it's been seen. */
  needsIntro(mode: ModeId): boolean {
    return mode === 'library' ? !this.save.tutorialSeen : !this.save.modesSeen[mode];
  }

  /** Today's Daily Drive. Only the first attempt each day counts; it is
   * marked as started immediately so a reload can't be used to retry. */
  startDaily(today = dateKey()): void {
    const practice = dailyStatus(this.save.daily, today) !== 'fresh';
    if (!practice) this.updateSave({ ...this.save, daily: { ...this.save.daily, lastStarted: today } });
    this.dispatch({
      type: 'START_RUN',
      mode: 'daily',
      seed: dailySeed(today),
      showTutorial: this.needsIntro('daily'),
      dailyKey: today,
      practice,
      ghost: this.save.settings.ghostCar ? pickDailyGhost(this.save.daily, today, practice) : null,
    });
  }

  dismissTutorial(): void {
    const mode = this.state.run?.mode ?? 'library';
    // Mode intros include the basics for new players, so either counts as the tutorial.
    const next = { ...this.save, tutorialSeen: true, modesSeen: { ...this.save.modesSeen, [mode]: true } };
    if (!this.save.tutorialSeen || !this.save.modesSeen[mode]) this.updateSave(next);
    this.dispatch({ type: 'DISMISS_TUTORIAL' });
  }

  updateSettings(patch: Partial<Settings>): void {
    const settings = { ...this.save.settings, ...patch };
    this.updateSave({ ...this.save, settings });
    bus.emit('settings', settings);
  }

  resetSave(): void {
    clearSave();
    const fresh = defaultSave();
    fresh.settings = this.save.settings; // keep audio/motion preferences
    this.updateSave(fresh);
  }

  destroy(): void {
    this.clearTimers();
    if (this.interval) clearInterval(this.interval);
    this.interval = null;
  }

  // ---- internals ----
  private updateSave(next: SaveData) {
    this.save = next;
    writeSave(next);
    this.saveListeners.forEach((fn) => fn());
  }

  private runEffects(effects: Effect[]) {
    for (const effect of effects) {
      switch (effect.type) {
        case 'event':
          bus.emit('game', effect.event);
          break;
        case 'schedule': {
          const handle = setTimeout(() => {
            this.timeouts.delete(handle);
            this.dispatch(effect.action);
          }, effect.delayMs);
          this.timeouts.add(handle);
          break;
        }
        case 'runEnded':
          this.persistRun(effect.victory, effect.quit);
          break;
      }
    }
  }

  private persistRun(victory: boolean, quit: boolean) {
    // On quit the state has already been reset, so use the last run we saw.
    const run = this.state.run ?? this.lastRun;
    if (!run) return;
    const { save, newRecords, unlocked, stamps, newWords } = recordRun(this.save, {
      mode: run.mode,
      score: run.score,
      highestFloor: run.stats.highestFloor,
      words: run.stats.words,
      bestCombo: run.stats.bestCombo,
      victory,
      practice: run.practice,
      dailyKey: run.dailyKey,
      trail: run.stats.trail,
      hearts: run.hearts,
      itemsUsed: run.stats.itemsUsed,
      perfectFloors: run.stats.perfectFloors,
      today: dateKey(),
    });
    this.lastUnlocks = unlocked;
    this.lastStamps = stamps;
    this.lastNewWords = newWords;
    this.updateSave(save);
    if (!quit) this.dispatch({ type: 'RECORDS_UPDATED', newRecords });
  }

  private lastRun: GameState['run'] = null;

  /** Runs the 10Hz clock only while a challenge is live. */
  private syncClock() {
    if (this.state.run) this.lastRun = this.state.run;
    const shouldRun = isActivePhase(this.state.phase);
    if (shouldRun && !this.interval) {
      this.lastTick = performance.now();
      this.interval = setInterval(() => {
        const now = performance.now();
        // Clamp so a throttled background tab can't drain the whole timer.
        const dt = Math.min(500, now - this.lastTick);
        this.lastTick = now;
        this.dispatch({ type: 'TICK', dtMs: dt });
      }, TICK_MS);
    } else if (!shouldRun && this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  private clearTimers() {
    this.timeouts.forEach(clearTimeout);
    this.timeouts.clear();
  }
}
