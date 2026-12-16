import type { GhostData, Phase } from '../../types/game';

/** The parts of a run the ghost maths reads. */
type Timed = { stats: { trail: readonly { ms: number }[] } };
import { isActivePhase } from './gameMachine';
import { decodeSplits, type DailyRecords } from '../../services/storage/storage';
import { dailyNumber } from '../../utils/daily';

/**
 * Ghost car maths. Both cars are compared on the same clock: active time,
 * the time spent with a shelf in front of you (pauses, result cards and floor
 * transitions don't count), so a ghost replays a run's pace exactly.
 */

/** The player's active time so far this run. */
export function runClockMs(run: Timed & { elapsedMs: number }, phase: Phase): number {
  const done = run.stats.trail.reduce((s, t) => s + t.ms, 0);
  // While a shelf is live its time isn't in the trail yet.
  return done + (isActivePhase(phase) ? run.elapsedMs : 0);
}

/** Shelves the ghost had cleared after `tMs` of active time, with a fraction
 * for the shelf it is on. It stops after its last split. */
export function ghostProgress(ghost: GhostData, tMs: number): number {
  let t = Math.max(0, tMs);
  for (let i = 0; i < ghost.splits.length; i++) {
    const split = Math.max(1, ghost.splits[i]);
    if (t < split) return i + t / split;
    t -= split;
  }
  return ghost.splits.length;
}

/** The ghost's active time after `shelves` shelves, or null if it never got that far. */
export function ghostTimeAt(ghost: GhostData, shelves: number): number | null {
  if (shelves > ghost.splits.length) return null;
  return ghost.splits.slice(0, shelves).reduce((s, ms) => s + ms, 0);
}

/**
 * How the player stands against the ghost after their last finished shelf:
 * negative `deltaMs` means the player is faster. Null before the first shelf.
 */
export function ghostStanding(
  ghost: GhostData,
  run: Timed,
): { shelves: number; deltaMs: number } | { shelves: number; ghostStalled: true } | null {
  const shelves = run.stats.trail.length;
  if (shelves === 0) return null;
  const mine = run.stats.trail.reduce((s, t) => s + t.ms, 0);
  const theirs = ghostTimeAt(ghost, shelves);
  if (theirs === null) return { shelves, ghostStalled: true };
  return { shelves, deltaMs: mine - theirs };
}

/**
 * Which ghost to race on a Daily Drive. A practice replay races today's
 * official run: the very same shelves. Otherwise (and for a practice with no
 * official run to race) it's the pace of your fastest finished Daily.
 */
export function pickDailyGhost(daily: DailyRecords, today: string, practice: boolean): GhostData | null {
  const own = daily.results[today];
  if (practice && own?.splits) {
    return { label: 'your official run', splits: decodeSplits(own.splits), finished: own.cleared };
  }
  let best: { key: string; total: number; splits: number[] } | null = null;
  for (const [key, r] of Object.entries(daily.results)) {
    if (key === today || !r.cleared || !r.splits) continue;
    const splits = decodeSplits(r.splits);
    const total = splits.reduce((s, ms) => s + ms, 0);
    if (!best || total < best.total || (total === best.total && key > best.key)) best = { key, total, splits };
  }
  return best ? { label: `your best drive (#${dailyNumber(best.key)})`, splits: best.splits, finished: true } : null;
}

/** One line for the results screen: how the whole run went against the ghost. */
export function ghostVerdict(ghost: GhostData, run: Timed, victory: boolean): string {
  const shelves = run.stats.trail.length;
  const mine = run.stats.trail.reduce((s, t) => s + t.ms, 0);
  const theirs = ghostTimeAt(ghost, shelves);
  const name = ghost.label;
  if (victory && ghost.finished && theirs !== null) {
    const d = mine - theirs;
    if (Math.abs(d) < 100) return `Dead heat with ${name}!`;
    return d < 0
      ? `You beat ${name} by ${(Math.abs(d) / 1000).toFixed(1)}s.`
      : `${cap(name)} was ${(d / 1000).toFixed(1)}s faster.`;
  }
  if (theirs === null) return `You drove further than ${name} (${shelves} shelves to ${ghost.splits.length}).`;
  if (!victory && shelves < ghost.splits.length) return `${cap(name)} got further: ${ghost.splits.length} shelves to your ${shelves}.`;
  const d = mine - theirs;
  return d <= 0
    ? `Over ${shelves} shelves you were ${(Math.abs(d) / 1000).toFixed(1)}s quicker than ${name}.`
    : `Over ${shelves} shelves ${name} was ${(d / 1000).toFixed(1)}s quicker.`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
