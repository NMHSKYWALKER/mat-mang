// The pursuer: one small state machine for both the auntie (day) and the husband (night).
//
// The auntie: drop → landed → chase → grab
// - drop: her shadow appears on the chicken and grows for `dropTime`, sliding after it at
//   `shadowFollowSpeed`. She lands where the shadow is; anything inside it is caught.
// - landed: she gets up (`landRecover`), then chases.
//
// The husband: enter → chase ⇄ (warn → dash → dive → slide → dazed → getup) → grab
// - enter: he lumbers in from behind at `walkInSpeed`, then breaks into a run (his Drop).
// - warn: the Lunge's warning sign. He crouches (and grunts) while he keeps running.
// - dash: when the crouch ends he commits: he aims at where the chicken will be if it keeps its
//   current speed, and charges along the ground.
// - dive: for the last `diveTime` (or sooner, if the chicken stopped right in front of him) he's
//   in the air and can't hurt anyone, then he belly-flops onto the spot. A chicken on the ground
//   there is caught; one in the air (jumped) is safe. Braking or easing off after he commits
//   leaves the chicken short of the spot, so he flies over it. Slowing down during the crouch
//   doesn't work: he aims at the slower chicken.
// - slide: on his belly at the charge's speed for `slideTime`: still a catch if he slides into a
//   chicken on the ground, and he smashes the first obstacle in his way (luring) and stops there.
// - dazed: lies there. The chicken trips over him if it doesn't hop. He gets up once the chicken
//   is past him and has stayed past for long enough, or once it's nearly a leash ahead.
// - chase (both): runs at the speed from gap.ts (base, regrowth, rubber band). Grabs on contact.
//
// In the chasing states they're on the leash (gap.ts): never further behind than leashDistance,
// so they stay on screen however well you run.

import type { Chicken } from './chicken.ts';
import { chickenBox } from './chicken.ts';
import { gapSeconds, leashDistance, pursuerSpeed } from './gap.ts';
import { approach, overlaps, type Box } from './geometry.ts';
import { isSolid, type Obstacle } from './obstacles.ts';
import type { PursuerKind } from './round.ts';
import type { Tuning } from './tuning.ts';

export type PursuerState = 'drop' | 'landed' | 'enter' | 'chase' | 'warn' | 'dash' | 'dive' | 'slide' | 'dazed' | 'getup' | 'grab';
export type CaughtBy = 'drop' | 'grab' | 'lunge' | 'dog';

/** One lunge, fixed when the crouch ends. Times are from that moment. */
export interface Lunge {
  /** s of crouch (the warning sign). */
  warn: number;
  /** px/s along the ground and through the air. */
  speed: number;
  /** s from committing to landing. */
  time: number;
  /** s from committing to leaving the ground. */
  leapAt: number;
  /** World x he lands on: where the chicken would be at its speed when he committed. */
  target: number;
  /** s since committing. */
  t: number;
}

export interface Pursuer {
  kind: PursuerKind;
  state: PursuerState;
  t: number; // s in the current state
  x: number; // world px, centre (during the drop: where she will land)
  y: number; // px above the ground (the husband's leap)
  vx: number;
  shadowX: number;
  lunge: Lunge | null;
  /** While down: s the chicken has been safely past him. */
  downT: number;
  /** While down: how long the chicken has to stay past before he gets up. */
  downFor: number;
  /** He slid into an obstacle (lured), or the dog ran into him. */
  crashed: boolean;
  /** Knocked out for good (the dog): stays down, off the leash. */
  ko: boolean;
  /** The chicken already tripped over him this time he's down. */
  tripped: boolean;
}

export interface PursuerEvents {
  /** The auntie landed and the chicken was clear. */
  landed: boolean;
  /** She or he caught the chicken. */
  caught: CaughtBy | null;
  /** A lunge's warning started (crouch + grunt). */
  crouched: boolean;
  /** He left the ground. */
  leapt: boolean;
  /** He belly-flopped and missed. */
  slammed: boolean;
  /** He slid into this obstacle and smashed it. */
  crashed: Obstacle | null;
  /** He's lying still (after a slide or a crash). */
  downed: boolean;
  gotUp: boolean;
  /** The chicken tripped over him while he was down. */
  tripped: boolean;
}

const noEvents = (): PursuerEvents => ({
  landed: false,
  caught: null,
  crouched: false,
  leapt: false,
  slammed: false,
  crashed: null,
  downed: false,
  gotUp: false,
  tripped: false,
});

/** The shortest lunge, from commit to landing (s), so a leap from close by is still visible. */
const MIN_LUNGE_TIME = 0.3;
/** While charging, he leaps early if the chicken is this close in front (px, centre to centre). */
const LEAP_RANGE = 30;
/** How far past an obstacle he lands when his slide trips over it (px). */
const TUMBLE = 24;
/**
 * Room a chicken needs after hopping over him before the next obstacle (px): a full jump lands
 * about this far past him, and needs a moment on the ground to jump again.
 */
const CLEAR_AHEAD = 80;

export function createPursuer(kind: PursuerKind, chickenX: number, t: Tuning): Pursuer {
  const p: Pursuer = {
    kind,
    state: kind === 'auntie' ? 'drop' : 'enter',
    t: 0,
    x: kind === 'auntie' ? chickenX : chickenX - t.walkInDistance,
    y: 0,
    vx: kind === 'auntie' ? 0 : t.walkInSpeed,
    shadowX: chickenX,
    lunge: null,
    downT: 0,
    downFor: 0,
    crashed: false,
    ko: false,
    tripped: false,
  };
  return p;
}

/** The shadow's radius during the drop: it grows as she falls. */
export function shadowRadius(p: Pursuer, t: Tuning): number {
  const k = Math.min(1, p.t / t.dropTime);
  return t.shadowStartRadius + (t.shadowEndRadius - t.shadowStartRadius) * k;
}

/** His body lying on the ground (landing, sliding, dazed). */
export function bellyBox(p: Pursuer, t: Tuning): Box {
  return { x: p.x - t.bellyW / 2, y: 0, w: t.bellyW, h: t.bellyH };
}

/** Is he in the middle of a lunge (warning sign to landing)? */
export const isLunging = (p: Pursuer): boolean => p.state === 'warn' || p.state === 'dash' || p.state === 'dive' || p.state === 'slide';
/** Is he lying on the ground or getting up (harmless, in front of or behind the chicken)? */
export const isDown = (p: Pursuer): boolean => p.state === 'dazed' || p.state === 'getup';

/** Starts a lunge's warning (the run calls this at the round's lunge points). */
export function startLunge(p: Pursuer, warn: number): boolean {
  if (p.kind !== 'husband' || p.state !== 'chase') return false;
  enter(p, 'warn');
  p.lunge = { warn, speed: 0, time: 0, leapAt: 0, target: 0, t: 0 };
  return true;
}

/**
 * Plans the lunge when the crouch ends: he'll land where the chicken would be if it kept its
 * current speed, charging at `lungeSpeedRatio` × sprint speed.
 */
export function planLunge(p: Pursuer, c: Chicken, t: Tuning, warn: number): Lunge {
  const charge = t.lungeSpeedRatio * t.sprintSpeed;
  const d0 = Math.max(0, c.x - p.x);
  const closing = Math.max(1, charge - c.vx);
  const time = Math.max(MIN_LUNGE_TIME, d0 / closing);
  const target = c.x + c.vx * time;
  return {
    warn,
    speed: (target - p.x) / time,
    time,
    leapAt: Math.max(0, time - t.diveTime),
    target,
    t: 0,
  };
}

/** His height during a leap (an arc peaking at `diveHeight`). */
export function leapHeight(l: Lunge, t: Tuning): number {
  const air = l.time - l.leapAt;
  if (air <= 0 || l.t <= l.leapAt) return 0;
  const s = Math.min(1, (l.t - l.leapAt) / air);
  return 4 * t.diveHeight * s * (1 - s);
}

/**
 * @param cleanTime seconds since the chicken last stumbled (for Gap regrowth)
 * @param obstacles what his belly slide can crash into
 * @param god if true nobody catches the chicken (debug)
 */
export function stepPursuer(
  p: Pursuer,
  c: Chicken,
  t: Tuning,
  dt: number,
  cleanTime: number,
  obstacles: readonly Obstacle[] = [],
  god = false,
): PursuerEvents {
  const ev = noEvents();
  const farthest = c.x - leashDistance(t);
  p.t += dt;
  switch (p.state) {
    case 'drop': {
      p.shadowX = Math.max(approach(p.shadowX, c.x, t.shadowFollowSpeed * dt), farthest);
      p.x = p.shadowX;
      if (p.t >= t.dropTime) {
        if (Math.abs(c.x - p.shadowX) < t.shadowEndRadius && !god) {
          enter(p, 'grab');
          ev.caught = 'drop';
        } else {
          enter(p, 'landed');
          ev.landed = true;
        }
      }
      break;
    }
    case 'landed':
      p.x = Math.max(p.x, farthest);
      if (p.t >= t.landRecover) enter(p, 'chase');
      break;
    case 'enter':
      p.vx = t.walkInSpeed;
      p.x += p.vx * dt;
      leash(p, c, farthest);
      if (p.t >= t.walkInTime) enter(p, 'chase');
      grabCheck(p, c, t, ev, god, 'grab');
      break;
    case 'chase':
    case 'warn': {
      const gap = gapSeconds(c.x, p.x, t);
      p.vx = approach(p.vx, pursuerSpeed(t, gap, cleanTime), t.pursuerAccel * dt);
      p.x += p.vx * dt;
      leash(p, c, farthest);
      if (grabCheck(p, c, t, ev, god, 'grab')) break;
      if (p.state === 'warn' && p.lunge && p.t >= p.lunge.warn) {
        p.lunge = planLunge(p, c, t, p.lunge.warn);
        const next = p.lunge.leapAt > 0 ? 'dash' : 'dive';
        enter(p, next);
        if (next === 'dive') ev.leapt = true;
      }
      break;
    }
    case 'dash':
    case 'dive': {
      const l = p.lunge!;
      l.t += dt;
      p.vx = l.speed;
      p.x += l.speed * dt;
      // He leaps `diveTime` before landing, or sooner if a chicken that stopped short is right in
      // front of him: once committed he only hurts you where he lands.
      if (p.state === 'dash' && (l.t >= l.leapAt || c.x - p.x <= LEAP_RANGE)) {
        l.leapAt = Math.min(l.leapAt, l.t);
        enter(p, 'dive');
        ev.leapt = true;
      }
      if (p.state === 'dive') {
        p.y = leapHeight(l, t);
        if (l.t >= l.time) {
          p.x = l.target;
          p.y = 0;
          enter(p, 'slide');
          p.vx = l.speed;
          if (bellyCatch(p, c, t, ev, god)) break;
          ev.slammed = true;
        }
      }
      break;
    }
    case 'slide': {
      p.x += p.vx * dt;
      if (bellyCatch(p, c, t, ev, god)) break;
      const belly = bellyBox(p, t);
      const hit = obstacles.find((o) => isSolid(o) && overlaps(belly, o.box));
      if (hit) {
        // Lured: he smashes it (out of everyone's way), tumbles over it and lands on his face
        // beyond it, clear of a chicken coming down from its jump.
        smash(p, hit, t);
        ev.crashed = hit;
        settle(p, obstacles, t);
        goDown(p, t.crashDazedTime, true);
        ev.downed = true;
      } else if (p.t >= t.slideTime) {
        const crashed = settle(p, obstacles, t);
        if (crashed) ev.crashed = crashed;
        goDown(p, crashed ? t.crashDazedTime : t.dazedTime, !!crashed);
        ev.downed = true;
      }
      break;
    }
    case 'dazed': {
      const past = c.x - p.x;
      if (past >= t.getUpClearance) p.downT += dt;
      // The chicken trips over him if it runs into him on the ground.
      if (!p.tripped && c.invulnT <= 0 && overlaps(chickenBox(c, t), bellyBox(p, t))) {
        p.tripped = true;
        ev.tripped = true;
      }
      const nearLeash = past >= leashDistance(t) - t.sprintSpeed * t.getUpTime;
      if ((p.downT >= p.downFor && past >= t.getUpClearance) || (nearLeash && !p.ko)) {
        p.ko = false;
        enter(p, 'getup');
        ev.gotUp = true;
      }
      break;
    }
    case 'getup':
      leash(p, c, farthest);
      if (p.t >= t.getUpTime) {
        enter(p, 'chase');
        p.crashed = false;
      }
      break;
    case 'grab':
      break;
  }
  return ev;
}

/** He smashes an obstacle and tumbles over it, landing beyond it. */
function smash(p: Pursuer, o: Obstacle, t: Tuning) {
  o.smashed = true;
  p.x = Math.max(p.x, o.box.x + o.box.w + t.bellyW / 2 + TUMBLE);
}

/**
 * Where he finally lies: never just in front of an obstacle, where hopping over him would drop
 * the chicken onto it. His momentum carries him into anything that close (a low obstacle gets
 * smashed and he tumbles past it; wires and washing he slides under). Returns the last obstacle
 * he smashed, if any.
 */
function settle(p: Pursuer, obstacles: readonly Obstacle[], t: Tuning): Obstacle | null {
  let smashed: Obstacle | null = null;
  for (let n = 0; n < 4; n++) {
    const far = p.x + t.bellyW / 2;
    const next = obstacles.find((o) => !o.smashed && o.timed?.state !== 'gone' && o.box.x + o.box.w > p.x - t.bellyW / 2 && o.box.x < far + CLEAR_AHEAD);
    if (!next) break;
    if (next.box.y < t.bellyH) {
      smash(p, next, t);
      smashed = next;
    } else {
      p.x = Math.max(p.x, next.box.x + next.box.w + t.bellyW / 2 + TUMBLE);
    }
  }
  return smashed;
}

/** He lies down for at least `downFor` s of the chicken being past him. */
function goDown(p: Pursuer, downFor: number, crashed: boolean) {
  enter(p, 'dazed');
  p.downT = 0;
  p.downFor = downFor;
  p.crashed = crashed;
  p.tripped = false;
  p.lunge = null;
}

/** Knocked down by something else (Cậu Vàng running into him). */
export function knockDown(p: Pursuer, downFor: number, ko: boolean): void {
  goDown(p, downFor, true);
  p.ko = ko;
  p.y = 0;
}

function leash(p: Pursuer, c: Chicken, farthest: number) {
  if (p.x < farthest) {
    p.x = farthest;
    p.vx = Math.max(p.vx, c.vx); // on the leash they run as fast as the chicken
  }
}

/** Contact on the ground: a grab (or a tackle at the end of a charge). Returns true if caught. */
function grabCheck(p: Pursuer, c: Chicken, t: Tuning, ev: PursuerEvents, god: boolean, how: CaughtBy): boolean {
  if (c.x - p.x > t.grabReach) return false;
  if (god) {
    p.x = c.x - t.grabReach - 0.01;
    p.vx = Math.min(p.vx, Math.max(0, c.vx));
    return false;
  }
  enter(p, 'grab');
  ev.caught = how;
  return true;
}

/** His belly landing on, or sliding into, a chicken on the ground. Returns true if caught. */
function bellyCatch(p: Pursuer, c: Chicken, t: Tuning, ev: PursuerEvents, god: boolean): boolean {
  if (god || !overlaps(chickenBox(c, t), bellyBox(p, t))) return false;
  enter(p, 'grab');
  ev.caught = 'lunge';
  return true;
}

function enter(p: Pursuer, state: PursuerState) {
  p.state = state;
  p.t = 0;
  if (state === 'grab' || state === 'landed' || state === 'dazed' || state === 'getup') p.vx = 0;
  if (state !== 'dive') p.y = 0;
}
