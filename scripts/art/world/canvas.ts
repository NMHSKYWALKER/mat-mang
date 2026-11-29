// Drawing helpers for the grey world's review pages (review.ts, review-set.ts): a small RGBA
// raster, painting .art frames by their pivot, tiling strips, GIF and PNG output.

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';
import { encodeGif, type GifFrame } from '../gif.ts';
import { parsePalette, parseSheet, type RGBA, type SheetDef } from '../parse.ts';

export type { RGBA, SheetDef };
export const W = 480;
export const H = 270;
export const GROUND_Y = 206;
export const PAPER: RGBA = [0xf7, 0xf7, 0xf7, 255];
export const RED: RGBA = [230, 40, 40, 255];

const root = process.cwd();
const globalPalette = parsePalette(await readFile(path.join(root, 'art', 'palette.art'), 'utf8'), 'art/palette.art');

export async function load(file: string): Promise<SheetDef> {
  return parseSheet(await readFile(file, 'utf8'), path.relative(root, file), globalPalette);
}

/** The comment lines at the top of an .art file. */
export async function caption(file: string): Promise<string[]> {
  const out: string[] = [];
  for (const line of (await readFile(file, 'utf8')).split(/\r?\n/)) {
    const m = /^\/\/ ?(.*)$/.exec(line.trim());
    if (!m) break;
    out.push(m[1] ?? '');
  }
  return out;
}

export class Raster {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;
  constructor(w: number, h: number, bg: RGBA = PAPER) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
    this.fill(0, 0, w, h, bg);
  }
  fill(x: number, y: number, w: number, h: number, c: RGBA) {
    for (let yy = Math.max(0, y); yy < Math.min(this.h, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(this.w, x + w); xx++) this.put(xx, yy, c);
    }
  }
  put(x: number, y: number, c: RGBA) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const a = c[3] / 255;
    for (let k = 0; k < 3; k++) this.data[i + k] = Math.round((c[k] ?? 0) * a + (this.data[i + k] ?? 0) * (1 - a));
    this.data[i + 3] = 255;
  }
  /** Inverts the colours in a box (the night camera). */
  invert(x = 0, y = 0, w = this.w, h = this.h) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = (yy * this.w + xx) * 4;
      for (let k = 0; k < 3; k++) this.data[i + k] = 255 - (this.data[i + k] ?? 0);
    }
  }
  scaled(s: number): Raster {
    const r = new Raster(this.w * s, this.h * s);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      const src = (Math.floor(y / s) * this.w + Math.floor(x / s)) * 4;
      r.data.set(this.data.subarray(src, src + 4), (y * r.w + x) * 4);
    }
    return r;
  }
  blit(src: Raster, x: number, y: number) {
    for (let yy = 0; yy < src.h; yy++) for (let xx = 0; xx < src.w; xx++) {
      const i = (yy * src.w + xx) * 4;
      this.put(x + xx, y + yy, [src.data[i]!, src.data[i + 1]!, src.data[i + 2]!, 255]);
    }
  }
  png(): Buffer {
    const png = new PNG({ width: this.w, height: this.h });
    png.data.set(this.data);
    return PNG.sync.write(png, { colorType: 6 });
  }
}

/** Draws a frame with its pivot at (x, y). */
export function paint(r: Raster, sheet: SheetDef | undefined | null, frame: string, x: number, y: number, opts: { flip?: boolean; scale?: number } = {}) {
  if (!sheet) return;
  const f = sheet.frames.find((fr) => fr.name === frame) ?? sheet.frames[0];
  if (!f) return;
  const s = opts.scale ?? 1;
  const ox = Math.round(x - (opts.flip ? sheet.width - sheet.pivotX : sheet.pivotX) * s);
  const oy = Math.round(y - sheet.pivotY * s);
  f.pixels.forEach((ch, i) => {
    if (ch === '.') return;
    const c = sheet.palette.get(ch);
    if (!c) return;
    let px = i % sheet.width;
    if (opts.flip) px = sheet.width - 1 - px;
    const py = Math.floor(i / sheet.width);
    if (s === 1) r.put(ox + px, oy + py, c);
    else r.fill(ox + px * s, oy + py * s, s, s, c);
  });
}

/** The frame of an animation at time t (s). */
export function animFrame(sheet: SheetDef, anim: string, t: number): string {
  const a = sheet.anims.find((an) => an.name === anim);
  if (!a) return sheet.frames[0]!.name;
  const i = Math.floor(t * a.fps);
  return a.frames[a.loop ? i % a.frames.length : Math.min(i, a.frames.length - 1)]!;
}

export function drawTiled(r: Raster, sheet: SheetDef | undefined, frame: string, scroll: number, y: number) {
  if (!sheet) return;
  const w = sheet.width;
  const off = -(((Math.round(scroll) % w) + w) % w);
  for (let x = off; x < W; x += w) paint(r, sheet, frame, x + sheet.pivotX, y);
}


/** A see-through raster (alpha 0 until something is painted on it). */
export function blank(w: number, h: number): Raster {
  const r = new Raster(w, h);
  r.data.fill(0);
  return r;
}

/** A 1 px red frame: a hitbox. */
export function hitbox(r: Raster, x: number, top: number, w: number, bottom: number) {
  top = Math.max(0, top);
  r.fill(x, top, w, 1, RED);
  r.fill(x, bottom - 1, w, 1, RED);
  r.fill(x, top, 1, bottom - top, RED);
  r.fill(x + w - 1, top, 1, bottom - top, RED);
}

export function gif(frames: Raster[], delayCs: number): Buffer {
  const fr: GifFrame[] = frames.map((f) => ({ rgba: f.data, delayCs }));
  return encodeGif(frames[0]!.w, frames[0]!.h, fr);
}

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
