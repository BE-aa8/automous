import { useGame } from '../hooks/useGame';
import { ghostStanding } from '../game/progression/ghost';

/** A small "GHOST" pill over the road: who you're racing and how you stand
 * after your last shelf (negative is ahead). */
export function GhostChip() {
  const ghost = useGame((s) => s.run?.ghost ?? null);
  const trail = useGame((s) => s.run?.stats.trail);
  if (!ghost || !trail) return null;
  const standing = ghostStanding(ghost, { stats: { trail } });
  let text = `racing ${ghost.label}`;
  let tone = '';
  if (standing && 'ghostStalled' in standing) {
    text = 'you passed it!';
    tone = 'ahead';
  } else if (standing) {
    text = `${(Math.abs(standing.deltaMs) / 1000).toFixed(1)}s ${standing.deltaMs <= 0 ? 'ahead' : 'behind'}`;
    tone = standing.deltaMs <= 0 ? 'ahead' : 'behind';
  }
  return (
    <div className={`ghost-chip ${tone}`} aria-hidden>
      <span className="ghost-chip-label">Ghost</span>
      <span className="ghost-chip-text">{text}</span>
    </div>
  );
}
