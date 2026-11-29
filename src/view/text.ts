// The game's pixel font (art/font.font, built into public/assets/fonts/ by the art build). All text
// drawn in the game canvas uses it: the cards, the round banner, the street signs, the speech
// bubbles. The HTML around the canvas (the offline page, the start prompt) doesn't.
//
// The font's texture is white. Each colour gets its own copy of it, made the first time it's asked
// for, because the canvas renderer (used when there's no WebGL) can't tint bitmap text.
// Sizes are whole multiples only (1×, 2×, 3×), so every pixel stays square.

import Phaser from 'phaser';

export const FONT_KEY = 'font';
export type Align = 'left' | 'center' | 'right';
type FontEntry = { data: Phaser.Types.GameObjects.BitmapText.BitmapFontData; texture: string; frame: string | null };

export function loadFont(load: Phaser.Loader.LoaderPlugin): void {
  load.bitmapFont(FONT_KEY, 'fonts/font.png', 'fonts/font.xml');
}

const hex = (c: number) => c.toString(16).padStart(6, '0');

/** The cache key of the font in `colour`, making that copy if it's the first time. */
export function fontKey(scene: Phaser.Scene, colour: number): string {
  const key = `${FONT_KEY}#${hex(colour)}`;
  const cache = scene.cache.bitmapFont;
  if (cache.exists(key)) return key;
  const base = cache.get(FONT_KEY) as FontEntry;
  const img = scene.textures.get(base.texture).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = `#${hex(colour)}`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  scene.textures.addCanvas(key, canvas);
  // Same size as the white texture, so the glyph positions (and their UVs) carry over.
  cache.add(key, { data: base.data, texture: key, frame: null } satisfies FontEntry);
  return key;
}

/** The font's capital height at 1× (its BMFont size). */
export function capHeight(scene: Phaser.Scene): number {
  return (scene.cache.bitmapFont.get(FONT_KEY) as FontEntry).data.size;
}

/** Text in the pixel font at a whole-number scale. `spacing` adds font pixels between letters. */
export function pixelText(scene: Phaser.Scene, text: string, colour: number, scale = 1, spacing = 0): Phaser.GameObjects.BitmapText {
  return scene.add
    .bitmapText(0, 0, fontKey(scene, colour), text, capHeight(scene) * scale)
    .setLetterSpacing(spacing)
    .setOrigin(0, 0);
}

/** Changes a text's colour (keeps its size). */
export function setColour(t: Phaser.GameObjects.BitmapText, colour: number): Phaser.GameObjects.BitmapText {
  const key = fontKey(t.scene, colour);
  if (t.font !== key) t.setFont(key);
  return t;
}

const scaleOf = (t: Phaser.GameObjects.BitmapText) => t.fontSize / t.fontData.size;

/** A character's glyph (Phaser's parsed data has xAdvance, its types leave it out). */
export function glyphOf(t: Phaser.GameObjects.BitmapText, ch: string) {
  return t.fontData.chars[ch.codePointAt(0)!] as (Phaser.Types.GameObjects.BitmapText.BitmapFontCharacterData & { xAdvance: number }) | undefined;
}

/** How far a text's capitals start below its line top (where its marks have room), in screen px. */
export function aboveCaps(t: Phaser.GameObjects.BitmapText): number {
  // 'H' has no marks, so its glyph starts exactly at the cap top.
  return (glyphOf(t, 'H')?.yOffset ?? 0) * scaleOf(t);
}

/**
 * A one-line text's width from its first letter's left edge to its last letter's right edge, in
 * screen px. (Phaser's width also counts the gap after the last letter.) A tone mark hanging past
 * the last letter isn't counted, as in the review mockups.
 */
export function lineWidth(t: Phaser.GameObjects.BitmapText): number {
  const h = glyphOf(t, 'H');
  const gap = h ? h.xAdvance - h.width : 0;
  return Math.max(0, t.width - gap * scaleOf(t));
}

/** The box a one-line text's pixels cover, marks included, relative to its position (screen px). */
export function inkBox(t: Phaser.GameObjects.BitmapText): { x: number; y: number; w: number; h: number } {
  let x = 0;
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const ch of t.text) {
    const g = glyphOf(t, ch);
    if (!g) continue;
    if (g.width) {
      left = Math.min(left, x + g.xOffset);
      right = Math.max(right, x + g.xOffset + g.width);
      top = Math.min(top, g.yOffset);
      bottom = Math.max(bottom, g.yOffset + g.height);
    }
    x += g.xAdvance + t.letterSpacing;
  }
  if (left === Infinity) return { x: 0, y: 0, w: 0, h: 0 };
  const s = scaleOf(t);
  return { x: left * s, y: top * s, w: (right - left) * s, h: (bottom - top) * s };
}

/**
 * Puts a one-line text with its capitals' top at `capTop` and its left edge, centre or right edge
 * at x. Whole pixels only, so it stays crisp.
 */
export function place(t: Phaser.GameObjects.BitmapText, x: number, capTop: number, align: Align = 'left'): Phaser.GameObjects.BitmapText {
  const w = lineWidth(t);
  const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  return t.setPosition(Math.round(left), Math.round(capTop - aboveCaps(t)));
}
