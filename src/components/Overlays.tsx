import { useEffect, useRef, useState } from 'react';
import { useEngine, useGame, useGameEvent, useSave } from '../hooks/useGame';
import { floorDisplayName, themeForFloor } from '../game/config/floors';
import { ITEM_INFO } from './items';
import { PixelIcon } from './PixelIcon';
import { getMode, type ModeId } from '../game/progression/modes';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"]), summary';

export function Modal({ children, className = '', label }: { children: React.ReactNode; className?: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // Keep keyboard focus inside the dialog, and hand it back when it closes.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const node = ref.current;
    if (node && !node.contains(document.activeElement)) node.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !node) return;
      const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !node.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []);
  return (
    <div className="modal-backdrop">
      <div ref={ref} className={`modal book ${className}`} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

const TUTORIAL_PAGES = [
  {
    title: 'Welcome to the Library!',
    body: (
      <>
        <p>
          Our tiny driver wants to reach the top of the <b>enormous library</b>. Every shelf you pass asks a word puzzle.
        </p>
        <p>Solve all five puzzles on a floor to drive up to the next one. Five floors, then the Head Librarian herself.</p>
      </>
    ),
  },
  {
    title: 'Two kinds of puzzle',
    body: (
      <>
        <p>
          <b>Letter Shelf:</b> build a word from the tiles. Each tile can be used once. Longer words score more.
        </p>
        <p>
          <b>Librarian’s Rules:</b> type <i>any</i> real word that follows every rule — like “Begins with B” and “Ends with T”.
          Rules tick green as you type.
        </p>
      </>
    ),
  },
  {
    title: 'Hearts, clocks & items',
    body: (
      <>
        <p>
          You have <b>3 engine hearts</b>. A real word that breaks a rule, or running out of time, costs one. Made-up words
          only cost 3 seconds — experiment freely!
        </p>
        <p>
          Chain answers for a <b>combo</b> (up to ×5) and earn items: Coffee, Dictionary, Bookmark and Nitro.
        </p>
        <p className="keys-hint">
          Keys: type letters · <kbd>Enter</kbd> drive · <kbd>⌫</kbd> delete · <kbd>Space</kbd> shuffle · <kbd>1–4</kbd> items ·{' '}
          <kbd>Esc</kbd> pause
        </p>
      </>
    ),
  },
];

const MODE_INTROS: Partial<Record<ModeId, { title: string; body: React.ReactNode }>> = {
  endless: {
    title: 'Endless Stacks',
    body: (
      <>
        <p>
          No Head Librarian here: the shelves just keep going. Every floor is a little harder and the clock a little
          shorter.
        </p>
        <p>You have the usual three hearts. How high can you climb before the engine gives out?</p>
      </>
    ),
  },
  daily: {
    title: 'Daily Drive',
    body: (
      <>
        <p>
          <b>Fifteen shelves, the same for everyone today.</b> Three floors, then a finish line.
        </p>
        <p>
          Only your <b>first run each day counts</b>, and it counts from the moment you start. Replays are practice. Play on
          consecutive days to build a streak, and share your result grid when you're done.
        </p>
      </>
    ),
  },
  timeTrial: {
    title: 'Time Trial',
    body: (
      <>
        <p>
          One <b>burning fuse</b> for the whole run instead of a clock per shelf. Every correct word adds time to it, and
          longer words add more.
        </p>
        <p>
          No hearts: a word that breaks a rule burns 5 seconds, and so does <b>Skip</b> (<kbd>/</kbd>) if a shelf has you
          stuck. When the fuse runs out, the run ends.
        </p>
      </>
    ),
  },
};

export function TutorialOverlay() {
  const engine = useEngine();
  const mode = useGame((s) => s.run?.mode ?? 'library');
  const knowsBasics = useSave().tutorialSeen;
  const [page, setPage] = useState(0);
  const intro = MODE_INTROS[mode];
  // Other modes get their own card, plus the basics if this is the player's first game.
  const pages = intro
    ? [intro, ...(knowsBasics ? [] : mode === 'timeTrial' ? TUTORIAL_PAGES.slice(1, 2) : TUTORIAL_PAGES.slice(1))]
    : TUTORIAL_PAGES;
  const p = pages[Math.min(page, pages.length - 1)];
  const last = page >= pages.length - 1;
  return (
    <Modal label="How to play" className="tutorial">
      <h2>{p.title}</h2>
      <div className="tutorial-body">{p.body}</div>
      <div className="tutorial-dots">
        {pages.length > 1 && pages.map((_, i) => <span key={i} className={i === page ? 'on' : ''} />)}
      </div>
      <div className="modal-actions">
        <button className="btn ghost" onClick={() => engine.dismissTutorial()}>
          Skip
        </button>
        <button className="btn primary" autoFocus onClick={() => (last ? engine.dismissTutorial() : setPage(page + 1))}>
          {last ? 'Start the engine!' : 'Next'}
        </button>
      </div>
    </Modal>
  );
}

export function PauseOverlay({ onSettings }: { onSettings: () => void }) {
  const engine = useEngine();
  return (
    <Modal label="Paused" className="pause">
      <h2>Paused</h2>
      <p className="muted">The clock has stopped. Your letters are tucked away safely.</p>
      <div className="stack">
        <button className="btn primary" autoFocus onClick={() => engine.dispatch({ type: 'RESUME' })}>
          Resume
        </button>
        <button className="btn" onClick={onSettings}>
          Settings
        </button>
        <button className="btn ghost" onClick={() => engine.dispatch({ type: 'QUIT_TO_MENU' })}>
          Quit to menu
        </button>
      </div>
    </Modal>
  );
}

export function FloorCompleteOverlay() {
  const engine = useEngine();
  const summary = useGame((s) => s.run?.floorSummary ?? null);
  const mode = useGame((s) => s.run?.mode ?? 'library');
  if (!summary) return null;
  const def = getMode(mode);
  const toBoss = def.hasBoss && def.floors !== null && summary.floor >= def.floors;
  const toFinish = !def.hasBoss && def.floors !== null && summary.floor >= def.floors;
  const next = summary.floor + 1;
  return (
    <Modal label="Floor complete" className="floor-complete">
      <div className="eyebrow">Floor {summary.floor} complete!</div>
      <h2>{floorDisplayName(summary.floor)}</h2>
      <div className="big-number">+{summary.points.toLocaleString()}</div>
      <ul className="score-lines compact">
        {summary.bonusLines.map((l) => (
          <li key={l.label}>
            <span>{l.label}</span>
            <span>+{l.points}</span>
          </li>
        ))}
      </ul>
      <div className="word-chips">
        {summary.words.length ? summary.words.map((w, i) => <span key={i} className="chip">{w.toUpperCase()}</span>) : <span className="muted">No words this floor — keep going!</span>}
      </div>
      <div className="rewards">
        {summary.reward && (
          <span className="reward">
            <PixelIcon name={ITEM_INFO[summary.reward].icon} size={22} /> +1 {ITEM_INFO[summary.reward].name}
          </span>
        )}
        {summary.fuelMs ? (
          <span className="reward">
            <PixelIcon name="coffee" size={22} /> Perfect floor: fuse +{Math.round(summary.fuelMs / 1000)}s
          </span>
        ) : null}
        {summary.healed && (
          <span className="reward">
            <PixelIcon name="heart" size={22} /> Perfect floor tune-up: +1 heart
          </span>
        )}
        {summary.mistakes > 0 && <span className="muted">{summary.mistakes} bump{summary.mistakes > 1 ? 's' : ''} on this floor</span>}
      </div>
      <button className="btn primary wide" autoFocus onClick={() => engine.dispatch({ type: 'CONTINUE_FLOOR' })}>
        {toBoss
          ? 'Approach the Head Librarian…'
          : toFinish
            ? `Cross the finish line (+${def.finishBonus})`
            : `Drive up to Floor ${next}: ${themeForFloor(next).name}`}
      </button>
    </Modal>
  );
}

export function BossIntroOverlay() {
  const engine = useEngine();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 1200);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="boss-intro">
      <div className="boss-card book">
        <div className="eyebrow danger">The top of the stacks</div>
        <h2>The Head Librarian</h2>
        <p>
          “Shhh. So, the little driver has reached my desk. You will fulfil <b>three decrees</b>, each sterner than the last.
          Fail, and you will be <i>shelved</i>.”
        </p>
        <button className="btn primary wide" disabled={!ready} onClick={() => engine.dispatch({ type: 'START_BOSS' })}>
          {ready ? 'Accept the decrees' : '…'}
        </button>
      </div>
    </div>
  );
}

/** Big title card when entering a new floor. */
export function FloorBanner() {
  const [banner, setBanner] = useState<{ id: number; eyebrow: string; title: string } | null>(null);
  useGameEvent(['floorEnter', 'bossStart'], (e) => {
    if (e.name === 'bossStart') setBanner({ id: Date.now(), eyebrow: 'Final challenge', title: 'The Head Librarian' });
    else setBanner({ id: Date.now(), eyebrow: `Floor ${e.floor}`, title: floorDisplayName(e.floor ?? 1) });
  });
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 2200);
    return () => clearTimeout(t);
  }, [banner]);
  if (!banner) return null;
  return (
    <div className="floor-banner" key={banner.id} aria-live="polite">
      <div className="eyebrow">{banner.eyebrow}</div>
      <div className="banner-title">{banner.title}</div>
    </div>
  );
}
