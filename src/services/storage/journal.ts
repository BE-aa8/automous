/**
 * The word journal: every distinct word the player has driven, with how often,
 * its best score and when it was first and last driven. Pure functions over
 * plain data so the save layer can sanitize, test and extend it easily.
 */
export interface JournalEntry {
  /** Times driven. */
  n: number;
  /** Best points scored with it. */
  best: number;
  /** Date key first driven ('' for words carried over from before the journal). */
  first: string;
  /** Date key last driven. */
  last: string;
}

export type Journal = Record<string, JournalEntry>;

/** Far more than anyone is likely to collect, but keeps the save bounded. */
export const JOURNAL_LIMIT = 5000;

const WORD = /^[a-z]{2,24}$/;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const date = (v: unknown) => (typeof v === 'string' && (v === '' || DATE_KEY.test(v)) ? v : '');
const count = (v: unknown, min: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(1_000_000, Math.floor(v))) : min;

export function sanitizeJournal(raw: unknown): Journal {
  const out: Journal = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [word, e] of Object.entries(raw as Record<string, unknown>)) {
    if (!WORD.test(word) || !e || typeof e !== 'object') continue;
    const o = e as Record<string, unknown>;
    out[word] = { n: count(o.n, 1), best: count(o.best, 0), first: date(o.first), last: date(o.last) };
  }
  return trimJournal(out);
}

/** Drops the least recently driven words once over the limit. Mutates and returns. */
export function trimJournal(journal: Journal, limit = JOURNAL_LIMIT): Journal {
  const words = Object.keys(journal);
  if (words.length <= limit) return journal;
  words.sort((a, b) => journal[a].last.localeCompare(journal[b].last) || journal[a].n - journal[b].n);
  for (const w of words.slice(0, words.length - limit)) delete journal[w];
  return journal;
}

/**
 * Writes a run's words into the journal (mutating it) and returns the words
 * that were new to it, in the order first driven.
 */
export function addToJournal(journal: Journal, words: readonly { word: string; points: number }[], today: string): string[] {
  const fresh: string[] = [];
  for (const { word, points } of words) {
    const w = word.toLowerCase();
    if (!WORD.test(w)) continue;
    const e = journal[w];
    if (e) {
      e.n += 1;
      e.best = Math.max(e.best, points);
      e.last = today || e.last;
    } else {
      journal[w] = { n: 1, best: Math.max(0, points), first: today, last: today };
      fresh.push(w);
    }
  }
  trimJournal(journal);
  return fresh;
}

/** How many journal words start with each letter a–z. */
export function letterCounts(journal: Journal): Record<string, number> {
  const out: Record<string, number> = {};
  for (const c of 'abcdefghijklmnopqrstuvwxyz') out[c] = 0;
  for (const w of Object.keys(journal)) out[w[0]] = (out[w[0]] ?? 0) + 1;
  return out;
}

export function lettersCovered(journal: Journal): number {
  return Object.values(letterCounts(journal)).filter((n) => n > 0).length;
}

export type JournalSort = 'recent' | 'best' | 'driven' | 'longest' | 'az';

/** Journal words as rows, filtered and sorted for display. */
export function journalRows(
  journal: Journal,
  opts: { sort: JournalSort; query?: string; letter?: string | null },
): ({ word: string } & JournalEntry)[] {
  const q = (opts.query ?? '').trim().toLowerCase();
  const rows = Object.entries(journal)
    .filter(([w]) => (!opts.letter || w[0] === opts.letter) && (!q || w.includes(q)))
    .map(([word, e]) => ({ word, ...e }));
  const az = (a: { word: string }, b: { word: string }) => a.word.localeCompare(b.word);
  const by: Record<JournalSort, (a: (typeof rows)[number], b: (typeof rows)[number]) => number> = {
    recent: (a, b) => b.last.localeCompare(a.last) || b.first.localeCompare(a.first) || az(a, b),
    best: (a, b) => b.best - a.best || az(a, b),
    driven: (a, b) => b.n - a.n || az(a, b),
    longest: (a, b) => b.word.length - a.word.length || az(a, b),
    az,
  };
  return rows.sort(by[opts.sort]);
}
