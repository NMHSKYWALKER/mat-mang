// The helmet: after the first clear the chicken wears a motorbike helmet, on the offline page and
// in the game. Just a badge: the truck still wins (the user's call, 2026-11-30).
//
// PLACEHOLDER: the helmet is drawn here in code until the art session draws the real one. What the
// art needs to match: CHICKEN_HEAD below gives, for every chicken frame, the pixel column the
// helmet centres on (the comb's middle) and the row its bottom edge sits on (the top row of the
// head's feathers, just above the eye), in the chicken's 36×31 frame. Facing right; the game mirrors it.
// tests/unit/helmet.test.ts keeps the table matched to art/chicken.art.

import type Phaser from 'phaser';

/** [column, row] in the chicken's frame: the helmet's centre column and its bottom row. */
export const CHICKEN_HEAD: Record<string, readonly [number, number]> = {
  idle: [23, 4],
  blink: [23, 4],
  run1: [23, 4],
  run2: [23, 3],
  run3: [23, 4],
  run4: [23, 3],
  jump: [23, 4],
  duck1: [29, 16],
  duck2: [29, 16],
  flap1: [23, 4],
  flap2: [23, 4],
  stumble1: [23, 5],
  stumble2: [24, 8],
  stumble3: [23, 5],
  stumble4: [23, 5],
  down1: [29, 28],
  down2: [29, 28],
  down3: [29, 28],
  down4: [29, 28],
  getup1: [23, 12],
  getup2: [23, 8],
  shake1: [23, 4],
  shake2: [24, 4],
  grab1: [22, 25],
  grab2: [22, 25],
  walk1: [22, 4],
  walk2: [24, 4],
  walk3: [22, 4],
  walk4: [24, 4],
  'look-front': [21, 4],
  'look-back': [22, 4],
};

/** The chicken's frame origin (its pivot in art/chicken.art). */
const PIVOT = { x: 18, y: 31 };

/** The placeholder, facing right: a blue half-shell with a shine and a dark peak at the front. */
const HELMET_ROWS = [
  '...HHHHHH....',
  '.HHHhhHHHHH..',
  'HHHhHHHHHHHH.',
  'HHHHHHHHHHHHH',
  'SSSSSSSSSSBBB',
];
const HELMET_COLOURS: Record<string, string> = { H: '#3a8fd8', h: '#bfe3ff', S: '#23609e', B: '#2a1f24' };
export const HELMET_W = HELMET_ROWS[0]!.length;
export const HELMET_H = HELMET_ROWS.length;
/** Its centre column (it's centred on the head's column). */
const HELMET_MID = Math.floor(HELMET_W / 2);
export const HELMET_TEXTURE = 'helmet';

let canvas: HTMLCanvasElement | null = null;

/** The helmet as a small canvas (also drawn onto the offline page's chicken). */
export function helmetCanvas(): HTMLCanvasElement {
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = HELMET_W;
  canvas.height = HELMET_H;
  const ctx = canvas.getContext('2d')!;
  HELMET_ROWS.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const c = HELMET_COLOURS[ch];
      if (!c) return;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  return canvas;
}

/** Where the helmet's top-left pixel goes in the chicken's frame (facing right), or null for an unknown frame. */
export function helmetInFrame(frame: string): { x: number; y: number } | null {
  const head = CHICKEN_HEAD[frame.replace(/^chicken\//, '')];
  if (!head) return null;
  return { x: head[0] - HELMET_MID, y: head[1] - HELMET_H + 1 };
}

/** A helmet that follows a chicken sprite around: its frame, position, facing and visibility. */
export class Helmet {
  readonly image: Phaser.GameObjects.Image;
  private readonly chicken: Phaser.GameObjects.Sprite;

  /** Goes just in front of the chicken: in its container if it has one, else on `layer` (the stage's front layer). */
  constructor(scene: Phaser.Scene, chicken: Phaser.GameObjects.Sprite, layer?: Phaser.GameObjects.Layer) {
    if (!scene.textures.exists(HELMET_TEXTURE)) scene.textures.addCanvas(HELMET_TEXTURE, helmetCanvas());
    this.chicken = chicken;
    this.image = scene.add.image(0, 0, HELMET_TEXTURE).setOrigin(0, 0).setVisible(false);
    const box = chicken.parentContainer;
    if (box) box.addAt(this.image, box.getIndex(chicken) + 1);
    else {
      this.image.setDepth(chicken.depth + 0.05).setScrollFactor(chicken.scrollFactorX, chicken.scrollFactorY);
      layer?.add(this.image);
    }
  }

  /** Call every frame, after the chicken has been posed. */
  update(worn: boolean) {
    const c = this.chicken;
    const at = worn && c.visible ? helmetInFrame(c.frame.name) : null;
    this.image.setVisible(!!at);
    if (!at) return;
    // The chicken's frame is placed by its pivot; flipped, it's mirrored about the pivot.
    const left = c.flipX ? Math.round(c.x) + PIVOT.x - at.x - HELMET_W : Math.round(c.x) - PIVOT.x + at.x;
    this.image.setPosition(left, Math.round(c.y) - PIVOT.y + at.y).setFlipX(c.flipX).setAlpha(c.alpha);
  }
}
