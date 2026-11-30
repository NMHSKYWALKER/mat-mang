// Drawing the game's art outside the canvas: sprite frames (the offline page's chicken, the
// Thực đơn page's dishes, the share card) and the pixel font (the share card), straight from
// what Phaser loaded. Whole-pixel scales only, no smoothing.

import type Phaser from 'phaser';
import { FONT_KEY } from '../view/text.ts';

export const ATLAS = 'sprites';

interface FrameBits {
  image: CanvasImageSource;
  /** Where its pixels are in the atlas. */
  cut: { x: number; y: number; w: number; h: number };
  /** Where they go in the untrimmed frame, and its size. */
  at: { x: number; y: number };
  w: number;
  h: number;
}

function frameBits(game: Phaser.Game, name: string): FrameBits | null {
  if (!game.textures.exists(ATLAS)) return null;
  const tex = game.textures.get(ATLAS);
  if (!tex.has(name)) return null;
  const f = tex.get(name);
  const image = f.source.image as CanvasImageSource | undefined;
  if (!image) return null;
  return { image, cut: { x: f.cutX, y: f.cutY, w: f.cutWidth, h: f.cutHeight }, at: { x: f.x, y: f.y }, w: f.realWidth, h: f.realHeight };
}

/** A frame's full (untrimmed) size, or null if it isn't loaded. */
export function frameSize(game: Phaser.Game, name: string): { w: number; h: number } | null {
  const b = frameBits(game, name);
  return b ? { w: b.w, h: b.h } : null;
}

/** Draws a frame with its top-left corner at (x, y), `scale` screen px per art px. */
export function drawFrame(ctx: CanvasRenderingContext2D, game: Phaser.Game, name: string, x: number, y: number, scale = 1): boolean {
  const b = frameBits(game, name);
  if (!b) return false;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(b.image, b.cut.x, b.cut.y, b.cut.w, b.cut.h, x + b.at.x * scale, y + b.at.y * scale, b.cut.w * scale, b.cut.h * scale);
  return true;
}

/** A canvas element sized to a frame (× scale) with the frame drawn on it. Returns false if not loaded. */
export function paintFrame(canvas: HTMLCanvasElement, game: Phaser.Game, name: string, scale = 1): boolean {
  const size = frameSize(game, name);
  const ctx = canvas.getContext('2d');
  if (!size || !ctx) return false;
  canvas.width = size.w * scale;
  canvas.height = size.h * scale;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  return drawFrame(ctx, game, name, 0, 0, scale);
}

/**
 * A dish as the death card shows it, on a canvas: the plate, and for Cậu Vàng's, him sitting
 * beside the feathers (his bottom centre 14 px right of the plate's centre, a pixel above its
 * foot, as in Hud.showCard). Returns false if the art isn't loaded.
 */
export function paintDish(canvas: HTMLCanvasElement, game: Phaser.Game, dish: string, scale = 1): boolean {
  const plate = frameSize(game, `card-dish/${dish}1`);
  const ctx = canvas.getContext('2d');
  if (!plate || !ctx) return false;
  const dog = dish === 'vang' ? frameSize(game, 'cauvang/sit1') : null;
  // The plate's bottom centre is the origin; everything is placed from it.
  let left = -plate.w / 2;
  let right = plate.w / 2;
  let top = -plate.h;
  const dogAt = dog ? { x: 14 - dog.w / 2, y: -1 - dog.h } : null;
  if (dog && dogAt) {
    left = Math.min(left, dogAt.x);
    right = Math.max(right, dogAt.x + dog.w);
    top = Math.min(top, dogAt.y);
  }
  canvas.width = (right - left) * scale;
  canvas.height = -top * scale;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const ox = -left;
  const oy = -top;
  drawFrame(ctx, game, `card-dish/${dish}1`, (ox - plate.w / 2) * scale, (oy - plate.h) * scale, scale);
  if (dog && dogAt) drawFrame(ctx, game, 'cauvang/sit1', (ox + dogAt.x) * scale, (oy + dogAt.y) * scale, scale);
  return true;
}

// ---------------------------------------------------------------------------------------------
// The pixel font on a 2D canvas.

type Glyph = { x: number; y: number; width: number; height: number; xOffset: number; yOffset: number; xAdvance: number };
type FontEntry = { data: { chars: Record<number, Glyph>; size: number }; texture: string; frame: string | null };

function fontBits(game: Phaser.Game): { font: FontEntry; image: CanvasImageSource } | null {
  const font = game.cache.bitmapFont.get(FONT_KEY) as FontEntry | undefined;
  if (!font || !game.textures.exists(font.texture)) return null;
  const image = game.textures.get(font.texture).getSourceImage() as CanvasImageSource;
  return { font, image };
}

/** A line's width in font px (first letter's left edge to the last letter's right edge). */
export function textWidth(game: Phaser.Game, text: string): number {
  const bits = fontBits(game);
  if (!bits) return 0;
  const chars = bits.font.data.chars;
  let x = 0;
  let right = 0;
  for (const ch of text) {
    const g = chars[ch.codePointAt(0)!];
    if (!g) continue;
    if (g.width) right = x + g.xOffset + g.width;
    x += g.xAdvance;
  }
  return right;
}

/** The font's capital height in font px. */
export function fontCap(game: Phaser.Game): number {
  return fontBits(game)?.font.data.size ?? 9;
}

/**
 * Writes a line in the pixel font, its capitals' top at `capTop`, aligned at x, in `colour`.
 * The font's texture is white, so the line is drawn white on its own canvas, then tinted.
 */
export function drawText(
  ctx: CanvasRenderingContext2D,
  game: Phaser.Game,
  text: string,
  x: number,
  capTop: number,
  scale: number,
  colour: string,
  align: 'left' | 'center' | 'right' = 'left',
): void {
  const bits = fontBits(game);
  if (!bits) return;
  const { chars } = bits.font.data;
  const above = chars['H'.codePointAt(0)!]?.yOffset ?? 0;
  const w = textWidth(game, text);
  // Room for marks above the capitals and the dot below the line.
  const top = Math.min(0, ...[...text].map((ch) => (chars[ch.codePointAt(0)!]?.yOffset ?? above) - above));
  const h = Math.max(...[...text].map((ch) => {
    const g = chars[ch.codePointAt(0)!];
    return g ? g.yOffset - above + g.height : 0;
  }), 1) - top;
  const line = document.createElement('canvas');
  line.width = Math.max(1, w * scale);
  line.height = Math.max(1, h * scale);
  const lc = line.getContext('2d')!;
  lc.imageSmoothingEnabled = false;
  let pen = 0;
  for (const ch of text) {
    const g = chars[ch.codePointAt(0)!];
    if (!g) continue;
    if (g.width) lc.drawImage(bits.image, g.x, g.y, g.width, g.height, (pen + g.xOffset) * scale, (g.yOffset - above - top) * scale, g.width * scale, g.height * scale);
    pen += g.xAdvance;
  }
  lc.globalCompositeOperation = 'source-in';
  lc.fillStyle = colour;
  lc.fillRect(0, 0, line.width, line.height);
  const left = align === 'center' ? x - (w * scale) / 2 : align === 'right' ? x - w * scale : x;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(line, Math.round(left), Math.round(capTop + top * scale));
}
