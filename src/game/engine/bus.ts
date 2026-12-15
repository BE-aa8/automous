import type { GameEvent } from '../progression/gameMachine';
import type { Settings } from '../../services/storage/storage';

/** Stage rectangle (in CSS pixels) where the Phaser world should draw the road. */
export interface StageRect {
  x: number;
  y: number;
  width: number;
  height: number;
  /** 'menu' = big hero stage, 'play' = band above the puzzle. */
  layout: 'menu' | 'play' | 'result';
}

type Events = {
  game: GameEvent;
  settings: Settings;
  stage: StageRect;
};

type Handler<T> = (payload: T) => void;

/** Small typed event bus connecting React, the engine, audio and Phaser. */
class Bus {
  private handlers: Partial<Record<keyof Events, Set<Handler<never>>>> = {};
  private last: { [K in keyof Events]?: Events[K] } = {};

  on<K extends keyof Events>(type: K, fn: Handler<Events[K]>): () => void {
    const set = (this.handlers[type] ??= new Set()) as unknown as Set<Handler<Events[K]>>;
    set.add(fn);
    return () => void set.delete(fn);
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    this.last[type] = payload;
    const set = this.handlers[type] as unknown as Set<Handler<Events[K]>> | undefined;
    set?.forEach((fn) => fn(payload));
  }

  /** Most recent payload for a sticky channel (settings, stage). */
  latest<K extends keyof Events>(type: K): Events[K] | undefined {
    return this.last[type];
  }
}

export const bus = new Bus();
