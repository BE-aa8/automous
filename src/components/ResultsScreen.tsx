import { useState } from 'react';
import { useEngine, useGame, useSave, useStageRect } from '../hooks/useGame';
import { CAR_UNLOCKS, liveDailyStreak, type RecordKey } from '../services/storage/storage';
import { dailyNumber } from '../utils/daily';
import { TrailGrid } from './TrailGrid';
import { Stamp } from './Stamps';
import { buildShareText, shareText } from '../utils/share';
import { floorDisplayName } from '../game/config/floors';
import { PixelIcon } from './PixelIcon';
import { useAnimatedNumber } from './useAnimatedNumber';
import { ghostVerdict } from '../game/progression/ghost';

export function ResultsScreen({ victory, onRetry }: { victory: boolean; onRetry: () => void }) {
  const engine = useEngine();
  const run = useGame((s) => s.run);
  const save = useSave();
  const stageRef = useStageRect('result');
  const [shareState, setShareState] = useState<string | null>(null);
  const score = useAnimatedNumber(run?.score ?? 0, 1200);
  if (!run) return null;
  const stats = run.stats;
  const records = new Set(run.newRecords as RecordKey[]);
  const best = save.records[run.mode].bestScore;
  const unlocks = engine.lastUnlocks.map((c) => CAR_UNLOCKS.find((u) => u.color === c)!).filter(Boolean);
  const daily = run.mode === 'daily' && run.dailyKey !== null;
  const streak = daily ? liveDailyStreak(save.daily, run.dailyKey!) : 0;
  const floorText = stats.reachedBoss
    ? 'The Head Librarian'
    : daily
      ? `${stats.highestFloor} of 3 · ${floorDisplayName(stats.highestFloor)}`
      : `${stats.highestFloor} · ${floorDisplayName(stats.highestFloor)}`;

  let eyebrow = victory ? 'Victory!' : 'Engine stalled';
  let title = victory
    ? 'The Head Librarian is impressed!'
    : run.mode === 'endless'
      ? 'The stacks go on without you…'
      : 'Shelved for now';
  if (run.mode === 'timeTrial') {
    eyebrow = 'Time Trial';
    title = 'The fuse burned out!';
  }
  if (daily) {
    eyebrow = `Daily Drive #${dailyNumber(run.dailyKey!)}${run.practice ? ' · practice' : ''}`;
    title = victory ? 'Across the finish line!' : 'Stalled on today’s drive';
  }

  const share = async () => {
    const r = await shareText(buildShareText(run, victory, streak, save.settings.colorblind ? 'colorblind' : 'standard'));
    setShareState(r === 'copied' ? 'Copied to clipboard!' : r === 'shared' ? 'Shared!' : 'Could not share');
  };

  const Rec = ({ k }: { k: RecordKey }) => (records.has(k) ? <span className="new-record">NEW!</span> : null);

  return (
    <div className={`results-screen ${victory ? 'victory' : 'gameover'}`}>
      <div className="results-stage" ref={stageRef} />
      <div className="results-card book">
        <div className={`eyebrow ${victory ? '' : 'danger'}`}>{eyebrow}</div>
        <h2>{title}</h2>
        {victory && run.mode === 'library' && (
          <p className="muted">“Hmph. Remarkable spelling, little driver. You may keep your library card.”</p>
        )}
        {daily && (
          <div className="daily-summary">
            <TrailGrid trail={stats.trail} size="large" />
            <div className="muted small">
              {run.practice
                ? 'Practice replay: today’s official score is already in.'
                : streak > 0
                  ? `Daily streak: ${streak} day${streak === 1 ? '' : 's'}${records.has('dailyStreak') ? ' (new best!)' : ''}. Same shelves for everyone; come back tomorrow for new ones.`
                  : 'Come back tomorrow for new shelves.'}
            </div>
          </div>
        )}
        {run.ghost && (
          <p className="ghost-note">
            <span className="ghost-chip-label">Ghost</span> {ghostVerdict(run.ghost, run, victory)}
          </p>
        )}
        <div className="final-score">
          <div className="label">Final score {records.has('bestScore') && <span className="new-record">PERSONAL BEST!</span>}</div>
          <div className="big-number">{score.toLocaleString()}</div>
          {!records.has('bestScore') && best > 0 && !run.practice && (
            <div className="muted small">Best: {best.toLocaleString()}</div>
          )}
        </div>
        <dl className="stats-grid">
          <div>
            <dt>Highest floor <Rec k="highestFloor" /></dt>
            <dd>{floorText}</dd>
          </div>
          <div>
            <dt>Words driven</dt>
            <dd>{stats.words.length}</dd>
          </div>
          <div className="wide">
            <dt>Best word <Rec k="bestWord" /></dt>
            <dd>{stats.bestWord ? `${stats.bestWord.word.toUpperCase()} (+${stats.bestWord.points})` : '—'}</dd>
          </div>
          <div className="wide">
            <dt>Longest word <Rec k="longestWord" /></dt>
            <dd>{stats.longestWord ? stats.longestWord.toUpperCase() : '—'}</dd>
          </div>
          <div>
            <dt>Longest combo <Rec k="bestCombo" /></dt>
            <dd>×{stats.bestCombo}</dd>
          </div>
          <div>
            <dt>Missed shelves</dt>
            <dd>{stats.challengesFailed}</dd>
          </div>
        </dl>
        {engine.lastNewWords.length > 0 && (
          <p className="journal-note">
            <PixelIcon name="dictionary" size={18} />{' '}
            <span>
              {engine.lastNewWords.length} new word{engine.lastNewWords.length === 1 ? '' : 's'} for your journal:{' '}
              <b>
                {engine.lastNewWords
                  .slice(0, 6)
                  .map((w) => w.toUpperCase())
                  .join(', ')}
              </b>
              {engine.lastNewWords.length > 6 ? ` and ${engine.lastNewWords.length - 6} more` : ''}
            </span>
          </p>
        )}
        {engine.lastStamps.length > 0 && (
          <div className="new-stamps">
            <div className="label">New stamp{engine.lastStamps.length > 1 ? 's' : ''} on your library card!</div>
            <ul className="stamp-list compact">
              {engine.lastStamps.map((id) => (
                <Stamp key={id} id={id} earned="" fresh />
              ))}
            </ul>
          </div>
        )}
        {unlocks.length > 0 && (
          <div className="unlock-note">
            <PixelIcon name="trophy" size={22} /> New car unlocked: <b>{unlocks.map((u) => u.label).join(', ')}</b> — pick it in the Garage!
          </div>
        )}
        <div className="modal-actions">
          <button className="btn primary" autoFocus onClick={onRetry}>
            {daily ? 'Practice' : victory ? 'Drive again' : 'Retry'} <kbd>R</kbd>
          </button>
          <button className="btn" onClick={share}>
            Share
          </button>
          <button className="btn ghost" onClick={() => engine.dispatch({ type: 'QUIT_TO_MENU' })}>
            Main menu <kbd>M</kbd>
          </button>
        </div>
        {shareState && <div className="muted small center">{shareState}</div>}
      </div>
    </div>
  );
}
