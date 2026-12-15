import { useEffect } from 'react';
import { getEngine } from '../game/engine/engineRef';
import { ITEM_IDS } from '../types/game';

/** Global keyboard controls. Disabled while a modal (e.g. settings) is open. */
export function useKeyboard(enabled: boolean, onRetry: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return;
      const engine = getEngine();
      const { phase } = engine.getState();
      const key = e.key;
      const d = engine.dispatch;

      if (phase === 'PLAYING' || phase === 'BOSS_CHALLENGE') {
        if (/^[a-zA-Z]$/.test(key)) {
          d({ type: 'TYPE_LETTER', letter: key });
        } else if (key === 'Backspace') {
          d({ type: 'BACKSPACE' });
        } else if (key === 'Delete') {
          d({ type: 'CLEAR_ANSWER' });
        } else if (key === 'Enter') {
          if (!e.repeat) d({ type: 'SUBMIT' });
        } else if (key === ' ') {
          d({ type: 'SHUFFLE' });
        } else if (key === '/') {
          d({ type: 'SKIP' });
        } else if (key >= '1' && key <= '4') {
          d({ type: 'USE_ITEM', item: ITEM_IDS[Number(key) - 1] });
        } else if (key === 'Escape') {
          d({ type: 'PAUSE' });
        } else return;
        e.preventDefault();
        return;
      }
      if (e.repeat) return;
      // Outside play, a focused button handles its own Enter/Space: tabbing to
      // "Quit to menu" and pressing Enter must quit, not run the screen default.
      if ((key === 'Enter' || key === ' ') && target?.closest('button, a, summary')) return;
      if (phase === 'PAUSED' && (key === 'Escape' || key === 'Enter')) d({ type: 'RESUME' });
      else if (phase === 'TUTORIAL' && (key === 'Enter' || key === ' ')) engine.dismissTutorial();
      else if (phase === 'FLOOR_TRANSITION' && key === 'Enter') d({ type: 'CONTINUE_FLOOR' });
      else if (phase === 'BOSS_INTRO' && key === 'Enter') d({ type: 'START_BOSS' });
      else if ((phase === 'GAME_OVER' || phase === 'VICTORY') && (key === 'Enter' || key === 'r' || key === 'R')) onRetry();
      else if ((phase === 'GAME_OVER' || phase === 'VICTORY') && (key === 'Escape' || key === 'm' || key === 'M')) d({ type: 'QUIT_TO_MENU' });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, onRetry]);
}
