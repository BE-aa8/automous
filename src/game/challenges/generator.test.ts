import { describe, expect, it } from 'vitest';
import { testDictionary } from '../../test/dict';
import { findSolutions, generateChallenge } from './generator';
import { BOSS_DIFFICULTY, getFloorDifficulty } from '../config/difficulty';
import { createRng } from '../../utils/rng';
import { validateAnswer } from '../../services/validation/validator';
import { constraintKey, satisfies } from './constraints';
import type { Challenge } from '../../types/challenge';

async function generateRun(seed: number, floors = 5, perFloor = 5): Promise<Challenge[]> {
  const dict = await testDictionary();
  const rng = createRng(seed);
  const usedKeys = new Set<string>();
  const usedSeeds = new Set<string>();
  const out: Challenge[] = [];
  for (let floor = 1; floor <= floors; floor++) {
    for (let i = 0; i < perFloor; i++) {
      out.push(
        generateChallenge({ floor, difficulty: getFloorDifficulty(floor), rng, dict, usedKeys, usedSeeds, id: `${floor}-${i}`, previousKind: out.at(-1)?.kind }),
      );
    }
  }
  for (let stage = 0; stage < 3; stage++) {
    out.push(
      generateChallenge({
        floor: 5, difficulty: BOSS_DIFFICULTY.base, kind: BOSS_DIFFICULTY.stageKinds[stage], timerSeconds: 30,
        isBoss: true, rng, dict, usedKeys, usedSeeds, id: `boss-${stage}`,
      }),
    );
  }
  return out;
}

describe('challenge generator', () => {
  it('every generated challenge has valid dictionary solutions (many seeds)', async () => {
    const dict = await testDictionary();
    for (let seed = 1; seed <= 30; seed++) {
      const run = await generateRun(seed * 7919);
      for (const c of run) {
        expect(c.solutionCount, `${c.id} ${constraintKey(c.constraints)}`).toBeGreaterThan(0);
        expect(c.sampleSolutions.length).toBeGreaterThan(0);
        for (const s of c.sampleSolutions) {
          const v = validateAnswer(s, c.constraints, dict);
          expect(v.status, `${s} for ${constraintKey(c.constraints)}`).toBe('valid');
        }
      }
    }
  });

  it('never repeats a challenge within a run', async () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const run = await generateRun(seed);
      const keys = run.map((c) => constraintKey(c.constraints));
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it('is deterministic for the same seed (daily-challenge ready)', async () => {
    const a = await generateRun(42, 2);
    const b = await generateRun(42, 2);
    expect(a.map((c) => constraintKey(c.constraints))).toEqual(b.map((c) => constraintKey(c.constraints)));
  });

  it('letter banks contain all letters of at least one solution', async () => {
    const run = await generateRun(99);
    for (const c of run.filter((x) => x.kind === 'letterBank')) {
      expect(c.tiles?.length).toBeGreaterThanOrEqual(4);
      const bank = c.constraints.find((k) => k.type === 'bank')!;
      expect(c.sampleSolutions.some((s) => satisfies(s, bank))).toBe(true);
    }
  });

  it('gets harder as the player ascends', async () => {
    const dict = await testDictionary();
    const avg = (floor: number) => {
      const rng = createRng(floor * 31);
      const usedKeys = new Set<string>();
      const usedSeeds = new Set<string>();
      let timer = 0;
      let difficulty = 0;
      let restrictions = 0;
      const n = 30;
      for (let i = 0; i < n; i++) {
        const c = generateChallenge({ floor, difficulty: getFloorDifficulty(floor), rng, dict, usedKeys, usedSeeds, id: String(i) });
        timer += c.timeLimitMs;
        difficulty += c.difficulty;
        restrictions += c.constraints.length;
      }
      return { timer: timer / n, difficulty: difficulty / n, restrictions: restrictions / n };
    };
    const f1 = avg(1);
    const f3 = avg(3);
    const f5 = avg(5);
    expect(f1.timer).toBeGreaterThan(f3.timer);
    expect(f3.timer).toBeGreaterThan(f5.timer);
    expect(f5.difficulty).toBeGreaterThan(f1.difficulty);
    expect(f5.restrictions).toBeGreaterThan(f1.restrictions);
  });

  it('floor 1 uses short words and simple rules', async () => {
    const run = await generateRun(7, 1);
    for (const c of run.slice(0, 5)) {
      expect(c.timeLimitMs).toBe(25000);
      const lengthRule = c.constraints.find((k) => k.type === 'exactLength' || k.type === 'minLength');
      if (lengthRule && 'n' in lengthRule) expect(lengthRule.n).toBeLessThanOrEqual(4);
    }
  });

  it('solution counting matches brute-force validation', async () => {
    const dict = await testDictionary();
    const run = await generateRun(1234, 3);
    for (const c of run.slice(0, 8)) {
      const pool = dict.fair.filter((w) => w.tier <= getFloorDifficulty(c.floor).fairTier);
      const fast = findSolutions(pool, c.constraints).map((w) => w.word);
      const slow = pool.filter((w) => c.constraints.every((k) => satisfies(w.word, k))).map((w) => w.word);
      expect(fast).toEqual(slow);
    }
  });
});
