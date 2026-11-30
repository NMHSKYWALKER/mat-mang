// One attempt, from a checkpoint to the end of the game: the chicken, the pursuer, the dog, the
// obstacles and the stats, stepped at a fixed 60 Hz. Deterministic: the same inputs always give
// the same run (replays, tests). The scene turns the returned events into sounds and visuals.
//
// Rounds are laid end to end on one street, from the checkpoint's round on, so the chase never
// stops between rounds: the pursuer keeps coming and the Gap carries over. Crossing into the
// next round moves the checkpoint. Two places hand over to a cutscene:
// - the end of the last day round (the auntie's): phase 'slipper'. The scene plays the slipper,
//   night falls, and beginNight() starts the husband's walk-in on the same spot.
// - the end of the last round: phase 'finished' (the finish line).
// Cậu Vàng runs with the husband in the rounds marked "dogChase" (7–9, src/sim/dog-chase.ts): he
// joins at the first of their signs and runs off at the first sign after them (round 10's).

import type { InputFrame } from '../input/input.ts';
import { chickenBox, createChicken, stepChicken, stumble, type Chicken } from './chicken.ts';
import { createDog, stepDog, type Dog } from './dog.ts';
import { houndChasing, houndGap, houndJoin, houndLeave, houndWalkIn, keepBehind, stepHound, type Hound } from './dog-chase.ts';
import { gapSeconds } from './gap.ts';
import { overlaps } from './geometry.ts';
import { createObstacle, isSolid, stepObstacle, type Obstacle, type ObstacleKind } from './obstacles.ts';
import { createPursuer, knockDown, startLunge, stepPursuer, type CaughtBy, type Pursuer } from './pursuer.ts';
import type { PursuerKind, Round } from './round.ts';
import { releaseSlipper, stepSlipper, type Slipper, type ThrowPoint, type WindUp } from './throws.ts';
import type { Tuning } from './tuning.ts';

export type RunPhase = 'play' | 'slipper' | 'caught' | 'finished';
export type Catcher = PursuerKind | 'dog';

export interface RunStats {
  time: number; // s of play since the attempt started
  hits: number;
  /** Gap when the pursuer first started chasing (s). */
  startGap: number | null;
  minGap: number | null;
  caughtBy: CaughtBy | null;
  catcher: Catcher | null;
  /** Lunges that missed (either dodge). */
  dodges: number;
  /** Lunges that ended in an obstacle. */
  lures: number;
}

/** A lunge point on the street (world x), from a round file. */
export interface LungePoint {
  x: number;
  /** Crouch length, or null for the tuning default. */
  warn: number | null;
  done: boolean;
}

export interface Prop {
  kind: 'bush';
  x: number;
}

export interface RunState {
  /** The rounds this attempt covers: from the checkpoint to the end of the game. */
  rounds: readonly Round[];
  /** Number of the first of them in the whole game, minus one (round 1 → 0). */
  first: number;
  /** World x of each round's start line (its street sign). */
  starts: number[];
  /** Index (in `rounds`) of the round the chicken is in. */
  at: number;
  phase: RunPhase;
  chicken: Chicken;
  pursuer: Pursuer;
  /** Cậu Vàng running with the husband (rounds 7–9), then running off; null when he's never been in this attempt. */
  hound: Hound | null;
  /** Cậu Vàng's ambush in the bush (round 10). */
  dog: Dog | null;
  obstacles: Obstacle[];
  lunges: LungePoint[];
  /** The auntie's throw points (rounds 4–5), her wind-up, and the slippers she's thrown. */
  throws: ThrowPoint[];
  windUp: WindUp | null;
  slippers: Slipper[];
  props: Prop[];
  stats: RunStats;
  lastHitT: number;
  /** Debug: nobody can catch you. */
  god: boolean;
}

export interface RunEvents {
  jumped: boolean;
  landed: boolean;
  fluttered: boolean;
  hit: boolean;
  /** The auntie: a wind-up (her warning) started, a slipper left her hand, a slipper hit the chicken (also `hit`). */
  wound: boolean;
  thrown: boolean;
  slipperHit: boolean;
  /** A timed obstacle's clock started (its warning, or the cart starting to move off). */
  timedWarn: ObstacleKind | null;
  auntieLanded: boolean;
  /** The husband: a lunge's warning sign, his leap, a miss, a lured crash, lying down, up again. */
  crouched: boolean;
  leapt: boolean;
  slammed: boolean;
  crashed: boolean;
  downed: boolean;
  gotUp: boolean;
  /** Cậu Vàng came running in to join the husband (a tag-team round's sign), or turned tail (round 10's). */
  dogJoined: boolean;
  dogFled: boolean;
  /** "VÀNG ƠI!", the dog's leap, the dog bowling the husband over. */
  yelled: boolean;
  dogLeapt: boolean;
  bowled: boolean;
  /** Index (in `rounds`) of a round the chicken just entered (a new checkpoint). */
  newRound: number | null;
  caught: boolean;
  /** Reached the end of the day: the slipper cutscene. */
  slipper: boolean;
  finished: boolean;
}

/** The chicken can't step back past the start of the street. */
const WORLD_MIN_X = 8;

export interface RunOptions {
  /** Game round number of rounds[0], minus one. */
  first?: number;
  god?: boolean;
}

export function createRun(rounds: readonly Round[], t: Tuning, opts: RunOptions = {}): RunState {
  if (!rounds.length) throw new Error('createRun: no rounds');
  const starts: number[] = [];
  let x = 0;
  for (const r of rounds) {
    starts.push(x);
    x += r.length;
  }
  const obstacles: Obstacle[] = [];
  const lunges: LungePoint[] = [];
  const throws: ThrowPoint[] = [];
  const props: Prop[] = [];
  let dog: Dog | null = null;
  rounds.forEach((r, i) => {
    const o = starts[i]!;
    for (const def of r.obstacles) obstacles.push(createObstacle(def, o));
    for (const l of r.lunges) lunges.push({ x: o + l.at, warn: l.warn ?? r.lungeWarn, done: false });
    for (const th of r.throws) throws.push({ x: o + th.at, warn: th.warn ?? r.throwWarn, done: false });
    for (const p of r.props) props.push({ kind: p.kind, x: o + p.x });
    if (r.dog) dog = createDog(o + r.dog.yellAt, o + r.dog.bush);
  });
  const first = rounds[0]!;
  const chicken = createChicken(first.start);
  const pursuer = createPursuer(first.pursuer, chicken.x, t);
  return {
    rounds,
    first: opts.first ?? 0,
    starts,
    at: 0,
    phase: 'play',
    chicken,
    pursuer,
    hound: first.dogChase ? walkInTogether(pursuer, t) : null,
    dog,
    obstacles,
    lunges,
    throws,
    windUp: null,
    slippers: [],
    props,
    stats: { time: 0, hits: 0, startGap: null, minGap: null, caughtBy: null, catcher: null, dodges: 0, lures: 0 },
    lastHitT: 0,
    god: !!opts.god,
  };
}

const noEvents = (): RunEvents => ({
  jumped: false,
  landed: false,
  fluttered: false,
  hit: false,
  wound: false,
  thrown: false,
  slipperHit: false,
  timedWarn: null,
  auntieLanded: false,
  crouched: false,
  leapt: false,
  slammed: false,
  crashed: false,
  downed: false,
  gotUp: false,
  dogJoined: false,
  dogFled: false,
  yelled: false,
  dogLeapt: false,
  bowled: false,
  newRound: null,
  caught: false,
  slipper: false,
  finished: false,
});

export const currentRound = (s: RunState): Round => s.rounds[s.at]!;
/** The round's number in the whole game (1–10). */
export const roundNumber = (s: RunState, i = s.at): number => s.first + i + 1;
/** World x of the end of a round (the next one's start line). */
export const roundEnd = (s: RunState, i = s.at): number => s.starts[i]! + s.rounds[i]!.length;
/** How far through the current round the chicken is (0–1). */
export const roundProgress = (s: RunState): number => Math.max(0, Math.min(1, (s.chicken.x - s.starts[s.at]!) / currentRound(s).length));
export const isNight = (s: RunState): boolean => currentRound(s).pursuer === 'husband';

/**
 * The current Gap in seconds: the closer of the pursuer and Cậu Vàng (when he's chasing too), or
 * null while neither is simply running after you.
 */
export function runGap(s: RunState, t: Tuning): number | null {
  const theirs = pursuerGap(s, t);
  const his = houndGap(s.hound, s.chicken, t);
  if (his === null) return theirs;
  return theirs === null ? his : Math.min(theirs, his);
}

function pursuerGap(s: RunState, t: Tuning): number | null {
  switch (s.pursuer.state) {
    case 'landed':
    case 'enter':
    case 'chase':
    case 'warn':
    case 'getup':
    case 'grab':
      return gapSeconds(s.chicken.x, s.pursuer.x, t);
    default:
      return null;
  }
}

/**
 * An attempt from a tag-team round's sign: Cậu Vàng walks in where the husband usually does, and
 * the husband a step (dogLead) behind him. Returns the dog.
 */
function walkInTogether(p: Pursuer, t: Tuning): Hound {
  const h = houndWalkIn(p.x, t);
  p.x -= t.dogLead;
  return h;
}

export function stepRun(s: RunState, input: InputFrame, t: Tuning, dt: number): RunEvents {
  const ev = noEvents();
  if (s.phase !== 'play') return ev;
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
    if (o.box.x > c.x + 400) break; // in order along the street: nothing further can matter yet
    if (stepObstacle(o, c.x, dt)) ev.timedWarn = o.kind;
    if (o.hit || c.invulnT > 0 || !isSolid(o) || !overlaps(box, o.box)) continue;
    o.hit = true;
    hitChicken(s, t, ev);
  }

  // The husband's lunges start at fixed points; one he's too busy for is dropped. A longer crouch
  // (warnScale, assist mode) starts earlier by what a sprint covers in the extra time, so it ends
  // where the round expects and the lunge plays out on the same stretch of street.
  const p = s.pursuer;
  if (p.kind === 'husband') {
    for (const l of s.lunges) {
      if (l.done) continue;
      const warn = l.warn ?? t.lungeWarn;
      const at = l.x - warn * (t.warnScale - 1) * t.sprintSpeed;
      if (at > c.x) break;
      if (c.x - at > t.lungeLate) l.done = true;
      else if (startLunge(p, warn * t.warnScale)) {
        l.done = true;
        ev.crouched = true;
      }
      break;
    }
  }

  const pe = stepPursuer(p, c, t, dt, s.stats.time - s.lastHitT, s.obstacles, s.god);
  if (pe.landed) {
    ev.auntieLanded = true;
  }
  ev.leapt = pe.leapt;
  ev.slammed = pe.slammed;
  ev.downed = pe.downed;
  ev.gotUp = pe.gotUp;
  if (pe.slammed) s.stats.dodges++;
  if (pe.crashed) {
    ev.crashed = true;
    s.stats.lures++;
  }
  if (pe.tripped) hitChicken(s, t, ev);
  stepThrows(s, t, dt, ev);
  if (s.stats.startGap === null && p.state === 'chase') s.stats.startGap = runGap(s, t);
  if (pe.caught) return caught(s, ev, pe.caught, p.kind);

  // Cậu Vàng at the husband's side (rounds 7–9): he grabs like the auntie does.
  const h = s.hound;
  if (h) {
    if (stepHound(h, c, t, dt, s.stats.time - s.lastHitT, s.god).caught) return caught(s, ev, 'grab', 'dog');
    keepBehind(p, h, c, t, dt);
  }

  if (s.dog) {
    const canBowl = p.state === 'enter' || p.state === 'chase' || p.state === 'warn' || p.state === 'dash';
    const de = stepDog(s.dog, c, t, dt, p, canBowl, s.god);
    ev.yelled = de.yelled;
    ev.dogLeapt = de.leapt;
    if (de.bowled) {
      ev.bowled = true;
      knockDown(p, t.dogCrashDazed, true);
    }
    if (de.caught) return caught(s, ev, 'dog', 'dog');
  }

  // The closest call: whoever is running after you (not the Drop, the walk-in or a lunge).
  const gaps: number[] = [];
  if (p.state === 'chase' || p.state === 'warn') gaps.push(gapSeconds(c.x, p.x, t));
  if (h?.state === 'chase') gaps.push(gapSeconds(c.x, h.x, t));
  if (gaps.length) s.stats.minGap = Math.min(s.stats.minGap ?? Infinity, ...gaps);

  // Into the next round (a new checkpoint), the end of the day, or the finish.
  while (c.x >= roundEnd(s)) {
    const next = s.rounds[s.at + 1];
    if (!next) {
      s.phase = 'finished';
      ev.finished = true;
      break;
    }
    if (next.pursuer !== currentRound(s).pursuer) {
      s.phase = 'slipper';
      ev.slipper = true;
      break;
    }
    s.at++;
    ev.newRound = s.at;
    // Cậu Vàng comes running for the tag-team rounds and runs off after them.
    if (next.dogChase && !houndChasing(s.hound)) {
      s.hound = houndJoin(c, p, t);
      ev.dogJoined = true;
    } else if (!next.dogChase && houndChasing(s.hound)) {
      houndLeave(s.hound);
      ev.dogFled = true;
    }
  }
  return ev;
}

/**
 * The auntie's slippers: a wind-up at each throw point (only while she's chasing; one she
 * couldn't start on time is dropped), the release, and the slippers in the air.
 */
function stepThrows(s: RunState, t: Tuning, dt: number, ev: RunEvents) {
  const c = s.chicken;
  const p = s.pursuer;
  if (p.kind === 'auntie') {
    for (const th of s.throws) {
      if (th.done) continue;
      if (th.x > c.x) break;
      if (c.x - th.x > t.throwLate) th.done = true;
      else if (p.state === 'chase' && !s.windUp) {
        th.done = true;
        s.windUp = { t: 0, warn: (th.warn ?? t.throwWarn) * t.warnScale };
        ev.wound = true;
      }
      break;
    }
  }
  const w = s.windUp;
  if (w) {
    w.t += dt;
    if (p.state !== 'chase') s.windUp = null; // she got it (grab): no throw
    else if (w.t >= w.warn) {
      s.windUp = null;
      s.slippers.push(releaseSlipper(p, t));
      ev.thrown = true;
    }
  }
  for (const sl of s.slippers) {
    if (stepSlipper(sl, c, t, dt, c.invulnT <= 0)) {
      hitChicken(s, t, ev);
      ev.slipperHit = true;
    }
  }
  // The ones lying far behind are forgotten.
  if (s.slippers.length && s.slippers[0]!.state === 'down' && s.slippers[0]!.x < c.x - 800) s.slippers.shift();
}

function hitChicken(s: RunState, t: Tuning, ev: RunEvents) {
  stumble(s.chicken, t);
  s.stats.hits++;
  s.lastHitT = s.stats.time;
  ev.hit = true;
}

function caught(s: RunState, ev: RunEvents, how: CaughtBy, who: Catcher): RunEvents {
  s.phase = 'caught';
  s.stats.caughtBy = how;
  s.stats.catcher = who;
  ev.caught = true;
  return ev;
}

/**
 * After the slipper cutscene: night. The chicken (back on its feet at `chickenX`) is in the first
 * night round, standing until the first input, and the husband starts his walk-in behind it.
 */
export function beginNight(s: RunState, t: Tuning, chickenX = s.chicken.x): void {
  if (s.phase !== 'slipper') return;
  s.at++;
  const c = createChicken(chickenX);
  s.chicken = c;
  s.pursuer = createPursuer(currentRound(s).pursuer, c.x, t);
  s.hound = currentRound(s).dogChase ? walkInTogether(s.pursuer, t) : null;
  s.stats.startGap = null;
  s.phase = 'play';
}
