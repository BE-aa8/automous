import { isPlainWord, normalizeWord } from './normalize';

/**
 * Offline English dictionary built from SCOWL (see data/SCOWL-Copyright.txt).
 *
 * Tier 1: very common words. Tier 2: common words. Tier 3: valid but uncommon.
 * Every tier is accepted as an answer; tiers 1-2 form the "fair" pool that the
 * challenge generator uses to guarantee and measure solvability, so challenges
 * never depend on obscure vocabulary.
 */
export type WordTier = 1 | 2 | 3;

export interface FairWord {
  word: string;
  tier: 1 | 2;
  /** Letter counts a..z. */
  counts: Uint8Array;
  vowels: number;
  hasRepeat: boolean;
  hasDouble: boolean;
}

export class Dictionary {
  private readonly tiers = new Map<string, WordTier>();
  readonly fair: FairWord[] = [];
  /** Fair words grouped by length. */
  readonly fairByLength = new Map<number, FairWord[]>();

  /** False until the rare-word tier has been added (it loads in the background). */
  complete: boolean;

  constructor(tier1: string[], tier2: string[], tier3: string[] | null) {
    this.complete = tier3 !== null;
    for (const w of tier3 ?? []) this.tiers.set(w, 3);
    for (const w of tier2) this.tiers.set(w, 2);
    for (const w of tier1) this.tiers.set(w, 1);
    for (const [word, tier] of this.tiers) {
      if (tier === 3) continue;
      const fw = analyse(word, tier);
      this.fair.push(fw);
      const list = this.fairByLength.get(word.length) ?? [];
      list.push(fw);
      this.fairByLength.set(word.length, list);
    }
  }

  /** Adds the rare-word tier. Never overrides a word already in a commoner tier. */
  addRareWords(words: string[]): void {
    for (const w of words) if (!this.tiers.has(w)) this.tiers.set(w, 3);
    this.complete = true;
  }

  get size(): number {
    return this.tiers.size;
  }

  /** True if the (raw or normalised) word is an accepted English word. */
  has(raw: string): boolean {
    const w = normalizeWord(raw);
    return isPlainWord(w) && this.tiers.has(w);
  }

  tierOf(raw: string): WordTier | 0 {
    return this.tiers.get(normalizeWord(raw)) ?? 0;
  }

  fairOfLength(min: number, max: number): FairWord[] {
    const out: FairWord[] = [];
    for (let n = min; n <= max; n++) {
      const list = this.fairByLength.get(n);
      if (list) out.push(...list);
    }
    return out;
  }
}

export function analyse(word: string, tier: 1 | 2): FairWord {
  const counts = new Uint8Array(26);
  let vowels = 0;
  let hasDouble = false;
  for (let i = 0; i < word.length; i++) {
    const c = word.charCodeAt(i) - 97;
    counts[c]++;
    if ('aeiou'.includes(word[i])) vowels++;
    if (i > 0 && word[i] === word[i - 1]) hasDouble = true;
  }
  return { word, tier, counts, vowels, hasDouble, hasRepeat: counts.some((n) => n > 1) };
}

export function parseWordList(text: string): string[] {
  return text.split('\n').map((w) => w.trim()).filter(Boolean);
}

let instance: Dictionary | null = null;
let loading: Promise<Dictionary> | null = null;
let loadingFull: Promise<Dictionary> | null = null;

/**
 * Loads the bundled word lists (code-split, no network API involved).
 * Resolves as soon as the common tiers are ready, which is all challenge
 * generation needs; the rare-word tier (the largest file) follows in the
 * background. See `loadFullDictionary` to wait for everything.
 */
export function loadDictionary(): Promise<Dictionary> {
  if (instance) return Promise.resolve(instance);
  loading ??= Promise.all([import('./data/tier1.txt?raw'), import('./data/tier2.txt?raw')]).then(([a, b]) => {
    instance = new Dictionary(parseWordList(a.default), parseWordList(b.default), null);
    void loadFullDictionary().catch(() => {
      // Rare words are a bonus. Without them, judge answers on what we have
      // rather than waiving every penalty for the rest of the session.
      if (instance) instance.complete = true;
    });
    return instance;
  });
  return loading;
}

/** Resolves once every tier, including rare words, has loaded. */
export function loadFullDictionary(): Promise<Dictionary> {
  loadingFull ??= Promise.all([loadDictionary(), import('./data/tier3.txt?raw')]).then(([dict, c]) => {
    if (!dict.complete) dict.addRareWords(parseWordList(c.default));
    return dict;
  });
  return loadingFull;
}

export function getDictionary(): Dictionary {
  if (!instance) throw new Error('Dictionary not loaded yet');
  return instance;
}
