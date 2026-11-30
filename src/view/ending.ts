// The ending's set: the road at dawn seen from the kerb (art/road.art), the sun just up, the nest
// (art/nest.art) and the truck (art/truck.art). The chicken crosses the lanes from the near kerb
// (bottom left) towards its nest on the far kerb (top right), and the truck comes along the far
// lane from the left. Covers the whole screen on the front layer, in day colours.

import Phaser from 'phaser';
import type { Stage } from './stage.ts';

const ATLAS = 'sprites';
const SUN_TEXTURE = 'dawn-sun';

/** The crossing, in screen px: where the chicken starts, and the nest. */
export const ROAD = {
  start: { x: 92, y: 258 },
  nest: { x: 376, y: 146 },
  /** Where the chicken stops, just short of the nest, when the truck comes. */
  end: { x: 352, y: 156 },
  /** The truck's wheels run along here (the far lane). */
  truckY: 176,
  /** The sun's centre, just over the far houses. */
  sun: { x: 404, y: 100 },
};

/**
 * The nest in colour: the chicken's family, the one thing outside the four characters that isn't
 * grey. **Still your call**: 'nest/grey' follows the grey rule instead.
 */
const NEST_FRAME = 'nest/colour';

/** The rising sun's glow, in hard-edged bands like everything else (radius, colour, alpha). */
const SUN_BANDS: Array<[number, string]> = [
  [46, 'rgba(255, 236, 190, 0.157)'],
  [34, 'rgba(255, 232, 180, 0.235)'],
  [24, 'rgba(255, 236, 196, 0.353)'],
  [16, 'rgba(255, 244, 222, 0.549)'],
];

function bakeSun(scene: Phaser.Scene) {
  if (scene.textures.exists(SUN_TEXTURE)) return;
  const r = SUN_BANDS[0]![0];
  const size = r * 2 + 1;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  for (const [rad, colour] of SUN_BANDS) {
    ctx.fillStyle = colour;
    for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad) ctx.fillRect(r + x, r + y, 1, 1);
  }
  scene.textures.addCanvas(SUN_TEXTURE, canvas);
}

export class RoadSet {
  private readonly root: Phaser.GameObjects.Container;
  readonly chicken: Phaser.GameObjects.Sprite;
  private readonly truck: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, stage: Stage) {
    bakeSun(scene);
    const road = scene.add.image(0, 0, ATLAS, 'road/dawn').setOrigin(0, 0);
    const sun = scene.add.image(ROAD.sun.x, ROAD.sun.y, SUN_TEXTURE);
    const nest = scene.add.image(ROAD.nest.x, ROAD.nest.y, ATLAS, NEST_FRAME);
    this.chicken = scene.add.sprite(ROAD.start.x, ROAD.start.y, ATLAS, 'chicken/idle');
    // Its pivot is the front bumper, on the ground.
    this.truck = scene.add.image(0, ROAD.truckY, ATLAS, 'truck/idle').setVisible(false);
    this.root = scene.add.container(0, 0, [road, sun, nest, this.chicken, this.truck]).setScrollFactor(0, 0, true).setDepth(40).setVisible(false);
    stage.front.add(this.root);
  }

  setVisible(on: boolean) {
    this.root.setVisible(on);
  }

  get visible() {
    return this.root.visible;
  }

  /** The truck's front bumper at screen x (or null for no truck). */
  setTruck(frontX: number | null) {
    this.truck.setVisible(frontX !== null);
    if (frontX !== null) this.truck.setX(Math.round(frontX));
  }

  showChicken(x: number, y: number, anim: string, flip = false) {
    this.chicken.play(anim, true);
    this.chicken.setPosition(Math.round(x), Math.round(y)).setFlipX(flip);
  }
}
