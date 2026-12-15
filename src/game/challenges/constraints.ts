import type { Constraint } from '../../types/challenge';
import type { FairWord } from '../../services/dictionary/dictionary';
import { VOWELS } from '../../services/dictionary/normalize';

const A = 97;

export function letterCounts(word: string): Uint8Array {
  const counts = new Uint8Array(26);
  for (let i = 0; i < word.length; i++) counts[word.charCodeAt(i) - A]++;
  return counts;
}

export function countVowels(word: string): number {
  let n = 0;
  for (const ch of word) if (VOWELS.has(ch)) n++;
  return n;
}

export function hasRepeatedLetter(word: string): boolean {
  return new Set(word).size !== word.length;
}

export function hasDoubleLetter(word: string): boolean {
  for (let i = 1; i < word.length; i++) if (word[i] === word[i - 1]) return true;
  return false;
}

export function fitsBank(word: string, bank: readonly string[]): boolean {
  const available = letterCounts(bank.join(''));
  const used = letterCounts(word);
  for (let i = 0; i < 26; i++) if (used[i] > available[i]) return false;
  return true;
}

export function matchesPattern(word: string, pattern: string): boolean {
  if (word.length !== pattern.length) return false;
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] !== '_' && pattern[i] !== word[i]) return false;
  }
  return true;
}

/** Does a normalised word satisfy one constraint? */
export function satisfies(word: string, c: Constraint): boolean {
  switch (c.type) {
    case 'bank':
      return fitsBank(word, c.letters);
    case 'minLength':
      return word.length >= c.n;
    case 'exactLength':
      return word.length === c.n;
    case 'startsWith':
      return word.startsWith(c.s);
    case 'endsWith':
      return word.endsWith(c.s);
    case 'contains':
      return fitsBank(c.letters.join(''), word.split(''));
    case 'containsSeq':
      return word.includes(c.s);
    case 'forbid':
      return !c.letters.some((l) => word.includes(l));
    case 'vowelCount':
      return countVowels(word) === c.n;
    case 'noRepeat':
      return !hasRepeatedLetter(word);
    case 'doubleLetter':
      return hasDoubleLetter(word);
    case 'pattern':
      return matchesPattern(word, c.pattern);
  }
}

/** Constraints a word breaks. Empty array = satisfies all. */
export function failures(word: string, constraints: readonly Constraint[]): Constraint[] {
  return constraints.filter((c) => !satisfies(word, c));
}

/** Length-only constraints: breaking these is treated as "not finished yet"
 * rather than a mistake. */
export function isLengthConstraint(c: Constraint): boolean {
  return c.type === 'minLength' || c.type === 'exactLength' || c.type === 'pattern';
}

export function lengthBounds(constraints: readonly Constraint[]): [number, number] {
  let min = 3;
  let max = 15;
  for (const c of constraints) {
    if (c.type === 'minLength') min = Math.max(min, c.n);
    if (c.type === 'exactLength' || c.type === 'pattern') {
      const n = c.type === 'exactLength' ? c.n : c.pattern.length;
      min = Math.max(min, n);
      max = Math.min(max, n);
    }
    if (c.type === 'bank') max = Math.min(max, c.letters.length);
    if (c.type === 'noRepeat') max = Math.min(max, 26);
  }
  return [min, max];
}

/** Precompiled, allocation-free matcher used for counting solutions over the
 * fair word pool (tens of thousands of checks per generated challenge). */
export function compileMatcher(constraints: readonly Constraint[]): (fw: FairWord) => boolean {
  const checks: ((fw: FairWord) => boolean)[] = [];
  for (const c of constraints) {
    switch (c.type) {
      case 'bank': {
        const avail = letterCounts(c.letters.join(''));
        checks.push((fw) => {
          for (let i = 0; i < 26; i++) if (fw.counts[i] > avail[i]) return false;
          return true;
        });
        break;
      }
      case 'contains': {
        const need = letterCounts(c.letters.join(''));
        checks.push((fw) => {
          for (let i = 0; i < 26; i++) if (fw.counts[i] < need[i]) return false;
          return true;
        });
        break;
      }
      case 'forbid': {
        const idx = c.letters.map((l) => l.charCodeAt(0) - A);
        checks.push((fw) => idx.every((i) => fw.counts[i] === 0));
        break;
      }
      case 'vowelCount':
        checks.push((fw) => fw.vowels === c.n);
        break;
      case 'noRepeat':
        checks.push((fw) => !fw.hasRepeat);
        break;
      case 'doubleLetter':
        checks.push((fw) => fw.hasDouble);
        break;
      default:
        checks.push((fw) => satisfies(fw.word, c));
    }
  }
  return (fw) => {
    for (const check of checks) if (!check(fw)) return false;
    return true;
  };
}

/** Live status of a rule while the player is still typing. */
export type RuleStatus = 'pending' | 'ok' | 'fail';

export function liveStatus(word: string, c: Constraint): RuleStatus {
  if (!word) return 'pending';
  switch (c.type) {
    case 'bank':
      return fitsBank(word, c.letters) ? 'ok' : 'fail';
    case 'minLength':
      return word.length >= c.n ? 'ok' : 'pending';
    case 'exactLength':
      return word.length === c.n ? 'ok' : word.length > c.n ? 'fail' : 'pending';
    case 'startsWith': {
      const head = word.slice(0, c.s.length);
      if (word.startsWith(c.s)) return 'ok';
      return c.s.startsWith(head) ? 'pending' : 'fail';
    }
    case 'endsWith':
      return word.endsWith(c.s) ? 'ok' : 'pending';
    case 'contains':
    case 'containsSeq':
    case 'doubleLetter':
      return satisfies(word, c) ? 'ok' : 'pending';
    case 'forbid':
    case 'noRepeat':
      return satisfies(word, c) ? 'ok' : 'fail';
    case 'vowelCount': {
      const v = countVowels(word);
      return v === c.n ? 'ok' : v > c.n ? 'fail' : 'pending';
    }
    case 'pattern': {
      if (word.length > c.pattern.length) return 'fail';
      for (let i = 0; i < word.length; i++) {
        if (c.pattern[i] !== '_' && c.pattern[i] !== word[i]) return 'fail';
      }
      return word.length === c.pattern.length ? 'ok' : 'pending';
    }
  }
}

/** Canonical key used to avoid repeating a challenge within a run. */
export function constraintKey(constraints: readonly Constraint[]): string {
  return constraints
    .map((c) => {
      const { type, ...rest } = c;
      const parts = Object.values(rest).map((v) => (Array.isArray(v) ? [...v].sort().join('') : String(v)));
      return `${type}:${parts.join(',')}`;
    })
    .sort()
    .join('|');
}
