import { useCallback, useEffect, useState } from 'react';
import { loadDictionary } from '../services/dictionary/dictionary';
import { GameEngine } from '../game/engine/GameEngine';
import { setEngine } from '../game/engine/engineRef';
import { getAudio } from '../game/systems/audio';
import { GameCanvas } from '../components/GameCanvas';
import { useEngine, useGame, useSave } from '../hooks/useGame';
import { useKeyboard } from '../hooks/useKeyboard';
import { MainMenu } from '../components/MainMenu';
import { PlayScreen } from '../components/PlayScreen';
import { BossIntroOverlay, FloorBanner, FloorCompleteOverlay, PauseOverlay, TutorialOverlay } from '../components/Overlays';
import { ResultsScreen } from '../components/ResultsScreen';
import { SettingsModal } from '../components/SettingsModal';
import { Announcer } from '../components/Announcer';
import type { ModeId } from '../game/progression/modes';

export function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let engine: GameEngine | null = null;
    let cancelled = false;
    loadDictionary()
      .then((dict) => {
        if (cancelled) return;
        engine = new GameEngine(dict);
        setEngine(engine);
        // Handy for debugging and automated playtests: dev builds, or ?debug.
        if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) {
          (window as unknown as { __automous: GameEngine }).__automous = engine;
        }
        getAudio();
        setReady(true);
      })
      .catch((e) => setError(String(e)));
    return () => {
      cancelled = true;
      engine?.destroy();
      setEngine(null);
      setReady(false);
    };
  }, []);

  if (error) return <div className="loading">Something went wrong loading the library: {error}</div>;
  if (!ready) return <LoadingScreen />;
  return <Game />;
}

function LoadingScreen() {
  return (
    <div className="loading">
      <div className="loading-mouse" aria-hidden>
        🐭
      </div>
      <div>Dusting off the shelves…</div>
    </div>
  );
}

function Game() {
  const engine = useEngine();
  const phase = useGame((s) => s.phase);
  const mode = useGame((s) => s.run?.mode ?? null);
  const { reducedMotion, colorblind } = useSave().settings;
  useEffect(() => {
    // On <html> so portaled modals pick up the palette too.
    document.documentElement.classList.toggle('cb', colorblind);
  }, [colorblind]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lastMode, setLastMode] = useState<ModeId>('library');

  const play = useCallback(
    (m: ModeId) => {
      setLastMode(m);
      getAudio().unlock();
      engine.startRun(m);
    },
    [engine],
  );
  const retry = useCallback(() => play(mode ?? lastMode), [play, mode, lastMode]);

  useKeyboard(!settingsOpen, retry);

  // Unlock audio on the first interaction; pause when the tab is hidden.
  useEffect(() => {
    const unlock = () => getAudio().unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    const onVis = () => {
      if (document.hidden) engine.dispatch({ type: 'PAUSE' });
    };
    document.addEventListener('visibilitychange', onVis);
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('.btn, .mode-btn, .item, .toggle, .segmented button, .car-swatch')) getAudio().uiTap();
    };
    window.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('click', onClick);
    };
  }, [engine]);

  // Main-menu Enter starts a Library Run.
  useEffect(() => {
    if (phase !== 'MAIN_MENU' || settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button')) play('library');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, settingsOpen, play]);

  const inRun = phase !== 'MAIN_MENU' && phase !== 'GAME_OVER' && phase !== 'VICTORY';

  return (
    <div className={`app ${reducedMotion ? 'reduced-motion' : ''}`}>
      <GameCanvas />
      <div className="ui-layer">
        {phase === 'MAIN_MENU' && <MainMenu onSettings={() => setSettingsOpen(true)} onPlay={play} />}
        {inRun && <PlayScreen />}
        {phase === 'TUTORIAL' && <TutorialOverlay />}
        {phase === 'PAUSED' && !settingsOpen && <PauseOverlay onSettings={() => setSettingsOpen(true)} />}
        {phase === 'FLOOR_TRANSITION' && <FloorCompleteOverlay />}
        {phase === 'BOSS_INTRO' && <BossIntroOverlay />}
        {(phase === 'GAME_OVER' || phase === 'VICTORY') && <ResultsScreen victory={phase === 'VICTORY'} onRetry={retry} />}
        <FloorBanner />
        <Announcer />
        {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      </div>
    </div>
  );
}
