// Runs on every project in playwright.config.ts (desktop, phones, tablet; landscape and portrait).
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import type {} from '../../src/debug/test-hooks.ts'; // window.__mm types

const SCREENS = 'test-results/screens';

function setup(testInfo: TestInfo) {
  const { viewport, hasTouch } = testInfo.project.use;
  const portrait = !!viewport && viewport.height > viewport.width;
  return { touch: !!hasTouch, portrait };
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });
  return errors;
}

async function load(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => window.__mm?.ready() === true);
}

const chicken = (page: Page) => page.evaluate(() => window.__mm!.chicken()!);

/** Synthetic touch-pointer events on the touch zones (works the same in Chromium and WebKit). */
async function pointer(page: Page, type: 'pointerdown' | 'pointermove' | 'pointerup', id: number, x: number, y: number) {
  await page.evaluate(
    ({ type, id, x, y }) => {
      const target = document.elementFromPoint(x, y) ?? document.body;
      target.dispatchEvent(
        new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, bubbles: true, cancelable: true }),
      );
    },
    { type, id, x, y },
  );
}

async function centerOf(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} not visible`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('loads, fits the screen, no errors', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  const { touch, portrait } = setup(testInfo);
  await load(page);

  const layout = await page.evaluate(() => {
    const c = document.querySelector('#game canvas')!.getBoundingClientRect();
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      canvas: { x: c.x, y: c.y, w: c.width, h: c.height },
      touchUI: getComputedStyle(document.getElementById('touch')!).display !== 'none',
      rotate: getComputedStyle(document.getElementById('rotate')!).display !== 'none',
      renderer: window.__mm!.renderer(),
    };
  });

  // No scrollbars.
  expect(layout.scrollW).toBeLessThanOrEqual(layout.vw);
  expect(layout.scrollH).toBeLessThanOrEqual(layout.vh);
  // The canvas is 16:9, inside the viewport, and fills it in one direction (letterboxed, not cropped).
  const { canvas } = layout;
  expect(Math.abs(canvas.w / canvas.h - 16 / 9)).toBeLessThan(0.01);
  expect(canvas.x).toBeGreaterThanOrEqual(-0.5);
  expect(canvas.y).toBeGreaterThanOrEqual(-0.5);
  expect(canvas.x + canvas.w).toBeLessThanOrEqual(layout.vw + 0.5);
  expect(canvas.y + canvas.h).toBeLessThanOrEqual(layout.vh + 0.5);
  const fillsWidth = Math.abs(canvas.w - layout.vw) < 1.5;
  const fillsHeight = Math.abs(canvas.h - layout.vh) < 1.5;
  expect(fillsWidth || fillsHeight).toBe(true);

  expect(layout.touchUI).toBe(touch);
  expect(layout.rotate).toBe(touch && portrait);
  testInfo.annotations.push({ type: 'renderer', description: layout.renderer });

  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-1-loaded.png` });
  expect(errors).toEqual([]);
});

test('controls move the chicken and sounds play', async ({ page }, testInfo) => {
  const { touch, portrait } = setup(testInfo);
  test.skip(portrait, 'portrait shows the rotate card instead');
  const errors = watchErrors(page);
  await load(page);

  // Start: tap on touch screens, Space on desktop. The voice line plays after it.
  if (touch) await page.tap('#start');
  else await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.__mm!.started())).toBe(true);
  await expect(page.locator('#start')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__mm!.sounds())).toContain('voice/auntie-dung-lai-1');

  const x0 = (await chicken(page)).x;

  if (!touch) {
    // → moves right, ← moves back.
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(500);
    await page.keyboard.up('ArrowRight');
    const x1 = (await chicken(page)).x;
    expect(x1).toBeGreaterThan(x0 + 30);
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(300);
    await page.keyboard.up('ArrowLeft');
    expect((await chicken(page)).x).toBeLessThan(x1);

    // Space jumps (and plays the jump sound).
    await page.keyboard.down('Space');
    await expect.poll(async () => (await chicken(page)).y).toBeGreaterThan(10);
    await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-2-jump.png` });
    await page.keyboard.up('Space');
    await expect.poll(async () => (await chicken(page)).grounded).toBe(true);

    // ↓ ducks.
    await page.keyboard.down('ArrowDown');
    await expect.poll(async () => (await chicken(page)).ducking).toBe(true);
    await page.keyboard.up('ArrowDown');
  } else {
    // Hold ▶ (left thumb) to run right.
    const right = await centerOf(page, '.pad-btn[data-dir="right"]');
    await pointer(page, 'pointerdown', 11, right.x, right.y);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-2-run.png` });
    await pointer(page, 'pointerup', 11, right.x, right.y);
    const x1 = (await chicken(page)).x;
    expect(x1).toBeGreaterThan(x0 + 30);

    // Hold ◀ to step back.
    const left = await centerOf(page, '.pad-btn[data-dir="left"]');
    await pointer(page, 'pointerdown', 12, left.x, left.y);
    await page.waitForTimeout(300);
    await pointer(page, 'pointerup', 12, left.x, left.y);
    expect((await chicken(page)).x).toBeLessThan(x1);

    // A quick tap on the right side jumps (when the finger lifts: it might have been a swipe).
    const vp = page.viewportSize()!;
    const ax = vp.width * 0.8;
    const ay = vp.height * 0.4;
    await pointer(page, 'pointerdown', 13, ax, ay);
    await page.waitForTimeout(40);
    await pointer(page, 'pointerup', 13, ax, ay);
    await expect.poll(async () => (await chicken(page)).y).toBeGreaterThan(5);
    await expect.poll(async () => (await chicken(page)).grounded).toBe(true);

    // Holding the right side jumps too, once the tap wait is over.
    await pointer(page, 'pointerdown', 14, ax, ay);
    await expect.poll(async () => (await chicken(page)).y).toBeGreaterThan(5);
    await pointer(page, 'pointerup', 14, ax, ay);
    await expect.poll(async () => (await chicken(page)).grounded).toBe(true);
    await page.waitForTimeout(200); // let the delayed jump release finish

    // Swipe down on the right side to duck (held while the finger stays down), with no hop first.
    const jumps = async () => (await page.evaluate(() => window.__mm!.sounds())).filter((k) => k === 'sfx/jump').length;
    const jumpsBefore = await jumps();
    expect(jumpsBefore).toBeGreaterThanOrEqual(2);
    await pointer(page, 'pointerdown', 15, ax, ay);
    await pointer(page, 'pointermove', 15, ax, ay + vp.height * 0.15);
    await expect.poll(async () => (await chicken(page)).ducking).toBe(true);
    await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-3-duck.png` });
    await page.waitForTimeout(150); // past the tap wait: still ducking, still no jump
    expect(await chicken(page)).toMatchObject({ ducking: true, grounded: true, y: 0 });
    await pointer(page, 'pointerup', 15, ax, ay + vp.height * 0.15);
    await expect.poll(async () => (await chicken(page)).ducking).toBe(false);
    expect(await jumps()).toBe(jumpsBefore);
  }

  await expect.poll(() => page.evaluate(() => window.__mm!.sounds())).toContain('sfx/jump');
  expect(errors).toEqual([]);
});
