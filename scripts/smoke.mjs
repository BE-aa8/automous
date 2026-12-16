// End-to-end smoke test: serves the production build and drives the real UI
// in headless Chromium, on a desktop and a phone viewport. Fails on any page
// error or on a screen that doesn't appear. The last scenario reloads with the
// network off to check the service worker's offline copy.
//
//   npm run build && npm run smoke
//
// Set PW_CHROMIUM to use a specific Chromium binary.
import { preview } from 'vite';
import { chromium, devices } from 'playwright';

const server = await preview({ preview: { port: 0, strictPort: false }, logLevel: 'warn' });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined });
let failures = 0;

async function scenario(name, contextOptions, fn) {
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const started = Date.now();
  try {
    await page.goto(`${base}?debug`);
    await page.waitForSelector('.mode-btn', { timeout: 15000 });
    await fn(page);
    if (errors.length) throw new Error(`page errors:\n  ${errors.join('\n  ')}`);
    console.log(`  ✓ ${name} (${Date.now() - started}ms)`);
  } catch (e) {
    failures += 1;
    console.log(`  ✗ ${name}\n    ${String(e.message ?? e).split('\n').join('\n    ')}`);
    await page.screenshot({ path: `smoke-failure-${name.replace(/\W+/g, '-')}.png` }).catch(() => {});
  }
  await context.close();
}

const phase = (page) => page.evaluate(() => window.__automous.getState().phase);
async function waitPhase(page, want, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const p = await phase(page);
    if ([].concat(want).includes(p)) return p;
    await page.waitForTimeout(100);
  }
  throw new Error(`expected phase ${want}, still ${await phase(page)}`);
}
async function solveCurrent(page) {
  const word = await page.evaluate(() => window.__automous.getState().run.challenge.sampleSolutions[0]);
  await page.keyboard.type(word, { delay: 15 });
  await page.keyboard.press('Enter');
}

async function libraryFlow(page) {
  await page.click('.mode-btn:has-text("Library Run")');
  await page.waitForSelector('.tutorial, [aria-label="How to play"], .modal');
  await page.click('button:has-text("Skip")');
  await waitPhase(page, 'PLAYING');
  await page.waitForSelector('.puzzle .rule, .puzzle .tile');

  // A word that isn't a word: small time penalty, feedback shown, no heart lost.
  await page.keyboard.type('qqq');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.feedback');

  // Solve one for real and see the score breakdown.
  await page.keyboard.press('Delete');
  await solveCurrent(page);
  await waitPhase(page, 'CHALLENGE_SUCCESS');
  await page.waitForSelector('.result-card.success');
  await waitPhase(page, 'PLAYING');

  // Pause and resume with the keyboard.
  await page.keyboard.press('Escape');
  await waitPhase(page, 'PAUSED');
  await page.keyboard.press('Escape');
  await waitPhase(page, 'PLAYING');

  // Run out of hearts on timeouts and reach the results screen.
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => window.__automous.dispatch({ type: 'TICK', dtMs: 999999 }));
    if (i < 2) await waitPhase(page, 'PLAYING');
  }
  await waitPhase(page, 'GAME_OVER');
  await page.waitForSelector('.results-screen');
  // The solved word went into the journal.
  await page.waitForSelector('.journal-note');
  await page.click('button:has-text("Main menu")');
  await waitPhase(page, 'MAIN_MENU');
  await page.click('button:has-text("Journal")');
  await page.waitForSelector('.journal-row .journal-tag.new');
  await page.keyboard.press('Escape');
  await page.waitForSelector('[role="dialog"][aria-label="Word journal"]', { state: 'detached' });
}

async function dailyFlow(page) {
  await page.click('.mode-btn.daily');
  await waitPhase(page, ['TUTORIAL', 'PLAYING']);
  if ((await phase(page)) === 'TUTORIAL') await page.click('button:has-text("Skip")');
  await waitPhase(page, 'PLAYING');
  // Clear the first floor, then quit: the attempt is spent.
  for (let i = 0; i < 5; i++) {
    await solveCurrent(page);
    await waitPhase(page, ['PLAYING', 'FLOOR_TRANSITION'], 10000);
  }
  await page.waitForSelector('.floor-complete');
  await page.click('.floor-complete button.primary');
  await waitPhase(page, 'PLAYING');
  await page.keyboard.press('Escape');
  await page.click('button:has-text("Quit to menu")');
  await waitPhase(page, 'MAIN_MENU');
  await page.waitForSelector('.mode-btn.daily.done');
  // Practice races a ghost of the official attempt, on the same shelves.
  await page.click('.daily button:has-text("Practice")');
  await waitPhase(page, 'PLAYING');
  await page.waitForSelector('.ghost-chip:has-text("racing your official run")');
  await solveCurrent(page);
  await page.waitForSelector('.ghost-chip:is(.ahead, .behind)');
  await waitPhase(page, 'PLAYING');
  await page.keyboard.press('Escape');
  await page.click('button:has-text("Quit to menu")');
  await waitPhase(page, 'MAIN_MENU');
}

async function timeTrialFlow(page) {
  await page.click('.mode-btn:has-text("Time Trial")');
  await page.waitForSelector('.tutorial:has-text("burning fuse")');
  await page.click('.tutorial button:has-text("Skip")');
  await waitPhase(page, 'PLAYING');
  await solveCurrent(page);
  await waitPhase(page, 'CHALLENGE_SUCCESS');
  await page.waitForSelector('.fuel-gain');
  await waitPhase(page, 'PLAYING');
  await page.click('.controls button:has-text("Skip")');
  await waitPhase(page, 'PLAYING');
  await page.evaluate(() => window.__automous.dispatch({ type: 'TICK', dtMs: 999999 }));
  await waitPhase(page, 'GAME_OVER');
  await page.waitForSelector('.results-screen:has-text("fuse burned out")');
}

// After one visit the service worker has cached the whole game, dictionary
// included: reload with the network off and play a shelf.
async function offlineFlow(page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  const cached = await page.evaluate(async () => {
    const urls = [];
    for (const key of await caches.keys()) for (const req of await (await caches.open(key)).keys()) urls.push(req.url);
    return urls;
  });
  for (const part of ['tier1', 'tier2', 'tier3', 'phaser', 'manifest.webmanifest']) {
    if (!cached.some((u) => u.includes(part))) throw new Error(`${part} is not in the offline cache`);
  }
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector('.mode-btn', { timeout: 15000 });
  await page.click('.mode-btn:has-text("Library Run")');
  await page.click('.tutorial button:has-text("Skip")');
  await waitPhase(page, 'PLAYING');
  await solveCurrent(page);
  await waitPhase(page, 'CHALLENGE_SUCCESS');
}

async function settingsFlow(page) {
  await page.click('button:has-text("Settings")');
  await page.waitForSelector('[role="dialog"][aria-label="Settings"]');
  await page.click('button:has-text("Done")');
  await page.waitForSelector('[role="dialog"][aria-label="Settings"]', { state: 'detached' });
}

console.log(`Smoke testing ${base}`);
for (const [label, opts] of [
  ['desktop', { viewport: { width: 1280, height: 800 } }],
  ['phone', { ...devices['iPhone 13'] }],
]) {
  await scenario(`${label}: library run`, opts, libraryFlow);
  await scenario(`${label}: daily drive`, opts, dailyFlow);
  await scenario(`${label}: time trial`, opts, timeTrialFlow);
  await scenario(`${label}: settings`, opts, settingsFlow);
}
await scenario('desktop: offline replay', { viewport: { width: 1280, height: 800 } }, offlineFlow);

await browser.close();
await new Promise((resolve) => server.httpServer.close(resolve));
if (failures) {
  console.log(`\n${failures} smoke scenario(s) failed`);
  process.exit(1);
}
console.log('\nAll smoke scenarios passed');
