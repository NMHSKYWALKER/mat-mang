// The Sound and Music volume sliders: on the Thực đơn page and on the pause card (Esc / ❚❚).
// Moving one saves it, keeps both pairs in step, and on the pause card doesn't go on with the game.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import type {} from '../../src/debug/test-hooks.ts'; // window.__mm types

const SCREENS = 'test-results/screens';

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

/** A save with one death, so the offline page has its Details button. */
async function loadWithADeath(page: Page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('mat-mang:save')) return;
    localStorage.setItem('mat-mang:save', JSON.stringify({ v: 2, checkpoint: 0, seen: [], dishes: { luoc: 1, nuong: 0, vang: 0 }, clears: 0, sound: true, music: true }));
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__mm?.ready() === true);
}

const run = (page: Page) => page.evaluate(() => window.__mm!.run()!);
const levels = (page: Page) => page.evaluate(() => ({ sound: window.__mm!.save().soundVolume, music: window.__mm!.save().musicVolume }));

test('volume sliders: Thực đơn and the pause card, saved, in step, and the card stays paused', async ({ page }, testInfo) => {
  const { touch, portrait, name } = setup(testInfo);
  test.skip(portrait, 'portrait shows the rotate card instead');
  const errors = watchErrors(page);
  await loadWithADeath(page);
  expect(await levels(page)).toEqual({ sound: 100, music: 100 });

  // Thực đơn: both sliders, at full.
  if (touch) await page.tap('#details-btn');
  else await page.click('#details-btn');
  await expect(page.locator('#menu')).toBeVisible();
  await expect(page.locator('#menu-volume-sound')).toHaveValue('100');
  await expect(page.locator('#menu-volume .volume-value').first()).toHaveText('100%');
  await page.locator('#menu-volume-music').fill('40');
  expect(await levels(page)).toEqual({ sound: 100, music: 40 });
  await expect(page.locator('#menu-volume .volume-value').nth(1)).toHaveText('40%');
  await page.screenshot({ path: `${SCREENS}/${name}-volume-1-menu.png` });

  // The offline page's Music switch off: the slider reads "off"; turning it up switches it back on.
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
  if (touch) await page.tap('#music-switch');
  else await page.click('#music-switch');
  await expect(page.locator('#music-switch')).toHaveText('Music: off');
  await expect(page.locator('#pause-volume .volume-value').nth(1)).toHaveText('off');

  // Into a round, then pause.
  if (touch) await page.tap('#start');
  else await page.keyboard.press('Space');
  await expect.poll(async () => (await run(page)).flow).toBe('play');
  await page.evaluate(() => window.__mm!.setDebug({ god: true }));
  await page.waitForTimeout(300);
  if (touch) await page.tap('#pause-btn');
  else await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeVisible();
  await expect(page.locator('#pause-volume-music')).toHaveValue('40'); // in step with the menu
  const frozen = (await run(page)).time;

  // Touching a slider doesn't go on.
  const slider = page.locator('#pause-volume-music');
  const box = (await slider.boundingBox())!;
  if (touch) await page.touchscreen.tap(box.x + box.width * 0.7, box.y + box.height / 2);
  else await page.mouse.click(box.x + box.width * 0.7, box.y + box.height / 2);
  await page.waitForTimeout(500);
  expect((await run(page)).paused).toBe(true);
  await expect(page.locator('#pause-title')).toHaveText('PAUSED');
  const tapped = (await levels(page)).music;
  expect(tapped).toBeGreaterThan(40);
  await expect(page.locator('#music-switch')).toHaveText('Music: on'); // turned up: back on

  // Keyboard: the arrows move a focused slider and nothing else; Esc then goes on.
  if (!touch) {
    await page.focus('#pause-volume-sound');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
    expect(await levels(page)).toEqual({ sound: 80, music: tapped });
    expect((await run(page)).paused).toBe(true);
    await expect(page.locator('#pause-title')).toHaveText('PAUSED');
    expect((await run(page)).time).toBe(frozen);
    await page.screenshot({ path: `${SCREENS}/${name}-volume-2-pause.png` });
    await page.keyboard.press('Escape');
  } else {
    await page.screenshot({ path: `${SCREENS}/${name}-volume-2-pause.png` });
    await page.tap('#pause-go');
  }
  await expect(page.locator('#pause-title')).toHaveText('3');
  await expect.poll(async () => (await run(page)).paused, { timeout: 5_000 }).toBe(false);
  // The slider let go of focus: the arrows are the chicken's again.
  expect(await page.evaluate(() => document.activeElement?.className ?? '')).not.toContain('volume-slider');

  // Kept after a reload.
  const kept = await levels(page);
  await page.reload();
  await page.waitForFunction(() => window.__mm?.ready() === true);
  expect(await levels(page)).toEqual(kept);
  await expect(page.locator('#menu-volume-music')).toHaveValue(String(kept.music));
  expect(errors).toEqual([]);
});
