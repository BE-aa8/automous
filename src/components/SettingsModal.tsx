import { useEffect, useState } from 'react';
import { useEngine, useSave } from '../hooks/useGame';
import { Modal } from './Overlays';
import type { OnScreenKeyboard } from '../services/storage/storage';

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const engine = useEngine();
  const { settings } = useSave();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <Modal label="Settings" className="settings">
      <h2>Settings</h2>
      <div className="setting-row">
        <label htmlFor="sfx">Sound effects</label>
        <input
          id="sfx"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.sfxVolume}
          disabled={!settings.sfxEnabled}
          onChange={(e) => engine.updateSettings({ sfxVolume: Number(e.target.value) })}
        />
        <Toggle checked={settings.sfxEnabled} onChange={(v) => engine.updateSettings({ sfxEnabled: v })} label="Sound effects on" />
      </div>
      <div className="setting-row">
        <label htmlFor="music">Music</label>
        <input
          id="music"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.musicVolume}
          disabled={!settings.musicEnabled}
          onChange={(e) => engine.updateSettings({ musicVolume: Number(e.target.value) })}
        />
        <Toggle checked={settings.musicEnabled} onChange={(v) => engine.updateSettings({ musicEnabled: v })} label="Music on" />
      </div>
      <div className="setting-row">
        <span>Reduced motion</span>
        <span className="muted small">Fewer shakes, flashes and particles</span>
        <Toggle checked={settings.reducedMotion} onChange={(v) => engine.updateSettings({ reducedMotion: v })} label="Reduced motion" />
      </div>
      <div className="setting-row">
        <span>Daily ghost car</span>
        <span className="muted small">Race your best drive, or in practice your official run</span>
        <Toggle checked={settings.ghostCar} onChange={(v) => engine.updateSettings({ ghostCar: v })} label="Daily ghost car" />
      </div>
      <div className="setting-row">
        <span>Colour-blind palette</span>
        <span className="muted small">Blue and orange in place of green and red</span>
        <Toggle checked={settings.colorblind} onChange={(v) => engine.updateSettings({ colorblind: v })} label="Colour-blind palette" />
      </div>
      <div className="setting-row">
        <span>On-screen keyboard</span>
        <div className="segmented" role="radiogroup" aria-label="On-screen keyboard">
          {(['auto', 'always', 'never'] as OnScreenKeyboard[]).map((v) => (
            <button
              key={v}
              role="radio"
              aria-checked={settings.onScreenKeyboard === v}
              className={settings.onScreenKeyboard === v ? 'on' : ''}
              onClick={() => engine.updateSettings({ onScreenKeyboard: v })}
            >
              {v === 'auto' ? 'Auto' : v === 'always' ? 'Always' : 'Never'}
            </button>
          ))}
        </div>
      </div>
      <details className="keys-help">
        <summary>Keyboard controls</summary>
        <ul>
          <li><kbd>A–Z</kbd> type · <kbd>Enter</kbd> submit · <kbd>⌫</kbd> delete · <kbd>Del</kbd> clear</li>
          <li><kbd>Space</kbd> shuffle tiles · <kbd>1</kbd>–<kbd>4</kbd> use items · <kbd>Esc</kbd> pause</li>
          <li>Results: <kbd>R</kbd> retry · <kbd>M</kbd> menu</li>
        </ul>
      </details>
      <div className="danger-zone">
        {!confirmReset ? (
          <button className="btn ghost danger" onClick={() => setConfirmReset(true)}>
            {resetDone ? 'Saved data reset' : 'Reset saved data…'}
          </button>
        ) : (
          <div className="confirm">
            <span>Erase all records, stats and unlocked cars? This can’t be undone.</span>
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setConfirmReset(false)}>
                Keep my records
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  engine.resetSave();
                  setConfirmReset(false);
                  setResetDone(true);
                }}
              >
                Yes, erase everything
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="modal-actions">
        <button className="btn primary" autoFocus onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={checked} aria-label={label} className={`toggle ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}
