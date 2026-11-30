// Runs on every project in playwright.config.ts (desktop, phones, tablet; landscape and portrait).
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { PNG } from 'pngjs';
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
const run = (page: Page) => page.evaluate(() => window.__mm!.run()!);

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
  await page.evaluate(() => window.__mm!.setDebug({ god: true })); // nobody gets caught mid-test

  // Start: tap on touch screens, Space on desktop. The Drop starts with her battle cry (a speech bubble).
  if (touch) await page.tap('#start');
  else await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.__mm!.started())).toBe(true);
  await expect(page.locator('#start')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__mm!.said())).toContain('auntie-battle-cry');

  const x0 = (await chicken(page)).x;
  const cam0 = (await run(page)).cameraX;

  if (!touch) {
    // → runs (and the camera follows), ← brakes and steps back.
    // (Polled rather than timed: a busy machine renders fewer frames, and the game caps how far
    // one slow frame moves things.)
    await page.keyboard.down('ArrowRight');
    await expect.poll(async () => (await chicken(page)).x).toBeGreaterThan(x0 + 30);
    await expect.poll(async () => (await run(page)).cameraX).toBeGreaterThan(cam0 + 20);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.down('ArrowLeft');
    await expect.poll(async () => (await chicken(page)).vx).toBeLessThan(0);
    await page.keyboard.up('ArrowLeft');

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
    // Hold ▶ (left thumb) to run.
    const right = await centerOf(page, '.pad-btn[data-dir="right"]');
    await pointer(page, 'pointerdown', 11, right.x, right.y);
    await expect.poll(async () => (await chicken(page)).x).toBeGreaterThan(x0 + 30);
    await expect.poll(async () => (await run(page)).cameraX).toBeGreaterThan(cam0 + 20);
    await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-2-run.png` });
    await pointer(page, 'pointerup', 11, right.x, right.y);

    // Hold ◀ to brake and step back.
    const left = await centerOf(page, '.pad-btn[data-dir="left"]');
    await pointer(page, 'pointerdown', 12, left.x, left.y);
    await expect.poll(async () => (await chicken(page)).vx).toBeLessThan(0);
    await pointer(page, 'pointerup', 12, left.x, left.y);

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

test('standing still gets you caught, and any input goes again', async ({ page }, testInfo) => {
  const { touch, portrait } = setup(testInfo);
  test.skip(portrait, 'portrait shows the rotate card instead');
  const errors = watchErrors(page);
  await load(page);
  // The offline page has its theme.
  expect(await page.evaluate(() => window.__mm!.music())).toEqual({ loop: 'menu', muffled: false });
  if (touch) await page.tap('#start');
  else await page.keyboard.press('Space');
  // The Drop: its sting, with the day chase held back under it.
  await expect.poll(() => page.evaluate(() => window.__mm!.sounds())).toContain('music/drop');
  expect(await page.evaluate(() => window.__mm!.music())).toEqual({ loop: 'chase', muffled: false });

  // Do nothing: her shadow grows, she lands on the chicken. (The Drop is 2.4 s of game time, but
  // headless WebKit on a busy machine can run the game well below real time, hence the long wait.)
  await expect.poll(async () => (await run(page)).phase, { timeout: 15_000 }).toBe('caught');
  // The dish you became: boiled chicken, for the auntie.
  await expect.poll(async () => (await run(page)).card).toBe('luoc');
  expect(await page.evaluate(() => window.__mm!.sounds())).toContain('sfx/caught');
  // The music goes muffled under the card.
  expect(await page.evaluate(() => window.__mm!.music())).toEqual({ loop: 'chase', muffled: true });
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-4-caught.png` });

  // Any new press restarts the round with the Drop, well under a second after the card. (God
  // mode from here on, so a slow poll can't miss the new round before she lands again.)
  await page.evaluate(() => window.__mm!.setDebug({ god: true }));
  if (touch) {
    const vp = page.viewportSize()!;
    await pointer(page, 'pointerdown', 21, vp.width * 0.8, vp.height * 0.4);
    await pointer(page, 'pointerup', 21, vp.width * 0.8, vp.height * 0.4);
  } else {
    await page.keyboard.press('ArrowRight');
  }
  await expect.poll(async () => (await run(page)).card).toBe(null);
  expect(await run(page)).toMatchObject({ deaths: 1, hits: 0, round: 1, flow: 'play', phase: 'play' });
  expect(['drop', 'landed', 'chase']).toContain((await run(page)).pursuer);
  // It opens up again, and the day chase carries on rather than starting over: another Drop sting, the same loop.
  expect(await page.evaluate(() => window.__mm!.music())).toEqual({ loop: 'chase', muffled: false });
  const music = (await page.evaluate(() => window.__mm!.sounds())).filter((k) => k.startsWith('music/'));
  expect(music).toEqual(['music/menu', 'music/drop', 'music/chase', 'music/drop']);
  expect(errors).toEqual([]);
});

test('?debug: the panel stays on screen after the start tap, and the touch layout can be tuned', async ({ page }, testInfo) => {
  const { touch, portrait } = setup(testInfo);
  test.skip(portrait, 'portrait shows the rotate card instead');
  const errors = watchErrors(page);
  // A layout saved by the panel's Touch folder, as when tuning on a phone.
  await page.addInitScript(() => localStorage.setItem('mm-touch-v1', JSON.stringify({ layout: { padSize: 22, padGap: 40 } })));
  await page.goto('/?debug');
  await page.waitForFunction(() => window.__mm?.ready() === true);
  await page.waitForSelector('.lil-root', { state: 'attached' });
  if (touch) await page.tap('#start');
  else await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.__mm!.started())).toBe(true);

  // On Android the start tap puts the game in fullscreen: the panel has to be inside it.
  const panelOnTop = await page.evaluate(() => {
    const b = document.querySelector('.lil-root > .lil-title')!.getBoundingClientRect();
    return !!document.elementFromPoint(b.x + 20, b.y + b.height / 2)?.closest('.lil-root');
  });
  expect(panelOnTop).toBe(true);

  if (touch) {
    // ◀ ▶ at 22% of the screen height (kept within 77–110 px), 40 px apart.
    const vh = page.viewportSize()!.height;
    const left = (await page.locator('.pad-btn[data-dir="left"]').boundingBox())!;
    const right = (await page.locator('.pad-btn[data-dir="right"]').boundingBox())!;
    expect(left.width).toBeCloseTo(Math.min(110, Math.max(77, vh * 0.22)), 0);
    expect(right.x - (left.x + left.width)).toBeCloseTo(40, 0);
  }
  expect(errors).toEqual([]);
});

/** Desktop Chrome, desktop Safari and one phone: enough for the long runs. */
const ONE_PER_ENGINE = ['desktop-1366', 'safari-1366', 'pixel7-landscape'];
/** Every sound effect the game may play besides the husband's entrance: only the chicken's. */
const CHICKEN_SFX = ['sfx/jump', 'sfx/flutter', 'sfx/hit', 'sfx/caught', 'sfx/checkpoint', 'sfx/finish'];
const notTheChickens = (sounds: string[]) => sounds.filter((k) => k.startsWith('sfx/') && !CHICKEN_SFX.includes(k));

async function startAt(page: Page, round: number, touch: boolean) {
  await page.goto(`/?round=${round}`);
  await page.waitForFunction(() => window.__mm?.ready() === true);
  if (touch) await page.tap('#start');
  else await page.keyboard.press('Space');
  await expect.poll(async () => (await run(page)).flow).toBe('play');
}

/** Average brightness (0–255) of a patch of the canvas, as shown on screen. */
async function brightness(page: Page, fx: number, fy: number) {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const shot = await page.screenshot({ clip: { x: box.x + box.width * fx, y: box.y + box.height * fy, width: 8, height: 8 } });
  const png = PNG.sync.read(shot);
  let sum = 0;
  for (let i = 0; i < png.data.length; i += 4) sum += (png.data[i]! + png.data[i + 1]! + png.data[i + 2]!) / 3;
  return sum / (png.data.length / 4);
}

test('the offline page: no internet, the chicken, an error code', async ({ page }, testInfo) => {
  const { portrait } = setup(testInfo);
  test.skip(portrait, 'portrait shows the rotate card instead');
  await load(page);
  await expect(page.locator('#start h1')).toHaveText('No internet');
  await expect(page.locator('#start-code')).toHaveText('ERR_CHICKEN_DISCONNECTED');
  // The chicken is drawn from the game's own sprite sheet.
  const drawn = await page.evaluate(() => {
    const c = document.getElementById('offline-chicken') as HTMLCanvasElement;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++;
    return n;
  });
  expect(drawn).toBeGreaterThan(100);
  // No browser's name on it.
  expect(await page.locator('#start').innerText()).not.toMatch(/chrome|google/i);
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-0-offline.png` });
});

test('night: the street inverts, the characters keep their colours', async ({ page }, testInfo) => {
  test.skip(!ONE_PER_ENGINE.includes(testInfo.project.name), 'one run per engine is enough');
  const errors = watchErrors(page);
  const { touch } = setup(testInfo);
  await startAt(page, 7, touch);
  await page.evaluate(() => window.__mm!.setDebug({ god: true }));
  expect(await run(page)).toMatchObject({ round: 7, night: true, pursuerKind: 'husband' });
  await expect.poll(() => page.evaluate(() => window.__mm!.said())).toContain('husband-burp');
  // The page around the canvas (and the touch buttons) go dark too.
  expect(await page.evaluate(() => document.body.classList.contains('night'))).toBe(true);
  // The sky is dark at night (light by day). (Left of the round's banner.)
  expect(await brightness(page, 0.25, 0.15)).toBeLessThan(40);
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-7-night.png` });
  await page.evaluate(() => window.__mm!.skipTo(2));
  await expect.poll(() => brightness(page, 0.25, 0.15)).toBeGreaterThan(200);
  expect(await page.evaluate(() => document.body.classList.contains('night'))).toBe(false);
  expect(errors).toEqual([]);
});

/** Pixels of a patch of the canvas (as shown on screen) that are neither near the day paper nor near the night sky. */
async function midGreyShare(page: Page, fx: number, fy: number, size = 40) {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const shot = await page.screenshot({ clip: { x: box.x + box.width * fx, y: box.y + box.height * fy, width: size, height: size } });
  const png = PNG.sync.read(shot);
  let mid = 0;
  let light = 0;
  let dark = 0;
  for (let i = 0; i < png.data.length; i += 4) {
    const v = (png.data[i]! + png.data[i + 1]! + png.data[i + 2]!) / 3;
    if (v > 200) light++;
    else if (v < 40) dark++;
    else mid++;
  }
  const n = png.data.length / 4;
  return { mid: mid / n, light: light / n, dark: dark / n };
}

for (const renderer of ['webgl', 'canvas'] as const) {
  test(`night falls as a pixel dissolve, never a mid-grey crossfade (${renderer})`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-1366', 'one engine is enough');
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    await page.goto(renderer === 'canvas' ? '/?round=1&canvas' : '/?round=1');
    await page.waitForFunction(() => window.__mm?.ready() === true);
    expect(await page.evaluate(() => window.__mm!.renderer())).toBe(renderer);
    await page.keyboard.press('Space');
    await expect.poll(async () => (await run(page)).flow).toBe('play');
    await page.evaluate(() => window.__mm!.skipTo(0)); // SKIP_TO_SLIPPER
    await expect.poll(async () => (await run(page)).cutscene).toBe('slipper');
    // Slow the cutscene down, catch the fade near halfway, and hold it there.
    await page.evaluate(() => window.__mm!.setDebug({ timeScale: 0.1 }));
    await expect.poll(async () => (await run(page)).nightFall, { timeout: 40_000, intervals: [20] }).toBeGreaterThan(0.4);
    await page.evaluate(() => window.__mm!.setDebug({ timeScale: 0 }));
    const fall = (await run(page)).nightFall;
    expect(fall).toBeLessThan(0.7);
    await page.waitForTimeout(100);
    await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-8a-night-dissolve-${renderer}.png` });
    // The sky (left of the round's banner): each pixel is either still day or already night.
    const sky = await midGreyShare(page, 0.2, 0.12);
    expect(sky.mid).toBeLessThan(0.05);
    expect(sky.light).toBeGreaterThan(0.2);
    expect(sky.dark).toBeGreaterThan(0.2);
    // And once it's done, the sky is night all over (not plain white: the old canvas bug).
    await page.evaluate(() => window.__mm!.setDebug({ timeScale: 4 }));
    await expect.poll(async () => (await run(page)).nightFall, { timeout: 20_000 }).toBe(1);
    expect((await midGreyShare(page, 0.2, 0.12)).dark).toBeGreaterThan(0.95);
    expect(errors).toEqual([]);
  });
}

test('round 4: the auntie warns, then throws a slipper; standing up, it hits (the chicken’s hit, a stumble)', async ({ page }, testInfo) => {
  test.skip(!ONE_PER_ENGINE.includes(testInfo.project.name), 'one run per engine is enough');
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  const { touch } = setup(testInfo);
  await startAt(page, 4, touch);
  // The bot plays up to her first wind-up (it ducks slippers), then nobody ducks: god mode keeps her from catching it.
  await page.evaluate(() => window.__mm!.setDebug({ autopilot: true, god: true, timeScale: 3 }));
  await expect.poll(async () => (await run(page)).windUp, { timeout: 40_000, intervals: [20] }).toBe(true);
  await page.evaluate(() => window.__mm!.setDebug({ autopilot: false, timeScale: 1 }));
  // The warning, like his "Hự!": her wind-up with "Đứng lại!" over her head.
  expect(await page.evaluate(() => window.__mm!.said())).toContain('auntie-throw');
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-7a-slipper-warning.png` });
  if (!touch) await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await run(page)).slippers, { intervals: [20] }).toEqual(['flying']);
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-7b-slipper-flying.png` });
  const before = (await page.evaluate(() => window.__mm!.sounds())).filter((k) => k === 'sfx/hit').length;
  await expect.poll(async () => (await run(page)).hits, { timeout: 5_000, intervals: [20] }).toBe(1);
  if (!touch) await page.keyboard.up('ArrowRight');
  expect((await page.evaluate(() => window.__mm!.chicken()))!.stumbling).toBe(true);
  const after = (await page.evaluate(() => window.__mm!.sounds())).filter((k) => k === 'sfx/hit').length;
  expect(after).toBe(before + 1);
  await expect.poll(async () => (await run(page)).slippers, { timeout: 5_000 }).toEqual(['down']);
  expect(errors).toEqual([]);
});

test('the slipper: end of round 5, night falls, the husband walks in', async ({ page }, testInfo) => {
  test.skip(!ONE_PER_ENGINE.includes(testInfo.project.name), 'one run per engine is enough');
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  const { touch } = setup(testInfo);
  await startAt(page, 5, touch);
  await page.evaluate(() => window.__mm!.setDebug({ autopilot: true, timeScale: 4 }));
  await expect.poll(async () => (await run(page)).cutscene, { timeout: 40_000 }).toBe('slipper');
  // Not skippable the first time: it plays to the end, then the night chase starts on the spot.
  await expect.poll(async () => (await run(page)).flow, { timeout: 30_000 }).toBe('play');
  expect(await run(page)).toMatchObject({ round: 6, night: true, pursuerKind: 'husband', checkpoint: 6, deaths: 0 });
  const sounds = await page.evaluate(() => window.__mm!.sounds());
  // On the bonk the chicken's hit plays and the chase drops to its quiet breakdown (it doesn't
  // stop); the husband's entrance plays over his boss card; the chase plays on into the night.
  const bonk = sounds.lastIndexOf('music/chase@83.14');
  const entrance = sounds.indexOf('sfx/entrance');
  expect(bonk).toBeGreaterThan(-1);
  expect(sounds[bonk - 1]).toBe('sfx/hit');
  expect(entrance).toBeGreaterThan(bonk);
  expect(sounds.slice(bonk)).not.toContain('music/stop');
  expect(sounds.slice(entrance)).not.toContain('music/chase');
  expect(await page.evaluate(() => window.__mm!.music())).toEqual({ loop: 'chase', muffled: false });
  const said = await page.evaluate(() => window.__mm!.said());
  for (const line of ['auntie-dung-lai-1', 'auntie-ong-oi', 'husband-burp']) expect(said).toContain(line);
  // All through round 5, only the chicken made sounds (no warnings, footsteps or slipper), then his entrance.
  expect(sounds).toContain('sfx/jump');
  expect(notTheChickens(sounds)).toEqual(['sfx/entrance']);
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-8-night-falls.png` });
  expect(errors).toEqual([]);
});

test('?debug skip to the slipper: the husband’s entrance plays over his boss card', async ({ page }, testInfo) => {
  test.skip(!ONE_PER_ENGINE.includes(testInfo.project.name), 'one run per engine is enough');
  test.setTimeout(60_000);
  const errors = watchErrors(page);
  const { touch } = setup(testInfo);
  await startAt(page, 1, touch);
  await page.evaluate(() => window.__mm!.skipTo(0)); // SKIP_TO_SLIPPER
  await expect.poll(async () => (await run(page)).cutscene).toBe('slipper');
  await expect.poll(() => page.evaluate(() => window.__mm!.sounds()), { timeout: 20_000 }).toContain('sfx/entrance');
  await expect.poll(async () => (await run(page)).flow, { timeout: 20_000 }).toBe('play');
  expect(await run(page)).toMatchObject({ round: 6, night: true, pursuerKind: 'husband' });
  expect(errors).toEqual([]);
});

test('each catcher has its own dish: gà nướng, đồ chơi của Cậu Vàng', async ({ page }, testInfo) => {
  test.skip(!ONE_PER_ENGINE.includes(testInfo.project.name), 'one run per engine is enough');
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  const { touch } = setup(testInfo);
  // The husband: stand still through his walk-in.
  await startAt(page, 6, touch);
  await expect.poll(async () => (await run(page)).card, { timeout: 20_000 }).toBe('nuong');
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-9-ga-nuong.png` });
  // Cậu Vàng: the bot plays up to his bush, then nobody ducks.
  await page.evaluate(() => {
    window.__mm!.skipTo(10);
    window.__mm!.setDebug({ autopilot: true, timeScale: 4 });
  });
  await expect.poll(async () => (await run(page)).dog, { timeout: 40_000, intervals: [20] }).toBe('rustle');
  await page.evaluate(() => window.__mm!.setDebug({ autopilot: false, timeScale: 1, god: false }));
  if (!touch) await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await run(page)).card, { timeout: 20_000 }).toBe('vang');
  if (!touch) await page.keyboard.up('ArrowRight');
  expect(await page.evaluate(() => window.__mm!.said())).toEqual(expect.arrayContaining(['husband-vang-oi', 'dog-bark']));
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-10-do-choi.png` });
  expect(errors).toEqual([]);
});

test('round 10 to the truck, and back to the offline page', async ({ page }, testInfo) => {
  test.skip(!ONE_PER_ENGINE.includes(testInfo.project.name), 'one run per engine is enough');
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  const { touch } = setup(testInfo);
  await startAt(page, 10, touch);
  await page.evaluate(() => window.__mm!.setDebug({ autopilot: true, timeScale: 3 }));
  await expect.poll(async () => (await run(page)).progress, { timeout: 40_000 }).toBeGreaterThan(0.45);
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-11-round10.png` });
  // Cậu Vàng ducked, then the finish line and the ending.
  await expect.poll(async () => (await run(page)).cutscene, { timeout: 40_000 }).toBe('ending');
  expect(await run(page)).toMatchObject({ hits: 0, deaths: 0, dog: 'gone' });
  // Only the chicken made sounds: the motorbike, the cart, the pot, his crouches and lunges, the
  // bush and the dog are all silent (seen, and in bubbles).
  const chase = await page.evaluate(() => window.__mm!.sounds());
  expect(chase).toContain('sfx/jump');
  expect(notTheChickens(chase)).toEqual([]);
  // His lines started when he broke into a run.
  expect(await page.evaluate(() => window.__mm!.said())).toContain('husband-chase-1');
  // The white-out: from here to the truck, nothing at all.
  await expect.poll(() => page.evaluate(() => window.__mm!.sounds()), { timeout: 20_000 }).toContain('cue/white-out');
  const saidAtWhite = (await page.evaluate(() => window.__mm!.said())).length;
  await expect.poll(() => page.evaluate(() => window.__mm!.sounds()), { timeout: 30_000 }).toContain('cue/truck');
  const sounds = await page.evaluate(() => window.__mm!.sounds());
  expect(sounds.slice(sounds.indexOf('cue/white-out') + 1, sounds.indexOf('cue/truck'))).toEqual([]);
  expect((await page.evaluate(() => window.__mm!.said())).length).toBe(saidAtWhite);
  // No horn: the truck comes in silence.
  expect(notTheChickens(sounds)).toEqual([]);
  // The finish line's sting (instead of the chime), and no loop from there to the truck.
  expect(sounds).toContain('music/finish-line');
  expect(sounds).not.toContain('sfx/finish');
  expect(sounds.slice(sounds.indexOf('music/finish-line') + 1).filter((k) => k.startsWith('music/'))).toEqual([]);
  // Nobody has a voice: their lines are speech bubbles.
  expect((await page.evaluate(() => window.__mm!.sounds())).filter((k) => k.startsWith('voice/'))).toEqual([]);
  await expect.poll(() => page.evaluate(() => window.__mm!.offline()), { timeout: 30_000 }).toEqual({ shown: true, code: 'ERR_CHICKEN_RESET' });
  expect(await run(page)).toMatchObject({ flow: 'offline', round: 1, clears: 1 });
  expect(await page.evaluate(() => window.__mm!.music())).toEqual({ loop: 'menu', muffled: false });
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-12-offline-again.png` });

  // And again: the page starts round 1.
  await page.evaluate(() => window.__mm!.setDebug({ autopilot: false, timeScale: 1 }));
  if (touch) await page.tap('#start');
  else await page.keyboard.press('Space');
  await expect.poll(async () => (await run(page)).flow).toBe('play');
  expect(await run(page)).toMatchObject({ round: 1, night: false, pursuerKind: 'auntie' });
  expect(errors).toEqual([]);
});

test('the offline page: Sound and Music switches, kept after a reload; M mutes', async ({ page }, testInfo) => {
  const { touch, portrait } = setup(testInfo);
  test.skip(portrait, 'portrait shows the rotate card instead');
  const errors = watchErrors(page);
  await load(page);
  const audio = () => page.evaluate(() => window.__mm!.audio());
  await expect(page.locator('#sound-switch')).toHaveText('Sound: on');
  await expect(page.locator('#music-switch')).toHaveText('Music: on');
  // M is for keyboards: the hint isn't on phones.
  await expect(page.locator('#start-switches .keys-only')).toBeVisible({ visible: !touch });

  // Flipping a switch doesn't start the game (the whole page is a start button).
  if (touch) await page.tap('#music-switch');
  else await page.click('#music-switch');
  await expect(page.locator('#music-switch')).toHaveText('Music: off');
  await expect(page.locator('#music-switch')).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => window.__mm!.offline().shown)).toBe(true);
  expect(await audio()).toMatchObject({ sound: true, music: false });
  await page.screenshot({ path: `${SCREENS}/${testInfo.project.name}-0-switches.png` });

  // Saved in the browser.
  await page.reload();
  await page.waitForFunction(() => window.__mm?.ready() === true);
  await expect(page.locator('#music-switch')).toHaveText('Music: off');
  expect(await audio()).toMatchObject({ sound: true, music: false });

  if (!touch) {
    // M turns everything off, and back on to how it was.
    await page.keyboard.press('KeyM');
    expect(await audio()).toMatchObject({ sound: false, music: false });
    await expect(page.locator('#toast')).toHaveText('MUTED · M');
    await expect(page.locator('#sound-switch')).toHaveText('Sound: off');
    await page.keyboard.press('KeyM');
    expect(await audio()).toMatchObject({ sound: true, music: false });
    await expect(page.locator('#toast')).toHaveText('SOUND ON');
    // A clicked switch lets go of focus: Space plays instead of flipping it back.
    await page.click('#music-switch');
    await expect(page.locator('#music-switch')).toHaveText('Music: on');
    await page.keyboard.press('Space');
    await expect.poll(() => page.evaluate(() => window.__mm!.started())).toBe(true);
    await expect(page.locator('#music-switch')).toHaveText('Music: on');
    // M works mid-game too.
    await page.keyboard.press('KeyM');
    expect(await audio()).toMatchObject({ sound: false, music: false });
  } else {
    await page.tap('#music-switch');
    await expect(page.locator('#music-switch')).toHaveText('Music: on');
    await page.tap('#start');
    await expect.poll(() => page.evaluate(() => window.__mm!.started())).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('sound comes back after an app switch, and after an iPhone-style interruption on the next tap', async ({ page }, testInfo) => {
  test.skip(!ONE_PER_ENGINE.includes(testInfo.project.name), 'one run per engine is enough');
  const errors = watchErrors(page);
  const { touch } = setup(testInfo);
  await startAt(page, 1, touch);
  await page.evaluate(() => window.__mm!.setDebug({ god: true }));
  const state = () => page.evaluate(() => window.__mm!.audio().state);
  await expect.poll(state).toBe('running');

  // The page goes to the background (another app, the lock screen): the audio stops with it,
  // and comes back by itself when the page does (Android and desktop). A hidden page gets no
  // frames, so the game loop sleeps too.
  const setVisible = (visible: boolean) =>
    page.evaluate((visible) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (visible ? 'visible' : 'hidden') });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => !visible });
      const loop = window.__mm!.game.loop;
      if (!visible) loop.sleep();
      document.dispatchEvent(new Event('visibilitychange'));
      if (visible) loop.wake();
    }, visible);
  await setVisible(false);
  await expect.poll(state).toBe('suspended');
  await setVisible(true);
  await expect.poll(state).toBe('running');
  expect((await page.evaluate(() => window.__mm!.audio())).resumes).toContain('visible');

  // An iPhone after a call: the audio is stopped and refuses to start again outside a tap.
  await page.evaluate(() => {
    const ctx = (window.__mm!.game.sound as unknown as { context: AudioContext }).context;
    const resume = ctx.resume.bind(ctx);
    const GESTURES = ['keydown', 'pointerdown', 'pointerup', 'touchend', 'mousedown'];
    ctx.resume = () => {
      const e = window.event;
      return e && e.isTrusted && GESTURES.includes(e.type) ? resume() : Promise.resolve();
    };
    return ctx.suspend();
  });
  await setVisible(false);
  await setVisible(true);
  await page.waitForTimeout(300);
  expect(await state()).toBe('suspended');
  // The next tap (or key) brings it back.
  if (touch) {
    const vp = page.viewportSize()!;
    await page.touchscreen.tap(vp.width * 0.8, vp.height * 0.4);
  } else await page.keyboard.press('ArrowRight');
  await expect.poll(state).toBe('running');
  expect((await page.evaluate(() => window.__mm!.audio())).resumes).toContain('tap');
  expect(errors).toEqual([]);
});
