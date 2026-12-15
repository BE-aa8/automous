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

  constructor(tier1: string[], tier2: string[], tier3: string[]) {
    for (const w of tier3) this.tiers.set(w, 3);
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

/** Loads the bundled word lists (code-split, no network API involved). */
export function loadDictionary(): Promise<Dictionary> {
  if (instance) return Promise.resolve(instance);
  loading ??= Promise.all([
    import('./data/tier1.txt?raw'),
    import('./data/tier2.txt?raw'),
    import('./data/tier3.txt?raw'),
  ]).then(([a, b, c]) => {
    instance = new Dictionary(parseWordList(a.default), parseWordList(b.default), parseWordList(c.default));
    return instance;
  });
  return loading;
}

export function getDictionary(): Dictionary {
  if (!instance) throw new Error('Dictionary not loaded yet');
  return instance;
}
