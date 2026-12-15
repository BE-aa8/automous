import { useState } from 'react';
import { useGame, useGameEvent } from '../hooks/useGame';
import { TIME_TRIAL } from '../game/config/timeTrial';

export function TimerBar() {
  const left = useGame((s) => s.run?.timeLeftMs ?? 0);
  const timeTrial = useGame((s) => s.run?.mode === 'timeTrial');
  const limit = useGame((s) => (timeTrial ? TIME_TRIAL.capMs : s.run?.challenge?.timeLimitMs ?? 1));
  const phase = useGame((s) => s.phase);
  // Floating "+7s" / "−5s" when the Time Trial fuse changes.
  const [delta, setDelta] = useState<{ id: number; ms: number } | null>(null);
  useGameEvent(['refuel', 'skip'], (e) => e.fuelMs && setDelta({ id: Date.now(), ms: e.fuelMs }));
  const share = Math.max(0, Math.min(1, left / limit));
  const secs = Math.ceil(left / 1000);
  const tone = timeTrial
    ? left > 20_000 ? 'ok' : left > 10_000 ? 'warn' : 'danger'
    : share > 0.5 ? 'ok' : share > 0.25 ? 'warn' : 'danger';
  const frozen = phase !== 'PLAYING' && phase !== 'BOSS_CHALLENGE';
  return (
    <div
      className={`timer ${tone} ${frozen ? 'frozen' : ''} ${timeTrial ? 'fuse' : ''}`}
      role="timer"
      aria-label={`${secs} seconds left${timeTrial ? ' on the fuse' : ''}`}
    >
      <div className="timer-track">
        <div className="timer-fill" style={{ transform: `scaleX(${share})` }} />
      </div>
      <div className="timer-secs">{secs}s</div>
      {delta && (
        <span key={delta.id} className={`fuse-delta ${delta.ms > 0 ? 'gain' : 'loss'}`} aria-hidden>
          {delta.ms > 0 ? '+' : '−'}
          {Math.round(Math.abs(delta.ms) / 1000)}s
        </span>
      )}
    </div>
  );
}
