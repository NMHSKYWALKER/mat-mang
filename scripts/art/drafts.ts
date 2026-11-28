// Review page for drafts and work in progress: art/drafts/<name>.art and <name>-*.art
//
//   npm run art:drafts -- chicken      → every chicken-*.art draft, side by side
//   npm run art:drafts -- chicken-b    → chicken-b.art and its versions (chicken-b-v2.art, …)
//
// Writes art-preview/drafts/<name>/index.html. Animations are GIFs and frames are PNGs, so the page
// works in any browser (or Quick Look) without JavaScript; night and slow motion are CSS toggles.
// Drafts live outside art/*.art, so they never reach the game's sprite atlas.
// The `// ` comment lines at the top of a draft file become its caption.
//
// Night: grey art is colour-inverted like the rest of the world. Art with real colours in it keeps
// its colours (the game will draw it outside the inversion).

import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';
import { parsePalette, parseSheet, type AnimDef, type RGBA, type SheetDef } from './parse.ts';
import { encodeGif, type GifFrame } from './gif.ts';

const DAY_BG: RGBA = [0xf7, 0xf7, 0xf7, 255];
const NIGHT_BG: RGBA = [0x08, 0x08, 0x08, 255];
const GROUND: RGBA = [0x53, 0x53, 0x53, 255];
const ANIM_SCALE = 8;
const LINEUP_SCALE = 4;
const FRAME_SCALE = 10;

type Mode = 'day' | 'night';

const root = process.cwd();
const arg = process.argv[2];
if (!arg || !/^[a-z0-9_-]+$/.test(arg)) {
  console.error('usage: npm run art:drafts -- <name>   (reads art/drafts/<name>.art and <name>-*.art)');
  process.exit(1);
}

const draftDir = path.join(root, 'art', 'drafts');
const outDir = path.join(root, 'art-preview', 'drafts', arg);
const globalPalette = parsePalette(await readFile(path.join(root, 'art', 'palette.art'), 'utf8'), 'art/palette.art');
const files = (await readdir(draftDir))
  .filter((f) => f === `${arg}.art` || (f.startsWith(`${arg}-`) && f.endsWith('.art')))
  .sort((a, b) => Number(b === `${arg}.art`) - Number(a === `${arg}.art`) || a.localeCompare(b)); // the base sheet first
if (!files.length) {
  console.error(`no drafts: art/drafts/${arg}.art or ${arg}-*.art`);
  process.exit(1);
}

interface Draft {
  sheet: SheetDef;
  caption: string[];
  colour: boolean;
}

const drafts: Draft[] = [];
for (const f of files) {
  const text = await readFile(path.join(draftDir, f), 'utf8');
  try {
    const sheet = parseSheet(text, `art/drafts/${f}`, globalPalette);
    const caption: string[] = [];
    for (const line of text.split(/\r?\n/)) {
      const m = /^\/\/ ?(.*)$/.exec(line.trim());
      if (!m) break;
      caption.push(m[1] ?? '');
    }
    drafts.push({ sheet, caption, colour: usesColour(sheet) });
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

function usesColour(sheet: SheetDef): boolean {
  const used = new Set(sheet.frames.flatMap((f) => f.pixels));
  return [...used].some((ch) => {
    const c = sheet.palette.get(ch);
    return !!c && Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) > 24;
  });
}

// ── raster helpers ──────────────────────────────────────────────────────────

class Raster {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;
  constructor(w: number, h: number, bg: RGBA) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
    this.rect(0, 0, w, h, bg);
  }
  rect(x: number, y: number, w: number, h: number, c: RGBA) {
    for (let yy = Math.max(0, y); yy < Math.min(this.h, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(this.w, x + w); xx++) {
        const i = (yy * this.w + xx) * 4;
        const a = c[3] / 255;
        for (let k = 0; k < 3; k++) this.data[i + k] = Math.round((c[k] ?? 0) * a + (this.data[i + k] ?? 0) * (1 - a));
        this.data[i + 3] = 255;
      }
    }
  }
  png(): Buffer {
    const png = new PNG({ width: this.w, height: this.h });
    png.data.set(this.data);
    return PNG.sync.write(png, { colorType: 6 });
  }
}

function paint(r: Raster, d: Draft, frameName: string, ox: number, oy: number, scale: number, mode: Mode) {
  const frame = d.sheet.frames.find((f) => f.name === frameName);
  if (!frame) return;
  frame.pixels.forEach((ch, i) => {
    let c = d.sheet.palette.get(ch);
    if (!c || ch === '.') return;
    if (mode === 'night' && !d.colour) c = [255 - c[0], 255 - c[1], 255 - c[2], c[3]];
    r.rect(ox + (i % d.sheet.width) * scale, oy + Math.floor(i / d.sheet.width) * scale, scale, scale, c);
  });
}

// ── animation timing ───────────────────────────────────────────────────────

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** Samples several animations on one clock: returns [frame names per animation, delay in ms] steps. */
function timeline(anims: AnimDef[]): { names: string[]; ms: number }[] {
  const frameMs = anims.map((a) => Math.round(1000 / a.fps));
  const cycle = anims.map((a, i) => (frameMs[i] ?? 100) * a.frames.length + (a.loop ? 0 : 800));
  const step = frameMs.reduce((g, v) => gcd(g, v));
  let total = cycle.reduce((l, v) => (l * v) / gcd(l, v));
  if (total > 20000) total = Math.max(...cycle);
  const steps: { names: string[]; ms: number }[] = [];
  for (let t = 0; t < total; t += step) {
    const names = anims.map((a, i) => {
      const local = t % (cycle[i] ?? 1);
      const idx = Math.min(Math.floor(local / (frameMs[i] ?? 100)), a.frames.length - 1);
      return a.frames[idx] ?? '';
    });
    const prev = steps.at(-1);
    if (prev && prev.names.join() === names.join()) prev.ms += step;
    else steps.push({ names, ms: step });
  }
  return steps;
}

// ── outputs ─────────────────────────────────────────────────────────────────

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
const written: string[] = [];
const save = async (name: string, data: Buffer) => {
  await writeFile(path.join(outDir, name), data);
  written.push(name);
  return name;
};

/** Four GIFs (day/night × normal/slow) of one scene drawn by `draw` at each timeline step. */
async function gifSet(base: string, w: number, h: number, anims: AnimDef[], draw: (r: Raster, names: string[], mode: Mode) => void) {
  const steps = timeline(anims);
  const out: Record<string, string> = {};
  for (const mode of ['day', 'night'] as const) {
    const frames = steps.map((s) => {
      const r = new Raster(w, h, mode === 'day' ? DAY_BG : NIGHT_BG);
      draw(r, s.names, mode);
      return { rgba: r.data, delayCs: s.ms / 10 };
    });
    for (const slow of [false, true]) {
      const fr: GifFrame[] = frames.map((f) => ({ rgba: f.rgba, delayCs: f.delayCs * (slow ? 4 : 1) }));
      const name = `${base}-${mode}${slow ? '-slow' : ''}.gif`;
      out[`${mode === 'day' ? 'd' : 'k'} ${slow ? 's' : 'n'}`] = await save(name, encodeGif(w, h, fr));
    }
  }
  return out;
}

const imgSet = (set: Record<string, string>, alt: string) =>
  Object.entries(set)
    .map(([cls, src]) => `<img class="anim ${cls}" src="${src}" alt="${esc(alt)}">`)
    .join('');

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

// Lineup: every draft's run (or first) animation on one ground line, at phone size. For other
// characters, the game's chicken runs at the right end for scale.
const lineupDrafts = [...drafts];
const withChicken = !arg.startsWith('chicken');
if (withChicken) {
  const sheet = parseSheet(await readFile(path.join(root, 'art', 'chicken.art'), 'utf8'), 'art/chicken.art', globalPalette);
  lineupDrafts.push({ sheet, caption: [], colour: usesColour(sheet) });
}
const lineupAnims = lineupDrafts.map((d) => d.sheet.anims.find((a) => a.name === 'run') ?? d.sheet.anims[0]).filter((a): a is AnimDef => !!a);
const gap = 14 * LINEUP_SCALE;
const groundY = Math.max(...lineupDrafts.map((d) => d.sheet.pivotY)) * LINEUP_SCALE + 3 * LINEUP_SCALE;
const lineupW = lineupDrafts.reduce((s, d) => s + d.sheet.width * LINEUP_SCALE + gap, gap);
const lineupH = groundY + 4 * LINEUP_SCALE;
const lineup = await gifSet('lineup', lineupW, lineupH, lineupAnims, (r, names, mode) => {
  let x = gap;
  lineupDrafts.forEach((d, i) => {
    paint(r, d, names[i] ?? '', x, groundY - d.sheet.pivotY * LINEUP_SCALE, LINEUP_SCALE, mode);
    x += d.sheet.width * LINEUP_SCALE + gap;
  });
  const g: RGBA = mode === 'day' ? GROUND : [255 - GROUND[0], 255 - GROUND[1], 255 - GROUND[2], 255];
  r.rect(0, groundY, lineupW, LINEUP_SCALE, g);
});

const cards: string[] = [];
for (const d of drafts) {
  const { sheet } = d;
  const pad = 2 * ANIM_SCALE;
  const animCells: string[] = [];
  for (const a of sheet.anims) {
    const set = await gifSet(`${sheet.name}-${a.name}`, sheet.width * ANIM_SCALE + pad * 2, sheet.height * ANIM_SCALE + pad * 2, [a], (r, names, mode) =>
      paint(r, d, names[0] ?? '', pad, pad, ANIM_SCALE, mode),
    );
    animCells.push(`<figure>${imgSet(set, `${sheet.name} ${a.name}`)}<figcaption>${esc(a.name)} · ${a.fps} fps${a.loop ? '' : ' · once'}</figcaption></figure>`);
  }

  const frameCells: string[] = [];
  for (const f of sheet.frames) {
    const s = FRAME_SCALE;
    const r = new Raster(sheet.width * s, sheet.height * s + 6, [255, 255, 255, 255]);
    for (let y = 0; y < sheet.height; y++) {
      for (let x = 0; x < sheet.width; x++) r.rect(x * s, y * s, s, s, (x + y) % 2 ? [228, 228, 228, 255] : [240, 240, 240, 255]);
    }
    paint(r, d, f.name, 0, 0, s, 'day');
    r.rect(Math.round(sheet.pivotX * s) - 5, sheet.height * s + 2, 10, 3, [220, 40, 40, 255]);
    const name = await save(`${sheet.name}-frame-${f.name}.png`, r.png());
    frameCells.push(`<figure><img src="${name}" alt="${esc(f.name)}"><figcaption>${esc(f.name)}</figcaption></figure>`);
  }

  // A strip of every frame at 8× / 4× day / 4× night, for checking the art in one image.
  {
    const big = 8;
    const cellW = sheet.width * big + 12;
    const r = new Raster(sheet.frames.length * cellW + 12, 36 + sheet.height * (big + 4) + 4, [255, 255, 255, 255]);
    sheet.frames.forEach((f, i) => {
      const x = 12 + i * cellW;
      for (let yy = 0; yy < sheet.height; yy++) for (let xx = 0; xx < sheet.width; xx++) r.rect(x + xx * big, 12 + yy * big, big, big, (xx + yy) % 2 ? [228, 228, 228, 255] : [240, 240, 240, 255]);
      paint(r, d, f.name, x, 12, big, 'day');
      const y2 = 24 + sheet.height * big;
      r.rect(x - 4, y2 - 4, sheet.width * 4 + 8, sheet.height * 4 + 8, DAY_BG);
      paint(r, d, f.name, x, y2, 4, 'day');
      r.rect(x + sheet.width * 4 + 8, y2 - 4, sheet.width * 4 + 8, sheet.height * 4 + 8, NIGHT_BG);
      paint(r, d, f.name, x + sheet.width * 4 + 12, y2, 4, 'night');
    });
    await save(`${sheet.name}-strip.png`, r.png());
  }

  const [title, ...rest] = d.caption.length ? d.caption : [sheet.name];
  cards.push(`<section class="card">
  <h2>${esc(title ?? sheet.name)}</h2>
  ${rest.map((l) => `<p>${esc(l)}</p>`).join('\n  ')}
  <p class="meta">${sheet.width}×${sheet.height} px · ${sheet.frames.length} frames · ${esc(path.basename(sheet.file))}${d.colour ? ' · keeps its colours at night' : ''}</p>
  <h3>Animations (8×)</h3>
  <div class="row">${animCells.join('')}</div>
  <h3>Frames (10×, red mark = feet anchor)</h3>
  <div class="row">${frameCells.join('')}</div>
</section>`);
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(arg)} · art review · Mất Mạng</title>
<style>
  body { margin: 0; padding: 24px 28px 60px; background: #fff; color: #444; font: 15px/1.45 ui-monospace, Menlo, monospace; }
  h1 { font-size: 20px; margin: 0 0 4px; color: #222; }
  .sub { color: #888; margin: 0 0 14px; }
  .tog { margin: 0 4px 18px 0; vertical-align: middle; }
  label { margin-right: 18px; cursor: pointer; user-select: none; vertical-align: middle; }
  main h3 { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #999; margin: 18px 0 8px; font-weight: normal; }
  .card { border: 1px solid #e6e6e6; border-radius: 8px; padding: 16px 18px; margin-top: 22px; }
  .card h2 { margin: 0 0 6px; font-size: 18px; color: #222; }
  .card p { margin: 0 0 3px; color: #666; }
  .card p.meta { color: #999; font-size: 13px; margin-top: 6px; }
  .row { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-end; }
  figure { margin: 0; text-align: center; }
  figcaption { font-size: 12px; color: #888; margin-top: 4px; }
  img { display: block; border-radius: 3px; image-rendering: pixelated; }
  img.anim { display: none; }
  #night:not(:checked) ~ #slow:not(:checked) ~ main img.d.n,
  #night:not(:checked) ~ #slow:checked ~ main img.d.s,
  #night:checked ~ #slow:not(:checked) ~ main img.k.n,
  #night:checked ~ #slow:checked ~ main img.k.s { display: block; }
</style>
</head>
<body>
<h1>${esc(arg)} · art review</h1>
<p class="sub">Generated by npm run art:drafts -- ${esc(arg)} from art/drafts/. Animations are GIFs, so they play in any browser.</p>
<input type="checkbox" id="night" class="tog"><label for="night">night</label>
<input type="checkbox" id="slow" class="tog"><label for="slow">slow motion (¼ speed)</label>
<main>
  <h3>Actual size on a phone (4× of the 480×270 game), running${withChicken ? ' · the game\'s chicken on the right, for scale' : ''}</h3>
  ${imgSet(lineup, 'all drafts running')}
  ${cards.join('\n')}
</main>
</body>
</html>
`;
await save('index.html', Buffer.from(html));
console.log(`drafts: ${drafts.map((d) => d.sheet.name + (d.colour ? ' (colour)' : '')).join(', ')}`);
console.log(`page:   ${path.relative(root, path.join(outDir, 'index.html'))}  (${written.length} files)`);
