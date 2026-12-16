import { useEffect, useRef, useState } from 'react';
import { useEngine, useGame, useGameEvent } from '../hooks/useGame';
import { describeConstraint } from '../game/challenges/describe';
import { floorDisplayName } from '../game/config/floors';
import { CHALLENGES_PER_FLOOR } from '../game/config/difficulty';
import { ITEM_INFO } from './items';
import { ghostStanding } from '../game/progression/ghost';

/**
 * Screen-reader narration. Game moments (a new puzzle, a result, a low
 * timer) are spoken through one polite live region, instead of marking whole
 * panels as live and re-reading everything on every keystroke.
 */
export function Announcer() {
  const engine = useEngine();
  const [message, setMessage] = useState({ id: 0, text: '' });
  const say = (text: string) => setMessage((m) => ({ id: m.id + 1, text }));

  useGameEvent(
    ['challengeStart', 'floorEnter', 'bossStart', 'success', 'timeout', 'floorComplete', 'gameOver', 'victory', 'itemEarned', 'heartLost'],
    (e) => {
      const run = engine.getState().run;
      if (!run) return;
      switch (e.name) {
        case 'floorEnter':
        case 'challengeStart':
        case 'bossStart': {
          // floorEnter comes with the first challenge of a floor; describe it once.
          const c = run.challenge;
          if (!c) return;
          const where = run.inBoss
            ? `Head Librarian's decree ${run.bossStage + 1} of 3`
            : `Floor ${run.floor}, ${floorDisplayName(run.floor)}. Shelf ${run.challengeNumber} of ${CHALLENGES_PER_FLOOR}`;
          const rules = c.constraints
            .filter((k) => k.type !== 'bank')
            .map(describeConstraint)
            .join('. ');
          const letters = c.tiles ? ` Letters: ${c.tiles.map((t) => t.letter.toUpperCase()).join(' ')}.` : '';
          const time = run.mode === 'timeTrial' ? `${Math.ceil(run.timeLeftMs / 1000)} seconds on the fuse` : `${Math.round(c.timeLimitMs / 1000)} seconds`;
          say(`${where}. ${c.title}. ${rules}.${letters} ${time}.`);
          break;
        }
        case 'success': {
          const b = e.breakdown;
          const fuel = run.lastResult?.kind === 'success' && run.lastResult.fuelMs ? ` Fuse plus ${Math.round(run.lastResult.fuelMs / 1000)} seconds.` : '';
          let ghost = '';
          const standing = run.ghost ? ghostStanding(run.ghost, run) : null;
          if (standing && 'deltaMs' in standing) {
            const s = (Math.abs(standing.deltaMs) / 1000).toFixed(1);
            ghost = ` ${s} seconds ${standing.deltaMs <= 0 ? 'ahead of' : 'behind'} your ghost.`;
          }
          if (b) say(`Correct! ${b.word.toUpperCase()}, plus ${b.total} points. Score ${run.score}.${fuel}${ghost}`);
          break;
        }
        case 'timeout':
          say(`Out of time. ${run.lastResult?.kind === 'failure' && run.lastResult.samples.length ? `Possible answers: ${run.lastResult.samples.join(', ')}.` : ''}`);
          break;
        case 'heartLost':
          say(`Engine damaged. ${run.hearts} heart${run.hearts === 1 ? '' : 's'} left.`);
          break;
        case 'itemEarned':
          if (e.item) say(`Earned a ${ITEM_INFO[e.item].name}.`);
          break;
        case 'floorComplete':
          say(`Floor ${e.floor} complete.`);
          break;
        case 'gameOver':
          say(`Game over. Final score ${run.score}.`);
          break;
        case 'victory':
          say(`Victory! Final score ${run.score}.`);
          break;
      }
    },
  );

  // Low-time warnings at 10 and 5 seconds.
  const secs = useGame((s) => (s.phase === 'PLAYING' || s.phase === 'BOSS_CHALLENGE' ? Math.ceil((s.run?.timeLeftMs ?? 0) / 1000) : -1));
  const warned = useRef<number | null>(null);
  useEffect(() => {
    if ((secs === 10 || secs === 5) && warned.current !== secs) {
      warned.current = secs;
      say(`${secs} seconds left`);
    }
    if (secs > 10) warned.current = null;
  }, [secs]);

  return (
    <div className="sr-only" aria-live="polite" aria-atomic="true">
      <span key={message.id}>{message.text}</span>
    </div>
  );
}
