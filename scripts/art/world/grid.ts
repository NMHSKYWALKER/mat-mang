// A tiny pixel canvas for drawing the grey world in code: houses, ground, the road, the truck.
// Each pixel is one palette character ('.' is transparent), so a Grid turns straight into the
// rows of an art/*.art frame. Hand-drawn pieces go in as stamps (rows of characters).

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const T = '.';

/** 4×4 ordered (Bayer) dither thresholds, 0–15. */
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Is (x, y) inked in an ordered dither of `level` (0 = none, 1 = all)? Fixed to the canvas, so neighbouring fills line up. */
export function bayer(x: number, y: number, level: number): boolean {
  const row = BAYER[((y % 4) + 4) % 4]!;
  return (row[((x % 4) + 4) % 4]! + 0.5) / 16 < level;
}

/** Small deterministic random numbers, so a drawing comes out the same every time. */
export function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export class Grid {
  readonly w: number;
  readonly h: number;
  readonly px: string[];

  constructor(w: number, h: number, fill = T) {
    this.w = w;
    this.h = h;
    this.px = new Array<string>(w * h).fill(fill);
  }

  static from(rows: string[]): Grid {
    const g = new Grid(Math.max(...rows.map((r) => [...r].length)), rows.length);
    g.stamp(0, 0, rows);
    return g;
  }

  inside(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  get(x: number, y: number): string {
    return this.inside(x, y) ? this.px[y * this.w + x]! : T;
  }

  set(x: number, y: number, c: string) {
    x = Math.round(x);
    y = Math.round(y);
    if (this.inside(x, y)) this.px[y * this.w + x] = c;
    return this;
  }

  rect(x: number, y: number, w: number, h: number, c: string) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
    return this;
  }

  /** A 1 px frame. */
  box(x: number, y: number, w: number, h: number, c: string) {
    this.hline(x, x + w - 1, y, c).hline(x, x + w - 1, y + h - 1, c);
    this.vline(x, y, y + h - 1, c).vline(x + w - 1, y, y + h - 1, c);
    return this;
  }

  hline(x0: number, x1: number, y: number, c: string) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, c);
    return this;
  }

  vline(x: number, y0: number, y1: number, c: string) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) this.set(x, y, c);
    return this;
  }

  /** Every `step` px along a row (dashes, railings). */
  dots(x0: number, x1: number, y: number, step: number, c: string) {
    for (let x = x0; x <= x1; x += step) this.set(x, y, c);
    return this;
  }

  line(x0: number, y0: number, x1: number, y1: number, c: string) {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
    return this;
  }

  /** A hanging cable from (x0, y0) to (x1, y1) that sags `sag` px in the middle. */
  sag(x0: number, y0: number, x1: number, y1: number, sag: number, c: string) {
    const n = Math.max(1, Math.abs(x1 - x0));
    let px = x0;
    let py = y0;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = Math.round(x0 + (x1 - x0) * t);
      const y = Math.round(y0 + (y1 - y0) * t + sag * 4 * t * (1 - t));
      this.line(px, py, x, y, c);
      px = x;
      py = y;
    }
    return this;
  }

  /** A filled polygon (pixel centres inside it, even-odd), points as [x, y] pairs. */
  poly(points: Array<[number, number]>, c: string) {
    const ys = points.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const cy = y + 0.5;
      const xs: number[] = [];
      points.forEach(([x0, y0], i) => {
        const [x1, y1] = points[(i + 1) % points.length]!;
        if ((y0 <= cy && y1 > cy) || (y1 <= cy && y0 > cy)) xs.push(x0 + ((cy - y0) / (y1 - y0)) * (x1 - x0));
      });
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        for (let x = Math.ceil(xs[i]! - 0.5); x + 0.5 <= xs[i + 1]!; x++) this.set(x, y, c);
      }
    }
    return this;
  }

  /** A filled ellipse inside the box (x, y, w, h). */
  oval(x: number, y: number, w: number, h: number, c: string) {
    const rx = w / 2;
    const ry = h / 2;
    const cx = x + rx - 0.5;
    const cy = y + ry - 0.5;
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        const nx = (xx - cx) / rx;
        const ny = (yy - cy) / ry;
        if (nx * nx + ny * ny <= 1.0) this.set(xx, yy, c);
      }
    }
    return this;
  }

  /** The 1 px rim of an ellipse inside the box (x, y, w, h). */
  ring(x: number, y: number, w: number, h: number, c: string) {
    const inside = new Grid(w, h);
    inside.oval(0, 0, w, h, 'x');
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        if (inside.get(xx, yy) !== 'x') continue;
        const edge = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dx, dy]) => inside.get(xx + dx!, yy + dy!) !== 'x');
        if (edge) this.set(x + xx, y + yy, c);
      }
    }
    return this;
  }

  /** Ordered dither: inks `c` over the box at `level` (0–1), leaving the rest as it was. */
  dither(x: number, y: number, w: number, h: number, c: string, level: number) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (bayer(xx, yy, level)) this.set(xx, yy, c);
    return this;
  }

  /** Draws rows of characters at (x, y). '.' and ' ' are see-through. `flip` mirrors them. */
  stamp(x: number, y: number, rows: string[], flip = false) {
    rows.forEach((row, dy) => {
      const chars = [...row];
      chars.forEach((ch, dx) => {
        if (ch === T || ch === ' ') return;
        this.set(x + (flip ? chars.length - 1 - dx : dx), y + dy, ch);
      });
    });
    return this;
  }

  /** Copies another grid in (its '.' pixels are see-through). */
  blit(g: Grid, x: number, y: number) {
    for (let yy = 0; yy < g.h; yy++) for (let xx = 0; xx < g.w; xx++) {
      const ch = g.get(xx, yy);
      if (ch !== T) this.set(x + xx, y + yy, ch);
    }
    return this;
  }

  /** Changes every pixel for which `fn` returns a character. */
  map(fn: (ch: string, x: number, y: number) => string | undefined) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const next = fn(this.get(x, y), x, y);
      if (next !== undefined) this.px[y * this.w + x] = next;
    }
    return this;
  }

  /** Swaps one colour for another. */
  swap(from: string, to: string) {
    return this.map((ch) => (ch === from ? to : undefined));
  }

  /** Puts a 1 px `c` border around everything that isn't see-through (4-way, or 8-way with `corners`). */
  outline(c: string, corners = false) {
    const src = this.clone();
    const n = corners
      ? [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ]
      : [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (src.get(x, y) !== T) continue;
      if (n.some(([dx, dy]) => src.get(x + dx!, y + dy!) !== T)) this.set(x, y, c);
    }
    return this;
  }

  clone(): Grid {
    const g = new Grid(this.w, this.h);
    this.px.forEach((p, i) => (g.px[i] = p));
    return g;
  }

  /** A copy of the box (x, y, w, h). */
  crop(x: number, y: number, w: number, h: number): Grid {
    const g = new Grid(w, h);
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) g.set(xx, yy, this.get(x + xx, y + yy));
    return g;
  }

  flipX(): Grid {
    const g = new Grid(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) g.set(this.w - 1 - x, y, this.get(x, y));
    return g;
  }

  rows(): string[] {
    const out: string[] = [];
    for (let y = 0; y < this.h; y++) out.push(this.px.slice(y * this.w, (y + 1) * this.w).join(''));
    return out;
  }
}

export interface SheetOut {
  /** The comment lines at the top: the first is the title on the review page. */
  caption: string[];
  name: string;
  /** Frames, all the same size. */
  frames: Array<[string, Grid]>;
  /** Anchor in px from the top-left (default: bottom centre). */
  pivot?: [number, number];
  /** Local colours, `{ K: '#2a1f24' }`. */
  palette?: Record<string, string>;
  /** `anim` lines without the word "anim", e.g. 'spin a b c fps 8 loop'. */
  anims?: string[];
}

/** Writes an .art sheet. Returns its path. */
export async function writeSheet(file: string, s: SheetOut): Promise<string> {
  const first = s.frames[0]?.[1];
  if (!first) throw new Error(`${s.name}: no frames`);
  for (const [n, g] of s.frames) {
    if (g.w !== first.w || g.h !== first.h) throw new Error(`${s.name}/${n}: ${g.w}×${g.h}, expected ${first.w}×${first.h}`);
  }
  const lines: string[] = [];
  for (const c of s.caption) lines.push(`// ${c}`.trimEnd());
  lines.push(`sheet ${s.name}`, `size ${first.w} ${first.h}`);
  if (s.pivot) lines.push(`pivot ${s.pivot[0]} ${s.pivot[1]}`);
  if (s.palette && Object.keys(s.palette).length) {
    lines.push('palette');
    for (const [k, v] of Object.entries(s.palette)) lines.push(`  ${k} ${v}`);
  }
  for (const [n, g] of s.frames) {
    lines.push('', `frame ${n}`, ...g.rows());
  }
  if (s.anims?.length) lines.push('', ...s.anims.map((a) => `anim ${a}`));
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, lines.join('\n') + '\n');
  return file;
}
