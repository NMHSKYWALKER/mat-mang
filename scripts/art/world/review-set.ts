// Review page for the grey world's full set (art/drafts/world-b-v2-*.art, drawn by set.ts).
//
//   npm run art:world   → art-preview/drafts/world-set/index.html
//
// The street the way it plays: the timed obstacles run on the game's own clock (createObstacle /
// stepObstacle from src/sim/obstacles.ts), and the chicken eases off to let them pass, the way a
// player should. Then every obstacle's states close up (idle with its hitbox, hit, wreck) by day
// and by night, the timed ones as GIFs, the alley's mouth, and the ending. GIFs, not JS (Brave).
// Also writes check-*.png stills for checking the art without playing the GIFs.

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { clearsIn, createObstacle, isSolid, KINDS, stepObstacle, type Obstacle, type ObstacleKind } from '../../../src/sim/obstacles.ts';
import { animFrame, blank, drawTiled, esc, gif as encode, GROUND_Y, H, hitbox, load, paint, Raster, type RGBA, type SheetDef, W } from './canvas.ts';

const FPS = 25;
const DT = 1 / FPS;
const SPRINT = 170;
const CHICKEN_SCREEN_X = 190;
const AUNTIE_SCREEN_X = 44;
const ROAD = { start: { x: 92, y: 258 }, end: { x: 352, y: 156 }, nest: { x: 376, y: 146 }, truckY: 176 };
const SUN = { x: 404, y: 100 };

const root = process.cwd();
const drafts = path.join(root, 'art', 'drafts');
const outDir = path.join(root, 'art-preview', 'drafts', 'world-set');
const PREFIX = 'world-b-v2';

const PARTS = ['stool', 'pot', 'wires', 'clothesline', 'pothole', 'parked', 'gate', 'moto', 'cart', 'balcony', 'fallpot', 'shadow', 'roundend', 'mouth', 'houses', 'ground', 'cloud', 'moon', 'stars', 'sign', 'road', 'truck'] as const;
type Part = (typeof PARTS)[number];
const P = {} as Record<Part, SheetDef>;
for (const part of PARTS) P[part] = await load(path.join(drafts, `${PREFIX}-${part}.art`));
const chicken = await load(path.join(root, 'art', 'chicken.art'));
const auntie = await load(path.join(root, 'art', 'auntie.art'));
const nest = await load(path.join(drafts, 'world-nest.art'));
// The bush is the Cậu Vàng session's (his tail and eyes are drawn to fit it): its style-B frames.
const bush = await load(path.join(drafts, 'cauvang-a-v3-bush.art'));

// ── one obstacle, any state ─────────────────────────────────────────────────

type Look = 'idle' | 'hit' | 'wreck';

/** Draws an obstacle whose hitbox's left edge is at screen x. Timed ones follow their clock. */
function drawObstacle(r: Raster, o: Obstacle, sx: number, t: number, look: Look = 'idle') {
  const k = KINDS[o.kind];
  const base = GROUND_Y - k.y;
  const tm = o.timed;
  switch (o.kind) {
    case 'stool':
    case 'pot':
    case 'parked':
    case 'pothole':
      paint(r, P[o.kind], look, sx, base);
      return;
    case 'wires':
    case 'clothesline': {
      const sheet = P[o.kind];
      paint(r, sheet, look === 'idle' ? animFrame(sheet, 'sway', t + sx * 0.01) : 'hit', sx, base);
      return;
    }
    case 'moto': {
      const state = tm!.state;
      const kk = state === 'warn' ? tm!.t / tm!.warn : 0;
      const gate = state === 'idle' ? 'closed' : state === 'warn' ? (kk < 0.3 ? 'open1' : kk < 0.6 ? 'open2' : 'open') : 'open';
      paint(r, P.gate, look === 'wreck' ? 'open' : gate, sx, GROUND_Y);
      if (look !== 'idle') paint(r, P.moto, look, sx, base);
      else if (state === 'warn' && kk > 0.35) paint(r, P.moto, 'inside', sx, base);
      else if (state === 'block') paint(r, P.moto, 'out', sx, base);
      return;
    }
    case 'cart': {
      const state = tm!.state;
      const frame = look !== 'idle' ? look : state === 'gone' ? 'gone' : state === 'block' ? animFrame(P.cart, 'push', t) : 'idle';
      paint(r, P.cart, frame, sx, base);
      return;
    }
    case 'fallpot': {
      paint(r, P.balcony, 'idle', sx, GROUND_Y);
      const cx = sx + 7;
      const state = tm!.state;
      if (look !== 'idle' || state === 'gone') {
        paint(r, P.fallpot, 'shards', cx, GROUND_Y);
        return;
      }
      let potY = 118;
      let frame = 'idle';
      if (state === 'warn') {
        const kk = tm!.t / tm!.warn;
        paint(r, P.shadow, `s${Math.min(4, 1 + Math.floor(kk * 4))}`, cx, GROUND_Y);
        const fall = Math.max(0, (kk - 0.45) / 0.55);
        potY = 118 - (118 - k.h) * fall * fall;
        frame = fall > 0 ? 'fall' : animFrame(P.fallpot, 'wobble', t);
      } else if (state === 'block') {
        paint(r, P.shadow, 's4', cx, GROUND_Y);
        potY = k.h * (1 - tm!.t / tm!.block);
        frame = 'fall';
      }
      paint(r, P.fallpot, frame, cx, GROUND_Y - Math.round(potY));
      return;
    }
  }
}

/** The obstacle's hitbox right now (timed ones only while they're solid). */
function drawHitbox(r: Raster, o: Obstacle, sx: number, groundY = GROUND_Y) {
  const k = KINDS[o.kind];
  if (o.timed && !isSolid(o) && o.kind !== 'fallpot') return;
  if (o.kind === 'fallpot' && o.timed!.state !== 'block') return;
  hitbox(r, sx, groundY - k.y - k.h, k.w, groundY - k.y);
}

// ── the street ──────────────────────────────────────────────────────────────

interface Street {
  /** Obstacles by world x (the hitbox's left edge). */
  obstacles: Array<{ kind: ObstacleKind; x: number }>;
  bushes?: number[];
  sign?: number;
  roundEnd?: number;
  /** The finish line (the alley's mouth): past it the houses stop. */
  finish?: number;
  from: number;
  /** The GIF ends once the chicken is past this world x. */
  until: number;
  night: boolean;
}

/** One frame of the run: what the chicken does and where the camera is. */
interface Step {
  t: number;
  cam: number;
  chickenX: number;
  anim: string;
  lift: number;
  obstacles: Obstacle[];
}

/** Runs the street: the chicken sprints, jumps or ducks the plain ones, and eases off for the timed ones. */
function simulate(s: Street): Step[] {
  const obstacles = s.obstacles.map((o) => createObstacle({ kind: o.kind, x: o.x }));
  let x = s.from + CHICKEN_SCREEN_X;
  let v = SPRINT;
  const steps: Step[] = [];
  for (let i = 0; x < s.until && i < 20 * FPS; i++) {
    const t = i * DT;
    // Ease off: arrive at a timed obstacle only once it's out of the way.
    let want = SPRINT;
    for (const o of obstacles) {
      if (!o.timed) continue;
      const gap = o.box.x - (x + 8);
      if (gap < 0 || gap > o.timed.trigger + 40) continue;
      if (o.timed.state === 'gone') continue;
      const clear = o.timed.state === 'idle' ? (o.timed.startsBlocking ? clearsIn(o) + (gap - o.timed.trigger) / SPRINT : 0) : clearsIn(o);
      if (o.timed.state === 'idle' && !o.timed.startsBlocking && gap > o.timed.trigger) continue;
      want = Math.min(want, Math.max(0, (gap - 6) / Math.max(0.05, clear + 0.08)));
    }
    v += Math.max(-600 * DT, Math.min(500 * DT, want - v));
    x += v * DT;
    for (const o of obstacles) stepObstacle(o, x, DT);
    const pose = poseAt(s, x, v);
    steps.push({ t, cam: Math.round(x - CHICKEN_SCREEN_X), chickenX: x, anim: pose.anim, lift: pose.lift, obstacles: obstacles.map((o) => ({ ...o, box: { ...o.box }, timed: o.timed && { ...o.timed } })) });
  }
  return steps;
}

/** Jumps the low plain ones, ducks under the hanging ones. */
function poseAt(s: Street, cx: number, v: number): { anim: string; lift: number } {
  for (const o of s.obstacles) {
    const k = KINDS[o.kind];
    if (k.timing) continue;
    if (k.y > 0) {
      if (cx + 9 >= o.x - 6 && cx - 9 <= o.x + k.w + 4) return { anim: 'duck', lift: 0 };
      continue;
    }
    const big = o.kind === 'pothole' || o.kind === 'parked' ? 1.35 : k.h > 14 ? 1.15 : 0.85;
    const span = 70 * big + k.w;
    const peak = o.kind === 'pothole' ? 16 : k.h + 14;
    const u = (cx - (o.x + k.w / 2 - span / 2)) / span;
    if (u >= 0 && u <= 1) return { anim: 'jump', lift: Math.round(peak * 4 * u * (1 - u)) };
  }
  return { anim: v < 30 ? 'idle' : 'run', lift: 0 };
}

/** The finish line's glow (code-drawn in the game, on the front layer: it stays light at night). */
function glow(r: Raster, x: number, k: number, groundY = GROUND_Y) {
  // A stand-in for the game's glow (src/view/world.ts), kept softer so the art under it shows.
  const R = 128 * (0.55 + 0.75 * k);
  const a = 0.5 * (0.35 + 0.65 * k);
  const cy = groundY - 40;
  const stops: Array<[number, number]> = [
    [0, 1],
    [0.25, 0.75],
    [0.6, 0.22],
    [1, 0],
  ];
  for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(r.h, cy + R); y++) {
    for (let xx = Math.max(0, Math.floor(x - R)); xx < Math.min(r.w, x + R); xx++) {
      const d = Math.hypot(xx - x, y - cy) / R;
      if (d >= 1) continue;
      let al = 0;
      for (let i = 0; i + 1 < stops.length; i++) {
        const [d0, a0] = stops[i]!;
        const [d1, a1] = stops[i + 1]!;
        if (d >= d0 && d <= d1) al = a0 + ((a1 - a0) * (d - d0)) / (d1 - d0);
      }
      const level = Math.round(al * a * 6) / 6; // in bands, like the sun
      if (level > 0) r.put(xx, y, [255, 246, 214, Math.round(255 * level)]);
    }
  }
  if (x > -10 && x < r.w + 10) r.fill(Math.round(x) - 1, 0, 3, groundY, [255, 246, 216, 140]);
}

function streetFrame(s: Street, st: Step, opts: { hitboxes?: boolean } = {}): Raster {
  const r = new Raster(W, H);
  const cam = st.cam;
  if (s.night) {
    drawTiled(r, P.stars, 'idle', cam * 0.1, 6);
    paint(r, P.moon, 'idle', 360 - Math.round(cam * 0.05), 18);
  } else {
    for (const [x, y] of [
      [120, 34],
      [330, 18],
      [560, 44],
      [790, 26],
    ] as const) {
      const sx = x - Math.round(cam * 0.2);
      paint(r, P.cloud, 'idle', (((sx % 700) + 700) % 700) - 100, y);
    }
  }
  // The houses, at half parallax; past the alley's mouth there are none (the big road).
  const houses = blank(W, H);
  drawTiled(houses, P.houses, 'strip', cam * 0.5, GROUND_Y);
  const stop = s.finish !== undefined ? s.finish - cam + 16 : W;
  for (let y = 0; y < H; y++) for (let x = 0; x < Math.min(W, stop); x++) {
    const i = (y * W + x) * 4;
    if (houses.data[i + 3]) r.put(x, y, [houses.data[i]!, houses.data[i + 1]!, houses.data[i + 2]!, 255]);
  }
  drawTiled(r, P.ground, 'tile', cam, GROUND_Y);
  if (s.sign !== undefined) paint(r, P.sign, 'idle', s.sign - cam, GROUND_Y);
  if (s.finish !== undefined) paint(r, P.mouth, 'idle', s.finish - cam, GROUND_Y);
  for (const b of s.bushes ?? []) paint(r, bush, 'b-idle', b - cam, GROUND_Y);
  if (s.roundEnd !== undefined) paint(r, P.roundend, 'idle', s.roundEnd - cam, GROUND_Y);
  for (const o of st.obstacles) {
    const sx = o.box.x - cam;
    if (sx < -90 || sx > W + 90) continue;
    drawObstacle(r, o, sx, st.t);
    if (opts.hitboxes) drawHitbox(r, o, sx);
  }
  if (s.night) r.invert();
  if (s.finish !== undefined) {
    const k = Math.max(0, Math.min(1, (st.chickenX - s.from) / (s.finish - s.from)));
    glow(r, Math.min(s.finish - cam, W + 40), k);
  }
  if (!s.night) paint(r, auntie, animFrame(auntie, 'run', st.t), AUNTIE_SCREEN_X, GROUND_Y);
  paint(r, chicken, st.anim === 'idle' ? 'idle' : animFrame(chicken, st.anim, st.t), CHICKEN_SCREEN_X, GROUND_Y - st.lift);
  return r;
}

const DAY_STREET: Street = {
  sign: 470,
  obstacles: [
    { kind: 'stool', x: 600 },
    { kind: 'pot', x: 760 },
    { kind: 'clothesline', x: 930 },
    { kind: 'pothole', x: 1120 },
    { kind: 'parked', x: 1300 },
    { kind: 'wires', x: 1480 },
  ],
  roundEnd: 1640,
  from: 300,
  until: 1720,
  night: false,
};
const TIMED_STREET: Street = {
  obstacles: [
    { kind: 'moto', x: 820 },
    { kind: 'cart', x: 1160 },
    { kind: 'fallpot', x: 1500 },
  ],
  roundEnd: 1760,
  from: 400,
  until: 1840,
  night: false,
};
const FINALE: Street = {
  obstacles: [
    { kind: 'stool', x: 640 },
    { kind: 'moto', x: 860 },
    { kind: 'wires', x: 1100 },
    { kind: 'fallpot', x: 1330 },
  ],
  bushes: [560, 1250],
  finish: 1700,
  from: 400,
  until: 1760,
  night: true,
};

// ── close-ups ───────────────────────────────────────────────────────────────

/** A state of an obstacle at a moment of its clock. */
function staged(kind: ObstacleKind, state: 'idle' | 'warn' | 'block' | 'gone', k = 0.5): Obstacle {
  const o = createObstacle({ kind, x: 0 });
  if (o.timed) {
    o.timed.state = state;
    o.timed.t = state === 'warn' ? o.timed.warn * k : state === 'block' ? o.timed.block * k : 0;
  }
  return o;
}

interface Card {
  kind: ObstacleKind;
  title: string;
  note: string;
  /** Each pose: what to draw and its label. */
  poses: Array<{ label: string; o: Obstacle; look?: Look; t?: number; box?: boolean }>;
  /** Visible height above the ground. */
  top: number;
  /** Width per pose. */
  slot: number;
}

const CARDS: Card[] = [
  { kind: 'stool', title: 'Plastic stool', note: 'jump it · hit: kicked over · wreck: the husband slid through it', poses: [{ label: 'idle', o: staged('stool', 'idle'), box: true }, { label: 'hit', o: staged('stool', 'idle'), look: 'hit' }, { label: 'wreck', o: staged('stool', 'idle'), look: 'wreck' }], top: 34, slot: 40 },
  { kind: 'pot', title: 'Potted plant', note: 'high jump · hit: cracked, leaves knocked off · wreck: smashed flat', poses: [{ label: 'idle', o: staged('pot', 'idle'), box: true }, { label: 'hit', o: staged('pot', 'idle'), look: 'hit' }, { label: 'wreck', o: staged('pot', 'idle'), look: 'wreck' }], top: 34, slot: 40 },
  { kind: 'pothole', title: 'Ổ gà (pothole)', note: 'long jump · hit: splash · wreck: the water is all over the husband', poses: [{ label: 'idle', o: staged('pothole', 'idle'), box: true }, { label: 'hit', o: staged('pothole', 'idle'), look: 'hit' }, { label: 'wreck', o: staged('pothole', 'idle'), look: 'wreck' }], top: 34, slot: 62 },
  { kind: 'parked', title: 'Parked motorbike', note: 'long jump · hit: crate knocked off, mirror spun · wreck: on its side', poses: [{ label: 'idle', o: staged('parked', 'idle'), box: true }, { label: 'hit', o: staged('parked', 'idle'), look: 'hit' }, { label: 'wreck', o: staged('parked', 'idle'), look: 'wreck' }], top: 34, slot: 60 },
  { kind: 'wires', title: 'Electric wires', note: 'duck · they sway · hit: shoved up, a spark (the husband slides under: no wreck)', poses: [{ label: 'idle', o: staged('wires', 'idle'), box: true, t: 0 }, { label: 'hit', o: staged('wires', 'idle'), look: 'hit' }], top: 70, slot: 60 },
  { kind: 'clothesline', title: 'Washing on a line', note: 'duck · it sways · hit: the shirt slips off its hanger, the line sags (no wreck)', poses: [{ label: 'idle', o: staged('clothesline', 'idle'), box: true, t: 0 }, { label: 'hit', o: staged('clothesline', 'idle'), look: 'hit' }], top: 70, slot: 74 },
  { kind: 'moto', title: 'Motorbike backing out of a gate', note: 'ease off · gate shut → opening (warning, the bike in the dark) → out in the lane (solid) → gone · hit: he shakes his fist · wreck', poses: [{ label: 'idle', o: staged('moto', 'idle') }, { label: 'warning', o: staged('moto', 'warn', 0.8) }, { label: 'solid', o: staged('moto', 'block'), box: true }, { label: 'gone', o: staged('moto', 'gone') }, { label: 'hit', o: staged('moto', 'block'), look: 'hit' }, { label: 'wreck', o: staged('moto', 'block'), look: 'wreck' }], top: 96, slot: 84 },
  { kind: 'cart', title: 'Bánh mì cart', note: 'ease off · solid until its vendor pushes it off (it rocks) → gone, back by the wall (pale) · hit: she shouts · wreck', poses: [{ label: 'idle (solid)', o: staged('cart', 'idle'), box: true }, { label: 'pushed', o: staged('cart', 'block') }, { label: 'gone', o: staged('cart', 'gone') }, { label: 'hit', o: staged('cart', 'idle'), look: 'hit' }, { label: 'wreck', o: staged('cart', 'idle'), look: 'wreck' }], top: 60, slot: 60 },
  { kind: 'fallpot', title: 'Falling flower pot', note: 'ease off · it wobbles on the rail while its shadow grows → falls (solid, 0–44 px) → shards', poses: [{ label: 'idle', o: staged('fallpot', 'idle') }, { label: 'wobble', o: staged('fallpot', 'warn', 0.2) }, { label: 'falling', o: staged('fallpot', 'warn', 0.85) }, { label: 'solid', o: staged('fallpot', 'block', 0.3), box: true }, { label: 'shards', o: staged('fallpot', 'gone') }], top: 136, slot: 80 },
];

/** A card's poses side by side on a strip of ground, the chicken at the right for scale. */
function cardStill(c: Card, night: boolean, scale: number): Raster {
  const gy = c.top + 2;
  const w = c.poses.length * c.slot + 44;
  const r = new Raster(w, gy + 14);
  for (let x = 0; x < w; x += P.ground.width) paint(r, P.ground, 'tile', x + P.ground.pivotX, gy);
  // Draw each pose in its own little raster with the real ground height, then shift it into place.
  c.poses.forEach((p, i) => {
    const one = blank(W, H);
    const sx = 120;
    drawObstacle(one, p.o, sx, p.t ?? 0, p.look);
    if (p.box) drawHitbox(one, p.o, sx);
    const k = KINDS[c.kind];
    const left = i * c.slot + Math.round((c.slot - Math.max(k.w, 30)) / 2);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < c.slot; x++) {
      const srcX = sx - (left - i * c.slot) + x - 0;
      const srcY = GROUND_Y - gy + y;
      if (srcX < 0 || srcX >= W || srcY < 0 || srcY >= H) continue;
      const j = (srcY * W + srcX) * 4;
      if (one.data[j + 3]) r.put(i * c.slot + x, y, [one.data[j]!, one.data[j + 1]!, one.data[j + 2]!, 255]);
    }
  });
  if (night) {
    // The hitbox stays red: invert everything else.
    const red = new Set<number>();
    for (let i = 0; i < r.w * r.h; i++) if (r.data[i * 4] === 230 && r.data[i * 4 + 1] === 40) red.add(i);
    r.invert();
    for (const i of red) r.data.set([230, 40, 40, 255], i * 4);
  }
  paint(r, chicken, 'idle', w - 22, gy);
  return r.scaled(scale);
}

/** A timed obstacle's whole cycle on its clock, looped, 3×. */
function cycleGif(kind: ObstacleKind, night: boolean): Raster[] {
  const k = KINDS[kind];
  const tm = k.timing!;
  const top = kind === 'fallpot' ? 136 : kind === 'moto' ? 96 : 60;
  const w = 120;
  const frames: Raster[] = [];
  const o = createObstacle({ kind, x: 0 });
  const total = 0.8 + tm.warn + tm.block + 1.0;
  for (let i = 0; i < Math.round(total * FPS); i++) {
    const t = i * DT;
    stepObstacle(o, t >= 0.8 ? 0 : -1e6, DT);
    const one = new Raster(W, H);
    drawTiled(one, P.ground, 'tile', 0, GROUND_Y);
    const sx = 200;
    drawObstacle(one, o, sx, t);
    const r = new Raster(w, top + 14);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < w; x++) {
      const j = ((GROUND_Y - top - 2 + y) * W + (sx - 44 + x)) * 4;
      r.put(x, y, [one.data[j]!, one.data[j + 1]!, one.data[j + 2]!, 255]);
    }
    if (night) r.invert();
    frames.push(r.scaled(3));
  }
  return frames;
}

// ── the ending ──────────────────────────────────────────────────────────────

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

function endingFrame(t: number, opts: { nest?: 'colour' | 'grey'; truckAt?: number } = {}): Raster {
  const r = new Raster(W, H);
  paint(r, P.road, 'dawn', 0, 0);
  sunGlow(r);
  paint(r, nest, opts.nest ?? 'colour', ROAD.nest.x, ROAD.nest.y);
  const { k, walking } = crossing(Math.min(t, CROSS.truckFrom));
  const x = ROAD.start.x + (ROAD.end.x - ROAD.start.x) * k;
  const y = ROAD.start.y + (ROAD.end.y - ROAD.start.y) * k;
  const frame = t >= CROSS.truckFrom - 0.2 ? 'look-back' : walking ? animFrame(chicken, 'walk', t) : t < CROSS.walks[0][0] ? 'idle' : animFrame(chicken, 'look', t);
  paint(r, chicken, frame, x, y);
  const front = opts.truckAt ?? (t >= CROSS.truckFrom ? -10 + (t - CROSS.truckFrom) * CROSS.truckSpeed : null);
  if (front !== null) {
    if (opts.truckAt === undefined && front >= x - 6) return new Raster(W, H, [0, 0, 0, 255]);
    paint(r, P.truck, 'idle', Math.round(front), ROAD.truckY);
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

// The streets.
const streets: Array<{ name: string; s: Street; title: string; steps: Step[] }> = [
  { name: 'day', s: DAY_STREET, title: 'By day (rounds 1–5): a stool, a pot, the washing, a pothole, a parked motorbike, the wires, the round-end strip', steps: [] },
  { name: 'timed', s: TIMED_STREET, title: 'The timed ones, by day: the chicken eases off to let each one pass (their clocks are the game’s)', steps: [] },
  { name: 'finale', s: FINALE, title: 'Night, the last round: bushes, and the mouth of the alley with the finish glow (the world inverts; the glow and the chicken don’t)', steps: [] },
];
for (const st of streets) st.steps = simulate(st.s);
const streetGifs: string[] = [];
for (const st of streets) streetGifs.push(await save(`street-${st.name}.gif`, gif(st.steps.map((x) => streetFrame(st.s, x)))));

// Contact sheets of the streets (every 0.2 s, with hitboxes), for checking.
for (const st of streets) {
  const picks = st.steps.filter((_, i) => i % 5 === 0);
  const cols = 4;
  const sheet = new Raster(cols * (W + 6), Math.ceil(picks.length / cols) * (H + 6), [255, 255, 255, 255]);
  picks.forEach((x, i) => sheet.blit(streetFrame(st.s, x, { hitboxes: true }), (i % cols) * (W + 6), Math.floor(i / cols) * (H + 6)));
  await save(`check-${st.name}.png`, sheet.png());
}

// Every obstacle, close up.
const cardHtml: string[] = [];
for (const c of CARDS) {
  const day = await save(`${c.kind}-day.png`, cardStill(c, false, 3).png());
  const night = await save(`${c.kind}-night.png`, cardStill(c, true, 3).png());
  let cycle = '';
  if (KINDS[c.kind].timing) {
    const d = await save(`${c.kind}-cycle-day.gif`, gif(cycleGif(c.kind, false)));
    const n = await save(`${c.kind}-cycle-night.gif`, gif(cycleGif(c.kind, true)));
    cycle = `<div class="row"><figure><img src="${d}" alt=""><figcaption>its clock, by day</figcaption></figure><figure><img src="${n}" alt=""><figcaption>by night</figcaption></figure></div>`;
  }
  cardHtml.push(`<section class="card" id="${c.kind}">
  <h2>${esc(c.title)}</h2>
  <p>${esc(c.note)}</p>
  <p class="labels">${c.poses.map((p) => esc(p.label)).join(' · ')} · <span>red = the hitbox</span></p>
  <div class="row"><figure><img src="${day}" alt=""></figure><figure><img src="${night}" alt=""></figure></div>
  ${cycle}
</section>`);
}

// The round-end strip and the alley's mouth, close up.
const bits = new Raster(150, 220);
for (let x = 0; x < 150; x += P.ground.width) paint(bits, P.ground, 'tile', x, 210);
paint(bits, P.mouth, 'idle', 110, 210);
paint(bits, P.roundend, 'idle', 140, 210);
const mouthDay = await save('mouth-day.png', bits.scaled(2).png());
const bitsN = new Raster(150, 220);
bitsN.blit(bits, 0, 0);
bitsN.invert();
glow(bitsN, 110, 0.6, 210);
const mouthNight = await save('mouth-night.png', bitsN.scaled(2).png());

// The ending.
const endT = Array.from({ length: Math.round((CROSS.truckFrom + 0.5 + CROSS.black) * FPS) }, (_, i) => i / FPS);
const ending = await save('ending.gif', gif(endT.map((t) => endingFrame(t))));
const stillTruck = await save('ending-truck.png', endingFrame(7.8, { truckAt: 250 }).scaled(2).png());
const stillGrey = await save('ending-grey-nest.png', endingFrame(7.8, { nest: 'grey' }).scaled(2).png());

// One image with every obstacle card, for checking.
{
  const imgs = CARDS.flatMap((c) => [cardStill(c, false, 2), cardStill(c, true, 2)]);
  const w = Math.max(...imgs.map((i) => i.w)) * 2 + 12;
  const rows: Raster[][] = [];
  for (let i = 0; i < imgs.length; i += 2) rows.push([imgs[i]!, imgs[i + 1]!]);
  const h = rows.reduce((a, r) => a + Math.max(r[0]!.h, r[1]!.h) + 10, 0);
  const sheet = new Raster(w, h, [255, 255, 255, 255]);
  let y = 0;
  for (const [a, b] of rows) {
    sheet.blit(a!, 0, y);
    sheet.blit(b!, a!.w + 12, y);
    y += Math.max(a!.h, b!.h) + 10;
  }
  await save('check-obstacles.png', sheet.png());
}

const SCENE = W * 2;
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The grey world · the full set · Mất Mạng</title>
<style>
  body { margin: 0; padding: 24px 28px 60px; background: #fff; color: #444; font: 15px/1.45 ui-monospace, Menlo, monospace; }
  h1 { font-size: 20px; margin: 0 0 4px; color: #222; }
  .sub { color: #777; margin: 0 0 6px; max-width: 980px; }
  nav { margin: 10px 0 0; max-width: 980px; }
  nav a { margin-right: 12px; color: #555; white-space: nowrap; }
  h3 { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #999; margin: 20px 0 8px; font-weight: normal; max-width: 960px; }
  .card { border: 1px solid #e6e6e6; border-radius: 8px; padding: 14px 18px; margin-top: 18px; max-width: 1100px; }
  .card h2 { margin: 0 0 4px; font-size: 17px; color: #222; }
  .card p { margin: 0 0 4px; color: #666; }
  .card p.labels { color: #999; font-size: 13px; }
  .card p.labels span { color: #e62828; }
  .row { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-end; margin-top: 8px; }
  figure { margin: 0; }
  figcaption { font-size: 12px; color: #888; margin-top: 4px; }
  img { display: block; image-rendering: pixelated; border-radius: 3px; max-width: 100%; }
  img.scene { width: ${SCENE}px; }
  img.half { width: ${W}px; }
</style>
</head>
<body>
<h1>The grey world · the full set (B “Hẻm”, with A’s ground)</h1>
<p class="sub">Every obstacle with its hit and wreck looks, the timed ones with their gate and balcony, the round-end strip, the alley’s mouth, and the ending. Only the four characters are in colour. The bush is the one from the Cậu Vàng drafts. Generated by npm run art:world from art/drafts/world-b-v2-*.art.</p>
<nav><a href="#streets">streets</a>${CARDS.map((c) => `<a href="#${c.kind}">${esc(c.kind)}</a>`).join('')}<a href="#mouth">mouth</a><a href="#ending">ending</a></nav>
<section id="streets">
${streets.map((st, i) => `<h3>${esc(st.title)}</h3>\n<img class="scene" src="${streetGifs[i]}" alt="${st.name}">`).join('\n')}
</section>
<h3>Every obstacle close up (3×): day and night</h3>
${cardHtml.join('\n')}
<section class="card" id="mouth">
  <h2>The round-end strip and the alley’s mouth</h2>
  <p>A chequered strip across the lane at every round’s end; the corner house with its HẺM sign and a street lamp at the finish (column 84 of the mouth sheet is the finish line). Past it, the code stops drawing houses: that’s the big road.</p>
  <div class="row"><figure><img src="${mouthDay}" alt=""><figcaption>by day (for checking)</figcaption></figure><figure><img src="${mouthNight}" alt=""><figcaption>as it plays: night, with the glow</figcaption></figure></div>
</section>
<section class="card" id="ending">
  <h2>The ending</h2>
  <p>The road at dawn, the nest, the truck. Day colours.</p>
  <img class="scene" src="${ending}" alt="ending">
  <div class="row">
    <figure><img class="half" src="${stillTruck}" alt=""><figcaption>the truck, frozen mid-way</figcaption></figure>
    <figure><img class="half" src="${stillGrey}" alt=""><figcaption>with a grey nest instead (still your call)</figcaption></figure>
  </div>
</section>
</body>
</html>
`;
await save('index.html', Buffer.from(html));
const sizes = await Promise.all(streetGifs.map(async (f) => `${f} ${Math.round((await readFile(path.join(outDir, f))).length / 1024)} KB`));
console.log(sizes.join(' · '));
console.log(`page: ${path.relative(root, path.join(outDir, 'index.html'))}`);
