// Builds the bundled offline dictionary from SCOWL word lists (via the
// `wordlist-english` package). Run with `npm run build:dictionary`.
//
// Output (committed to the repo so normal builds need no extra step):
//   src/services/dictionary/data/tier1.txt  very common words (SCOWL 10-20)
//   src/services/dictionary/data/tier2.txt  common words (SCOWL 35-40)
//   src/services/dictionary/data/tier3.txt  accepted but uncommon (SCOWL 50-70, regional spellings)
//
// Tier 1+2 are the "fair" pool the challenge generator uses to guarantee and
// measure solvability. All tiers are accepted as answers.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve('wordlist-english/package.json'));
const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'src', 'services', 'dictionary', 'data');
mkdirSync(outDir, { recursive: true });

const load = (name) => JSON.parse(readFileSync(join(pkgDir, `${name}.json`), 'utf8'));
// Only plain lowercase a-z words: drops proper nouns (capitalised in SCOWL),
// abbreviations, apostrophes and hyphenated forms.
const valid = (w) => /^[a-z]{3,15}$/.test(w);

// A small blocklist so slurs and crude words are never accepted or shown.
const blocked = new Set(readFileSync(join(here, 'blocklist.txt'), 'utf8').split(/\s+/).filter(Boolean));

const tiers = [new Set(), new Set(), new Set()];
const add = (tier, words) => {
  for (const w of words) if (valid(w) && !blocked.has(w)) tiers[tier].add(w);
};
for (const d of ['english', 'american']) {
  for (const s of [10, 20]) add(0, load(`${d}-words-${s}`));
  for (const s of [35, 40]) add(1, load(`${d}-words-${s}`));
  for (const s of [50, 55, 60, 70]) add(2, load(`${d}-words-${s}`));
}
for (const d of ['british', 'canadian', 'australian']) {
  for (const s of [10, 20, 35, 40, 50, 55, 60]) add(2, load(`${d}-words-${s}`));
}
// Each word lives in its most common tier only.
for (const w of tiers[0]) { tiers[1].delete(w); tiers[2].delete(w); }
for (const w of tiers[1]) tiers[2].delete(w);

tiers.forEach((set, i) => {
  const words = [...set].sort();
  writeFileSync(join(outDir, `tier${i + 1}.txt`), words.join('\n') + '\n');
  console.log(`tier${i + 1}: ${words.length} words`);
});
writeFileSync(join(outDir, 'SCOWL-Copyright.txt'), readFileSync(join(pkgDir, 'Copyright'), 'utf8'));
