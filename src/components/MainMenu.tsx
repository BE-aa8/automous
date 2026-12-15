import { useState } from 'react';
import { useEngine, useSave, useStageRect } from '../hooks/useGame';
import { MODES, type ModeId } from '../game/progression/modes';
import { CAR_UNLOCKS } from '../services/storage/storage';
import { CAR_COLORS } from '../game/art/characters';
import { PixelIcon } from './PixelIcon';
import { Modal } from './Overlays';
import { DailyCard } from './DailyCard';
import { StampCard } from './Stamps';
import { JournalModal } from './Journal';

export function MainMenu({ onSettings, onPlay }: { onSettings: () => void; onPlay: (mode: ModeId) => void }) {
  const engine = useEngine();
  const save = useSave();
  const stageRef = useStageRect('menu');
  const [panel, setPanel] = useState<'none' | 'garage' | 'credits' | 'stats' | 'stamps' | 'journal'>('none');

  return (
    <div className="menu-screen">
      <div className="menu-title">
        <h1 className="logo" aria-label="Automous">
          {'AUTOMOUS'.split('').map((c, i) => (
            <span key={i} style={{ animationDelay: `${i * 80}ms` }}>
              {c}
            </span>
          ))}
        </h1>
        <p className="tagline">A tiny mouse. A tiny car. An enormous library of words.</p>
      </div>
      <div className="menu-stage" ref={stageRef} />
      <div className="menu-card book">
        <div className="mode-buttons">
          {MODES.filter((m) => m.available && m.id !== 'daily').map((m) => {
            const rec = m.available ? save.records[m.id as ModeId] : null;
            return (
              <button
                key={m.id}
                className={`mode-btn ${m.available ? '' : 'soon'} ${m.id === 'library' ? 'primary' : ''}`}
                disabled={!m.available}
                onClick={() => onPlay(m.id as ModeId)}
              >
                <span className="mode-name">{m.name}</span>
                <span className="mode-tag">{m.available ? m.tagline : 'Coming soon'}</span>
                {rec && rec.bestScore > 0 && (
                  <span className="mode-best">
                    <PixelIcon name="star" size={14} /> Best {rec.bestScore.toLocaleString()}
                    {m.id === 'endless' && rec.highestFloor > 0 ? ` · floor ${rec.highestFloor}` : ''}
                  </span>
                )}
              </button>
            );
          })}
          <DailyCard onPlay={() => onPlay('daily')} />
        </div>
        {MODES.some((m) => !m.available) && (
          <div className="coming-soon">
            Coming soon: {MODES.filter((m) => !m.available).map((m) => m.name).join(' · ')}
          </div>
        )}
        <div className="menu-links">
          <button className="btn small" onClick={() => setPanel('garage')}>
            Garage
          </button>
          <button className="btn small" onClick={() => setPanel('stats')}>
            Records
          </button>
          <button className="btn small" onClick={() => setPanel('stamps')}>
            Stamps
          </button>
          <button className="btn small" onClick={() => setPanel('journal')}>
            Journal
          </button>
          <button className="btn small" onClick={onSettings}>
            <PixelIcon name="gear" size={16} /> Settings
          </button>
          <button className="btn small ghost" onClick={() => setPanel('credits')}>
            Credits
          </button>
        </div>
      </div>

      {panel === 'garage' && (
        <Modal label="Garage" className="garage">
          <h2>Garage</h2>
          <p className="muted">Unlock new paint jobs by climbing the library.</p>
          <div className="cars">
            {CAR_UNLOCKS.map((u) => {
              const unlocked = save.unlockedCars.includes(u.color);
              const selected = save.settings.carColor === u.color;
              return (
                <button
                  key={u.color}
                  className={`car-swatch ${selected ? 'selected' : ''}`}
                  disabled={!unlocked}
                  onClick={() => engine.updateSettings({ carColor: u.color })}
                  aria-pressed={selected}
                >
                  <span className="swatch" style={{ background: unlocked ? CAR_COLORS[u.color].body : '#6a6058' }}>
                    {!unlocked && '?'}
                  </span>
                  <span className="car-label">{unlocked ? u.label : '???'}</span>
                  <span className="muted small">{unlocked ? (selected ? 'Driving' : 'Tap to drive') : u.requirement}</span>
                </button>
              );
            })}
          </div>
          <div className="modal-actions">
            <button className="btn primary" autoFocus onClick={() => setPanel('none')}>
              Back
            </button>
          </div>
        </Modal>
      )}

      {panel === 'stats' && (
        <Modal label="Records" className="records">
          <h2>Records</h2>
          <dl className="stats-grid">
            <div>
              <dt>Library Run best</dt>
              <dd>{save.records.library.bestScore.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Endless best</dt>
              <dd>
                {save.records.endless.bestScore.toLocaleString()}
                {save.records.endless.highestFloor ? ` (floor ${save.records.endless.highestFloor})` : ''}
              </dd>
            </div>
            <div>
              <dt>Time Trial best</dt>
              <dd>{save.records.timeTrial.bestScore.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Daily Drives</dt>
              <dd>
                {save.daily.played} played · {save.daily.cleared} finished
              </dd>
            </div>
            <div>
              <dt>Best daily streak</dt>
              <dd>{save.daily.bestStreak} days</dd>
            </div>
            <div>
              <dt>Games played</dt>
              <dd>{save.gamesPlayed}</dd>
            </div>
            <div>
              <dt>Head Librarian defeated</dt>
              <dd>{save.gamesWon}×</dd>
            </div>
            <div>
              <dt>Total words</dt>
              <dd>{save.totalWords}</dd>
            </div>
            <div>
              <dt>Best combo</dt>
              <dd>×{save.bestCombo}</dd>
            </div>
            <div>
              <dt>Longest word</dt>
              <dd>{save.longestWord ? save.longestWord.toUpperCase() : '—'}</dd>
            </div>
            <div>
              <dt>Best word</dt>
              <dd>{save.bestWord ? `${save.bestWord.word.toUpperCase()} (+${save.bestWord.points})` : '—'}</dd>
            </div>
          </dl>
          <div className="modal-actions">
            <button className="btn primary" autoFocus onClick={() => setPanel('none')}>
              Back
            </button>
          </div>
        </Modal>
      )}

      {panel === 'stamps' && (
        <Modal label="Library card stamps" className="stamps-modal">
          <h2>Library Card</h2>
          <StampCard owned={save.stamps} />
          <div className="modal-actions">
            <button className="btn primary" autoFocus onClick={() => setPanel('none')}>
              Back
            </button>
          </div>
        </Modal>
      )}

      {panel === 'journal' && <JournalModal onClose={() => setPanel('none')} />}

      {panel === 'credits' && (
        <Modal label="Credits" className="credits">
          <h2>Credits</h2>
          <p>
            <b>Automous</b> — design, code, pixel art and music generated in-house. All sprites and scenery are drawn
            procedurally; all sound is synthesised live.
          </p>
          <p className="small">
            Word list: <b>SCOWL</b> (Spell Checker Oriented Word Lists) © Kevin Atkinson and contributors, used under its
            permissive licence. Fonts: <b>Pixelify Sans</b> and <b>Nunito</b> (SIL Open Font License). Built with React,
            Phaser and Vite.
          </p>
          <p className="muted small">No accounts, no ads, no tracking. Your records live in this browser only.</p>
          <div className="modal-actions">
            <button className="btn primary" autoFocus onClick={() => setPanel('none')}>
              Back
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
