import { useEffect, useState } from 'react';
import { useSave } from '../hooks/useGame';
import { dailyStatus, liveDailyStreak } from '../services/storage/storage';
import { dailyNumber, dateKey, msUntilNextDay } from '../utils/daily';
import { buildDailyShareText, shareText } from '../utils/share';
import { PixelIcon } from './PixelIcon';
import { TrailGrid } from './TrailGrid';

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(total % 60).padStart(2, '0')}s`;
}

/** Re-renders every second so the countdown and the date roll over live. */
function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function DailyCard({ onPlay }: { onPlay: () => void }) {
  const save = useSave();
  const now = useNow();
  const today = dateKey(now);
  const status = dailyStatus(save.daily, today);
  const streak = liveDailyStreak(save.daily, today);
  const result = save.daily.results[today];
  const [shared, setShared] = useState<string | null>(null);

  const streakBadge =
    streak > 0 ? (
      <span className="daily-streak" title={`Best streak: ${save.daily.bestStreak}`}>
        <PixelIcon name="flame" size={14} /> {streak}-day streak
      </span>
    ) : null;

  if (status === 'fresh') {
    return (
      <button className="mode-btn daily" onClick={onPlay}>
        <span className="mode-name">
          Daily Drive <span className="daily-number">#{dailyNumber(today)}</span>
        </span>
        <span className="mode-tag">Fifteen shelves, the same for everyone today. One try counts.</span>
        {streakBadge && <span className="mode-best">{streakBadge}</span>}
      </button>
    );
  }

  const share = async () => {
    if (!result) return;
    const r = await shareText(buildDailyShareText(today, result, streak, save.settings.colorblind ? 'colorblind' : 'standard'));
    setShared(r === 'copied' ? 'Copied!' : r === 'shared' ? 'Shared!' : 'Could not share');
    setTimeout(() => setShared(null), 2500);
  };

  return (
    <div className="mode-btn daily done" role="group" aria-label="Daily Drive">
      <div className="daily-head">
        <span className="mode-name">
          Daily Drive <span className="daily-number">#{dailyNumber(today)}</span>
        </span>
        {streakBadge}
      </div>
      {result ? (
        <div className="daily-result">
          <TrailGrid trail={result.trail} />
          <div>
            <div className="daily-score">{result.score.toLocaleString()}</div>
            <div className="muted small">{result.cleared ? 'Finished!' : 'Stalled out'}</div>
          </div>
        </div>
      ) : (
        <span className="mode-tag">Today's drive was left unfinished, so it can't be scored. Practice is open.</span>
      )}
      <div className="daily-foot">
        <span className="muted small">Next drive in {formatCountdown(msUntilNextDay(now))}</span>
        <span className="daily-actions">
          {result && (
            <button className="btn small" onClick={share}>
              {shared ?? 'Share'}
            </button>
          )}
          <button className="btn small ghost" onClick={onPlay}>
            Practice
          </button>
        </span>
      </div>
    </div>
  );
}
