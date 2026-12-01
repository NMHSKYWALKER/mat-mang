// A 144 Hz screen (gaming monitors, 120 Hz MacBooks and phones): every quick tap of jump must jump.
// The game steps at 60 Hz, so on a fast screen most frames run no step at all. Reading the
// presses on those frames used to throw them away: about half the taps of ↑ did nothing.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import type {} from '../../src/debug/test-hooks.ts'; // window.__mm types

const HZ = 144;
const TAPS = 10;

function setup(testInfo: TestInfo) {
  const { viewport, hasTouch } = testInfo.project.use;
  return { touch: !!hasTouch, portrait: !!viewport && viewport.height > viewport.width };
}

/** Frames every 1/144 s instead of the headless browser's own rate (Phaser asks for each one). */
async function fastScreen(page: Page) {
  await page.addInitScript((hz) => {
    window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 1000 / hz);
    window.cancelAnimationFrame = (id) => window.clearTimeout(id);
  }, HZ);
}

/** Taps jump once: ↑ on a keyboard, a quick tap on the right half on a touch screen. */
async function tapJump(page: Page, touch: boolean) {
  if (!touch) {
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(30);
    await page.keyboard.up('ArrowUp');
    return;
  }
  const vp = page.viewportSize()!;
  await page.evaluate(
    ({ x, y }) => {
      const send = (type: string) =>
        (document.elementFromPoint(x, y) ?? document.body).dispatchEvent(
          new PointerEvent(type, { pointerId: 21, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }),
        );
      send('pointerdown');
      setTimeout(() => send('pointerup'), 30);
    },
    { x: vp.width * 0.8, y: vp.height * 0.4 },
  );
}

test(`every quick tap of jump jumps on a ${HZ} Hz screen`, async ({ page }, testInfo) => {
  const { touch, portrait } = setup(testInfo);
  test.skip(portrait, 'portrait shows the rotate card instead');
  await fastScreen(page);
  await page.goto('/');
  await page.waitForFunction(() => window.__mm?.ready() === true);
  await page.evaluate(() => window.__mm!.setDebug({ god: true })); // nobody gets caught mid-test
  if (touch) await page.tap('#start');
  else await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.__mm!.run()?.flow)).toBe('play');
  await page.waitForTimeout(300); // past the moment an attempt ignores presses

  const missed: number[] = [];
  for (let i = 0; i < TAPS; i++) {
    await page.waitForFunction(() => {
      const c = window.__mm!.chicken()!;
      return c.grounded && !c.stumbling;
    });
    await tapJump(page, touch);
    const jumped = await page
      .waitForFunction(() => window.__mm!.chicken()!.y > 0, undefined, { timeout: 600 })
      .then(() => true, () => false);
    if (!jumped) missed.push(i + 1);
  }
  // The taps all happen on the clear road before round 1's first stool, so none was eaten by a stumble.
  expect((await page.evaluate(() => window.__mm!.run()!)).hits).toBe(0);
  expect(missed, `taps that didn't jump (of ${TAPS})`).toEqual([]);
});
