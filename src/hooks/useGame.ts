import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getEngine } from '../game/engine/engineRef';
import type { GameState } from '../types/game';
import type { SaveData } from '../services/storage/storage';
import { bus } from '../game/engine/bus';
import type { GameEvent, GameEventName } from '../game/progression/gameMachine';

/** Subscribe to a slice of game state. Selectors should return stable values. */
export function useGame<T>(selector: (s: GameState) => T): T {
  const engine = getEngine();
  return useSyncExternalStore(engine.subscribe, () => selector(engine.getState()));
}

export function useSave(): SaveData {
  const engine = getEngine();
  return useSyncExternalStore(engine.subscribeSave, engine.getSave);
}

export function useEngine() {
  return getEngine();
}

/** Run a callback for specific game events. */
export function useGameEvent(names: GameEventName[], fn: (e: GameEvent) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  const key = names.join(',');
  useEffect(() => bus.on('game', (e) => {
    if (key.split(',').includes(e.name)) ref.current(e);
  }), [key]);
}

/** Measures an element and tells the Phaser world where to draw the road. */
export function useStageRect(layout: 'menu' | 'play' | 'result') {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const ref = useCallback((node: HTMLElement | null) => setEl(node), []);
  useEffect(() => {
    if (!el) return;
    const emit = () => {
      const r = el.getBoundingClientRect();
      bus.emit('stage', { x: r.left, y: r.top, width: r.width, height: r.height, layout });
    };
    emit();
    const ro = new ResizeObserver(emit);
    ro.observe(el);
    window.addEventListener('resize', emit);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', emit);
    };
  }, [el, layout]);
  return ref;
}

/** True on touch-first devices (coarse pointer). */
export function useCoarsePointer(): boolean {
  const query = '(pointer: coarse)';
  const [coarse, setCoarse] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setCoarse(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return coarse;
}
