import { describe, expect, it } from 'vitest';
import { testDictionary } from '../../test/dict';
import { validateAnswer } from './validator';
import type { Constraint } from '../../types/challenge';
import { liveStatus, satisfies } from '../../game/challenges/constraints';

describe('validateAnswer', () => {
  const bank: Constraint[] = [
    { type: 'bank', letters: ['a', 'r', 't', 'e', 'x', 'o'] },
    { type: 'minLength', n: 5 },
  ];

  it('accepts a valid letter-bank solution', async () => {
    const dict = await testDictionary();
    expect(validateAnswer('EXTRA', bank, dict)).toMatchObject({ status: 'valid', word: 'extra' });
  });

  it('enforces letter usage limits', async () => {
    const dict = await testDictionary();
    const r = validateAnswer('treat', bank, dict); // needs two Ts
    expect(r.status).toBe('rule_broken');
  });

  it('treats short answers as incomplete, not mistakes', async () => {
    const dict = await testDictionary();
    expect(validateAnswer('art', bank, dict).status).toBe('incomplete');
    expect(validateAnswer('', bank, dict).status).toBe('empty');
  });

  it('distinguishes unknown words from rule violations', async () => {
    const dict = await testDictionary();
    expect(validateAnswer('xorta', bank, dict).status).toBe('not_a_word');
    const rules: Constraint[] = [{ type: 'startsWith', s: 'b' }, { type: 'endsWith', s: 't' }];
    expect(validateAnswer('boat', rules, dict).status).toBe('valid');
    const broken = validateAnswer('boar', rules, dict);
    expect(broken.status).toBe('rule_broken');
    if (broken.status === 'rule_broken') expect(broken.message).toMatch(/end with T/);
  });

  it('checks every constraint type', async () => {
    const cases: [Constraint, string, string][] = [
      [{ type: 'minLength', n: 7 }, 'library', 'books'],
      [{ type: 'exactLength', n: 4 }, 'book', 'books'],
      [{ type: 'startsWith', s: 'str' }, 'string', 'sting'],
      [{ type: 'endsWith', s: 't' }, 'boat', 'boar'],
      [{ type: 'contains', letters: ['r', 'a'] }, 'cart', 'cute'],
      [{ type: 'contains', letters: ['e', 'e'] }, 'tree', 'tire'],
      [{ type: 'containsSeq', s: 'ght' }, 'night', 'thing'],
      [{ type: 'forbid', letters: ['e'] }, 'book', 'bee'],
      [{ type: 'vowelCount', n: 2 }, 'rapid', 'idea'],
      [{ type: 'noRepeat' }, 'mouse', 'letter'],
      [{ type: 'doubleLetter' }, 'letter', 'mouse'],
      [{ type: 'pattern', pattern: '_r_a_' }, 'great', 'grate'],
      [{ type: 'bank', letters: ['c', 'a', 't'] }, 'act', 'tact'],
    ];
    for (const [c, good, bad] of cases) {
      expect(satisfies(good, c), `${c.type} ${good}`).toBe(true);
      expect(satisfies(bad, c), `${c.type} ${bad}`).toBe(false);
    }
  });

  it('supports Q without U and combined restrictions', async () => {
    const dict = await testDictionary();
    const rules: Constraint[] = [
      { type: 'contains', letters: ['x'] },
      { type: 'endsWith', s: 'e' },
    ];
    expect(validateAnswer('axe', rules, dict).status).toBe('valid');
    expect(validateAnswer('box', rules, dict).status).toBe('rule_broken');
    const qNoU: Constraint[] = [{ type: 'contains', letters: ['q'] }, { type: 'forbid', letters: ['u'] }];
    expect(validateAnswer('qat', qNoU, dict).status === 'valid' || !dict.has('qat')).toBe(true);
    expect(validateAnswer('queen', qNoU, dict).status).toBe('rule_broken');
  });

  it('reports live rule status while typing', () => {
    expect(liveStatus('st', { type: 'startsWith', s: 'str' })).toBe('pending');
    expect(liveStatus('sa', { type: 'startsWith', s: 'str' })).toBe('fail');
    expect(liveStatus('strap', { type: 'startsWith', s: 'str' })).toBe('ok');
    expect(liveStatus('bee', { type: 'forbid', letters: ['e'] })).toBe('fail');
    expect(liveStatus('gr', { type: 'pattern', pattern: '_r_a_' })).toBe('pending');
    expect(liveStatus('ga', { type: 'pattern', pattern: '_r_a_' })).toBe('fail');
  });
});

describe('validator while the rare-word tier is still loading', () => {
  it('gives a free retry for unknown words, then judges normally once loaded', async () => {
    const { Dictionary } = await import('../dictionary/dictionary');
    const dict = new Dictionary(['cat', 'dog'], ['bird'], null);
    expect(dict.complete).toBe(false);
    expect(validateAnswer('cat', [], dict).status).toBe('valid');
    expect(validateAnswer('quokka', [], dict).status).toBe('incomplete');
    dict.addRareWords(['quokka', 'cat']);
    expect(dict.complete).toBe(true);
    expect(validateAnswer('quokka', [], dict)).toMatchObject({ status: 'valid', tier: 3 });
    expect(dict.tierOf('cat')).toBe(1); // rare list never demotes a common word
    expect(validateAnswer('zzzq', [], dict).status).toBe('not_a_word');
  });
});
