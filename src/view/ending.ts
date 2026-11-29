// The ending's set: a road at dawn, seen from the kerb (placeholder staging; Phase 3's art may
// change it). The chicken crosses the lanes from the near kerb (bottom left) towards its nest on
// the far kerb (top right), and the truck comes along the far lane from the left. Covers the
// whole screen on the front layer, in day colours.

import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { drawNest, drawTruck } from './placeholders.ts';
import type { Stage } from './stage.ts';

/** The crossing, in screen px: where the chicken starts, and the nest. */
export const ROAD = {
  start: { x: 92, y: 258 },
  nest: { x: 376, y: 146 },
  /** Where the chicken stops, just short of the nest, when the truck comes. */
  end: { x: 352, y: 156 },
  /** The truck's wheels run along here (the far lane). */
  truckY: 176,
};

export class RoadSet {
  private readonly root: Phaser.GameObjects.Container;
  private readonly g: Phaser.GameObjects.Graphics;
  readonly chicken: Phaser.GameObjects.Sprite;
  private readonly truck: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, stage: Stage) {
    this.g = scene.add.graphics();
    this.chicken = scene.add.sprite(ROAD.start.x, ROAD.start.y, 'sprites', 'chicken/idle');
    this.truck = scene.add.graphics();
    this.root = scene.add.container(0, 0, [this.g, this.chicken, this.truck]).setScrollFactor(0, 0, true).setDepth(40).setVisible(false);
    stage.front.add(this.root);
    this.drawSet();
  }

  private drawSet() {
    const g = this.g.clear();
    // Dawn: pale sky warming towards the horizon.
    const bands = [0xf7f7f7, 0xf6f1ea, 0xf5e9dc, 0xf4e0cc, 0xf2d6bb];
    bands.forEach((c, i) => g.fillStyle(c).fillRect(0, i * 22, GAME_WIDTH, 22));
    g.fillStyle(0xf9e7b5).fillCircle(400, 112, 16); // the sun, just up
    // Houses across the road, the far kerb, the road, the near kerb.
    let x = -4;
    let i = 0;
    while (x < GAME_WIDTH) {
      const w = 40 + ((i * 37) % 28);
      const h = 32 + ((i * 53) % 30);
      g.fillStyle(COLORS.light).fillRect(x, 140 - h, w - 3, h);
      g.fillStyle(0xf7f7f7);
      for (let wy = 140 - h + 6; wy < 132; wy += 12) for (let wx = x + 5; wx < x + w - 10; wx += 10) g.fillRect(wx, wy, 4, 5);
      x += w;
      i++;
    }
    g.fillStyle(COLORS.light).fillRect(0, 140, GAME_WIDTH, 12);
    g.fillStyle(COLORS.ink).fillRect(0, 151, GAME_WIDTH, 1);
    g.fillStyle(0xbdbdbd).fillRect(0, 152, GAME_WIDTH, 86);
    g.fillStyle(0xf7f7f7);
    for (let dx = 0; dx < GAME_WIDTH; dx += 34) g.fillRect(dx, 194, 18, 2); // lane dashes
    g.fillStyle(COLORS.ink).fillRect(0, 238, GAME_WIDTH, 1);
    g.fillStyle(COLORS.light).fillRect(0, 239, GAME_WIDTH, GAME_HEIGHT - 239);
    g.fillStyle(COLORS.mid);
    for (let dx = 8; dx < GAME_WIDTH; dx += 23) g.fillRect(dx, 246 + (dx % 3) * 6, 3, 1);
    drawNest(g, ROAD.nest.x, ROAD.nest.y);
  }

  setVisible(on: boolean) {
    this.root.setVisible(on);
  }

  get visible() {
    return this.root.visible;
  }

  /** The truck's front bumper at screen x (or null for no truck). */
  setTruck(frontX: number | null) {
    this.truck.clear();
    if (frontX !== null) drawTruck(this.truck, Math.round(frontX), ROAD.truckY);
  }

  showChicken(x: number, y: number, anim: string, flip = false) {
    this.chicken.play(anim, true);
    this.chicken.setPosition(Math.round(x), Math.round(y)).setFlipX(flip);
  }
}
