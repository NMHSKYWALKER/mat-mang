// Phase 5: the save, the offline page growing as you play, the Thực đơn page and its share card,
// pause, Hell mode and assist. Runs on every project in playwright.config.ts; the long ones once
// per engine.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import type {} from '../../src/debug/test-hooks.ts'; // window.__mm types

const SCREENS = 'test-results/screens';
const ONE_PER_ENGINE = ['desktop-1366', 'safari-1366', 'pixel7-landscape'];

function setup(testInfo: TestInfo) {
  const { viewport, hasTouch } = testInfo.project.use;
  return { touch: !!hasTouch, portrait: !!viewport && viewport.height > viewport.width, name: testInfo.project.name };
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  return errors;
}

async function load(page: Page, url = '/') {
  await page.goto(url);
  await page.waitForFunction(() => window.__mm?.ready() === true);
}

const run = (page: Page) => page.evaluate(() => window.__mm!.run()!);
const saved = (page: Page) => page.evaluate(() => window.__mm!.save());

/** Starts from the offline page the way a player does. */
async function play(page: Page, touch: boolean) {
  if (touch) await page.tap('#start');
  else await page.keyboard.press('Space');
  await expect.poll(async () => (await run(page)).flow).toBe('play');
}

/** Any game input (restarts from the death card). */
async function press(page: Page, touch: boolean) {
  if (touch) {
    const vp = page.viewportSize()!;
    await page.touchscreen.tap(vp.width * 0.8, vp.height * 0.4);
  } else await page.keyboard.press('ArrowRight');
}

/** Pixels of a colour (#rrggbb) on a canvas element. */
async function pixelsOf(page: Page, selector: string, hex: string) {
  return page.evaluate(
    ({ selector, hex }) => {
      const c = document.querySelector(selector) as HTMLCanvasElement;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] === r && d[i + 1] === g && d[i + 2] === b && d[i + 3]! > 0) n++;
      return n;
    },
    { selector, hex },
  );
}

test('the offline page grows: a death adds its count and Details; the Thực đơn page shows the dish', async ({ page }, testInfo) => {
  const { touch, portrait, name } = setup(testInfo);
  test.skip(portrait, 'portrait shows the rotate card instead');
  const errors = watchErrors(page);
  await load(page);
  // A first visit: the plain page.
  for (const id of ['#start-deaths', '#start-resume', '#start-details', '#start-hell', '#start-hell-result']) await expect(page.locator(id)).toBeHidden();

  // Caught by the auntie: boiled chicken.
  await play(page, touch);
  await expect.poll(async () => (await run(page)).card, { timeout: 15_000 }).toBe('luoc');
  expect((await saved(page)).dishes).toEqual({ luoc: 1, nuong: 0, vang: 0 });

  // A reload: the page remembers.
  await load(page);
  await expect(page.locator('#start-deaths')).toHaveText('Gà luộc ×1');
  await expect(page.locator('#start-details')).toBeVisible();
  await expect(page.locator('#start-hell')).toBeHidden(); // not before a clear
  await page.screenshot({ path: `${SCREENS}/${name}-p5-1-offline-grown.png` });

  // Details opens the menu; a tap on it doesn't start the game.
  if (touch) await page.tap('#details-btn');
  else await page.click('#details-btn');
  await expect(page.locator('#menu')).toBeVisible();
  expect(await page.evaluate(() => window.__mm!.offline().shown)).toBe(true);
  const rows = page.locator('#menu-dishes li');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Gà luộc');
  await expect(rows.nth(0)).toContainText('×1');
  await expect(rows.nth(1)).toContainText('???');
  await expect(rows.nth(2)).toContainText('???');
  await expect(page.locator('#menu-stats')).toContainText('Deaths: 1');
  await page.screenshot({ path: `${SCREENS}/${name}-p5-2-thuc-don.png` });
  // Esc (or ✕) closes it, and the page is still there.
  if (touch) await page.tap('#menu-close');
  else await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
  expect(await page.evaluate(() => window.__mm!.offline().shown)).toBe(true);
  expect(errors).toEqual([]);
});

test('the Thực đơn page: every dish, the switches, delete save asks first', async ({ page }, testInfo) => {
  const { touch, portrait, name } = setup(testInfo);
  test.skip(portrait, 'portrait shows the rotate card instead');
  const errors = watchErrors(page);
  await load(page);
  await page.evaluate(() =>
    window.__mm!.setSave({ dishes: { luoc: 47, nuong: 12, vang: 3 }, clears: 2, hellBest: { time: 371.22, splits: [371.22] } }),
  );
  const tap = (sel: string) => (touch ? page.tap(sel) : page.click(sel));
  await tap('#details-btn');
  await expect(page.locator('#menu-dishes')).toContainText('Đồ chơi của Cậu Vàng');
  await expect(page.locator('#menu-dishes li.unknown')).toHaveCount(0);
  await expect(page.locator('#menu-stats')).toHaveText('Finished: 2 · Deaths: 62 · Hell mode best: 6:11.22');
  // Each dish's art is drawn from the game's sheet.
  const drawn = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLCanvasElement>('.dish-art')].map((c) => {
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++;
      return n;
    }),
  );
  for (const n of drawn) expect(n).toBeGreaterThan(50);
  await page.screenshot({ path: `${SCREENS}/${name}-p5-3-thuc-don-full.png`, fullPage: true });

  // The switches are saved.
  await tap('#assist-switch');
  await expect(page.locator('#assist-switch')).toHaveText('Assist: on');
  await tap('#shake-switch');
  expect(await saved(page)).toMatchObject({ assist: true, shake: false });

  // Delete save asks first, in the page; "No" keeps everything.
  await tap('#delete-save');
  await expect(page.locator('#delete-confirm')).toBeVisible();
  await tap('#delete-no');
  expect((await saved(page)).clears).toBe(2);
  // "Yes, delete": the progress goes, the settings stay.
  await tap('#delete-save');
  await Promise.all([page.waitForEvent('load'), tap('#delete-yes')]);
  await page.waitForFunction(() => window.__mm?.ready() === true);
  expect(await saved(page)).toMatchObject({ clears: 0, dishes: { luoc: 0, nuong: 0, vang: 0 }, hellBest: null, assist: true, shake: false });
  await expect(page.locator('#start-details')).toBeHidden();
  expect(errors).toEqual([]);
});

test('the share card: a picture of the dish, downloaded on a computer', async ({ page }, testInfo) => {
  const { name } = setup(testInfo);
  test.skip(!['desktop-1366', 'safari-1366'].includes(name), 'downloads on a computer; phones get the share sheet');
  const errors = watchErrors(page);
  await load(page);
  await page.evaluate(() => window.__mm!.setSave({ dishes: { luoc: 47, nuong: 0, vang: 3 } }));
  await page.click('#details-btn');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#menu-dishes li[data-dish="luoc"] .dish-share')]);
  expect(download.suggestedFilename()).toBe('mat-mang-luoc-47.png');
  await download.saveAs(`${SCREENS}/${name}-p5-4-share-luoc.png`);
  const [dog] = await Promise.all([page.waitForEvent('download'), page.click('#menu-dishes li[data-dish="vang"] .dish-share')]);
  await dog.saveAs(`${SCREENS}/${name}-p5-4-share-vang.png`);
  expect(errors).toEqual([]);
});

test('a reload mid-run carries on from the sign; Start over goes back to round 1', async ({ page }, testInfo) => {
  const { touch, name } = setup(testInfo);
  test.skip(!ONE_PER_ENGINE.includes(name), 'one run per engine is enough');
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await load(page);
  await play(page, touch);
  // The bot runs round 1 into round 2 (a new sign, saved).
  await page.evaluate(() => window.__mm!.setDebug({ autopilot: true, timeScale: 4 }));
  await expect.poll(async () => (await run(page)).round, { timeout: 40_000 }).toBe(2);
  expect((await saved(page)).checkpoint).toBe(1);

  await load(page);
  await expect(page.locator('#start-resume')).toBeVisible();
  const address = await page.locator('#start-address').innerText();
  expect(address.length).toBeGreaterThan(3);
  await play(page, touch);
  expect(await run(page)).toMatchObject({ round: 2, checkpoint: 2 });

  // Start over (from the page again): back to round 1.
  await load(page);
  if (touch) await page.tap('#start-over');
  else await page.click('#start-over');
  await expect(page.locator('#start-resume')).toBeHidden();
  expect(await page.evaluate(() => window.__mm!.offline().shown)).toBe(true); // it didn't start the game
  expect((await saved(page)).checkpoint).toBe(0);
  await play(page, touch);
  expect((await run(page)).round).toBe(1);
  expect(errors).toEqual([]);
});

test('pause: nothing moves, a count-in to go on, Quit to the page; a hidden tab pauses', async ({ page }, testInfo) => {
  const { touch, portrait, name } = setup(testInfo);
  test.skip(portrait, 'portrait shows the rotate card instead');
  const errors = watchErrors(page);
  await load(page);
  await play(page, touch);
  await page.evaluate(() => window.__mm!.setDebug({ god: true }));
  await page.waitForTimeout(400);
  // The ❚❚ is for touch screens only.
  if (touch) await expect(page.locator('#pause-btn')).toBeVisible();
  else await expect(page.locator('#pause-btn')).toBeHidden();

  if (touch) await page.tap('#pause-btn');
  else await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeVisible();
  const before = await run(page);
  const x = await page.evaluate(() => window.__mm!.chicken()!.x);
  expect(before.paused).toBe(true);
  expect(await page.evaluate(() => window.__mm!.music().muffled)).toBe(true);
  await page.waitForTimeout(600);
  const after = await run(page);
  expect(after.time).toBe(before.time); // the clock stood still
  expect(await page.evaluate(() => window.__mm!.chicken()!.x)).toBe(x); // and so did the chicken
  await page.screenshot({ path: `${SCREENS}/${name}-p5-5-paused.png` });

  // Go on: 3, 2, 1, then play.
  if (touch) await page.tap('#pause-go');
  else await page.keyboard.press('Space');
  await expect(page.locator('#pause-title')).toHaveText('3');
  expect((await run(page)).time).toBe(before.time); // still frozen during the count-in
  await expect.poll(async () => (await run(page)).paused, { timeout: 5_000 }).toBe(false);
  await expect(page.locator('#pause')).toBeHidden();
  await expect.poll(async () => (await run(page)).time).toBeGreaterThan(before.time);
  expect(await page.evaluate(() => window.__mm!.music().muffled)).toBe(false);

  // The tab goes to the background: paused.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  });
  await expect(page.locator('#pause')).toBeVisible();
  expect((await run(page)).paused).toBe(true);

  // Quit: the offline page, the sign kept.
  if (touch) await page.tap('#pause-quit');
  else await page.keyboard.press('KeyQ');
  await expect.poll(() => page.evaluate(() => window.__mm!.offline().shown)).toBe(true);
  expect(await run(page)).toMatchObject({ flow: 'offline', paused: false, round: 1 });
  await expect(page.locator('#pause')).toBeHidden();
  expect(errors).toEqual([]);
});

test('Hell mode: unlocked by a clear, the timer, a catch goes back to round 1, the finish time on the page', async ({ page }, testInfo) => {
  const { touch, name } = setup(testInfo);
  test.skip(!ONE_PER_ENGINE.includes(name), 'one run per engine is enough');
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await load(page, '/?round=4'); // a normal-mode sign that Hell mode mustn't touch
  await page.evaluate(() => window.__mm!.setSave({ clears: 1 }));
  // The first clear: the helmet on the offline page's chicken, and the Hell mode line.
  await expect(page.locator('#start-hell')).toBeVisible();
  expect(await pixelsOf(page, '#offline-chicken', '#3a8fd8')).toBeGreaterThan(10);
  await page.screenshot({ path: `${SCREENS}/${name}-p5-6-unlocked.png` });

  if (touch) await page.tap('#hell-btn');
  else await page.keyboard.press('KeyH');
  await expect.poll(async () => (await run(page)).flow).toBe('play');
  expect(await run(page)).toMatchObject({ hell: true, round: 1, assisted: false });
  await expect.poll(async () => (await run(page)).time).toBeGreaterThan(0.5);
  await page.screenshot({ path: `${SCREENS}/${name}-p5-7-hell-timer.png` });

  // Standing still: caught. Any press: round 1's Drop again, the clock from zero.
  await expect.poll(async () => (await run(page)).card, { timeout: 15_000 }).toBe('luoc');
  await press(page, touch);
  await expect.poll(async () => (await run(page)).card).toBe(null);
  const again = await run(page);
  expect(again).toMatchObject({ hell: true, round: 1 });
  expect(again.time).toBeLessThan(2);
  expect((await saved(page)).checkpoint).toBe(3); // the normal game's sign, untouched

  // A practice run from round 10 (debug): the bot reaches the finish, the ending is skipped, and
  // the page shows the time.
  await page.evaluate(() => {
    window.__mm!.skipTo(10);
    window.__mm!.setDebug({ autopilot: true, timeScale: 4 });
  });
  await expect.poll(() => page.evaluate(() => window.__mm!.offline().shown), { timeout: 60_000 }).toBe(true);
  await expect(page.locator('#start-hell-result')).toContainText(/Hell mode: \d:\d\d\.\d\d/);
  expect(await run(page)).toMatchObject({ hell: false, flow: 'offline' });
  // Practice from round 10 isn't a best; the normal game's sign is still round 4.
  expect(await saved(page)).toMatchObject({ hellBest: null, checkpoint: 3 });
  await page.screenshot({ path: `${SCREENS}/${name}-p5-8-hell-result.png` });
  expect(errors).toEqual([]);
});

test('assist: offered once on the death card after 10 deaths in a row, then the game slows down', async ({ page }, testInfo) => {
  const { touch, name } = setup(testInfo);
  test.skip(!ONE_PER_ENGINE.includes(name), 'one run per engine is enough');
  const errors = watchErrors(page);
  await load(page);
  await page.evaluate(() => window.__mm!.setSave({ streak: { round: 1, deaths: 9 } }));
  await play(page, touch);
  expect((await run(page)).assisted).toBe(false);
  await expect.poll(async () => (await run(page)).card, { timeout: 15_000 }).toBe('luoc');
  await expect(page.locator('#assist-offer')).toBeVisible();
  await page.screenshot({ path: `${SCREENS}/${name}-p5-9-assist-offer.png` });
  if (touch) await page.tap('#assist-offer');
  else await page.keyboard.press('Enter');
  await expect(page.locator('#assist-offer')).toBeHidden();
  expect(await saved(page)).toMatchObject({ assist: true, assistOffered: true });
  // Still on the card: a game key goes again, now assisted.
  expect((await run(page)).card).toBe('luoc');
  await press(page, touch);
  await expect.poll(async () => (await run(page)).card).toBe(null);
  expect((await run(page)).assisted).toBe(true);
  expect(errors).toEqual([]);
});

test('the helmet in the game after a clear, and the death card drops in', async ({ page }, testInfo) => {
  const { touch, name } = setup(testInfo);
  test.skip(!ONE_PER_ENGINE.includes(name), 'one run per engine is enough');
  const errors = watchErrors(page);
  await load(page);
  await page.evaluate(() => window.__mm!.setSave({ clears: 1 }));
  await play(page, touch);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SCREENS}/${name}-p5-10-helmet.png` });
  await expect.poll(async () => (await run(page)).card, { timeout: 15_000 }).toBe('luoc');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SCREENS}/${name}-p5-11-card.png` });
  expect(errors).toEqual([]);
});

test('the offline page, fully grown, still fits the screen', async ({ page }, testInfo) => {
  const { portrait, name } = setup(testInfo);
  test.skip(portrait, 'portrait shows the rotate card instead');
  await load(page, '/?round=4');
  // Everything earned at once: deaths to all three, a clear, a sign to carry on from, a Hell time.
  await page.evaluate(() => {
    window.__mm!.setSave({ dishes: { luoc: 147, nuong: 32, vang: 5 }, clears: 3 });
    const r = document.getElementById('start-hell-result')!;
    r.textContent = 'Hell mode: 6:02.31 · best 5:58.10';
    r.hidden = false;
  });
  for (const id of ['#start-deaths', '#start-resume', '#start-details', '#start-hell', '#start-credit']) await expect(page.locator(id)).toBeVisible();
  const fit = await page.evaluate(() => {
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const ids = ['offline-chicken', 'start-deaths', 'start-hell-result', 'start-resume', 'details-btn', 'start-prompt', 'start-credit', 'start-version'];
    return ids.map((id) => {
      const b = document.getElementById(id)!.getBoundingClientRect();
      return { id, ok: b.top >= -0.5 && b.bottom <= vh + 0.5 && b.right <= vw + 0.5 };
    });
  });
  expect(fit.filter((f) => !f.ok).map((f) => f.id)).toEqual([]);
  await page.screenshot({ path: `${SCREENS}/${name}-p5-0-offline-full.png` });
});
