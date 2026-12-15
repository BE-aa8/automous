/** Normalise raw player input into a lowercase a-z word.
 * Trims whitespace, lowercases, and removes apostrophes (straight or curly),
 * hyphens and spaces. Any other character makes the word invalid. */
export function normalizeWord(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip accents: café -> cafe
    .replace(/['‘’ʼ`\-\s]/g, '');
}

export function isPlainWord(word: string): boolean {
  return /^[a-z]+$/.test(word);
}

export const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);
export const RARE_LETTERS = new Set(['q', 'x', 'z', 'j']);
