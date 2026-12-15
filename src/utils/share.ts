import type { RunState } from '../types/game';
import { getMode } from '../game/progression/modes';

/** A short, spoiler-free score summary for sharing. */
export function buildShareText(run: RunState, victory: boolean): string {
  const mode = getMode(run.mode);
  const hearts = '❤'.repeat(run.hearts) + '♡'.repeat(Math.max(0, run.maxHearts - run.hearts));
  const outcome = victory
    ? 'Beat the Head Librarian! 🏆'
    : run.stats.reachedBoss
      ? 'Reached the Head Librarian'
      : `Reached floor ${run.stats.highestFloor}`;
  const lines = [
    `AUTOMOUS 🐭🚗 ${mode.name}`,
    outcome,
    `Score ${run.score.toLocaleString()} · ${run.stats.words.length} words · best combo ×${run.stats.bestCombo}`,
  ];
  if (run.stats.bestWord) lines.push(`Best word: ${run.stats.bestWord.word.toUpperCase()} (+${run.stats.bestWord.points})`);
  lines.push(hearts);
  return lines.join('\n');
}

export async function shareText(text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (typeof navigator !== 'undefined' && 'share' in navigator && window.matchMedia?.('(pointer: coarse)').matches) {
      await navigator.share({ text });
      return 'shared';
    }
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
