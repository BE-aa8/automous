import { useMemo, useState } from 'react';
import { useEngine, useSave } from '../hooks/useGame';
import { journalRows, letterCounts, type JournalSort } from '../services/storage/journal';
import { Modal } from './Overlays';

const SORTS: { id: JournalSort; label: string }[] = [
  { id: 'recent', label: 'Most recent' },
  { id: 'best', label: 'Best score' },
  { id: 'driven', label: 'Most driven' },
  { id: 'longest', label: 'Longest' },
  { id: 'az', label: 'A to Z' },
];
const PAGE = 60;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

function shortDate(key: string): string {
  if (!key) return 'before the journal';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Every word the player has driven: searchable, sortable, with an A–Z map. */
export function JournalModal({ onClose }: { onClose: () => void }) {
  const engine = useEngine();
  const { journal } = useSave();
  const [sort, setSort] = useState<JournalSort>('recent');
  const [query, setQuery] = useState('');
  const [letter, setLetter] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);

  const counts = useMemo(() => letterCounts(journal), [journal]);
  const rows = useMemo(() => journalRows(journal, { sort, query, letter }), [journal, sort, query, letter]);
  const total = Object.keys(journal).length;
  const drives = useMemo(() => Object.values(journal).reduce((s, e) => s + e.n, 0), [journal]);
  const covered = LETTERS.filter((c) => counts[c] > 0).length;
  const fresh = new Set(engine.lastNewWords);

  const resetPaging = () => setShown(PAGE);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    if (query || letter) {
      setQuery('');
      setLetter(null);
      resetPaging();
    } else onClose();
  };

  return (
    <Modal label="Word journal" className="journal-modal">
      <div onKeyDown={onKeyDown}>
        <h2>Word Journal</h2>
        {total === 0 ? (
          <p className="muted">Every word you drive is written down here. Go fill some pages!</p>
        ) : (
          <>
            <p className="muted journal-summary">
              <b>{total.toLocaleString()}</b> word{total === 1 ? '' : 's'} collected · {drives.toLocaleString()} drives ·{' '}
              {covered}/26 letters
            </p>
            <div className="journal-letters" role="group" aria-label="Filter by first letter">
              {LETTERS.map((c) => (
                <button
                  key={c}
                  className={`journal-letter ${counts[c] ? 'has' : ''} ${letter === c ? 'on' : ''}`}
                  aria-pressed={letter === c}
                  disabled={!counts[c]}
                  title={`${counts[c]} word${counts[c] === 1 ? '' : 's'} starting with ${c.toUpperCase()}`}
                  onClick={() => {
                    setLetter(letter === c ? null : c);
                    resetPaging();
                  }}
                >
                  {c.toUpperCase()}
                </button>
              ))}
            </div>
            <div className="journal-controls">
              <input
                type="search"
                className="journal-search"
                placeholder="Find a word"
                aria-label="Find a word"
                value={query}
                maxLength={24}
                onChange={(e) => {
                  setQuery(e.target.value.replace(/[^a-z]/gi, ''));
                  resetPaging();
                }}
              />
              <label className="journal-sort">
                <span className="sr-only">Sort by</span>
                <select value={sort} onChange={(e) => setSort(e.target.value as JournalSort)}>
                  {SORTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {rows.length === 0 ? (
              <p className="muted center">No words match{query ? ` “${query}”` : ''}{letter ? ` starting with ${letter.toUpperCase()}` : ''}.</p>
            ) : (
              <>
                <ol className="journal-list" aria-label={`${rows.length} words`}>
                  {rows.slice(0, shown).map((r) => {
                    const tier = engine.wordTier(r.word);
                    return (
                      <li key={r.word} className="journal-row">
                        <span className="journal-word">
                          {r.word.toUpperCase()}
                          {fresh.has(r.word) && <span className="journal-tag new">new</span>}
                          {tier === 3 && <span className="journal-tag rare">rare</span>}
                        </span>
                        <span className="journal-best">+{r.best}</span>
                        <span className="journal-meta muted small">
                          {r.n > 1 ? `×${r.n} · ` : ''}
                          {r.first ? `since ${shortDate(r.first)}` : shortDate('')}
                        </span>
                      </li>
                    );
                  })}
                </ol>
                {rows.length > shown && (
                  <button className="btn small journal-more" onClick={() => setShown(shown + PAGE)}>
                    Show more ({rows.length - shown} left)
                  </button>
                )}
              </>
            )}
          </>
        )}
        <div className="modal-actions">
          <button className="btn primary" autoFocus onClick={onClose}>
            Back
          </button>
        </div>
      </div>
    </Modal>
  );
}
