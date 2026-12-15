import { it } from 'vitest';
import { testDictionary } from './dict';
import { generateChallenge } from '../game/challenges/generator';
import { getFloorDifficulty, BOSS_DIFFICULTY } from '../game/config/difficulty';
import { createRng } from '../utils/rng';
import { describeConstraint } from '../game/challenges/describe';

it.skipIf(!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.STATS)('prints generator stats', async () => {
  const dict = await testDictionary();
  for (const floor of [1, 2, 3, 4, 5, 6]) {
    const rng = createRng(floor * 99);
    const usedKeys = new Set<string>(), usedSeeds = new Set<string>();
    const t0 = performance.now();
    const lines: string[] = [];
    for (let i = 0; i < 8; i++) {
      const c = generateChallenge({ floor, difficulty: floor === 6 ? BOSS_DIFFICULTY.base : getFloorDifficulty(floor), rng, dict, usedKeys, usedSeeds, id: String(i), kind: floor === 6 ? BOSS_DIFFICULTY.stageKinds[i % 3] : undefined });
      lines.push(`${c.kind.padEnd(10)} ${String(c.solutionCount).padStart(4)} ${(c.timeLimitMs/1000)}s d=${c.difficulty.toFixed(2)} ${c.tiles ? '[' + c.tiles.map(t => t.letter).join('') + '] ' : ''}${c.constraints.map(describeConstraint).join(' · ')}  e.g. ${c.sampleSolutions.slice(0, 4).join(',')}`);
    }
    console.log(`FLOOR ${floor} (${(performance.now() - t0).toFixed(0)}ms)\n` + lines.join('\n'));
  }
});
