// Two cameras over one street.
// - The world camera draws the alley: sky, houses, ground, obstacles, signs. At night it inverts
//   all of it, the way the dino game does its night mode. Night falls as a pixel dissolve: each
//   pixel flips from day to night on its own, in a fixed 8×8 ordered-dither pattern, so the street
//   is never a mid-grey crossfade halfway through.
// - The front camera draws the characters, the finish glow and the HUD on top, in their own
//   colours, scrolled in step with the world. (Characters keep their colours at night.)
// Both shake together (shake() below), so the characters never jitter against the street.
//
// The flip is a mask over the world: white where a pixel has turned, clear where it hasn't. It
// inverts what's under it: in WebGL with a custom blend (out = src·(1−dst) + dst·(1−src), an XOR
// for white and clear), and on the canvas renderer with the "difference" blend. Both renderers
// step through the same pattern.

import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { shakeOn } from '../save.ts';

export class Stage {
  /** Everything that turns negative at night. */
  readonly world: Phaser.GameObjects.Layer;
  /** Characters and HUD: never inverted. */
  readonly front: Phaser.GameObjects.Layer;
  readonly worldCam: Phaser.Cameras.Scene2D.Camera;
  readonly frontCam: Phaser.Cameras.Scene2D.Camera;
  /** 0 = day, 1 = night (the world fully inverted); in between while night falls. */
  night = 0;
  /** Where the cameras look (world x of the left edge), before shake. */
  scrollX = 0;
  /** The dither mask: white where the pixel has turned night. */
  private readonly mask: Phaser.GameObjects.Image;
  private readonly maskTex: Phaser.Textures.CanvasTexture;
  /** How many of the 64 dither levels have turned (0 = day, 64 = night); -1 before the first draw. */
  private level = -1;
  private shakeLeft = 0;
  private shakePx = 0;

  constructor(scene: Phaser.Scene) {
    this.world = scene.add.layer().setDepth(0);
    this.front = scene.add.layer().setDepth(1);
    this.worldCam = scene.cameras.main;
    this.frontCam = scene.cameras.add(0, 0, GAME_WIDTH, GAME_HEIGHT, false, 'front');
    this.worldCam.ignore(this.front);
    this.frontCam.ignore(this.world);

    // The paper is drawn into the world (not the camera's background colour), so the filter
    // inverts it too.
    this.world.add(scene.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLORS.paper).setOrigin(0, 0).setScrollFactor(0).setDepth(-100));

    const key = 'night-dissolve';
    if (scene.textures.exists(key)) scene.textures.remove(key);
    this.maskTex = scene.textures.createCanvas(key, GAME_WIDTH, GAME_HEIGHT)!;
    this.mask = scene.add.image(0, 0, key).setOrigin(0, 0).setScrollFactor(0).setDepth(1000).setVisible(false);
    this.mask.setBlendMode(invertBlendMode(scene.renderer));
    this.world.add(this.mask);
  }

  /** Redraws the mask for `level` of 64 (only when it changes: at most 64 times a night fall). */
  private drawMask(level: number) {
    this.level = level;
    this.mask.setVisible(level > 0);
    if (level <= 0) return;
    const ctx = this.maskTex.context;
    const img = ctx.createImageData(GAME_WIDTH, GAME_HEIGHT);
    const d = img.data;
    for (let y = 0; y < GAME_HEIGHT; y++) {
      const row = (y & 7) * 8;
      for (let x = 0; x < GAME_WIDTH; x++) {
        if (BAYER8[row + (x & 7)]! < level) d.fill(255, (y * GAME_WIDTH + x) * 4, (y * GAME_WIDTH + x) * 4 + 4);
      }
    }
    ctx.putImageData(img, 0, 0);
    this.maskTex.refresh();
  }

  /** Shakes both cameras for `seconds`, up to `px` pixels each way (a stronger shake wins). Off with the switch or "reduce motion". */
  shake(seconds: number, px: number) {
    if (!shakeOn()) return;
    if (this.shakeLeft <= 0 || px >= this.shakePx) {
      this.shakeLeft = seconds;
      this.shakePx = px;
    }
  }

  /** Call once per frame, after setting `scrollX` and `night`. */
  update(dt: number) {
    this.shakeLeft = Math.max(0, this.shakeLeft - dt);
    const k = this.shakeLeft > 0 ? this.shakePx * Math.min(1, this.shakeLeft / 0.06 + 0.3) : 0;
    const ox = k ? Math.round((Math.random() * 2 - 1) * k) : 0;
    const oy = k ? Math.round((Math.random() * 2 - 1) * k) : 0;
    this.worldCam.setScroll(this.scrollX + ox, oy);
    this.frontCam.setScroll(this.scrollX + ox, oy);

    const level = Math.round(Phaser.Math.Clamp(this.night, 0, 1) * 64);
    if (level !== this.level) this.drawMask(level);
  }
}

/** The 8×8 ordered-dither (Bayer) matrix: the order the 64 pixels of each tile turn in. */
export const BAYER8: readonly number[] = (() => {
  const m = [0];
  for (let size = 1; size < 8; size *= 2) {
    const next = new Array<number>(size * 2 * size * 2);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const v = m[y * size + x]! * 4;
        next[y * 2 * size + x] = v;
        next[y * 2 * size + x + size] = v + 2;
        next[(y + size) * 2 * size + x] = v + 3;
        next[(y + size) * 2 * size + x + size] = v + 1;
      }
    m.length = 0;
    m.push(...next);
  }
  return m;
})();

/** A blend mode that inverts what's under white and leaves what's under clear alone. */
function invertBlendMode(renderer: Phaser.Renderer.Canvas.CanvasRenderer | Phaser.Renderer.WebGL.WebGLRenderer): number {
  if (renderer.type !== Phaser.WEBGL) {
    // Phaser tests for the newer canvas blend modes asynchronously (two images have to load), and
    // the renderer builds its table before the test is done, so "difference" fell back to plain
    // source-over and night drew the street white. Every browser we run on has it.
    (renderer as Phaser.Renderer.Canvas.CanvasRenderer).blendModes[Phaser.BlendModes.DIFFERENCE] = 'difference';
    return Phaser.BlendModes.DIFFERENCE;
  }
  const r = renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const gl = r.gl;
  const cached = INVERT_MODES.get(r);
  if (cached !== undefined) return cached;
  // RGB: src·(1−dst) + dst·(1−src). Alpha: keep the street's.
  r.blendModes.push({
    enabled: true,
    color: [0, 0, 0, 0],
    equation: [gl.FUNC_ADD, gl.FUNC_ADD],
    func: [gl.ONE_MINUS_DST_COLOR, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE],
  });
  const index = r.blendModes.length - 1;
  INVERT_MODES.set(r, index);
  return index;
}
const INVERT_MODES = new WeakMap<object, number>();
