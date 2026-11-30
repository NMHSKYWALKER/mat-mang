// Two cameras over one street.
// - The world camera draws the alley: sky, houses, ground, obstacles, signs. At night it inverts
//   all of it, the way the dino game does its night mode (a colour-matrix filter, faded in).
// - The front camera draws the characters, the finish glow and the HUD on top, in their own
//   colours, scrolled in step with the world. (Characters keep their colours at night.)
// Both shake together (shake() below), so the characters never jitter against the street.
//
// Without WebGL (the canvas renderer has no filters), a white rectangle in "difference" blend mode
// over the world does the inversion instead.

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
  private readonly invert: Phaser.Filters.ColorMatrix | null;
  private readonly difference: Phaser.GameObjects.Rectangle | null;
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

    if (scene.renderer.type === Phaser.WEBGL) {
      this.invert = this.worldCam.filters.internal.addColorMatrix();
      this.invert.colorMatrix.negative();
      this.invert.setActive(false);
      this.difference = null;
    } else {
      this.invert = null;
      this.difference = scene.add
        .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0xffffff)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(1000)
        .setBlendMode(Phaser.BlendModes.DIFFERENCE)
        .setVisible(false);
      this.world.add(this.difference);
    }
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

    const n = Phaser.Math.Clamp(this.night, 0, 1);
    if (this.invert) {
      this.invert.setActive(n > 0);
      this.invert.colorMatrix.alpha = n;
    } else if (this.difference) {
      this.difference.setVisible(n > 0).setAlpha(n);
    }
  }
}
