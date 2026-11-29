// A tiny RGBA canvas for review pages: rectangles, sprite frames and pixel-font text, saved as PNG.

import { PNG } from 'pngjs';
import type { RGBA, SheetDef } from './parse.ts';
import { renderText, type FontDef, type TextBitmap } from './font.ts';

export class Raster {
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

  /** A 1-px outline. */
  frame(x: number, y: number, w: number, h: number, c: RGBA, t = 1) {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }

  /** One frame of a sheet with its top-left at (x, y). `map` can swap colours (night). */
  sprite(sheet: SheetDef, frameName: string, x: number, y: number, opts: { scale?: number; flip?: boolean; map?: (c: RGBA) => RGBA } = {}) {
    const frame = sheet.frames.find((f) => f.name === frameName);
    if (!frame) throw new Error(`${sheet.name} has no frame "${frameName}"`);
    const s = opts.scale ?? 1;
    frame.pixels.forEach((ch, i) => {
      if (ch === '.') return;
      let c = sheet.palette.get(ch);
      if (!c) return;
      if (opts.map) c = opts.map(c);
      const fx = i % sheet.width;
      const px = opts.flip ? sheet.width - 1 - fx : fx;
      this.rect(x + px * s, y + Math.floor(i / sheet.width) * s, s, s, c);
    });
  }

  /** A text bitmap with its cap top at y. */
  bitmap(t: TextBitmap, x: number, y: number, c: RGBA, scale = 1) {
    for (let yy = 0; yy < t.h; yy++) {
      for (let xx = 0; xx < t.w; xx++) {
        if (t.px[yy * t.w + xx]) this.rect(x + (xx + t.x0) * scale, y + (yy - t.above) * scale, scale, scale, c);
      }
    }
  }

  /**
   * Text with its cap top at y. align: x is the left edge, the centre or the right edge.
   * Returns the laid-out width in pixels.
   */
  text(font: FontDef, s: string, x: number, y: number, c: RGBA, opts: { scale?: number; align?: 'left' | 'center' | 'right'; track?: number } = {}) {
    const scale = opts.scale ?? 1;
    const t = renderText(font, s, opts.track ?? 0);
    const w = t.adv * scale;
    const left = opts.align === 'center' ? Math.round(x - w / 2) : opts.align === 'right' ? x - w : x;
    this.bitmap(t, left, y, c, scale);
    return w;
  }

  /** Copies this raster scaled up by an integer. */
  scaled(k: number): Raster {
    const out = new Raster(this.w * k, this.h * k, [0, 0, 0, 0]);
    for (let y = 0; y < out.h; y++) {
      for (let x = 0; x < out.w; x++) {
        const s = (Math.floor(y / k) * this.w + Math.floor(x / k)) * 4;
        out.data.set(this.data.subarray(s, s + 4), (y * out.w + x) * 4);
      }
    }
    return out;
  }

  png(): Buffer {
    const png = new PNG({ width: this.w, height: this.h });
    png.data.set(this.data);
    return PNG.sync.write(png, { colorType: 6 });
  }
}
