import { useEngine, useGame } from '../hooks/useGame';
import { PixelIcon } from './PixelIcon';
import { floorDisplayName } from '../game/config/floors';
import { CHALLENGES_PER_FLOOR, BOSS_DIFFICULTY } from '../game/config/difficulty';
import { comboMultiplier } from '../game/scoring/score';
import { useAnimatedNumber } from './useAnimatedNumber';

export function TopBar() {
  const engine = useEngine();
  const floor = useGame((s) => s.run?.floor ?? 1);
  const inBoss = useGame((s) => s.run?.inBoss ?? false);
  const bossStage = useGame((s) => s.run?.bossStage ?? 0);
  const challengeNumber = useGame((s) => s.run?.challengeNumber ?? 1);
  const score = useGame((s) => s.run?.score ?? 0);
  const streak = useGame((s) => s.run?.streak ?? 0);
  const hearts = useGame((s) => s.run?.hearts ?? 0);
  const maxHearts = useGame((s) => s.run?.maxHearts ?? 3);
  const shield = useGame((s) => s.run?.shield ?? false);
  const nitro = useGame((s) => s.run?.nitroArmed ?? false);
  const phase = useGame((s) => s.phase);
  const timeTrial = useGame((s) => s.run?.mode === 'timeTrial');
  const shown = useAnimatedNumber(score);
  const mult = comboMultiplier(streak);
  const total = inBoss ? BOSS_DIFFICULTY.stages : CHALLENGES_PER_FLOOR;
  const current = inBoss ? bossStage : challengeNumber - 1;

  return (
    <header className="topbar">
      <div className="topbar-floor">
        <div className="floor-label">{inBoss ? 'Final Floor' : `Floor ${floor}`}</div>
        <div className="floor-name">{inBoss ? 'The Head Librarian' : floorDisplayName(floor)}</div>
        <div className="pips" aria-label={`Challenge ${Math.min(current + 1, total)} of ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`pip ${i < current ? 'done' : i === current ? 'now' : ''} ${inBoss ? 'boss' : ''}`} />
          ))}
        </div>
      </div>
      <div className="topbar-score">
        <div className="score-value" aria-label={`Score ${score}`}>{shown.toLocaleString()}</div>
        <div className={`combo ${mult > 1 ? 'hot' : ''}`} key={mult}>
          {streak > 0 ? `${streak} streak · ×${mult}` : 'no combo'}
          {nitro && <span className="badge nitro">NITRO</span>}
        </div>
      </div>
      <div className="topbar-right">
        <div className="hearts" aria-label={timeTrial ? 'Time Trial' : `${hearts} engine hearts`}>
          {!timeTrial && Array.from({ length: maxHearts }, (_, i) => (
            <span key={i} className={`heart ${i < hearts ? 'full' : 'lost'}`}>
              <PixelIcon name={i < hearts ? 'heart' : 'heartEmpty'} size={26} />
            </span>
          ))}
          {shield && (
            <span className="heart shield" title="Bookmark active">
              <PixelIcon name="bookmark" size={22} />
            </span>
          )}
        </div>
        <button
          className="icon-btn"
          aria-label="Pause"
          disabled={phase !== 'PLAYING' && phase !== 'BOSS_CHALLENGE'}
          onClick={() => engine.dispatch({ type: 'PAUSE' })}
        >
          <PixelIcon name="pause" size={22} />
        </button>
      </div>
    </header>
  );
}
