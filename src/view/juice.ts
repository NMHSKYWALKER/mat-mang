// Juice, kept deadpan: small, quick, pixel-sized, the way the dino would do it.
// - Feathers in the chicken's colours when it stumbles, and a burst when it's caught.
// - Dust when it lands or brakes hard, and when the husband belly-flops.
// - Dust and pieces when a falling flower pot hits the road.
// None of it touches the simulation, so the autopilot tests still hold.
//
// Feathers are on the front layer (characters keep their colours at night); dust and pieces are
// grey, on the world layer, so they invert with the street.

import type Phaser from 'phaser';
import { COLORS, GROUND_Y } from '../config.ts';
import type { Stage } from './stage.ts';

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** s left, and how long it had. */
  life: number;
  max: number;
  size: number;
  colour: number;
  gravity: number;
  /** Feathers drift side to side as they fall. */
  sway: number;
  /** Air drag, 1/s. */
  drag: number;
}

/** The rooster's colours (art/chicken.art): its body, tail and comb. */
const FEATHERS = [0xe4572e, 0xf5b43c, 0xe07a24, 0x2f8a8f, 0x3a4386, 0xb83a26, 0xfff4b8];
const DUST = [COLORS.light, COLORS.mid];
const PIECES = [COLORS.ink, COLORS.mid];
/** At most this many bits at once (a smashed row of pots shouldn't cost frames). */
const MAX_BITS = 160;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;

export class Juice {
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly feathers: Bit[] = [];
  private readonly dust: Bit[] = [];
  private brakeT = 0;

  constructor(scene: Phaser.Scene, stage: Stage) {
    this.front = scene.add.graphics().setDepth(4.5);
    this.back = scene.add.graphics().setDepth(8);
    stage.front.add(this.front);
    stage.world.add(this.back);
  }

  /** The chicken hit something: a few feathers come loose. `x`, `y` are its world x and height. */
  stumble(x: number, y: number, n = 7) {
    for (let i = 0; i < n; i++) {
      this.add(this.feathers, {
        x: x + rand(-5, 5),
        y: GROUND_Y - y - rand(8, 20),
        vx: rand(-70, 30),
        vy: rand(-110, -40),
        life: rand(0.55, 0.95),
        size: Math.random() < 0.3 ? 2 : 1,
        colour: pick(FEATHERS),
        gravity: 160,
        sway: rand(-1, 1) * 40,
        drag: 2.5,
      });
    }
  }

  /** Caught: more feathers. */
  caught(x: number, y: number) {
    this.stumble(x, y, 14);
  }

  /** Dust at someone's feet: landing, the husband's belly-flop. `spread` is how wide (px). */
  dustAt(x: number, n = 4, spread = 6, speed = 40) {
    for (let i = 0; i < n; i++) {
      const dir = i % 2 ? 1 : -1;
      this.add(this.dust, {
        x: x + dir * rand(0, spread),
        y: GROUND_Y - rand(0, 2),
        vx: dir * rand(speed * 0.4, speed),
        vy: rand(-30, -8),
        life: rand(0.18, 0.32),
        size: Math.random() < 0.4 ? 2 : 1,
        colour: pick(DUST),
        gravity: 60,
        sway: 0,
        drag: 6,
      });
    }
  }

  /** Braking hard: a puff behind the feet every few frames while it lasts. */
  brake(x: number, facing: 1 | -1, dt: number) {
    this.brakeT -= dt;
    if (this.brakeT > 0) return;
    this.brakeT = 0.06;
    this.add(this.dust, {
      x: x + facing * rand(2, 6),
      y: GROUND_Y - 1,
      vx: facing * rand(20, 50),
      vy: rand(-26, -10),
      life: rand(0.18, 0.28),
      size: 1 + (Math.random() < 0.3 ? 1 : 0),
      colour: pick(DUST),
      gravity: 50,
      sway: 0,
      drag: 5,
    });
  }

  /** Something smashed (a fallen pot): dust and a few pieces, around the box's foot. */
  smash(x: number, w: number, h: number) {
    this.dustAt(x + w / 2, 6, w / 2 + 2, 60);
    for (let i = 0; i < 6; i++) {
      this.add(this.dust, {
        x: x + rand(0, w),
        y: GROUND_Y - rand(0, Math.max(2, h)),
        vx: rand(-40, 90),
        vy: rand(-170, -70),
        life: rand(0.4, 0.6),
        size: Math.random() < 0.5 ? 2 : 1,
        colour: pick(PIECES),
        gravity: 700,
        sway: 0,
        drag: 0.5,
      });
    }
  }

  clear() {
    this.feathers.length = 0;
    this.dust.length = 0;
    this.front.clear();
    this.back.clear();
  }

  update(dt: number) {
    this.step(this.feathers, this.front, dt);
    this.step(this.dust, this.back, dt);
  }

  private add(list: Bit[], b: Omit<Bit, 'max'>) {
    if (this.feathers.length + this.dust.length >= MAX_BITS) return;
    list.push({ ...b, max: b.life });
  }

  private step(list: Bit[], g: Phaser.GameObjects.Graphics, dt: number) {
    g.clear();
    let n = 0;
    for (const b of list) {
      b.life -= dt;
      if (b.life <= 0) continue;
      const k = Math.exp(-b.drag * dt);
      b.vx *= k;
      b.vy = b.vy * k + b.gravity * dt;
      b.x += (b.vx + b.sway * Math.sin(b.life * 12)) * dt;
      b.y += b.vy * dt;
      // Never through the ground.
      if (b.y > GROUND_Y - 1) {
        b.y = GROUND_Y - 1;
        b.vy = 0;
        b.vx *= 0.5;
      }
      // Pieces and dust just vanish at the end; nothing fades (pixels are on or off).
      g.fillStyle(b.colour, 1).fillRect(Math.round(b.x), Math.round(b.y), b.size, b.size);
      list[n++] = b;
    }
    list.length = n;
  }
}
