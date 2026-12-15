import { useState } from 'react';
import { useEngine, useGame, useSave, useStageRect } from '../hooks/useGame';
import { CAR_UNLOCKS, type RecordKey } from '../services/storage/storage';
import { buildShareText, shareText } from '../utils/share';
import { floorDisplayName } from '../game/config/floors';
import { PixelIcon } from './PixelIcon';
import { useAnimatedNumber } from './useAnimatedNumber';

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
  const floorText = stats.reachedBoss ? 'The Head Librarian' : `${stats.highestFloor} · ${floorDisplayName(stats.highestFloor)}`;

  const share = async () => {
    const r = await shareText(buildShareText(run, victory));
    setShareState(r === 'copied' ? 'Copied to clipboard!' : r === 'shared' ? 'Shared!' : 'Could not share');
  };

  const Rec = ({ k }: { k: RecordKey }) => (records.has(k) ? <span className="new-record">NEW!</span> : null);

  return (
    <div className={`results-screen ${victory ? 'victory' : 'gameover'}`}>
      <div className="results-stage" ref={stageRef} />
      <div className="results-card book">
        <div className={`eyebrow ${victory ? '' : 'danger'}`}>{victory ? 'Victory!' : 'Engine stalled'}</div>
        <h2>{victory ? 'The Head Librarian is impressed!' : run.mode === 'endless' ? 'The stacks go on without you…' : 'Shelved for now'}</h2>
        {victory && <p className="muted">“Hmph. Remarkable spelling, little driver. You may keep your library card.”</p>}
        <div className="final-score">
          <div className="label">Final score {records.has('bestScore') && <span className="new-record">PERSONAL BEST!</span>}</div>
          <div className="big-number">{score.toLocaleString()}</div>
          {!records.has('bestScore') && best > 0 && <div className="muted small">Best: {best.toLocaleString()}</div>}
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
          <div>
            <dt>Best word <Rec k="bestWord" /></dt>
            <dd>{stats.bestWord ? `${stats.bestWord.word.toUpperCase()} (+${stats.bestWord.points})` : '—'}</dd>
          </div>
          <div>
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
        {unlocks.length > 0 && (
          <div className="unlock-note">
            <PixelIcon name="trophy" size={22} /> New car unlocked: <b>{unlocks.map((u) => u.label).join(', ')}</b> — pick it in the Garage!
          </div>
        )}
        <div className="modal-actions">
          <button className="btn primary" autoFocus onClick={onRetry}>
            {victory ? 'Drive again' : 'Retry'} <kbd>R</kbd>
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
