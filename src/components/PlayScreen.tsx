import { useStageRect, useGame } from '../hooks/useGame';
import { TopBar } from './TopBar';
import { TimerBar } from './TimerBar';
import { PuzzlePanel } from './PuzzlePanel';
import { ItemBar } from './ItemBar';
import { GhostChip } from './GhostChip';
import { themeForFloor } from '../game/config/floors';

export function PlayScreen() {
  const stageRef = useStageRect('play');
  const floor = useGame((s) => s.run?.floor ?? 1);
  const inBoss = useGame((s) => s.run?.inBoss ?? false);
  const phase = useGame((s) => s.phase);
  const theme = themeForFloor(floor);
  return (
    <div
      className={`play-screen ${inBoss ? 'boss' : ''} ${phase === 'PAUSED' ? 'paused' : ''}`}
      style={{ ['--accent' as string]: inBoss ? '#8a3a4a' : theme.accent, ['--accent-soft' as string]: inBoss ? '#d89aa8' : theme.accentSoft }}
    >
      <TopBar />
      <div className="play-stage" ref={stageRef}>
        {!inBoss && <GhostChip />}
      </div>
      {phase !== 'BOSS_INTRO' && (
        <>
          <TimerBar />
          <div className="play-bottom">
            <PuzzlePanel />
            <ItemBar />
          </div>
        </>
      )}
    </div>
  );
}
