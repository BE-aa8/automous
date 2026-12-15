import { memo, useMemo } from 'react';
import { useCoarsePointer, useEngine, useGame, useSave } from '../hooks/useGame';
import type { Constraint } from '../types/challenge';
import { describeConstraint } from '../game/challenges/describe';
import { liveStatus, lengthBounds } from '../game/challenges/constraints';
import { RARE_LETTERS } from '../services/dictionary/normalize';
import { ResultCard } from './ResultCard';

const SUBTITLE = {
  letterBank: 'Spell a word using the letters on the shelf.',
  rules: 'Spell any word that follows every rule.',
  pattern: 'Fill in the missing pages to make a word.',
};

export function PuzzlePanel() {
  const challenge = useGame((s) => s.run?.challenge ?? null);
  const phase = useGame((s) => s.phase);
  const save = useSave();
  const coarse = useCoarsePointer();
  if (!challenge) return null;

  const pref = save.settings.onScreenKeyboard;
  const needsKeyboard = !challenge.tiles;
  const showKeyboard = needsKeyboard && (pref === 'always' || (pref === 'auto' && coarse));
  const showingResult = phase === 'CHALLENGE_SUCCESS' || phase === 'CHALLENGE_FAILURE';
  const stars = 1 + Math.round(challenge.difficulty * 4);

  return (
    <section className={`puzzle book ${challenge.isBoss ? 'boss' : ''}`} aria-label="Puzzle">
      <div className="puzzle-head">
        <span className="kind-tag">{challenge.title}</span>
        <span className="difficulty" aria-label={`Difficulty ${stars} of 5`}>
          {'★'.repeat(stars)}
          <span className="dim">{'★'.repeat(5 - stars)}</span>
        </span>
      </div>
      <p className="puzzle-sub">{SUBTITLE[challenge.kind]}</p>
      <RuleList constraints={challenge.constraints} />
      {challenge.tiles && <LetterTiles />}
      <AnswerDisplay />
      <FeedbackLine />
      <Controls hasTiles={!!challenge.tiles} keyboardShown={showKeyboard} />
      {showKeyboard && <OnScreenKeyboard />}
      {showingResult && <ResultCard />}
    </section>
  );
}

const RuleList = memo(function RuleList({ constraints }: { constraints: Constraint[] }) {
  const answer = useGame((s) => s.run?.answer ?? '');
  const shown = constraints.filter((c) => c.type !== 'bank' && c.type !== 'pattern');
  if (!shown.length) return null;
  return (
    <ul className="rules" aria-label="Rules">
      {shown.map((c, i) => {
        const status = liveStatus(answer, c);
        return (
          <li key={i} className={`rule ${status}`}>
            <span className="rule-mark" aria-hidden>
              {status === 'ok' ? '✓' : status === 'fail' ? '✗' : '•'}
            </span>
            {describeConstraint(c)}
            {status !== 'pending' && <span className="sr-only">{status === 'ok' ? ' (met)' : ' (broken)'}</span>}
          </li>
        );
      })}
    </ul>
  );
});

function LetterTiles() {
  const engine = useEngine();
  const tiles = useGame((s) => s.run?.challenge?.tiles ?? null);
  const order = useGame((s) => s.run?.tileOrder ?? null);
  const picks = useGame((s) => s.run?.picks ?? null);
  const hintWord = useGame((s) => s.run?.hintWord ?? '');
  const hintLevel = useGame((s) => s.run?.hintLevel ?? 0);
  if (!tiles || !order || !picks) return null;
  const hinted = new Set(hintWord.slice(0, hintLevel).split(''));
  return (
    <div className="tiles" role="group" aria-label="Letter shelf">
      {order.map((id) => {
        const t = tiles[id];
        const used = picks.includes(id);
        return (
          <button
            key={id}
            className={`tile ${used ? 'used' : ''} ${RARE_LETTERS.has(t.letter) ? 'rare' : ''} ${hinted.has(t.letter) ? 'hinted' : ''}`}
            aria-pressed={used}
            aria-label={`Letter ${t.letter.toUpperCase()}${used ? ' (used)' : ''}`}
            onPointerDown={(e) => {
              e.preventDefault();
              engine.dispatch({ type: 'PICK_TILE', tileId: id });
            }}
            onClick={(e) => {
              // Keyboard activation (Space on a focused tile) has no pointer event.
              if (e.detail === 0) engine.dispatch({ type: 'PICK_TILE', tileId: id });
            }}
          >
            {t.letter.toUpperCase()}
          </button>
        );
      })}
    </div>
  );
}

function AnswerDisplay() {
  const engine = useEngine();
  const answer = useGame((s) => s.run?.answer ?? '');
  const challenge = useGame((s) => s.run?.challenge ?? null);
  const hintWord = useGame((s) => s.run?.hintWord ?? '');
  const hintLevel = useGame((s) => s.run?.hintLevel ?? 0);
  const feedbackId = useGame((s) => (s.run?.feedback?.tone === 'bad' || s.run?.feedback?.tone === 'warn' ? s.run.feedback.id : 0));
  const pattern = useMemo(() => {
    const c = challenge?.constraints.find((k) => k.type === 'pattern');
    return c?.type === 'pattern' ? c.pattern : null;
  }, [challenge]);
  if (!challenge) return null;
  const [, max] = lengthBounds(challenge.constraints);
  const slots = pattern ? pattern.length : Math.max(answer.length + 1, Math.min(max, challenge.tiles ? challenge.tiles.length : 5));
  const hint = hintWord.slice(0, hintLevel);

  return (
    <div
      className={`answer ${feedbackId ? 'shake' : ''}`}
      key={feedbackId}
      onPointerDown={(e) => {
        // Tap a typed letter to delete back to it.
        const idx = Number((e.target as HTMLElement).dataset.idx);
        if (Number.isInteger(idx) && idx < answer.length) {
          for (let i = answer.length; i > idx; i--) engine.dispatch({ type: 'BACKSPACE' });
        }
      }}
      role="group"
      aria-label={answer ? `Your word: ${answer.toUpperCase()}` : 'Your word is empty'}
    >
      {Array.from({ length: slots }, (_, i) => {
        const ch = answer[i];
        const fixed = pattern && pattern[i] !== '_' ? pattern[i] : null;
        const ghost = !ch ? fixed ?? (hint[i] && i < hint.length ? hint[i] : null) : null;
        const isCursor = i === answer.length;
        return (
          <span
            key={i}
            data-idx={i}
            className={`slot ${ch ? 'filled' : ''} ${fixed ? 'fixed' : ''} ${isCursor ? 'cursor' : ''} ${!ch && ghost && !fixed ? 'hint' : ''} ${ch && fixed && ch !== fixed ? 'wrong' : ''}`}
          >
            {(ch ?? ghost ?? '').toUpperCase()}
          </span>
        );
      })}
    </div>
  );
}

function FeedbackLine() {
  const fb = useGame((s) => s.run?.feedback ?? null);
  return (
    <div className="feedback-line" role="status">
      {fb && (
        <span key={fb.id} className={`feedback ${fb.tone}`}>
          {fb.text}
        </span>
      )}
    </div>
  );
}

/** With the on-screen keyboard up, delete and Drive live on the keyboard itself. */
function Controls({ hasTiles, keyboardShown }: { hasTiles: boolean; keyboardShown: boolean }) {
  const engine = useEngine();
  const answer = useGame((s) => s.run?.answer ?? '');
  const canSkip = useGame((s) => s.run?.mode === 'timeTrial');
  const d = engine.dispatch;
  return (
    <div className={`controls ${keyboardShown ? 'with-osk' : ''}`}>
      {!keyboardShown && (
        <button className="btn small" onClick={() => d({ type: 'BACKSPACE' })} disabled={!answer} aria-label="Delete letter">
          ⌫
        </button>
      )}
      <button className="btn small" onClick={() => d({ type: 'CLEAR_ANSWER' })} disabled={!answer}>
        Clear
      </button>
      {hasTiles && (
        <button className="btn small" onClick={() => d({ type: 'SHUFFLE' })} title="Shuffle (Space)">
          Shuffle
        </button>
      )}
      {canSkip && (
        <button className="btn small" onClick={() => d({ type: 'SKIP' })} title="Skip this shelf for −5s (/)">
          Skip <kbd>/</kbd>
        </button>
      )}
      {!keyboardShown && (
        <button className="btn primary submit" onClick={() => d({ type: 'SUBMIT' })} disabled={!answer}>
          Drive! <kbd>↵</kbd>
        </button>
      )}
    </div>
  );
}

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

function OnScreenKeyboard() {
  const engine = useEngine();
  const answer = useGame((s) => s.run?.answer ?? '');
  const submit = () => engine.dispatch({ type: 'SUBMIT' });
  const press = (letter: string) => {
    engine.dispatch({ type: 'TYPE_LETTER', letter });
  };
  return (
    <div className="osk" role="group" aria-label="On-screen keyboard">
      {ROWS.map((row, r) => (
        <div className="osk-row" key={r}>
          {r === 2 && (
            <button
              className="osk-key wide enter"
              aria-label="Drive (submit word)"
              disabled={!answer}
              onPointerDown={(e) => {
                e.preventDefault();
                submit();
              }}
              onClick={(e) => e.detail === 0 && submit()}
            >
              Drive
            </button>
          )}
          {row.split('').map((l) => (
            <button
              key={l}
              className={`osk-key ${RARE_LETTERS.has(l) ? 'rare' : ''}`}
              onPointerDown={(e) => {
                e.preventDefault();
                press(l);
              }}
              onClick={(e) => e.detail === 0 && press(l)}
            >
              {l.toUpperCase()}
            </button>
          ))}
          {r === 2 && (
            <button
              className="osk-key wide"
              aria-label="Delete"
              onPointerDown={(e) => {
                e.preventDefault();
                engine.dispatch({ type: 'BACKSPACE' });
              }}
              onClick={(e) => e.detail === 0 && engine.dispatch({ type: 'BACKSPACE' })}
            >
              ⌫
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
