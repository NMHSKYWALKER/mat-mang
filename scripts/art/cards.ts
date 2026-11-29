// Review page for the pixel font and the cards (death cards, boss card, round banner).
//
//   npm run art:cards            → every font draft (art/drafts/font-*.font)
//   npm run art:cards -- b       → font-b.font and its versions (font-b-v2.font, …)
//
// Lays every card out in each font and card version over a sketch of the game scene and writes
// art-preview/cards/index.html. Scenes are GIFs (steam, the banner's blink, the boss card typing
// itself), so the page needs no JavaScript; the pickers are CSS radio buttons.
//
// Round 1 (2026-11-29) had three card styles; the user picked style 1 ("Game over") and font B.
// The other two styles (a menu card and a shop sign) were dropped.
//
// Cards are grey UI (they use the night greys at night, like the HUD); the dishes and characters keep
// their colours.

import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parsePalette, parseSheet, type RGBA, type SheetDef } from './parse.ts';
import { composeVietnamese, parseFont, renderText, VIETNAMESE_CAPITALS, VIETNAMESE_LOWERCASE, type FontDef } from './font.ts';
import { encodeGif } from './gif.ts';
import { Raster } from './raster.ts';

const W = 480;
const H = 270;
const GROUND_Y = 206;
const SCENE_SCALE = 2;

interface Pal {
  paper: RGBA;
  ink: RGBA;
  mid: RGBA;
  light: RGBA;
}
const DAY: Pal = { paper: [0xf7, 0xf7, 0xf7, 255], ink: [0x53, 0x53, 0x53, 255], mid: [0xa0, 0xa0, 0xa0, 255], light: [0xda, 0xda, 0xda, 255] };
const inv = (c: RGBA): RGBA => [255 - c[0], 255 - c[1], 255 - c[2], c[3]];
const NIGHT: Pal = { paper: inv(DAY.paper), ink: inv(DAY.ink), mid: inv(DAY.mid), light: inv(DAY.light) };
const alpha = (c: RGBA, a: number): RGBA => [c[0], c[1], c[2], Math.round(255 * a)];

const root = process.cwd();
const outDir = path.join(root, 'art-preview', 'cards');
const globalPalette = parsePalette(await readFile(path.join(root, 'art', 'palette.art'), 'utf8'), 'art/palette.art');
const sheet = async (file: string) => parseSheet(await readFile(path.join(root, file), 'utf8'), file, globalPalette);

const only = process.argv[2];
if (only && !/^[a-z0-9_-]+$/.test(only)) {
  console.error('usage: npm run art:cards [-- <font>]   (art/drafts/font-<font>.font and its versions)');
  process.exit(1);
}
const fontFiles = (await readdir(path.join(root, 'art', 'drafts')))
  .filter((f) => /^font-.*\.font$/.test(f))
  .filter((f) => !only || f === `font-${only}.font` || f.startsWith(`font-${only}-`))
  .sort((a, b) => a.replace(/\.font$/, '').localeCompare(b.replace(/\.font$/, ''))); // font-b before font-b-v2
if (!fontFiles.length) {
  console.error(`no fonts: art/drafts/font-${only}.font`);
  process.exit(1);
}
const fonts: FontDef[] = [];
for (const f of fontFiles) {
  const font = parseFont(await readFile(path.join(root, 'art', 'drafts', f), 'utf8'), `art/drafts/${f}`);
  composeVietnamese(font);
  fonts.push(font);
}
const dish = await sheet('art/drafts/cards-dish.art');
const icons = await sheet('art/drafts/cards-icons.art');
const chicken = await sheet('art/chicken.art');
const auntie = await sheet('art/auntie.art');

// ── the scene under the cards ──────────────────────────────────────────────

/** A seeded random, so every picture has the same street. */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

function street(r: Raster, pal: Pal) {
  const rand = rng(3);
  for (let x = -10; x < W; ) {
    const w = 40 + Math.floor(rand() * 50);
    const h = 36 + Math.floor(rand() * 34);
    const y = GROUND_Y - h;
    r.rect(x, y, w - 2, h, pal.light);
    for (let wy = y + 6; wy < GROUND_Y - 14; wy += 14) for (let wx = x + 5; wx < x + w - 9; wx += 11) r.rect(wx, wy, 5, 6, pal.paper);
    if (rand() < 0.6) r.rect(x + 3, y + 18, w - 8, 1, pal.mid);
    x += w;
  }
  r.rect(0, GROUND_Y, W, 1, pal.ink);
  const rand2 = rng(9);
  for (let i = 0; i < 160; i++) r.rect(Math.floor(rand2() * W), GROUND_Y + 3 + Math.floor(rand2() * 10), 1 + Math.floor(rand2() * 2), 1, rand2() < 0.5 ? pal.ink : pal.mid);
  r.rect(0, GROUND_Y + 16, W, H - GROUND_Y - 16, pal.light);
}

/** A sprite placed by its pivot (feet) at (x, y). */
function actor(r: Raster, s: SheetDef, frame: string, x: number, y: number, flip = false) {
  r.sprite(s, frame, Math.round(x - (flip ? s.width - s.pivotX : s.pivotX)), Math.round(y - s.pivotY), { flip });
}

type SceneKind = 'luoc' | 'nuong' | 'vang' | 'boss' | 'banner-day' | 'banner-night';
const SCENES: { kind: SceneKind; label: string; night: boolean }[] = [
  { kind: 'luoc', label: 'Caught by the auntie (day): gà luộc', night: false },
  { kind: 'nuong', label: 'Caught by the husband (night): gà nướng', night: true },
  { kind: 'vang', label: 'Caught by Cậu Vàng (night, round 10): the longest title', night: true },
  { kind: 'boss', label: 'Boss card (night, after the slipper, while he walks in)', night: true },
  { kind: 'banner-day', label: 'Round banner, day (round 3)', night: false },
  { kind: 'banner-night', label: 'Round banner, night (round 10): the longest address', night: true },
];

/** `step` counts GIF frames; the characters animate on their own clock. */
function sceneBase(kind: SceneKind, pal: Pal, step: number): Raster {
  const r = new Raster(W, H, pal.paper);
  street(r, pal);
  const k = step % 4;
  if (kind === 'luoc') {
    // She holds the chicken up by the feet (fist at (35,25); its feet at (16,0)), drawn behind her.
    const ax = 170;
    const fistX = ax - auntie.pivotX + 35;
    const fistY = GROUND_Y - auntie.pivotY + 25;
    r.sprite(chicken, k % 2 ? 'grab2' : 'grab1', fistX - 16, fistY);
    actor(r, auntie, k % 2 ? 'hold2' : 'hold1', ax, GROUND_Y);
  } else if (kind === 'nuong' || kind === 'vang' || kind === 'boss') {
    actor(r, chicken, ['down1', 'down2', 'down3', 'down4'][k]!, kind === 'boss' ? 150 : 220, GROUND_Y);
  } else {
    actor(r, chicken, ['run1', 'run2', 'run3', 'run4'][k]!, 300, GROUND_Y);
    if (kind === 'banner-day') actor(r, auntie, ['run1', 'run2', 'run3', 'run4'][k]!, 70, GROUND_Y);
  }
  return r;
}

// ── shared pieces ──────────────────────────────────────────────────────────

const DISHES = {
  luoc: { title: 'GÀ LUỘC', anim: ['luoc1', 'luoc2'], round: 3, address: '123/4/5', deaths: 12 },
  nuong: { title: 'GÀ NƯỚNG', anim: ['nuong1', 'nuong2'], round: 8, address: '123/4/5/6/7/8/9/10', deaths: 31 },
  vang: { title: 'ĐỒ CHƠI CỦA CẬU VÀNG', anim: ['vang1', 'vang2'], round: 10, address: '123/4/5/6/7/8/9/10/11/12', deaths: 47 },
} as const;
type Dish = keyof typeof DISHES;
const HINT = 'PRESS ANY KEY TO GO AGAIN';

const width = (f: FontDef, s: string, scale = 1, track = 0) => renderText(f, s, track).adv * scale;
/** Room above the cap top for stacked marks, at 1×. */
const MARKS = 6;

/** Splits a title into lines that fit `max` px at `scale`: one line, else two at the best space. */
function fitLines(f: FontDef, s: string, scale: number, max: number, track = 0): string[] {
  if (width(f, s, scale, track) <= max) return [s];
  const words = s.split(' ');
  let best: string[] = [s];
  let bestW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const w = Math.max(width(f, a, scale, track), width(f, b, scale, track));
    if (w < bestW) {
      bestW = w;
      best = [a, b];
    }
  }
  return best;
}

/** Draws title lines centred from cap top y; returns the y under the last line's baseline. */
function title(r: Raster, f: FontDef, lines: string[], x: number, y: number, c: RGBA, scale: number, track = 0) {
  let yy = y;
  for (const [i, l] of lines.entries()) {
    if (i) yy += MARKS * scale;
    r.text(f, l, x, yy, c, { scale, align: 'center', track });
    yy += f.cap * scale + scale * 3;
  }
  return yy - scale * 3;
}

/** Text runs in different colours, right-aligned at x (the dino's "HI 00123 00045"). */
function runsRight(r: Raster, f: FontDef, runs: [string, RGBA][], x: number, y: number) {
  const ws = runs.map(([s]) => width(f, s) + f.space);
  let left = x - ws.reduce((a, b) => a + b, 0) + f.space;
  runs.forEach(([s, c], i) => {
    r.text(f, s, left, y, c);
    left += ws[i]!;
  });
}

function restartIconV1(r: Raster, cx: number, y: number, c: RGBA) {
  const R = 7;
  for (let yy = -R; yy <= R; yy++) {
    for (let xx = -R; xx <= R; xx++) {
      const d = Math.hypot(xx + 0.5, yy + 0.5);
      const a = (Math.atan2(yy + 0.5, xx + 0.5) * 180) / Math.PI;
      if (d >= R - 2.2 && d <= R && !(a > -80 && a < -15)) r.rect(cx + xx, y + R + yy, 1, 1, c);
    }
  }
  for (let k = 0; k < 4; k++) r.rect(cx + k - 1, y + 1 - 3 + k, 1, 7 - 2 * k, c);
}

/** The husband's portrait, a flat stand-in until he's drawn. */
function portrait(r: Raster, x: number, y: number) {
  const skin: RGBA = [0xc6, 0x8a, 0x5c, 255];
  const dark: RGBA = [0x9a, 0x64, 0x40, 255];
  const hair: RGBA = [0x2a, 0x1f, 0x24, 255];
  const green: RGBA = [0x2f, 0x8f, 0x46, 255];
  r.rect(x + 13, y + 4, 14, 14, skin);
  r.rect(x + 13, y + 3, 14, 3, hair);
  r.rect(x + 16, y + 10, 2, 1, hair);
  r.rect(x + 22, y + 10, 2, 1, hair);
  r.rect(x + 18, y + 15, 5, 1, dark);
  r.rect(x + 4, y + 20, 32, 20, skin);
  r.rect(x + 10, y + 26, 24, 14, skin);
  r.rect(x + 30, y + 14, 4, 14, green);
  r.rect(x + 31, y + 10, 2, 4, green);
}

// ── the card versions ──────────────────────────────────────────────────────

interface Ctx {
  r: Raster;
  f: FontDef;
  pal: Pal;
  /** The GIF frame being drawn. */
  step: number;
}

/** A GIF timeline: each step's length in hundredths of a second. */
type Timeline = number[];
const even = (n: number, cs: number): Timeline => Array.from({ length: n }, () => cs);

type Style = {
  id: string;
  name: string;
  about: string[];
  timeline(kind: SceneKind): Timeline;
  death(c: Ctx, d: Dish): void;
  boss(c: Ctx): void;
  banner(c: Ctx, round: number, address: string): void;
};

const BOSS_NAME = 'CHÚ BẢY';
const BOSS_TITLE = 'VUA NHẬU';
const nameSteps = [...BOSS_NAME].filter((ch) => ch !== ' ').length;

const STYLES: Style[] = [
  {
    id: '1',
    name: 'v1 · picked in round 1',
    about: ['Round 1\'s "Game over" card, as you picked it.'],
    timeline: () => even(4, 25),
    death({ r, f, pal, step }, d) {
      const info = DISHES[d];
      r.text(f, `ROUND ${info.round}  ·  DEATHS ${info.deaths}`, W - 8, 8, pal.ink, { align: 'right' });
      const lines = fitLines(f, info.title, 2, 300, 1);
      let y = 34 + (lines.length > 1 ? 0 : MARKS);
      y = title(r, f, lines, W / 2, y, pal.ink, 2, 1);
      y += 8;
      r.sprite(dish, info.anim[step % 2]!, W / 2 - 32, y);
      y += 40 + 6;
      restartIconV1(r, W / 2, y, pal.ink);
      y += 15 + 6;
      r.text(f, HINT, W / 2, y, pal.mid, { align: 'center' });
    },
    boss({ r, f, pal }) {
      portrait(r, W / 2 - 20, 22);
      let y = 22 + 40 + 6 + MARKS * 3;
      y = title(r, f, [BOSS_NAME], W / 2, y, pal.ink, 3, 1);
      r.text(f, BOSS_TITLE, W / 2, y + 10, pal.ink, { align: 'center', track: 2 });
    },
    banner({ r, f, pal, step }, round, address) {
      if (step === 1) return; // the blink
      r.text(f, `ROUND ${round}`, W - 8, 8 + MARKS, pal.ink, { align: 'right', scale: 2 });
      r.text(f, address, W - 8, 8 + MARKS + f.cap * 2 + 6, pal.ink, { align: 'right' });
    },
  },
  {
    id: '1v2',
    name: 'v2 · refined',
    about: [
      'The numbers top right work like the dino\'s "HI 00123 00045": grey labels, ink numbers, deaths padded to five digits.',
      'A drawn restart arrow with two-pixel strokes, the weight of the font. Steam keeps rising off the dish.',
      'The boss card loses the portrait (he\'s right there, walking in) and types his name out a letter at a time, then his title. Deadpan.',
      'The round banner blinks three times like the dino\'s score at every 100, holds, then fades.',
    ],
    timeline(kind) {
      if (kind === 'boss') return [40, ...even(nameSteps, 9), 30, 220];
      if (kind === 'banner-day' || kind === 'banner-night') return [12, 12, 12, 12, 12, 12, 160, 6, 6, 6, 60];
      return even(4, 25);
    },
    death({ r, f, pal, step }, d) {
      const info = DISHES[d];
      runsRight(
        r,
        f,
        [
          ['ROUND', pal.mid],
          [String(info.round), pal.ink],
          [' DEATHS', pal.mid],
          [String(info.deaths).padStart(5, '0'), pal.ink],
        ],
        W - 8,
        8,
      );
      const lines = fitLines(f, info.title, 2, 320, 1);
      let y = 22 + MARKS * 2;
      y = title(r, f, lines, W / 2, y, pal.ink, 2, 1);
      y += 9;
      r.sprite(dish, info.anim[step % 2]!, W / 2 - 32, y);
      y += 40 + 5;
      r.sprite(icons, 'restart', W / 2 - icons.pivotX, y, { map: (c) => (pal === NIGHT ? inv(c) : c) });
      y += icons.height + 6;
      r.text(f, HINT, W / 2, y, pal.mid, { align: 'center' });
    },
    boss({ r, f, pal, step }) {
      // Typed out a letter at a time (spaces are free), with the layout of the whole name.
      const shown = Math.max(0, Math.min(nameSteps, step));
      let n = 0;
      let text = '';
      for (const ch of BOSS_NAME) {
        if (ch !== ' ' && n++ >= shown) break;
        text += ch;
      }
      const scale = 3;
      const full = width(f, BOSS_NAME, scale, 1);
      const left = Math.round(W / 2 - full / 2);
      const y = 50 + MARKS * scale;
      if (text.trim()) r.text(f, text, left, y, pal.ink, { scale, track: 1 });
      if (step > nameSteps) r.text(f, BOSS_TITLE, W / 2, y + f.cap * scale + 12, pal.ink, { align: 'center', track: 2 });
    },
    banner({ r, f, pal, step }, round, address) {
      // On, off, on, off, on (the blink), hold, fade, gone.
      const a = [1, 0, 1, 0, 1, 0, 1, 0.66, 0.33, 0, 0][step] ?? 0;
      if (!a) return;
      const y = 12 + MARKS * 2;
      r.text(f, `ROUND ${round}`, W - 8, y, alpha(pal.ink, a), { align: 'right', scale: 2 });
      r.text(f, address, W - 8, y + f.cap * 2 + 6, alpha(pal.ink, a), { align: 'right' });
    },
  },
];

// ── output ─────────────────────────────────────────────────────────────────

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
let files = 0;
const save = async (name: string, data: Buffer) => {
  await writeFile(path.join(outDir, name), data);
  files++;
  return name;
};

function drawScene(style: Style, f: FontDef, kind: SceneKind, night: boolean, step: number) {
  const pal = night ? NIGHT : DAY;
  const r = sceneBase(kind, pal, step);
  const c: Ctx = { r, f, pal, step };
  if (kind === 'luoc' || kind === 'nuong' || kind === 'vang') style.death(c, kind);
  else if (kind === 'boss') style.boss(c);
  else if (kind === 'banner-day') style.banner(c, 3, '123/4/5');
  else style.banner(c, 10, '123/4/5/6/7/8/9/10/11/12');
  return r;
}

/** The frame to show in a still: the last one with everything on it. */
const stillStep = (style: Style, kind: SceneKind) => (kind === 'boss' ? style.timeline(kind).length - 1 : 0);

const shots: string[] = [];
for (const style of STYLES) {
  for (const f of fonts) {
    for (const s of SCENES) {
      const frames = style.timeline(s.kind).map((cs, i) => ({ rgba: drawScene(style, f, s.kind, s.night, i).scaled(SCENE_SCALE).data, delayCs: cs }));
      const name = await save(`${style.id}-${f.name}-${s.kind}.gif`, encodeGif(W * SCENE_SCALE, H * SCENE_SCALE, frames));
      if (process.env.CARDS_PNG) await save(`${style.id}-${f.name}-${s.kind}.png`, drawScene(style, f, s.kind, s.night, stillStep(style, s.kind)).scaled(3).png());
      shots.push(`<img class="shot s${style.id} f${f.name}" src="${name}" alt="${esc(`${style.name}, font ${f.name}: ${s.label}`)}" data-scene="${s.kind}">`);
    }
  }
}

// One still of each scene per version and font, for checking in a single image.
for (const f of fonts) {
  const sheetR = new Raster(W * STYLES.length + 4 * (STYLES.length - 1), H * SCENES.length + 4 * (SCENES.length - 1), [255, 255, 255, 255]);
  STYLES.forEach((style, si) =>
    SCENES.forEach((s, ki) => {
      const r = drawScene(style, f, s.kind, s.night, stillStep(style, s.kind));
      for (let y = 0; y < H; y++) sheetR.data.set(r.data.subarray(y * W * 4, (y + 1) * W * 4), ((ki * (H + 4) + y) * sheetR.w + si * (W + 4)) * 4);
    }),
  );
  await save(`contact-${f.name}.png`, sheetR.png());
}

// The fonts on their own: every letter, the Vietnamese letters, the game's lines, at 4×.
function samples(f: FontDef): string[] {
  const lower = f.glyphs.has('a');
  const out = ['ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  if (lower) out.push('abcdefghijklmnopqrstuvwxyz');
  out.push(`0123456789 .,:;!?'"-·/()×…`.split('').filter((c) => c === ' ' || f.glyphs.has(c)).join(''));
  const rows = (set: string[]) => [0, 23, 45].map((k, i) => set.slice(k, [23, 45, 67][i]).join(' '));
  out.push(...rows(VIETNAMESE_CAPITALS));
  if (lower) out.push(...rows(VIETNAMESE_LOWERCASE));
  out.push('GÀ LUỘC · GÀ NƯỚNG · ĐỒ CHƠI CỦA CẬU VÀNG', 'CHÚ BẢY · VUA NHẬU', 'ROUND 10 · 123/4/5/6/7/8/9/10/11/12', 'PRESS ANY KEY TO GO AGAIN · TAP TO SKIP');
  // The speech bubbles (src/view/speech-lines.ts), as written if the font has lowercase.
  const bubbles = ['Á à! Con gà này! · Đứng lại! · ĐỨNG LẠI!!! · Ông ơi!', 'Ợợợ… · Hự! · Trời ơi… · VÀNG ƠI!'];
  out.push(...(lower ? bubbles : bubbles.map((b) => b.toUpperCase())));
  return out;
}

const fontCells: string[] = [];
for (const f of fonts) {
  const lines = samples(f);
  const lh = f.cap + 10;
  const big = ['GÀ LUỘC', 'CHÚ BẢY'];
  const wMax = Math.max(...lines.map((s) => width(f, s)), ...big.map((s) => width(f, s, 2))) + 16;
  const r = new Raster(wMax, 8 + MARKS + lines.length * lh + 2 * ((f.cap + MARKS) * 2 + 10) + 8, DAY.paper);
  let y = 8 + MARKS;
  for (const s of lines) {
    r.text(f, s, 8, y, DAY.ink);
    y += lh;
  }
  for (const s of big) {
    y += MARKS * 2;
    r.text(f, s, 8, y, DAY.ink, { scale: 2 });
    y += f.cap * 2 + 10;
  }
  const name = await save(`font-${f.name}.png`, r.scaled(4).png());
  const [head, ...rest] = f.caption.length ? f.caption : [f.name];
  const vn = [...VIETNAMESE_CAPITALS, ...VIETNAMESE_LOWERCASE].filter((c) => f.glyphs.has(c)).length;
  fontCells.push(`<section class="card"><h2>${esc(head ?? f.name)}</h2>${rest.map((l) => `<p>${esc(l)}</p>`).join('')}
  <p class="meta">capitals ${f.cap} px tall · ${f.glyphs.size} characters (${vn} Vietnamese letters built from ${f.marks.size} marks) · ${esc(path.basename(f.file))}</p>
  <img src="${name}" alt="font ${esc(f.name)}"></section>`);
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
}

const combos = STYLES.flatMap((s) => fonts.map((f) => `#s${s.id}:checked ~ #f${f.name}:checked ~ main img.s${s.id}.f${f.name}`));
const last = <T,>(a: T[]) => a.length - 1;
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Font and cards · art review · Mất Mạng</title>
<style>
  body { margin: 0; padding: 24px 28px 60px; background: #fff; color: #444; font: 15px/1.45 ui-monospace, Menlo, monospace; }
  h1 { font-size: 20px; margin: 0 0 4px; color: #222; }
  h2 { font-size: 17px; margin: 30px 0 6px; color: #222; }
  .sub { color: #888; margin: 0 0 14px; max-width: 980px; }
  .card { border: 1px solid #e6e6e6; border-radius: 8px; padding: 16px 18px; margin-top: 18px; }
  .card h2 { margin: 0 0 6px; }
  .card p { margin: 0 0 3px; color: #666; max-width: 980px; }
  .card p.meta { color: #999; font-size: 13px; margin: 6px 0 10px; }
  img { display: block; image-rendering: pixelated; max-width: 100%; }
  .pick { position: sticky; top: 0; background: #fff; padding: 10px 0; border-bottom: 1px solid #eee; z-index: 1; }
  input[type=radio] { display: none; }
  .pick label { display: inline-block; margin: 3px 6px 3px 0; padding: 3px 10px; border: 1px solid #ddd; border-radius: 14px; cursor: pointer; user-select: none; }
  .pick span { display: inline-block; width: 96px; color: #999; }
  .about { display: none; color: #666; max-width: 980px; margin: 14px 0 0; }
  main img.shot { display: none; margin: 18px 0 4px; border-radius: 3px; }
  ${combos.join(',\n  ')} { display: block; }
  ${STYLES.map((s) => `#s${s.id}:checked ~ .about.s${s.id}`).join(', ')} { display: block; }
  ${[...STYLES.map((s) => `#s${s.id}:checked ~ .pick label[for=s${s.id}]`), ...fonts.map((f) => `#f${f.name}:checked ~ .pick label[for=f${f.name}]`)].join(', ')} { background: #222; color: #fff; border-color: #222; }
</style>
</head>
<body>
<h1>Pixel font and "Game over" cards · art review</h1>
<p class="sub">Generated by npm run art:cards${only ? ` -- ${esc(only)}` : ''} from art/drafts/font-*.font, cards-dish.art and cards-icons.art. Scenes are at 2× (the phone is 4×). The dishes are a first pass; the dog is a stand-in until Cậu Vàng is picked.</p>
${STYLES.map((s, i) => `<input type="radio" name="s" id="s${s.id}"${i === last(STYLES) ? ' checked' : ''}>`).join('\n')}
${fonts.map((f, i) => `<input type="radio" name="f" id="f${f.name}"${i === last(fonts) ? ' checked' : ''}>`).join('\n')}
<div class="pick">
<span>card</span>${STYLES.map((s) => `<label for="s${s.id}">${esc(s.name)}</label>`).join('')}
<br><span>font</span>${fonts.map((f) => `<label for="f${f.name}">${esc(f.name === 'b' ? 'B v1' : f.name.toUpperCase().replace('-', ' '))}</label>`).join('')}
</div>
${STYLES.map((s) => `<div class="about s${s.id}"><b>${esc(s.name)}</b>${s.about.map((a) => `<br>· ${esc(a)}`).join('')}</div>`).join('\n')}
<main>
${SCENES.map((s) => `<h2>${esc(s.label)}</h2>\n${shots.filter((x) => x.includes(`data-scene="${s.kind}"`)).join('\n')}`).join('\n')}
</main>
<h2>The font (4×)</h2>
${fontCells.slice().reverse().join('\n')}
</body>
</html>
`;
await save('index.html', Buffer.from(html));
console.log(`fonts:  ${fonts.map((f) => `${f.name} (${f.glyphs.size} characters)`).join(', ')}`);
console.log(`page:   ${path.relative(root, path.join(outDir, 'index.html'))}  (${files} files)`);
