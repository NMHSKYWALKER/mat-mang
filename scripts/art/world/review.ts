// Review page for the grey world's style drafts: art/drafts/world-<x>-*.art, one set per direction.
//
//   npm run art:world      → regenerate the drafts (gen.ts), then write
//                            art-preview/drafts/world/index.html
//
// Each direction is shown the way it plays: a street scrolling past with the game's chicken and
// auntie, the same street at night (the world inverts, the characters keep their colours), and the
// ending on the road. Then the obstacles close up, with their hitboxes. GIFs, not JS (Brave).
// Also writes world-<x>-check.png, the same scenes as stills, for checking the art in one image.
//
// Sheets a direction can have (each optional): stool, pot, parked, wires (obstacles, pivot = the
// hitbox's bottom-left), houses (frame "strip", tiles sideways, half parallax), ground (frame
// "tile", tiles sideways), cloud, moon, stars (a tile), sign, road (480×270, frame
// "dawn"), truck (pivot = front bumper at the wheels' bottom). The nest is shared: world-nest.art.

import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { KINDS, type ObstacleKind } from '../../../src/sim/obstacles.ts';
import { animFrame, caption, drawTiled, esc, gif as encode, GROUND_Y, H, load, paint, Raster, type RGBA, type SheetDef, W } from './canvas.ts';
const FPS = 25;
const SCENE_SCALE = 2; // GIFs are drawn at 1× and shown at 2× (CSS, pixelated)
/** The ending's set, as in src/view/ending.ts. */
const ROAD = { start: { x: 92, y: 258 }, end: { x: 352, y: 156 }, nest: { x: 376, y: 146 }, truckY: 176 };
const SUN = { x: 404, y: 100 };

const root = process.cwd();
const draftDir = path.join(root, 'art', 'drafts');
const outDir = path.join(root, 'art-preview', 'drafts', 'world');

const files = (await readdir(draftDir)).filter((f) => /^world-[a-z]-[a-z0-9-]+\.art$/.test(f) && !/^world-[a-z]-v\d+-/.test(f)).sort();
const letters = [...new Set(files.map((f) => f.slice(6, 7)))];
if (!letters.length) {
  console.error('no drafts: art/drafts/world-<letter>-<part>.art');
  process.exit(1);
}
const chicken = await load(path.join(root, 'art', 'chicken.art'));
const auntie = await load(path.join(root, 'art', 'auntie.art'));
const nestFile = path.join(draftDir, 'world-nest.art');
const nest = files.length && (await readdir(draftDir)).includes('world-nest.art') ? await load(nestFile) : null;

interface Direction {
  letter: string;
  parts: Map<string, SheetDef>;
  caption: string[];
}

const directions: Direction[] = [];
for (const letter of letters) {
  const parts = new Map<string, SheetDef>();
  let cap: string[] = [];
  for (const f of files.filter((f) => f.startsWith(`world-${letter}-`))) {
    const part = f.slice(8, -4);
    parts.set(part, await load(path.join(draftDir, f)));
    if (part === 'houses') cap = await caption(path.join(draftDir, f));
  }
  directions.push({ letter, parts, caption: cap });
}

// ── the street ──────────────────────────────────────────────────────────────

/** The sample stretch of street: obstacles by world x (their hitbox's left edge). */
const STREET: Array<{ kind: ObstacleKind; x: number }> = [
  { kind: 'stool', x: 600 },
  { kind: 'pot', x: 770 },
  { kind: 'wires', x: 940 },
  { kind: 'parked', x: 1110 },
];
const SIGN_X = 470;
const STREET_SECONDS = 6.2;
const SPRINT = 170;
const CHICKEN_SCREEN_X = 190;
const AUNTIE_SCREEN_X = 44;

/** The chicken's pose and height at camera x: it jumps the low things and ducks the wires. */
function chickenAt(cam: number): { anim: string; lift: number } {
  const cx = cam + CHICKEN_SCREEN_X;
  for (const o of STREET) {
    const k = KINDS[o.kind];
    if (o.kind === 'wires') {
      if (cx + 9 >= o.x - 6 && cx - 9 <= o.x + k.w + 4) return { anim: 'duck', lift: 0 };
      continue;
    }
    const big = k.h > 14 ? (k.w > 20 ? 1.35 : 1.15) : 0.85;
    const span = 70 * big + k.w; // px covered in the air
    const peak = k.h + 14;
    const mid = o.x + k.w / 2;
    const u = (cx - (mid - span / 2)) / span;
    if (u >= 0 && u <= 1) return { anim: 'jump', lift: Math.round(peak * 4 * u * (1 - u)) };
  }
  return { anim: 'run', lift: 0 };
}

/** The world layer of the street at camera x (everything that inverts at night). */
function drawStreet(r: Raster, d: Direction, cam: number, night: boolean, opts: { hitboxes?: boolean } = {}) {
  const p = d.parts;
  if (night) {
    drawTiled(r, p.get('stars'), 'idle', cam * 0.1, 6);
    paint(r, p.get('moon'), 'idle', 360 - Math.round(cam * 0.05), 18);
  } else {
    const cloud = p.get('cloud');
    if (cloud) {
      for (const [x, y] of [
        [120, 34],
        [330, 18],
        [560, 44],
        [790, 26],
      ] as const) {
        const sx = x - Math.round(cam * 0.2);
        paint(r, cloud, 'idle', ((sx % 700) + 700) % 700 - 100, y);
      }
    }
  }
  drawTiled(r, p.get('houses'), 'strip', cam * 0.5, GROUND_Y);
  drawTiled(r, p.get('ground'), 'tile', cam, GROUND_Y);
  paint(r, p.get('sign'), 'idle', SIGN_X - cam, GROUND_Y);
  for (const o of STREET) {
    const k = KINDS[o.kind];
    const sx = o.x - cam;
    if (sx < -80 || sx > W + 80) continue;
    paint(r, p.get(o.kind), 'idle', sx, GROUND_Y - k.y);
    if (opts.hitboxes) {
      const top = Math.max(0, GROUND_Y - k.y - k.h);
      const red: RGBA = [230, 40, 40, 255];
      r.fill(sx, top, k.w, 1, red);
      r.fill(sx, GROUND_Y - k.y - 1, k.w, 1, red);
      r.fill(sx, top, 1, GROUND_Y - k.y - top, red);
      r.fill(sx + k.w - 1, top, 1, GROUND_Y - k.y - top, red);
    }
  }
}

function streetFrame(d: Direction, t: number, night: boolean): Raster {
  const cam = Math.round(SPRINT * t);
  const r = new Raster(W, H);
  drawStreet(r, d, cam, night);
  if (night) r.invert();
  if (!night) paint(r, auntie, animFrame(auntie, 'run', t), AUNTIE_SCREEN_X, GROUND_Y);
  const c = chickenAt(cam);
  paint(r, chicken, animFrame(chicken, c.anim, t), CHICKEN_SCREEN_X, GROUND_Y - c.lift);
  return r;
}

// ── the ending ──────────────────────────────────────────────────────────────

/** The crossing, as in src/scenes/cutscenes.ts (shortened for the GIF). */
const CROSS = {
  walks: [
    [0.4, 2.2, 0.0, 0.32],
    [3.2, 5.0, 0.32, 0.72],
    [6.0, 7.6, 0.72, 0.94],
  ] as const,
  truckFrom: 7.95,
  truckSpeed: 900,
  black: 0.9,
};

function crossing(t: number): { k: number; walking: boolean } {
  let k = 0;
  for (const [a, b, from, to] of CROSS.walks) {
    if (t < a) return { k, walking: false };
    if (t < b) return { k: from + ((to - from) * (t - a)) / (b - a), walking: true };
    k = to;
  }
  return { k, walking: false };
}

/** The sun's soft glow (code-drawn in the game, like the finish line): a few warm steps here. */
function sunGlow(r: Raster) {
  const steps: Array<[number, RGBA]> = [
    [46, [255, 236, 190, 40]],
    [34, [255, 232, 180, 60]],
    [24, [255, 236, 196, 90]],
    [16, [255, 244, 222, 140]],
  ];
  for (const [rad, c] of steps) {
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad) r.put(SUN.x + x, SUN.y + y, c);
  }
}

function endingFrame(d: Direction, t: number, opts: { nest?: 'colour' | 'grey'; truckAt?: number } = {}): Raster {
  const r = new Raster(W, H);
  paint(r, d.parts.get('road'), 'dawn', 0, 0);
  sunGlow(r);
  paint(r, nest, opts.nest ?? 'colour', ROAD.nest.x, ROAD.nest.y);
  const { k, walking } = crossing(Math.min(t, CROSS.truckFrom));
  const x = ROAD.start.x + (ROAD.end.x - ROAD.start.x) * k;
  const y = ROAD.start.y + (ROAD.end.y - ROAD.start.y) * k;
  const frame = t >= CROSS.truckFrom - 0.2 ? 'look-back' : walking ? animFrame(chicken, 'walk', t) : t < CROSS.walks[0][0] ? 'idle' : animFrame(chicken, 'look', t);
  paint(r, chicken, frame, x, y);
  let front = opts.truckAt ?? (t >= CROSS.truckFrom ? -10 + (t - CROSS.truckFrom) * CROSS.truckSpeed : null);
  if (front !== null) {
    if (opts.truckAt === undefined && front >= x - 6) return new Raster(W, H, [0, 0, 0, 255]);
    paint(r, d.parts.get('truck'), 'idle', Math.round(front), ROAD.truckY);
  }
  return r;
}

// ── outputs ─────────────────────────────────────────────────────────────────

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
const save = async (name: string, data: Buffer) => {
  await writeFile(path.join(outDir, name), data);
  return name;
};

const gif = (frames: Raster[]) => encode(frames, 100 / FPS);

const OBSTACLES: ObstacleKind[] = ['stool', 'pot', 'parked', 'wires'];

/** The obstacles close up on a strip of ground, the chicken for scale, with or without hitboxes. */
function closeUp(d: Direction, night: boolean, hitboxes: boolean): Raster {
  const s = 4;
  const w = 300;
  const h = 70;
  const r = new Raster(w, h);
  const gy = 56;
  const ground = d.parts.get('ground');
  if (ground) for (let x = 0; x < w; x += ground.width) paint(r, ground, 'tile', x + ground.pivotX, gy);
  let x = 14;
  const placed: Array<{ kind: ObstacleKind; x: number }> = [];
  for (const kind of OBSTACLES) {
    const k = KINDS[kind];
    const sheet = d.parts.get(kind);
    const sw = sheet ? sheet.width : k.w;
    const sx = x + (sheet ? sheet.pivotX : 0);
    if (kind === 'wires') {
      // Only the bottom of the tangle fits: draw it with its hitbox bottom at duck height.
      paint(r, sheet, 'idle', sx, gy - k.y);
    } else paint(r, sheet, 'idle', sx, gy - k.y);
    placed.push({ kind, x: sx });
    x += sw + 18;
  }
  if (night) r.invert();
  paint(r, chicken, 'idle', x + 14, gy);
  if (hitboxes) {
    const red: RGBA = [230, 40, 40, 255];
    for (const o of placed) {
      const k = KINDS[o.kind];
      const top = Math.max(0, gy - k.y - k.h);
      r.fill(o.x, top, k.w, 1, red);
      r.fill(o.x, gy - k.y - 1, k.w, 1, red);
      r.fill(o.x, top, 1, gy - k.y - top, red);
      r.fill(o.x + k.w - 1, top, 1, gy - k.y - top, red);
    }
  }
  return r.scaled(s);
}

const cards: string[] = [];
for (const d of directions) {
  const L = d.letter;
  const streetT = Array.from({ length: Math.round(STREET_SECONDS * FPS) }, (_, i) => i / FPS);
  const day = await save(`world-${L}-day.gif`, gif(streetT.map((t) => streetFrame(d, t, false))));
  const night = await save(`world-${L}-night.gif`, gif(streetT.map((t) => streetFrame(d, t, true))));
  const endT = Array.from({ length: Math.round((CROSS.truckFrom + 0.5 + CROSS.black) * FPS) }, (_, i) => i / FPS);
  const ending = await save(`world-${L}-ending.gif`, gif(endT.map((t) => endingFrame(d, t))));

  // Stills at 2×: the street by day (and its hitboxes), by night, the ending with the truck
  // frozen mid-way and with a grey nest.
  const tStill = 330 / SPRINT;
  const stillDay = streetFrame(d, tStill, false);
  const stillNight = streetFrame(d, tStill, true);
  const stillEnd = endingFrame(d, 7.8, { truckAt: 250 });
  const stillGrey = endingFrame(d, 7.8, { nest: 'grey' });
  const names = {
    day: await save(`world-${L}-still-day.png`, stillDay.scaled(2).png()),
    night: await save(`world-${L}-still-night.png`, stillNight.scaled(2).png()),
    end: await save(`world-${L}-still-truck.png`, stillEnd.scaled(2).png()),
    grey: await save(`world-${L}-still-grey-nest.png`, stillGrey.scaled(2).png()),
    closeDay: await save(`world-${L}-close-day.png`, closeUp(d, false, false).png()),
    closeNight: await save(`world-${L}-close-night.png`, closeUp(d, true, false).png()),
    closeBox: await save(`world-${L}-close-hitbox.png`, closeUp(d, false, true).png()),
  };

  // Every 0.2 s of the street GIF, for checking the jumps and the duck without playing it.
  {
    const picks = streetT.filter((_, i) => i % 5 === 0);
    const cols = 4;
    const sheet = new Raster(cols * (W + 6), Math.ceil(picks.length / cols) * (H + 6), [255, 255, 255, 255]);
    picks.forEach((t, i) => sheet.blit(streetFrame(d, t, false), (i % cols) * (W + 6), Math.floor(i / cols) * (H + 6)));
    await save(`world-${L}-frames.png`, sheet.png());
  }

  // One image with everything, for checking the art.
  {
    const a = stillDay.scaled(2);
    const b = stillNight.scaled(2);
    const c = stillEnd.scaled(2);
    const e = closeUp(d, false, true);
    const f = closeUp(d, true, false);
    const sheet = new Raster(a.w * 2 + 12, a.h * 2 + 12 + e.h + 12, [255, 255, 255, 255]);
    sheet.blit(a, 0, 0);
    sheet.blit(b, a.w + 12, 0);
    sheet.blit(c, 0, a.h + 12);
    sheet.blit(stillGrey.scaled(2), a.w + 12, a.h + 12);
    sheet.blit(e, 0, a.h * 2 + 24);
    sheet.blit(f, e.w + 12, a.h * 2 + 24);
    await save(`world-${L}-check.png`, sheet.png());
  }

  const [title, ...rest] = d.caption.length ? d.caption : [`Direction ${L.toUpperCase()}`];
  cards.push(`<section class="card" id="${L}">
  <h2>${esc(title ?? '')}</h2>
  ${rest.map((l) => `<p>${esc(l)}</p>`).join('\n  ')}
  <h3>The street by day: the chicken jumps a stool, a pot and a parked motorbike, and ducks the wires</h3>
  <img class="scene" src="${day}" alt="day">
  <h3>The same street at night (the world inverts; the characters keep their colours)</h3>
  <img class="scene" src="${night}" alt="night">
  <h3>The ending: the road at dawn, the nest, the truck</h3>
  <img class="scene" src="${ending}" alt="ending">
  <div class="row">
    <figure><img class="half" src="${names.end}" alt="truck"><figcaption>the truck, frozen mid-way</figcaption></figure>
    <figure><img class="half" src="${names.grey}" alt="grey nest"><figcaption>with a grey nest instead (your call)</figcaption></figure>
  </div>
  <h3>Obstacles close up (4×): stool, pot, parked motorbike, the bottom of the wires, and the chicken</h3>
  <div class="row">
    <figure><img src="${names.closeDay}" alt="obstacles by day"><figcaption>day</figcaption></figure>
    <figure><img src="${names.closeNight}" alt="obstacles at night"><figcaption>night</figcaption></figure>
    <figure><img src="${names.closeBox}" alt="hitboxes"><figcaption>red = the hitbox: the drawing covers it, never less</figcaption></figure>
  </div>
</section>`);
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The grey world · style drafts · Mất Mạng</title>
<style>
  body { margin: 0; padding: 24px 28px 60px; background: #fff; color: #444; font: 15px/1.45 ui-monospace, Menlo, monospace; }
  h1 { font-size: 20px; margin: 0 0 4px; color: #222; }
  .sub { color: #888; margin: 0 0 6px; max-width: 960px; }
  nav a { margin-right: 14px; color: #555; }
  main h3 { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #999; margin: 18px 0 8px; font-weight: normal; }
  .card { border: 1px solid #e6e6e6; border-radius: 8px; padding: 16px 18px; margin-top: 22px; max-width: 1000px; }
  .card h2 { margin: 0 0 6px; font-size: 18px; color: #222; }
  .card p { margin: 0 0 3px; color: #666; }
  .row { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-end; }
  figure { margin: 0; }
  figcaption { font-size: 12px; color: #888; margin-top: 4px; }
  img { display: block; image-rendering: pixelated; border-radius: 3px; max-width: 100%; }
  img.scene { width: ${W * SCENE_SCALE}px; }
  img.half { width: ${W}px; }
</style>
</head>
<body>
<h1>The grey world · ${directions.length} style directions</h1>
<p class="sub">Obstacles, the alley and the ending drawn three ways. Pick one direction (or mix: "A's obstacles on B's street"), and the rest of the set gets drawn in it. Generated by npm run art:world from art/drafts/world-*.art.</p>
<nav>${directions.map((d) => `<a href="#${d.letter}">${d.letter.toUpperCase()}</a>`).join('')}</nav>
<main>
${cards.join('\n')}
</main>
</body>
</html>
`;
await save('index.html', Buffer.from(html));
console.log(`world: ${directions.map((d) => `${d.letter} (${[...d.parts.keys()].join(', ')})`).join(' · ')}`);
console.log(`page:  ${path.relative(root, path.join(outDir, 'index.html'))}`);
