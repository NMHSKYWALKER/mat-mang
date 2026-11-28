// One attempt at a round: the chicken, the pursuer, the obstacles and the stats, stepped at a
// fixed 60 Hz. Deterministic: the same inputs always give the same run (replays, tests).
// The scene turns the returned events into sounds and visuals.

import type { InputFrame } from '../input/input.ts';
import { chickenBox, createChicken, stepChicken, stumble, type Chicken } from './chicken.ts';
import { gapSeconds } from './gap.ts';
import { overlaps } from './geometry.ts';
import { createObstacle, isSolid, stepObstacle, type Obstacle } from './obstacles.ts';
import { createPursuer, stepPursuer, type Pursuer } from './pursuer.ts';
import type { Round } from './round.ts';
import type { Tuning } from './tuning.ts';

export type RunPhase = 'drop' | 'chase' | 'caught' | 'cleared';

export interface RunStats {
  time: number; // s since the shadow appeared
  hits: number;
  /** Gap right after she landed (s). */
  startGap: number | null;
  minGap: number | null;
  caughtBy: 'drop' | 'grab' | null;
}

export interface RunState {
  round: Round;
  phase: RunPhase;
  chicken: Chicken;
  pursuer: Pursuer;
  obstacles: Obstacle[];
  stats: RunStats;
  lastHitT: number;
  /** Debug: she can't catch you. */
  god: boolean;
}

export interface RunEvents {
  jumped: boolean;
  landed: boolean;
  fluttered: boolean;
  hit: boolean;
  motoWarn: boolean;
  auntieLanded: boolean;
  caught: boolean;
  cleared: boolean;
}

/** The chicken can't step back past the start of the street. */
const WORLD_MIN_X = 8;

export function createRun(round: Round, god = false): RunState {
  return {
    round,
    phase: 'drop',
    chicken: createChicken(round.start),
    pursuer: createPursuer(round.start),
    obstacles: round.obstacles.map(createObstacle),
    stats: { time: 0, hits: 0, startGap: null, minGap: null, caughtBy: null },
    lastHitT: 0,
    god,
  };
}

const noEvents = (): RunEvents => ({
  jumped: false,
  landed: false,
  fluttered: false,
  hit: false,
  motoWarn: false,
  auntieLanded: false,
  caught: false,
  cleared: false,
});

/** The current Gap in seconds, or null before she has landed. */
export function runGap(s: RunState, t: Tuning): number | null {
  const p = s.pursuer;
  return p.state === 'chase' || p.state === 'landed' || p.state === 'grab' ? gapSeconds(s.chicken.x, p.x, t) : null;
}

export function stepRun(s: RunState, input: InputFrame, t: Tuning, dt: number): RunEvents {
  const ev = noEvents();
  if (s.phase === 'caught' || s.phase === 'cleared') return ev;
  s.stats.time += dt;
  const c = s.chicken;

  const ce = stepChicken(c, input, t, dt);
  ev.jumped = ce.jumped;
  ev.landed = ce.landed;
  ev.fluttered = ce.fluttered;
  if (c.x < WORLD_MIN_X) {
    c.x = WORLD_MIN_X;
    c.vx = Math.max(0, c.vx);
  }

  // Obstacles: timed ones run their clock; touching a solid one is a stumble.
  const box = chickenBox(c, t);
  for (const o of s.obstacles) {
    if (stepObstacle(o, c.x, dt)) ev.motoWarn = true;
    if (o.hit || c.invulnT > 0 || !isSolid(o) || !overlaps(box, o.box)) continue;
    o.hit = true;
    stumble(c, t);
    s.stats.hits++;
    s.lastHitT = s.stats.time;
    ev.hit = true;
  }

  const pe = stepPursuer(s.pursuer, c, t, dt, s.stats.time - s.lastHitT, s.god);
  if (pe.landed) {
    ev.auntieLanded = true;
    s.phase = 'chase';
    s.stats.startGap = runGap(s, t);
  }
  if (pe.caught) {
    s.phase = 'caught';
    s.stats.caughtBy = pe.caught;
    ev.caught = true;
    return ev;
  }

  const gap = runGap(s, t);
  if (gap !== null && s.pursuer.state === 'chase') s.stats.minGap = Math.min(s.stats.minGap ?? Infinity, gap);

  if (c.x >= s.round.length) {
    s.phase = 'cleared';
    ev.cleared = true;
  }
  return ev;
}
