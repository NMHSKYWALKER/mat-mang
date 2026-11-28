// Obstacle kinds and their hitboxes. Phase 1 uses grey boxes the size of these boxes.
// A round places obstacles by kind and x (their left edge); a few fields can be overridden.
//
// Most obstacles just sit there. `moto` is a timed blocker: when the chicken comes within
// `trigger` px, a motorbike starts backing out of a gate (`warn` s: you can see it coming but
// it isn't in the way yet), then blocks the lane for `block` s, then is gone. Sprinting gets
// you there while it blocks; easing off or braking lets it clear. It gives steering a job.

import type { Box } from './geometry.ts';

export type ObstacleKind = 'stool' | 'pot' | 'wires' | 'pothole' | 'moto';

export interface Timing {
  trigger: number; // px before the obstacle's left edge
  warn: number; // s
  block: number; // s
}

export interface KindSpec {
  /** What the player does about it (shown on the grey box and in the round check). */
  answer: 'jump' | 'high jump' | 'duck' | 'long jump' | 'brake';
  w: number;
  h: number;
  /** Bottom edge above the ground (wires hang above a ducking chicken). */
  y: number;
  timing?: Timing;
}

export const KINDS: Record<ObstacleKind, KindSpec> = {
  stool: { answer: 'jump', w: 14, h: 11, y: 0 },
  pot: { answer: 'high jump', w: 14, h: 24, y: 0 },
  // From 18 px up to the top of the screen: a standing chicken (22) hits, a ducking one (13) fits,
  // and so does the ducking sprite's comb (17 px), so it looks as clear as it is.
  wires: { answer: 'duck', w: 34, h: 240, y: 18 },
  // A hole in the road: only a chicken on the ground touches it.
  pothole: { answer: 'long jump', w: 44, h: 3, y: 0 },
  // Too tall to jump (the highest jump is about 42 px).
  moto: { answer: 'brake', w: 34, h: 50, y: 0, timing: { trigger: 190, warn: 0.5, block: 0.7 } },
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
  timed: (Timing & { state: TimedState; t: number }) | null;
}

export function createObstacle(def: ObstacleDef): Obstacle {
  const spec = KINDS[def.kind];
  const timing = spec.timing;
  return {
    kind: def.kind,
    box: { x: def.x, y: spec.y, w: def.w ?? spec.w, h: spec.h },
    hit: false,
    timed: timing
      ? {
          trigger: def.trigger ?? timing.trigger,
          warn: def.warn ?? timing.warn,
          block: def.block ?? timing.block,
          state: 'idle',
          t: 0,
        }
      : null,
  };
}

/** Advances a timed obstacle. Returns true on the step its warning starts. */
export function stepObstacle(o: Obstacle, chickenX: number, dt: number): boolean {
  const tm = o.timed;
  if (!tm) return false;
  if (tm.state === 'idle') {
    if (chickenX < o.box.x - tm.trigger) return false;
    tm.state = 'warn';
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
  return !o.timed || o.timed.state === 'block';
}
