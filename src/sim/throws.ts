// The auntie's slippers (rounds 4 and 5). When the chicken passes one of the round's throw points
// she gives her warning: she winds up (her throw pose, still running) with "Đứng lại!" in a bubble
// for exactly as long, like the husband's crouch and "Hự!" before a lunge. Then the flip-flop
// comes down from her hand to head height and flies level along the street, faster than anyone
// runs, so it catches the chicken up from behind: duck under it (or be high in a jump). A hit is a
// stumble, like running into an obstacle. Hit or miss, it ends up lying in the road.
//
// The scripted throw at the end of round 5 (the cutscene) is a different thing: it always hits,
// and only knocks the chicken down for the night to fall.

import { chickenBox, type Chicken } from './chicken.ts';
import type { Box } from './geometry.ts';
import { overlaps } from './geometry.ts';
import type { Pursuer } from './pursuer.ts';
import type { Tuning } from './tuning.ts';

/** Where the flip-flop leaves her hand, from her centre on the ground (art/auntie.art: (40,27) in a 46×64 frame, pivot 18,64). */
export const HAND = { x: 22, y: 37 };
/** The flip-flop's box (its sprite is 9×9, spinning). */
export const SLIPPER_W = 8;
export const SLIPPER_H = 6;
/** s it takes to come down from her hand to head height. */
const DESCEND = 0.2;
/** It flies on this far past the chicken before it drops (a miss), px. */
const MISS_RUN = 40;
/** It drops anyway after this long in the air, s. */
const MAX_FLIGHT = 2;
/** Falling and bouncing, px/s². */
const GRAVITY = 900;

export type SlipperState = 'flying' | 'falling' | 'down';

export interface Slipper {
  state: SlipperState;
  /** s in the current state. */
  t: number;
  /** World px: its centre. */
  x: number;
  /** px above the ground: its bottom edge. */
  y: number;
  /** Where it left her hand (px above the ground). */
  y0: number;
  vx: number;
  vy: number;
  /** It hit the chicken (it bounced back off it). */
  hit: boolean;
}

/** A throw point on the street (world x), from a round file. */
export interface ThrowPoint {
  x: number;
  /** Warning length, or null for the tuning default. */
  warn: number | null;
  done: boolean;
}

/** Her warning: running in her throw pose (her bubble up) until the flip-flop leaves her hand. */
export interface WindUp {
  /** s since she started. */
  t: number;
  /** s from the start to the release: the warning. */
  warn: number;
}

export interface ThrowEvents {
  /** She started a wind-up (the warning). */
  wound: boolean;
  /** The flip-flop left her hand. */
  released: boolean;
  /** It hit the chicken. */
  hit: boolean;
}

/** Its box while it flies. */
export function slipperBox(s: Slipper): Box {
  return { x: s.x - SLIPPER_W / 2, y: s.y, w: SLIPPER_W, h: SLIPPER_H };
}

/** Starts a slipper from her hand. */
export function releaseSlipper(p: Pursuer, t: Tuning): Slipper {
  return { state: 'flying', t: 0, x: p.x + HAND.x, y: HAND.y, y0: HAND.y, vx: t.slipperSpeed, vy: 0, hit: false };
}

/**
 * Steps one slipper. Returns true on the step it hits the chicken (the run makes that a stumble).
 * `canHit`: the chicken isn't invulnerable (stumbling already, or just after).
 */
export function stepSlipper(s: Slipper, c: Chicken, t: Tuning, dt: number, canHit: boolean): boolean {
  s.t += dt;
  switch (s.state) {
    case 'flying': {
      s.x += s.vx * dt;
      const k = Math.max(0, 1 - s.t / DESCEND);
      s.y = t.slipperHeight + (s.y0 - t.slipperHeight) * k * k;
      if (canHit && overlaps(slipperBox(s), chickenBox(c, t))) {
        // Bonk: it bounces back up off the chicken.
        s.hit = true;
        fall(s, -80, 170);
        return true;
      }
      if (s.x - SLIPPER_W / 2 > c.x + MISS_RUN || s.t >= MAX_FLIGHT) fall(s, s.vx * 0.6, 60);
      return false;
    }
    case 'falling':
      s.vy -= GRAVITY * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y <= 0) {
        s.y = 0;
        s.state = 'down';
        s.t = 0;
        s.vx = 0;
        s.vy = 0;
      }
      return false;
    case 'down':
      return false;
  }
}

function fall(s: Slipper, vx: number, vy: number) {
  s.state = 'falling';
  s.t = 0;
  s.vx = vx;
  s.vy = vy;
}
