import type { Challenge, ChallengeKind, Constraint, Tile } from '../../types/challenge';
import type { Dictionary, FairWord } from '../../services/dictionary/dictionary';
import { RARE_LETTERS, VOWELS } from '../../services/dictionary/normalize';
import type { Rng } from '../../utils/rng';
import { compileMatcher, constraintKey, lengthBounds } from './constraints';
import type { FloorDifficulty, LengthRule, RuleTemplate } from '../config/difficulty';

/** Approximate English letter frequencies, used for distractor letters. */
const LETTER_WEIGHTS: readonly (readonly [string, number])[] = [
  ['e', 12], ['t', 9], ['a', 8], ['o', 7.5], ['i', 7], ['n', 6.7], ['s', 6.3], ['h', 4], ['r', 6],
  ['d', 4.2], ['l', 4], ['c', 2.8], ['u', 2.8], ['m', 2.4], ['w', 1.6], ['f', 2.2], ['g', 2],
  ['y', 1.6], ['p', 1.9], ['b', 1.5], ['v', 1], ['k', 0.8],
];

export const CHALLENGE_TITLES: Record<ChallengeKind, string> = {
  letterBank: 'Letter Shelf',
  rules: 'Librarian’s Rules',
  pattern: 'Missing Pages',
};

export interface GenerateOptions {
  floor: number;
  difficulty: FloorDifficulty;
  rng: Rng;
  dict: Dictionary;
  /** Keys of challenges already used this run (mutated: new key is added). */
  usedKeys: Set<string>;
  /** Seed words already used this run (mutated). */
  usedSeeds: Set<string>;
  kind?: ChallengeKind;
  previousKind?: ChallengeKind;
  timerSeconds?: number;
  isBoss?: boolean;
  id: string;
}

interface Candidate {
  kind: ChallengeKind;
  constraints: Constraint[];
  seed: string;
  tiles?: Tile[];
}

const MAX_ATTEMPTS = 160;

/**
 * Generates a challenge for a floor. Every challenge is built *from* a real
 * seed word, so it always has at least one solution; it is then measured
 * against the fair word pool and re-rolled until its solution count lands in
 * the floor's target range (or the best candidate is used as a fallback).
 */
export function generateChallenge(opts: GenerateOptions): Challenge {
  const { difficulty: cfg, rng, dict } = opts;
  const pool = fairPool(dict, cfg.fairTier);
  const commonPool = fairPool(dict, 1);
  let best: { cand: Candidate; solutions: FairWord[]; distance: number } | null = null;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const kind = opts.kind ?? pickKind(cfg, rng, opts.previousKind);
    const cand = buildCandidate(kind, cfg, rng, pool, opts.usedSeeds);
    if (!cand) continue;
    const key = constraintKey(cand.constraints);
    if (opts.usedKeys.has(key)) continue;

    const [lo, hi] = solutionRange(cfg, kind);
    const solutions = findSolutions(pool, cand.constraints, hi + 1);
    if (solutions.length === 0) continue; // defensive: seed should always solve it
    const n = solutions.length;
    let distance = n < lo ? (lo - n) / lo : n > hi ? (n - hi) / hi : 0;
    // Too few answers a typical player knows outweighs any count mismatch.
    if (cfg.minCommon > 0) {
      const common = cfg.fairTier === 1 ? Math.min(n, cfg.minCommon) : findSolutions(commonPool, cand.constraints, cfg.minCommon).length;
      if (common < cfg.minCommon) distance += 1 + (cfg.minCommon - common) / cfg.minCommon;
    }
    if (!best || distance < best.distance) best = { cand, solutions, distance };
    if (distance === 0) break;
  }

  if (!best) {
    // Extremely unlikely; fall back to the gentlest possible challenge.
    return generateChallenge({ ...opts, difficulty: { ...cfg, rules: { ...cfg.rules, restrictions: [1, 1] } }, kind: 'rules' });
  }

  const { cand } = best;
  opts.usedKeys.add(constraintKey(cand.constraints));
  opts.usedSeeds.add(cand.seed);
  const all = findSolutions(pool, cand.constraints, 400);
  const restrictions = cand.constraints.filter((c) => c.type !== 'minLength' && c.type !== 'exactLength').length;
  const timerSeconds =
    opts.timerSeconds ??
    cfg.timerSeconds + cfg.timerBonus[cand.kind] + Math.max(0, restrictions - 1) * cfg.perRuleBonusSeconds;

  return {
    id: opts.id,
    kind: cand.kind,
    title: opts.isBoss ? 'The Head Librarian’s Decree' : CHALLENGE_TITLES[cand.kind],
    constraints: cand.constraints,
    tiles: cand.tiles,
    timeLimitMs: Math.round(timerSeconds * 1000),
    solutionCount: all.length,
    sampleSolutions: rankSamples(all, cand.seed),
    difficulty: estimateDifficulty(all.length, restrictions),
    floor: opts.floor,
    isBoss: opts.isBoss,
  };
}

/** Rough 0..1 difficulty: fewer fair answers = harder. */
export function estimateDifficulty(solutionCount: number, restrictions: number): number {
  const scarcity = 1 - Math.min(1, Math.log10(Math.max(1, solutionCount)) / Math.log10(500));
  return Math.max(0, Math.min(1, scarcity * 0.8 + Math.min(restrictions, 4) * 0.05));
}

function solutionRange(cfg: FloorDifficulty, kind: ChallengeKind): readonly [number, number] {
  if (kind === 'letterBank') return cfg.letterBank.solutions;
  if (kind === 'pattern') return cfg.pattern.solutions;
  return cfg.rules.solutions;
}

const poolCache = new WeakMap<Dictionary, Map<number, FairWord[]>>();
function fairPool(dict: Dictionary, tier: 1 | 2): FairWord[] {
  let byTier = poolCache.get(dict);
  if (!byTier) poolCache.set(dict, (byTier = new Map()));
  let pool = byTier.get(tier);
  if (!pool) {
    pool = dict.fair.filter((w) => w.tier <= tier);
    byTier.set(tier, pool);
  }
  return pool;
}

export function findSolutions(pool: readonly FairWord[], constraints: readonly Constraint[], limit = Infinity): FairWord[] {
  const [min, max] = lengthBounds(constraints);
  const match = compileMatcher(constraints);
  const out: FairWord[] = [];
  for (const fw of pool) {
    if (fw.word.length < min || fw.word.length > max) continue;
    if (match(fw)) {
      out.push(fw);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/** Familiar, mid-length words first; the seed word is always included. */
function rankSamples(solutions: FairWord[], seed: string): string[] {
  const sorted = solutions
    .slice()
    .sort((a, b) => a.tier - b.tier || b.word.length - a.word.length || a.word.localeCompare(b.word));
  const words = sorted.map((s) => s.word);
  const top = words.slice(0, 12);
  if (!top.includes(seed)) top.push(seed);
  return top;
}

function pickKind(cfg: FloorDifficulty, rng: Rng, previous?: ChallengeKind): ChallengeKind {
  const entries = (Object.entries(cfg.kindWeights) as [ChallengeKind, number][])
    .filter(([, w]) => w > 0)
    .map(([k, w]) => [k, k === previous ? w * 0.35 : w] as const);
  return rng.weighted(entries);
}

function pickSeed(
  pool: readonly FairWord[],
  rng: Rng,
  [minLen, maxLen]: readonly [number, number],
  usedSeeds: Set<string>,
  wantRare: boolean,
  filter?: (fw: FairWord) => boolean,
  tier1Only = false,
): FairWord | null {
  // Prefer very common seed words: they read as fair, familiar answers.
  for (let i = 0; i < 60; i++) {
    const fw = pool[Math.floor(rng.next() * pool.length)];
    if (fw.word.length < minLen || fw.word.length > maxLen) continue;
    if (usedSeeds.has(fw.word)) continue;
    if (wantRare !== hasRare(fw.word) && i < 50) continue;
    if (fw.tier === 2 && (tier1Only || rng.chance(0.7)) && i < 55) continue;
    if (filter && !filter(fw)) continue;
    return fw;
  }
  return null;
}

const hasRare = (w: string) => [...w].some((c) => RARE_LETTERS.has(c));

function buildCandidate(
  kind: ChallengeKind,
  cfg: FloorDifficulty,
  rng: Rng,
  pool: readonly FairWord[],
  usedSeeds: Set<string>,
): Candidate | null {
  const wantRare = rng.chance(cfg.rareLetterChance);
  switch (kind) {
    case 'letterBank':
      return buildLetterBank(cfg, rng, pool, usedSeeds, wantRare);
    case 'rules':
      return buildRules(cfg, rng, pool, usedSeeds, wantRare);
    case 'pattern':
      return buildPattern(cfg, rng, pool, usedSeeds, wantRare);
  }
}

function buildLetterBank(
  cfg: FloorDifficulty,
  rng: Rng,
  pool: readonly FairWord[],
  usedSeeds: Set<string>,
  wantRare: boolean,
): Candidate | null {
  const c = cfg.letterBank;
  const seed = pickSeed(pool, rng, c.seedLength, usedSeeds, wantRare, (fw) => fw.vowels >= 1, true);
  if (!seed) return null;
  const letters = seed.word.split('');
  const extras = rng.int(c.extraLetters[0], c.extraLetters[1]);
  for (let i = 0; i < extras; i++) {
    const vowelCount = letters.filter((l) => VOWELS.has(l)).length;
    // Keep banks playable: guarantee a healthy share of vowels.
    const wantVowel = vowelCount < Math.ceil(letters.length / 3);
    const pickFrom = wantVowel ? LETTER_WEIGHTS.filter(([l]) => VOWELS.has(l)) : LETTER_WEIGHTS;
    letters.push(rng.weighted(pickFrom));
  }
  const minLength = Math.max(c.absoluteMinLength, seed.word.length - rng.int(c.minLengthBelowSeed[0], c.minLengthBelowSeed[1]));
  const constraints: Constraint[] = [
    { type: 'bank', letters: letters.slice().sort() },
    { type: 'minLength', n: Math.min(minLength, seed.word.length) },
  ];
  if (rng.chance(c.extraRuleChance)) {
    const rare = [...new Set(seed.word)].filter((l) => RARE_LETTERS.has(l));
    const options: Constraint[] = [
      { type: 'startsWith', s: seed.word[0] },
      { type: 'endsWith', s: seed.word[seed.word.length - 1] },
    ];
    if (rare.length) options.push({ type: 'contains', letters: [rng.pick(rare)] }, { type: 'contains', letters: [rng.pick(rare)] });
    constraints.push(rng.pick(options));
  }
  const tiles: Tile[] = rng.shuffle(letters).map((letter, id) => ({ id, letter }));
  return { kind: 'letterBank', constraints, seed: seed.word, tiles };
}

function buildRules(
  cfg: FloorDifficulty,
  rng: Rng,
  pool: readonly FairWord[],
  usedSeeds: Set<string>,
  wantRare: boolean,
): Candidate | null {
  const c = cfg.rules;
  const seed = pickSeed(pool, rng, c.seedLength, usedSeeds, wantRare);
  if (!seed) return null;
  const word = seed.word;
  const count = rng.int(c.restrictions[0], c.restrictions[1]);
  const constraints: Constraint[] = [];
  const usedTypes = new Set<string>();
  let templates = c.templates.slice();

  for (let guard = 0; constraints.length < count && guard < 30 && templates.length; guard++) {
    const t = rng.weighted(templates);
    const built = buildRule(t, word, seed, rng);
    templates = templates.filter(([name]) => name !== t);
    if (!built) continue;
    if (usedTypes.has(built.type) && built.type !== 'contains') continue;
    if (isRedundant(built, constraints, word)) continue;
    usedTypes.add(built.type);
    constraints.push(built);
  }
  if (constraints.length === 0) return null;
  mergeContains(constraints);

  const lengthRule: LengthRule = rng.weighted(c.lengthRule);
  if (lengthRule === 'exact') constraints.push({ type: 'exactLength', n: word.length });
  else if (lengthRule === 'min') constraints.push({ type: 'minLength', n: Math.max(3, word.length - rng.int(0, 1)) });
  return { kind: 'rules', constraints, seed: word };
}

/** Letters a rule already guarantees will appear. */
function impliedLetters(c: Constraint): string {
  if (c.type === 'startsWith' || c.type === 'endsWith' || c.type === 'containsSeq') return c.s;
  if (c.type === 'contains') return c.letters.join('');
  return '';
}

/** Reject rules that repeat what another rule already says, or that glue
 * together into one long, overly specific chunk of the seed word. */
function isRedundant(rule: Constraint, existing: readonly Constraint[], word: string): boolean {
  const implied = existing.map(impliedLetters).join('');
  if (rule.type === 'contains' && rule.letters.some((l) => implied.includes(l))) return true;
  for (const other of existing) {
    if (rule.type === 'contains' && (other.type === 'startsWith' || other.type === 'endsWith' || other.type === 'containsSeq')) {
      if (rule.letters.some((l) => other.s.includes(l))) return true;
    }
    if (other.type === 'contains' && 's' in rule && other.letters.some((l) => rule.s.includes(l))) return true;
    const seqAndEdge =
      (rule.type === 'containsSeq' && (other.type === 'startsWith' || other.type === 'endsWith')) ||
      (other.type === 'containsSeq' && (rule.type === 'startsWith' || rule.type === 'endsWith'));
    if (seqAndEdge) {
      const seq = rule.type === 'containsSeq' ? rule.s : (other as { s: string }).s;
      const edge = rule.type === 'containsSeq' ? (other as Constraint) : rule;
      const at = word.indexOf(seq);
      if (edge.type === 'startsWith' && at <= edge.s.length) return true;
      if (edge.type === 'endsWith' && at + seq.length >= word.length - edge.s.length) return true;
    }
  }
  return false;
}

/** Familiar letter clusters used for "contains ... in a row" rules. */
const NICE_SEQUENCES = [
  'ch', 'sh', 'th', 'ph', 'wh', 'ck', 'ng', 'qu', 'gh', 'ght', 'str', 'tion', 'ough', 'ea', 'oo', 'ee',
  'ai', 'ou', 'ie', 'oi', 'ss', 'll', 'tt', 'rr', 'pp', 'mp', 'nk', 'nd', 'st', 'sp', 'pl', 'br', 'tr',
  'cr', 'gr', 'fl', 'sc', 'ture', 'ment', 'ness', 'ble', 'ous', 'ive', 'ist', 'ank', 'ink', 'unk', 'amp',
  'ump', 'oa', 'ue', 'au', 'aw', 'ow', 'ew', 'ar', 'or', 'ur', 'ir', 'er', 'x', 'z', 'zz', 'ze', 'xt',
].filter((s) => s.length >= 2);

/** Combine multiple "contains" rules into one readable rule. */
function mergeContains(constraints: Constraint[]): void {
  const contains = constraints.filter((c): c is Extract<Constraint, { type: 'contains' }> => c.type === 'contains');
  if (contains.length < 2) return;
  const letters = [...new Set(contains.flatMap((c) => c.letters))];
  for (const c of contains) constraints.splice(constraints.indexOf(c), 1);
  constraints.push({ type: 'contains', letters });
}

function buildRule(t: RuleTemplate, word: string, seed: FairWord, rng: Rng): Constraint | null {
  const distinct = [...new Set(word)];
  switch (t) {
    case 'startsWith1':
      return { type: 'startsWith', s: word.slice(0, 1) };
    case 'startsWith2':
      return { type: 'startsWith', s: word.slice(0, 2) };
    case 'startsWith3':
      return word.length >= 5 ? { type: 'startsWith', s: word.slice(0, 3) } : null;
    case 'endsWith1':
      return { type: 'endsWith', s: word.slice(-1) };
    case 'endsWith2': {
      const end = word.slice(-2);
      // "-ed"/"-es" style endings are too generous to be interesting
      return ['ed', 'es', 'ly'].includes(end) || end.endsWith('s') ? null : { type: 'endsWith', s: end };
    }
    case 'contains1':
      return { type: 'contains', letters: [rng.pick(distinct)] };
    case 'contains2': {
      const inner = distinct.filter((l) => l !== word[0]);
      if (inner.length < 2) return null;
      const picks = rng.shuffle(inner).slice(0, 2);
      return { type: 'contains', letters: picks };
    }
    case 'containsRare': {
      const rare = distinct.filter((l) => RARE_LETTERS.has(l));
      return rare.length ? { type: 'contains', letters: [rng.pick(rare)] } : null;
    }
    case 'containsSeq': {
      if (word.length < 5) return null;
      // Only clusters that sit inside the word (not at its very start/end).
      const found = NICE_SEQUENCES.filter((seq) => {
        const at = word.indexOf(seq, 1);
        return at > 0 && at + seq.length < word.length;
      });
      return found.length ? { type: 'containsSeq', s: rng.pick(found) } : null;
    }
    case 'forbid1':
    case 'forbid2': {
      // Forbid common letters the seed doesn't use - that's what makes it bite.
      const n = t === 'forbid1' ? 1 : 2;
      const candidates = ['e', 'a', 's', 't', 'r', 'i', 'o', 'n', 'l'].filter((l) => !word.includes(l));
      if (candidates.length < n) return null;
      return { type: 'forbid', letters: rng.shuffle(candidates.slice(0, 5)).slice(0, n) };
    }
    case 'vowelCount':
      return seed.vowels > 0 ? { type: 'vowelCount', n: seed.vowels } : null;
    case 'noRepeat':
      return seed.hasRepeat ? null : { type: 'noRepeat' };
    case 'doubleLetter':
      return seed.hasDouble ? { type: 'doubleLetter' } : null;
  }
}

function buildPattern(
  cfg: FloorDifficulty,
  rng: Rng,
  pool: readonly FairWord[],
  usedSeeds: Set<string>,
  wantRare: boolean,
): Candidate | null {
  const c = cfg.pattern;
  const seed = pickSeed(pool, rng, c.length, usedSeeds, wantRare);
  if (!seed) return null;
  const word = seed.word;
  const reveal = Math.min(word.length - 2, rng.int(c.revealed[0], c.revealed[1]));
  // Reveal spread-out positions; avoid giving away the whole start.
  const positions = rng.shuffle([...Array(word.length).keys()]);
  const shown = new Set<number>();
  for (const p of positions) {
    if (shown.size >= reveal) break;
    if (shown.has(p - 1) || shown.has(p + 1)) continue;
    shown.add(p);
  }
  const pattern = word
    .split('')
    .map((ch, i) => (shown.has(i) ? ch : '_'))
    .join('');
  const constraints: Constraint[] = [{ type: 'pattern', pattern }];
  if (rng.chance(c.extraRuleChance)) {
    const rare = [...new Set(word)].filter((l) => RARE_LETTERS.has(l) && !pattern.includes(l));
    if (rare.length) {
      constraints.push({ type: 'contains', letters: [rng.pick(rare)] });
    } else {
      const forbidden = ['e', 'a', 's', 'r', 't', 'i', 'o'].filter((l) => !word.includes(l));
      if (forbidden.length) constraints.push({ type: 'forbid', letters: [rng.pick(forbidden)] });
    }
  }
  return { kind: 'pattern', constraints, seed: word };
}
