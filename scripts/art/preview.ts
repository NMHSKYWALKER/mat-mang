// Contact sheets for reviewing art: art-preview/<sheet>.png
//   top:    every frame at 8× on a checkerboard with a pixel grid (for counting pixels)
//   middle: every frame at 1×, 2× and 4× on the day background (how it looks in game)
//   bottom: the same at 4× colour-inverted on the night background

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PNG } from 'pngjs';
import { frameToRGBA, parseColor, type RGBA, type SheetDef } from './parse.ts';

const DAY_BG = parseColor('#f7f7f7') as RGBA;
const BIG = 8;
const GAP = 12;

class Canvas {
  readonly png: PNG;
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number, bg: RGBA) {
    this.width = width;
    this.height = height;
    this.png = new PNG({ width, height });
    for (let i = 0; i < width * height; i++) this.png.data.set(bg, i * 4);
  }
  set(x: number, y: number, c: RGBA) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 4;
    const a = c[3] / 255;
    for (let k = 0; k < 3; k++) {
      const prev = this.png.data[i + k] ?? 0;
      this.png.data[i + k] = Math.round((c[k] ?? 0) * a + prev * (1 - a));
    }
    this.png.data[i + 3] = 255;
  }
  rect(x: number, y: number, w: number, h: number, c: RGBA) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }
}

function blit(canvas: Canvas, rgba: Uint8Array, w: number, h: number, ox: number, oy: number, scale: number, invert = false) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = rgba[i + 3] ?? 0;
      if (!a) continue;
      let c: RGBA = [rgba[i] ?? 0, rgba[i + 1] ?? 0, rgba[i + 2] ?? 0, a];
      if (invert) c = [255 - c[0], 255 - c[1], 255 - c[2], a];
      canvas.rect(ox + x * scale, oy + y * scale, scale, scale, c);
    }
  }
}

export async function writePreviews(sheets: SheetDef[], outDir: string): Promise<string[]> {
  await mkdir(outDir, { recursive: true });
  const written: string[] = [];
  for (const sheet of sheets) {
    const n = sheet.frames.length;
    const bigW = sheet.width * BIG;
    const bigH = sheet.height * BIG;
    const smallRowH = sheet.height * 4;
    const width = GAP + n * (bigW + GAP);
    const height = GAP + bigH + GAP + smallRowH + GAP + smallRowH + GAP;
    const canvas = new Canvas(Math.max(width, GAP + n * (sheet.width * 7 + GAP)), height, [255, 255, 255, 255]);

    sheet.frames.forEach((frame, idx) => {
      const rgba = frameToRGBA(sheet, frame);
      // 8× on checkerboard with grid lines
      const ox = GAP + idx * (bigW + GAP);
      const oy = GAP;
      for (let y = 0; y < sheet.height; y++) {
        for (let x = 0; x < sheet.width; x++) {
          const light = (x + y) % 2 === 0;
          canvas.rect(ox + x * BIG, oy + y * BIG, BIG, BIG, light ? [236, 236, 236, 255] : [222, 222, 222, 255]);
        }
      }
      blit(canvas, rgba, sheet.width, sheet.height, ox, oy, BIG);
      // pivot marker: a red cross on the anchor point
      const px = ox + Math.round(sheet.pivotX * BIG);
      const py = oy + Math.round(sheet.pivotY * BIG);
      canvas.rect(px - 4, py - 1, 9, 2, [220, 40, 40, 200]);
      canvas.rect(px - 1, py - 4, 2, 9, [220, 40, 40, 200]);

      // 1×, 2×, 4× on the day background
      const dayY = GAP + bigH + GAP;
      const slotX = GAP + idx * (sheet.width * 7 + GAP);
      canvas.rect(slotX - 2, dayY - 2, sheet.width * 7 + 4, smallRowH + 4, DAY_BG);
      blit(canvas, rgba, sheet.width, sheet.height, slotX, dayY + smallRowH - sheet.height, 1);
      blit(canvas, rgba, sheet.width, sheet.height, slotX + sheet.width, dayY + smallRowH - sheet.height * 2, 2);
      blit(canvas, rgba, sheet.width, sheet.height, slotX + sheet.width * 3, dayY, 4);

      // night: inverted at 4×
      const nightY = dayY + smallRowH + GAP;
      canvas.rect(slotX - 2, nightY - 2, sheet.width * 7 + 4, smallRowH + 4, [255 - DAY_BG[0], 255 - DAY_BG[1], 255 - DAY_BG[2], 255]);
      blit(canvas, rgba, sheet.width, sheet.height, slotX + sheet.width * 3, nightY, 4, true);
    });

    const file = path.join(outDir, `${sheet.name}.png`);
    await writeFile(file, PNG.sync.write(canvas.png, { colorType: 6 }));
    written.push(file);
  }
  return written;
}
