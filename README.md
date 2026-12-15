# Automous

A cozy pixel-art word game. A tiny mouse in a tiny red car drives up an enormous
library, and every shelf asks for a word.

Spell words from a shelf of letters, or follow the Librarian's Rules ("Starts
with B · Exactly 5 letters · No E"). Answer fast and keep your streak alive for
combos, earn items, and climb five themed floors to face the Head Librarian.

## Running it

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173. Other scripts:

| Script | What it does |
| --- | --- |
| `npm run build` | Type-check and build the production bundle in `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Run the unit tests (Vitest) |
| `npm run typecheck` | TypeScript only |
| `npm run smoke` | Browser smoke test of the production build (run `npm run build` first; needs `npx playwright install chromium` once) |
| `npm run build:dictionary` | Rebuild the bundled word lists from SCOWL |

The build is fully static (relative `base`), so `dist/` can be hosted anywhere.
Everything works offline; no network calls are made.

## How to play

- **Letter Shelf**: spell a word using only the tiles on the shelf (each tile once).
- **Librarian's Rules**: spell any real word that satisfies every rule card.
- **Missing Pages**: fill a pattern such as `_ R _ _ N`.

Rules light up live as you type. A word that isn't in the dictionary costs a few
seconds; a real word that breaks a rule costs an engine heart. Running out of time
also costs a heart. Lose all three and the run ends.

**Scoring**: 3–4 letters 10 · 5–6 letters 20 · 7–8 letters 35 · 9+ letters 50,
+10 per rare letter (Q, X, Z, J), +15 first attempt, +25 perfect (first try with
over half the time left), plus a small speed bonus. Streaks build a combo
multiplier up to 5×. Clearing a floor without mistakes gives a perfect-floor bonus.
Every point is itemised on the result card.

**Items** (earned every 3 correct answers in a row and for perfect floors):

| Key | Item | Effect |
| --- | --- | --- |
| 1 | Coffee | +5 seconds |
| 2 | Dictionary | Reveals letters of a valid answer |
| 3 | Bookmark | Shields the next mistake |
| 4 | Nitro | Doubles the next word's score |

**Keyboard**: type letters, `Enter` submit, `Backspace` delete, `Delete` clear,
`Space` shuffle tiles, `1`–`4` items, `/` skip (Time Trial), `Esc` pause. Touch devices get tappable
tiles and an on-screen keyboard (configurable in Settings).

### Modes

- **Library Run**: 5 floors × 5 challenges, then a three-stage boss.
- **Endless Stacks**: floors keep coming and keep getting harder.
- **Daily Drive**: three floors (15 challenges), seeded from the local date so
  everyone gets the same shelves that day. Difficulty starts one floor higher than
  Library Run. Only the first attempt each day is scored, and it is marked as
  started the moment it begins, so reloading can't be used to retry; later runs are
  practice. Consecutive days build a streak, and Share copies a spoiler-free grid
  (🟩 first try, 🟨 solved with a bump or hint, 🟥 missed).
  With the colour-blind palette on (Settings), the grid shares as 🟦 ⬜ 🟧.
- **Time Trial**: one shared fuse instead of per-shelf timers. It starts at
  60 seconds (capped at 90), and every correct word adds 4 seconds plus 1 per
  letter beyond three. There are no hearts: a rule-breaking word or a skipped
  shelf (`/` or the Skip button) costs 5 seconds, and a perfect floor adds 10.
  The run ends when the fuse burns out. Tuning lives in
  `src/game/config/timeTrial.ts`.

The first time a player opens Endless, Daily or Time Trial, a short intro card
explains how that mode differs (the full tutorial is added for anyone who
hasn't seen it yet). Each card is shown once and remembered in the save.

### Library-card stamps

Seventeen stamps (achievements) are earned through play, such as a word with a
rare letter, a ×5 combo, a spotless floor, beating the Head Librarian without
losing a heart, or a seven-day Daily Drive streak. They're checked at the end
of each run (`src/game/progression/stamps.ts`), shown on the results screen,
and collected on the Library Card (Stamps on the main menu).

## Architecture

```
src/
  app/            App shell: dictionary loading, engine creation, routing by phase
  components/     React UI: menu, HUD, puzzle panel, overlays, results, settings
  hooks/          Store subscriptions (useSyncExternalStore) and keyboard input
  game/
    progression/  gameMachine.ts — pure reducer, explicit phase state machine; modes
    engine/       GameEngine (clock, scheduled transitions, persistence), event bus
    challenges/   Constraint model, generator, descriptions
    scoring/      Score calculation (pure)
    config/       Difficulty per floor, scoring table, floor themes — tune here
    scenes/       Phaser LibraryScene: world, parallax, particles, reactions
    entities/     MouseCar, HeadLibrarian (layered procedural sprites)
    art/          Procedural pixel-art generators (characters, environments)
    systems/      WebAudio music and sound effects (all synthesised)
  services/
    dictionary/   Word lists, normalisation, lookup
    validation/   validateAnswer: not a word / rule broken / valid
    storage/      localStorage save with versioning and sanitising
  utils/          Seeded RNG, share text
```

- **React** owns menus, HUD and puzzle input. **Phaser** owns the world: the car,
  environments and effects. They talk through a small typed event bus; game
  events (`success`, `mistake`, `floorComplete`, …) drive both the UI and the
  scene.
- **The game rules are a pure reducer** (`step(state, action) → {state, effects}`)
  with phases `MAIN_MENU, TUTORIAL, PLAYING, CHALLENGE_SUCCESS, CHALLENGE_FAILURE,
  FLOOR_TRANSITION, BOSS_INTRO, BOSS_CHALLENGE, GAME_OVER, VICTORY, PAUSED`.
  The timer only runs in active phases. Delayed transitions carry a serial number,
  so a stale timeout or a double submit can't advance the game twice.
- **Challenges are generated, not hand-written.** The generator picks a seed word
  from the dictionary and builds constraints around it, so every challenge has at
  least one solution. It then counts all solutions to keep difficulty in the
  configured range, and avoids repeating challenges within a run. Everything uses
  a seeded RNG stored in the run state, so a seed always reproduces the same run.
- **Art and audio are procedural.** All sprites are drawn from code into canvas
  textures; music and effects are synthesised with WebAudio. No third-party art
  or audio assets are used.

## Dictionary

Words come from **SCOWL (Spell Checker Oriented Word Lists)** by Kevin Atkinson,
via the `wordlist-english` npm package. `scripts/build-dictionary.mjs` takes the
American and British lists, drops proper nouns, abbreviations and anything with
non-letters, removes the words in `scripts/blocklist.txt`, and writes three tiers
to `src/services/dictionary/data/`:

| Tier | Source size | Use |
| --- | --- | --- |
| 1 | SCOWL 10–20 (~10.9k words) | Very common: letter-bank seeds, early floors |
| 2 | SCOWL 35–40 (~32.8k words) | Common: generation pool for later floors |
| 3 | SCOWL 50–70 + British/American variants (~69k words) | Accepted as answers but never required |

Any word in any tier is accepted. Challenges are only built around tiers 1–2, so
the required answers are always reasonably common words.

SCOWL is distributed under a permissive licence (copyright Kevin Atkinson and
others; see `src/services/dictionary/data/SCOWL-Copyright.txt`, shipped with the
lists).

Fonts: Pixelify Sans and Nunito, both SIL Open Font License, via Fontsource.

## Saves

Progress is stored in `localStorage` under `automous.save.v1`: best score and
highest floor per mode, totals, longest word, best combo, games played and won,
unlocked car colours and settings. Corrupt or missing data falls back to defaults.
Settings → Reset saved data clears everything except your settings.

## Development notes

- `sprites.html` (served by `npm run dev` at `/sprites.html`) shows every
  procedural sprite and frame for quick art iteration. It is not part of the build.
- In development, or with `?debug` in the URL, `window.__automous` exposes the
  game engine for debugging and automated playtests.
- CI (GitHub Actions) runs the typecheck, unit tests, build and the smoke test on
  every push.
- `STATS=1 npx vitest run src/test/stats.test.ts` prints sample challenges per floor.
- `BALANCE=1 npx vitest run src/test/balance.test.ts` prints a balance report:
  per floor and challenge kind, the timer, how many answers are very common
  words, the shortest answer, seconds to spare after typing it, and generation
  time. Each floor's `minCommon` setting in `src/game/config/difficulty.ts`
  guarantees a minimum number of very common answers.
