import type { Constraint } from '../../types/challenge';

const up = (s: string) => s.toUpperCase();

function list(letters: readonly string[]): string {
  const u = letters.map(up);
  if (u.length <= 1) return u.join('');
  return `${u.slice(0, -1).join(', ')} and ${u[u.length - 1]}`;
}

function orList(letters: readonly string[]): string {
  const u = letters.map(up);
  if (u.length <= 1) return u.join('');
  return `${u.slice(0, -1).join(', ')} or ${u[u.length - 1]}`;
}

/** Short, friendly human-readable text for a rule. */
export function describeConstraint(c: Constraint): string {
  switch (c.type) {
    case 'bank':
      return 'Use only the letters on the shelf';
    case 'minLength':
      return `At least ${c.n} letters`;
    case 'exactLength':
      return `Exactly ${c.n} letters`;
    case 'startsWith':
      return `Begins with ${up(c.s)}`;
    case 'endsWith':
      return `Ends with ${up(c.s)}`;
    case 'contains':
      return c.letters.length === 1 ? `Contains ${list(c.letters)}` : `Contains ${list(c.letters)}`;
    case 'containsSeq':
      return `Contains “${up(c.s)}” in a row`;
    case 'forbid':
      return `No ${orList(c.letters)}`;
    case 'vowelCount':
      return `Exactly ${c.n} vowel${c.n === 1 ? '' : 's'} (A E I O U)`;
    case 'noRepeat':
      return 'No repeated letters';
    case 'doubleLetter':
      return 'Has a double letter (like OO)';
    case 'pattern':
      return `Fits the pattern ${c.pattern.toUpperCase().split('').join(' ')}`;
  }
}

/** Phrase used when a submitted real word breaks a rule. */
export function describeFailure(c: Constraint): string {
  switch (c.type) {
    case 'bank':
      return 'Uses letters that aren’t on the shelf';
    case 'minLength':
      return `Needs at least ${c.n} letters`;
    case 'exactLength':
      return `Needs exactly ${c.n} letters`;
    case 'startsWith':
      return `Must begin with ${up(c.s)}`;
    case 'endsWith':
      return `Must end with ${up(c.s)}`;
    case 'contains':
      return `Must contain ${list(c.letters)}`;
    case 'containsSeq':
      return `Must contain “${up(c.s)}”`;
    case 'forbid':
      return `Can’t use ${orList(c.letters)}`;
    case 'vowelCount':
      return `Needs exactly ${c.n} vowel${c.n === 1 ? '' : 's'}`;
    case 'noRepeat':
      return 'Repeats a letter';
    case 'doubleLetter':
      return 'Needs a double letter';
    case 'pattern':
      return 'Doesn’t fit the pattern';
  }
}
