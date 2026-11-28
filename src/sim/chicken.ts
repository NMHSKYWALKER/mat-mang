// The chicken: run, ease off, brake, hold-to-jump, duck, flutter, stumble. Pure logic, no Phaser.
//
// Speed: → sprints, no input jogs at cruise speed, ← brakes hard and then steps back. At the
// start of a round the chicken stands still until the first input (the Drop is a reaction test).
// Jump: hold for higher (letting go early cuts the rise), buffered presses and coyote frames.
// Flutter: a second press near the top of a jump hangs in the air for a moment (once per jump).
// Stumble: an obstacle hit slows the chicken for a second; it passes through the obstacle.

import type { InputFrame } from '../input/input.ts';
import { approach, type Box } from './geometry.ts';
import type { Tuning } from './tuning.ts';

export interface Chicken {
  x: number; // world px, feet centre
  y: number; // px above the ground (0 = standing)
  vx: number;
  vy: number; // px/s, positive = up
  grounded: boolean;
  ducking: boolean;
  jumpBuffer: number; // frames left on a buffered jump press
  coyote: number; // frames left to jump after leaving the ground
  fluttered: boolean; // used this jump's flutter
  flutterT: number; // s of flutter left
  stumbleT: number; // s of stumble left
  invulnT: number; // s of invulnerability left (stumble + grace)
  /** Stands still at the start of a round until the first input; after that, no input jogs. */
  awake: boolean;
}

export interface ChickenEvents {
  jumped: boolean;
  landed: boolean;
  fluttered: boolean;
}

export function createChicken(x: number): Chicken {
  return {
    x,
    y: 0,
    vx: 0,
    vy: 0,
    grounded: true,
    ducking: false,
    jumpBuffer: 0,
    coyote: 0,
    fluttered: false,
    flutterT: 0,
    stumbleT: 0,
    invulnT: 0,
    awake: false,
  };
}

export function stepChicken(c: Chicken, input: InputFrame, t: Tuning, dt: number): ChickenEvents {
  const ev: ChickenEvents = { jumped: false, landed: false, fluttered: false };
  const { held, pressed } = input;
  const stumbling = c.stumbleT > 0;
  c.stumbleT = Math.max(0, c.stumbleT - dt);
  c.invulnT = Math.max(0, c.invulnT - dt);

  // Horizontal. ← and → together cancel out to cruise.
  if (!c.awake) c.awake = Object.values(held).some(Boolean) || Object.values(pressed).some(Boolean);
  const dir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  let target = dir > 0 ? t.sprintSpeed : dir < 0 ? -t.backSpeed : c.awake ? t.cruiseSpeed : 0;
  if (stumbling) target = Math.min(target, t.sprintSpeed * t.stumbleSpeedFactor);
  const braking = dir < 0 && c.vx > 0;
  c.vx = approach(c.vx, target, (braking ? t.brakeDecel : t.accel) * dt);
  c.x += c.vx * dt;

  // Jump presses: a flutter near the top of a jump, otherwise a (buffered) jump.
  if (pressed.jump && !stumbling) {
    if (!c.grounded && c.coyote <= 0 && !c.fluttered && Math.abs(c.vy) < t.flutterWindow) {
      c.fluttered = true;
      c.flutterT = t.flutterTime;
      c.vy = Math.max(c.vy, t.flutterLift);
      ev.fluttered = true;
    } else {
      c.jumpBuffer = t.jumpBufferFrames;
    }
  }
  if (c.grounded) c.coyote = t.coyoteFrames;
  if (c.jumpBuffer > 0 && c.coyote > 0 && !held.duck && !stumbling) {
    c.vy = t.jumpVelocity;
    c.grounded = false;
    c.jumpBuffer = 0;
    c.coyote = 0;
    ev.jumped = true;
  }
  if (c.jumpBuffer > 0) c.jumpBuffer--;
  if (!c.grounded && c.coyote > 0) c.coyote--;

  // Vertical.
  if (!c.grounded) {
    if (held.duck) c.flutterT = 0; // ducking cancels a flutter into a fast-fall
    const fluttering = c.flutterT > 0;
    c.flutterT = Math.max(0, c.flutterT - dt);
    if (!fluttering && !held.jump && c.vy > t.jumpCutVelocity) c.vy = t.jumpCutVelocity; // short hop
    const g = fluttering ? t.gravity * t.flutterGravity : held.duck ? t.gravity * t.fastFallMultiplier : t.gravity;
    c.vy -= g * dt;
    c.y += c.vy * dt;
    if (c.y <= 0) {
      c.y = 0;
      c.vy = 0;
      c.grounded = true;
      c.fluttered = false;
      c.flutterT = 0;
      ev.landed = true;
    }
  }
  c.ducking = c.grounded && held.duck;
  return ev;
}

/** Starts a stumble: an instant slow-down, then a second at stumble speed. */
export function stumble(c: Chicken, t: Tuning): void {
  c.stumbleT = t.stumbleTime;
  c.invulnT = t.stumbleTime + t.stumbleGrace;
  c.vx = Math.min(c.vx, t.sprintSpeed * t.stumbleSpeedFactor);
  c.jumpBuffer = 0;
  c.flutterT = 0;
}

/** The chicken's hitbox: smaller than the sprite, lower and wider when ducking. */
export function chickenBox(c: Chicken, t: Tuning): Box {
  const w = c.ducking ? t.duckBoxW : t.boxW;
  const h = c.ducking ? t.duckBoxH : t.boxH;
  return { x: c.x - w / 2, y: c.y, w, h };
}
