import { it } from 'vitest';
import { testDictionary } from './dict';
import { findSolutions, generateChallenge } from '../game/challenges/generator';
import { BOSS_DIFFICULTY, getFloorDifficulty } from '../game/config/difficulty';
import { createRng } from '../utils/rng';
import type { Challenge } from '../types/challenge';

/**
 * Balance report (run with BALANCE=1 npx vitest run src/test/balance.test.ts).
 *
 * For each floor it generates many challenges and reports how many answers a
 * typical player would actually know (tier-1 "very common" words), how short
 * the easiest answer is, and how much clock that leaves after typing it.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((s.length - 1) * p))];
};

it.skipIf(!env.BALANCE)('prints a balance report', async () => {
  const dict = await testDictionary();
  const N = Number(env.BALANCE_N ?? 150);
  const rows: string[] = [];
  rows.push('floor  kind        n   timer  common(p10/med)  noCommon%  shortest(med)  spare s(p10)  tiles  gen ms(p99/max)');
  for (const floor of [1, 2, 3, 4, 5, 7, 10, 'boss'] as const) {
    const byKind = new Map<string, { timer: number[]; common: number[]; shortest: number[]; spare: number[]; tiles: number[]; ms: number[] }>();
    for (let run = 0; run < N; run++) {
      const rng = createRng(run * 7919 + (floor === 'boss' ? 999 : floor));
      const usedKeys = new Set<string>();
      const usedSeeds = new Set<string>();
      const t0 = performance.now();
      const c: Challenge =
        floor === 'boss'
          ? generateChallenge({
              floor: 5,
              difficulty: BOSS_DIFFICULTY.base,
              kind: BOSS_DIFFICULTY.stageKinds[run % 3],
              timerSeconds: BOSS_DIFFICULTY.timerSeconds,
              isBoss: true,
              rng,
              dict,
              usedKeys,
              usedSeeds,
              id: String(run),
            })
          : generateChallenge({ floor, difficulty: getFloorDifficulty(floor), rng, dict, usedKeys, usedSeeds, id: String(run) });
      const ms = performance.now() - t0;
      const all = findSolutions(dict.fair, c.constraints);
      const common = all.filter((w) => w.tier === 1);
      const easiest = (common.length ? common : all).reduce((a, b) => (b.word.length < a.word.length ? b : a));
      // Typing ~3 letters/second on a phone, plus a beat to submit.
      const typing = easiest.word.length / 3 + 0.5;
      const k = byKind.get(c.kind) ?? { timer: [], common: [], shortest: [], spare: [], tiles: [], ms: [] };
      k.timer.push(c.timeLimitMs / 1000);
      k.common.push(common.length);
      k.shortest.push(easiest.word.length);
      k.spare.push(c.timeLimitMs / 1000 - typing);
      k.tiles.push(c.tiles?.length ?? 0);
      k.ms.push(ms);
      byKind.set(c.kind, k);
    }
    for (const [kind, k] of byKind) {
      const none = (k.common.filter((n) => n === 0).length / k.common.length) * 100;
      rows.push(
        [
          String(floor).padEnd(6),
          kind.padEnd(10),
          String(k.timer.length).padStart(3),
          `${pct(k.timer, 0.5)}s`.padStart(6),
          `${pct(k.common, 0.1)}/${pct(k.common, 0.5)}`.padStart(16),
          `${none.toFixed(0)}%`.padStart(10),
          String(pct(k.shortest, 0.5)).padStart(14),
          pct(k.spare, 0.1).toFixed(1).padStart(13),
          k.tiles[0] ? String(pct(k.tiles, 0.5)).padStart(6) : '     -',
          `${pct(k.ms, 0.99).toFixed(0)}/${Math.max(...k.ms).toFixed(0)}`.padStart(16),
        ].join(' '),
      );
    }
  }
  console.log(rows.join('\n'));
}, 600_000);
