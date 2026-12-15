import { describe, expect, it } from 'vitest';
import { comboMultiplier, lengthPoints, scoreAnswer } from './score';

const base = { streak: 1, firstAttempt: false, usedHint: false, timeLeftMs: 0, timeLimitMs: 20000, nitro: false };

describe('scoring', () => {
  it('awards points by word length', () => {
    expect(lengthPoints(3).points).toBe(10);
    expect(lengthPoints(4).points).toBe(10);
    expect(lengthPoints(5).points).toBe(20);
    expect(lengthPoints(6).points).toBe(20);
    expect(lengthPoints(7).points).toBe(35);
    expect(lengthPoints(8).points).toBe(35);
    expect(lengthPoints(9).points).toBe(50);
    expect(lengthPoints(12).points).toBe(50);
  });

  it('adds rare letter bonuses per rare letter', () => {
    expect(scoreAnswer({ ...base, word: 'jazz' }).subtotal).toBe(10 + 30);
    expect(scoreAnswer({ ...base, word: 'box' }).rareLetters).toEqual(['x']);
  });

  it('adds first-try and perfect bonuses', () => {
    const s = scoreAnswer({ ...base, word: 'mouse', firstAttempt: true, timeLeftMs: 15000 });
    expect(s.lines.map((l) => l.label)).toEqual(expect.arrayContaining(['First try', 'Perfect!']));
    expect(s.subtotal).toBe(20 + 15 + 25 + 15);
    const hinted = scoreAnswer({ ...base, word: 'mouse', firstAttempt: true, usedHint: true, timeLeftMs: 15000 });
    expect(hinted.lines.some((l) => l.label === 'Perfect!')).toBe(false);
  });

  it('scales combo multiplier up to 5x', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 20].map(comboMultiplier)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(comboMultiplier(0)).toBe(1);
    const s = scoreAnswer({ ...base, word: 'mouse', streak: 5 });
    expect(s.total).toBe(20 * 3);
  });

  it('nitro doubles the total', () => {
    expect(scoreAnswer({ ...base, word: 'mouse', nitro: true }).total).toBe(40);
  });

  it('marks exceptional words', () => {
    expect(scoreAnswer({ ...base, word: 'librarian' }).exceptional).toBe(true);
    expect(scoreAnswer({ ...base, word: 'cat' }).exceptional).toBe(false);
  });
});
