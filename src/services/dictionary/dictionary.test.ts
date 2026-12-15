import { describe, expect, it } from 'vitest';
import { testDictionary } from '../../test/dict';
import { normalizeWord } from './normalize';

describe('dictionary', () => {
  it('loads a large bundled word list', async () => {
    const dict = await testDictionary();
    expect(dict.size).toBeGreaterThan(100_000);
    expect(dict.fair.length).toBeGreaterThan(40_000);
  });

  it('accepts common words, plurals and inflections', async () => {
    const dict = await testDictionary();
    for (const w of ['extra', 'mouse', 'mice', 'libraries', 'driving', 'drove', 'quickly', 'books', 'jazz', 'quiz']) {
      expect(dict.has(w), w).toBe(true);
    }
  });

  it('normalises case, whitespace and apostrophes', async () => {
    const dict = await testDictionary();
    expect(normalizeWord('  ExTrA ')).toBe('extra');
    expect(normalizeWord('rock’n')).toBe('rockn');
    expect(normalizeWord('café')).toBe('cafe');
    expect(dict.has('  BOOK  ')).toBe(true);
  });

  it('rejects nonsense, proper nouns and non-letters', async () => {
    const dict = await testDictionary();
    for (const w of ['xqzt', 'london', 'paris', 'mcdonald', 'b00k', '', 'a b c']) {
      expect(dict.has(w), w).toBe(false);
    }
  });

  it('assigns frequency tiers', async () => {
    const dict = await testDictionary();
    expect(dict.tierOf('house')).toBe(1);
    expect(dict.tierOf('notaword')).toBe(0);
  });
});
