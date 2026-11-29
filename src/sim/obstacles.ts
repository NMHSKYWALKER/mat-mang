// Obstacle kinds and their hitboxes. Phase 2 still draws them as grey boxes the size of these
// boxes (src/view/world.ts). A round places obstacles by kind and x (their left edge); a few
// fields can be overridden per obstacle.
//
// Most obstacles just sit there. Three are timed: when the chicken comes within `trigger` px,
// their clock starts, and they're only solid for part of it. Each gives steering a job.
// Their timings are set so a sprinting chicken arrives while they're in the way, and arriving a
// tenth of a second later is enough: the right move is a short ease off, which costs only a
// little Gap (with no regrowth, lost Gap stays lost, so a round can hold several).
// - moto: a motorbike backs out of a gate. `warn` s you can see it coming but it isn't in the
//   way yet, then it blocks the lane for `block` s, then it's gone. Ease off or brake to let it
//   pass: sprinting gets you there while it blocks.
// - cart: a food cart already in the lane. When you come close its owner pushes it off: it blocks
//   for `block` more seconds, then it's gone. Arrive late.
// - fallpot: a flower pot falls from a balcony. Its shadow on the road grows for `warn` s, then
//   it comes down through chicken height for `block` s and smashes (harmless pieces). Don't be
//   under it.

import type { Box } from './geometry.ts';

export type ObstacleKind = 'stool' | 'pot' | 'wires' | 'clothesline' | 'pothole' | 'parked' | 'moto' | 'cart' | 'fallpot';

export interface Timing {
  trigger: number; // px before the obstacle's left edge
  warn: number; // s
  block: number; // s
}

export interface KindSpec {
  /** What the player does about it (shown on the grey box and in the round check). */
  answer: 'jump' | 'high jump' | 'duck' | 'long jump' | 'ease off';
  w: number;
  h: number;
  /** Bottom edge above the ground (wires hang above a ducking chicken). */
  y: number;
  timing?: Timing;
  /** Timed, and in the way until its clock runs out (the cart); others start out of the way. */
  startsBlocking?: boolean;
}

export const KINDS: Record<ObstacleKind, KindSpec> = {
  stool: { answer: 'jump', w: 14, h: 11, y: 0 },
  pot: { answer: 'high jump', w: 14, h: 24, y: 0 },
  // From 18 px up to the top of the screen: a standing chicken (22) hits, a ducking one (13) fits,
  // and so does the ducking sprite's comb (17 px), so it looks as clear as it is.
  wires: { answer: 'duck', w: 34, h: 240, y: 18 },
  // Washing on a line across the alley, hanging just as low as the wires but longer.
  clothesline: { answer: 'duck', w: 52, h: 240, y: 18 },
  // A hole in the road: only a chicken on the ground touches it.
  pothole: { answer: 'long jump', w: 44, h: 3, y: 0 },
  // A parked motorbike, side on: long and as tall as a short hop can't clear (hold jump).
  parked: { answer: 'long jump', w: 40, h: 18, y: 0 },
  // Too tall to jump (the highest jump is about 42 px).
  moto: { answer: 'ease off', w: 34, h: 50, y: 0, timing: { trigger: 190, warn: 0.5, block: 0.65 } },
  cart: { answer: 'ease off', w: 30, h: 46, y: 0, timing: { trigger: 150, warn: 0, block: 0.92 }, startsBlocking: true },
  // While it falls through chicken height its box covers 0–44 px: no jumping over it either.
  fallpot: { answer: 'ease off', w: 14, h: 44, y: 0, timing: { trigger: 160, warn: 0.7, block: 0.22 } },
};

export const OBSTACLE_KINDS = Object.keys(KINDS) as ObstacleKind[];

/** One obstacle as written in a round file. */
export interface ObstacleDef {
  kind: ObstacleKind;
  x: number;
  w?: number;
  trigger?: number;
  warn?: number;
  block?: number;
}

export type TimedState = 'idle' | 'warn' | 'block' | 'gone';

export interface Obstacle {
  kind: ObstacleKind;
  box: Box;
  /** The chicken already stumbled on this one (it passes through). */
  hit: boolean;
  /** The husband slid into it and knocked it over (src/sim/pursuer.ts): no longer in the way. */
  smashed: boolean;
  timed: (Timing & { state: TimedState; t: number; startsBlocking: boolean }) | null;
}

/** @param offset world x of the round's start line (round files use x from their own start) */
export function createObstacle(def: ObstacleDef, offset = 0): Obstacle {
  const spec = KINDS[def.kind];
  const timing = spec.timing;
  return {
    kind: def.kind,
    box: { x: offset + def.x, y: spec.y, w: def.w ?? spec.w, h: spec.h },
    hit: false,
    smashed: false,
    timed: timing
      ? {
          trigger: def.trigger ?? timing.trigger,
          warn: def.warn ?? timing.warn,
          block: def.block ?? timing.block,
          state: 'idle',
          t: 0,
          startsBlocking: !!spec.startsBlocking,
        }
      : null,
  };
}

/** Advances a timed obstacle. Returns true on the step its warning (or countdown) starts. */
export function stepObstacle(o: Obstacle, chickenX: number, dt: number): boolean {
  const tm = o.timed;
  if (!tm) return false;
  if (tm.state === 'idle') {
    if (chickenX < o.box.x - tm.trigger) return false;
    tm.state = tm.warn > 0 ? 'warn' : 'block';
    tm.t = 0;
    return true;
  }
  tm.t += dt;
  if (tm.state === 'warn' && tm.t >= tm.warn) {
    tm.state = 'block';
    tm.t -= tm.warn;
  }
  if (tm.state === 'block' && tm.t >= tm.block) {
    tm.state = 'gone';
    tm.t = 0;
  }
  return false;
}

/** Can the chicken run into it right now? */
export function isSolid(o: Obstacle): boolean {
  if (o.smashed) return false;
  const tm = o.timed;
  if (!tm) return true;
  return tm.state === 'block' || (tm.state === 'idle' && tm.startsBlocking);
}

/** Seconds until a timed obstacle is out of the way for good (Infinity for a plain one). */
export function clearsIn(o: Obstacle): number {
  const tm = o.timed;
  if (!tm || o.smashed) return o.smashed ? 0 : Infinity;
  switch (tm.state) {
    case 'idle':
      return tm.warn + tm.block;
    case 'warn':
      return tm.warn - tm.t + tm.block;
    case 'block':
      return tm.block - tm.t;
    case 'gone':
      return 0;
  }
}
