import { useGame } from '../hooks/useGame';

export function TimerBar() {
  const left = useGame((s) => s.run?.timeLeftMs ?? 0);
  const limit = useGame((s) => s.run?.challenge?.timeLimitMs ?? 1);
  const phase = useGame((s) => s.phase);
  const share = Math.max(0, Math.min(1, left / limit));
  const secs = Math.ceil(left / 1000);
  const tone = share > 0.5 ? 'ok' : share > 0.25 ? 'warn' : 'danger';
  const frozen = phase !== 'PLAYING' && phase !== 'BOSS_CHALLENGE';
  return (
    <div className={`timer ${tone} ${frozen ? 'frozen' : ''}`} role="timer" aria-label={`${secs} seconds left`}>
      <div className="timer-track">
        <div className="timer-fill" style={{ transform: `scaleX(${share})` }} />
      </div>
      <div className="timer-secs">{secs}s</div>
    </div>
  );
}
