// Cậu Vàng's tag team with the husband (rounds 7–9) and round 10's red-faced husband, in the real game.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import type {} from '../../src/debug/test-hooks.ts'; // window.__mm types

const SCREENS = 'test-results/screens';
/** Desktop Chrome, desktop Safari and one phone. */
const ONE_PER_ENGINE = ['desktop-1366', 'safari-1366', 'pixel7-landscape'];

const run = (page: Page) => page.evaluate(() => window.__mm!.run()!);

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  return errors;
}

async function startAt(page: Page, round: number, testInfo: TestInfo) {
  await page.goto(`/?round=${round}`);
  await page.waitForFunction(() => window.__mm?.ready() === true);
  if (testInfo.project.use.hasTouch) await page.tap('#start');
  else await page.keyboard.press('Space');
  await expect.poll(async () => (await run(page)).flow).toBe('play');
}

test('round 7: Cậu Vàng walks in with the husband, and standing still he has you (his dish)', async ({ page }, testInfo) => {
  test.skip(!ONE_PER_ENGINE.includes(testInfo.project.name), 'one run per engine is enough');
  const errors = watchErrors(page);
  await startAt(page, 7, testInfo);
  expect(await run(page)).toMatchObject({ round: 7, pursuer: 'enter', hound: 'walk' });
  await expect.poll(async () => (await run(page)).flow, { timeout: 10_000, intervals: [20] }).toBe('dead');
  expect(await run(page)).toMatchObject({ hound: 'grab', deaths: 1 });
  await expect.poll(async () => (await run(page)).card, { timeout: 5_000 }).toBe('vang');
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-tag-1-caught-by-vang.png` });
  expect(errors).toEqual([]);
});

test('round 9 into 10: at the sign Cậu Vàng turns tail and runs off; the husband chases on alone', async ({ page }, testInfo) => {
  test.skip(!ONE_PER_ENGINE.includes(testInfo.project.name), 'one run per engine is enough');
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await startAt(page, 9, testInfo);
  await page.evaluate(() => window.__mm!.setDebug({ autopilot: true, timeScale: 4 }));
  await expect.poll(async () => (await run(page)).hound, { timeout: 10_000 }).toBe('chase');
  await expect.poll(async () => (await run(page)).round, { timeout: 40_000, intervals: [20] }).toBe(10);
  await page.evaluate(() => window.__mm!.setDebug({ timeScale: 1 }));
  expect(['turn', 'flee']).toContain((await run(page)).hound);
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-tag-2-turns-tail.png` });
  await expect.poll(async () => (await run(page)).hound, { timeout: 5_000, intervals: [20] }).toBe('gone');
  expect(await run(page)).toMatchObject({ round: 10, checkpoint: 10, pursuerKind: 'husband', hits: 0, deaths: 0 });
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-tag-3-red-husband.png` });
  await page.evaluate(() => window.__mm!.setDebug({ autopilot: false }));
  expect(errors).toEqual([]);
});
