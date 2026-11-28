// Phase 0's test chicken: run, brake, hold-to-jump, duck, fast-fall. Pure logic, no Phaser.
// Phase 1 replaces this with the real chicken (and the Gap, stumbles and pursuers).

import type { InputFrame } from '../input/input.ts';
import type { Tuning } from './tuning.ts';

export interface Body {
  x: number; // px, feet centre
  y: number; // px above the ground (0 = standing)
  vx: number;
  vy: number; // px/s, positive = up
  grounded: boolean;
  ducking: boolean;
  jumpBuffer: number; // frames left on a buffered jump press
  coyote: number; // frames left to jump after leaving the ground
}

export interface StepEvents {
  jumped: boolean;
  landed: boolean;
}

export function createBody(x: number): Body {
  return { x, y: 0, vx: 0, vy: 0, grounded: true, ducking: false, jumpBuffer: 0, coyote: 0 };
}

function approach(v: number, target: number, maxDelta: number): number {
  return v < target ? Math.min(v + maxDelta, target) : Math.max(v - maxDelta, target);
}

export function stepBody(b: Body, input: InputFrame, t: Tuning, dt: number, minX: number, maxX: number): StepEvents {
  const ev: StepEvents = { jumped: false, landed: false };
  const { held, pressed } = input;

  // Horizontal: ← and → cancel out.
  const dir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  const target = dir > 0 ? t.runSpeed : dir < 0 ? -t.backSpeed : 0;
  b.vx = approach(b.vx, b.ducking ? target * 0.5 : target, t.accel * dt);
  b.x = Math.min(maxX, Math.max(minX, b.x + b.vx * dt));
  if (b.x === minX || b.x === maxX) b.vx = 0;

  // Jump buffering and coyote time.
  if (pressed.jump) b.jumpBuffer = t.jumpBufferFrames;
  if (b.grounded) b.coyote = t.coyoteFrames;
  if (b.jumpBuffer > 0 && b.coyote > 0 && !held.duck) {
    b.vy = t.jumpVelocity;
    b.grounded = false;
    b.jumpBuffer = 0;
    b.coyote = 0;
    ev.jumped = true;
  }
  if (b.jumpBuffer > 0) b.jumpBuffer--;
  if (!b.grounded && b.coyote > 0) b.coyote--;

  // Vertical.
  if (!b.grounded) {
    if (!held.jump && b.vy > t.jumpCutVelocity) b.vy = t.jumpCutVelocity; // short hop
    const g = held.duck ? t.gravity * t.fastFallMultiplier : t.gravity;
    b.vy -= g * dt;
    b.y += b.vy * dt;
    if (b.y <= 0) {
      b.y = 0;
      b.vy = 0;
      b.grounded = true;
      ev.landed = true;
    }
  }
  b.ducking = b.grounded && held.duck;
  return ev;
}
