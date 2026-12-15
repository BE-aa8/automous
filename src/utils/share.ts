import type { RunState, TrailMark } from '../types/game';
import { getMode } from '../game/progression/modes';
import { dailyNumber } from './daily';
import { encodeTrail, type DailyResult } from '../services/storage/storage';

export type SharePalette = 'standard' | 'colorblind';
const MARK_EMOJI: Record<SharePalette, Record<string, string>> = {
  standard: { c: '🟩', s: '🟨', m: '🟥' },
  colorblind: { c: '🟦', s: '⬜', m: '🟧' },
};
export const TRAIL_LEGEND: Record<TrailMark, string> = {
  clean: 'First try, no hints',
  solved: 'Solved after a bump or hint',
  missed: 'Missed',
};

/** Emoji rows, one per floor: 🟩 clean, 🟨 solved with help, 🟥 missed
 * (🟦 ⬜ 🟧 with the colour-blind palette). */
export function trailEmoji(trail: string, palette: SharePalette = 'standard'): string {
  const marks = MARK_EMOJI[palette];
  return trail
    .split('|')
    .filter(Boolean)
    .map((row) => [...row].map((c) => marks[c] ?? '').join(''))
    .join('\n');
}

/** Spoiler-free Daily Drive card: puzzle number, grid and score. No words. */
export function buildDailyShareText(key: string, result: Pick<DailyResult, 'score' | 'cleared' | 'trail' | 'hearts'>,
  streak = 0,
  palette: SharePalette = 'standard',
): string {
  const lines = [
    `AUTOMOUS Daily Drive #${dailyNumber(key)} 🐭🚗`,
    trailEmoji(result.trail, palette),
    `${result.cleared ? '🏁 Finished' : '💨 Stalled'} · ${result.score.toLocaleString()} pts · ${'❤'.repeat(result.hearts)}${'♡'.repeat(Math.max(0, 3 - result.hearts))}`,
  ];
  if (streak > 1) lines.push(`🔥 ${streak}-day streak`);
  return lines.join('\n');
}

/** A short, spoiler-free score summary for sharing. */
export function buildShareText(run: RunState, victory: boolean, streak = 0, palette: SharePalette = 'standard'): string {
  if (run.mode === 'daily' && run.dailyKey) {
    const text = buildDailyShareText(
      run.dailyKey,
      { score: run.score, cleared: victory, trail: encodeTrail(run.stats.trail), hearts: run.hearts },
      run.practice ? 0 : streak,
      palette,
    );
    return run.practice ? `${text}\n(practice replay)` : text;
  }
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
  } catch (e) {
    // The player closed the share sheet: don't fall through to the clipboard.
    if (e instanceof DOMException && e.name === 'AbortError') return 'failed';
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return copyWithTextarea(text) ? 'copied' : 'failed';
  }
}

/** Last-resort copy for browsers or frames without the async clipboard API. */
function copyWithTextarea(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
