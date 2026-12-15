import type { Challenge, Constraint } from '../../types/challenge';
import type { Dictionary, WordTier } from '../dictionary/dictionary';
import { isPlainWord, normalizeWord } from '../dictionary/normalize';
import { failures, isLengthConstraint } from '../../game/challenges/constraints';
import { describeFailure } from '../../game/challenges/describe';

export type ValidationResult =
  | { status: 'valid'; word: string; tier: WordTier }
  /** Not long enough / wrong length. Friendly nudge, no penalty. */
  | { status: 'incomplete'; word: string; message: string }
  /** Not in the dictionary. Small time penalty, no heart lost. */
  | { status: 'not_a_word'; word: string; message: string }
  /** A real word that breaks one or more of the challenge's rules. */
  | { status: 'rule_broken'; word: string; failures: Constraint[]; message: string }
  | { status: 'empty'; word: ''; message: string };

/**
 * Validates an answer against the dictionary and a challenge's rules, and
 * explains the result. Order matters for fairness:
 *  1. Too-short answers are just "not done yet".
 *  2. Unknown words are a gentle miss (the player was experimenting).
 *  3. Only real words that break a rule count as mistakes.
 */
export function validateAnswer(raw: string, constraints: readonly Constraint[], dict: Dictionary): ValidationResult {
  const word = normalizeWord(raw);
  if (!word) return { status: 'empty', word: '', message: 'Type a word first' };

  const lengthFails = failures(word, constraints.filter(isLengthConstraint)).filter(
    (c) => c.type !== 'pattern' || word.length !== c.pattern.length,
  );
  const tooShort = lengthFails.find(
    (c) =>
      (c.type === 'minLength' && word.length < c.n) ||
      (c.type === 'exactLength' && word.length < c.n) ||
      (c.type === 'pattern' && word.length < c.pattern.length),
  );
  if (tooShort) return { status: 'incomplete', word, message: describeFailure(tooShort) };
  if (word.length < 3) return { status: 'incomplete', word, message: 'Words need at least 3 letters' };

  if (isPlainWord(word) && !dict.has(word) && !dict.complete) {
    // The rare-word list is still arriving: don't punish a word we can't judge yet.
    return { status: 'incomplete', word, message: 'Still unpacking the big dictionary, try again in a second' };
  }
  if (!isPlainWord(word) || !dict.has(word)) {
    return { status: 'not_a_word', word, message: `“${word.toUpperCase()}” isn’t in our catalog` };
  }

  const broken = failures(word, constraints);
  if (broken.length > 0) {
    return { status: 'rule_broken', word, failures: broken, message: describeFailure(broken[0]) };
  }
  return { status: 'valid', word, tier: dict.tierOf(word) as WordTier };
}

export function validateForChallenge(raw: string, challenge: Challenge, dict: Dictionary): ValidationResult {
  return validateAnswer(raw, challenge.constraints, dict);
}
