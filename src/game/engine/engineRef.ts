import type { GameEngine } from './GameEngine';

let engine: GameEngine | null = null;
export function setEngine(e: GameEngine | null) {
  engine = e;
}
export function getEngine(): GameEngine {
  if (!engine) throw new Error('Engine not initialised');
  return engine;
}
