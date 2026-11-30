// Cậu Vàng's tag team with the husband (the rounds marked "dogChase": 7–9). He chases the chicken
// the way the auntie does by day: at her speed (gap.ts: the base speed, Gap regrowth, the rubber
// band), on her leash, and he grabs on contact. He never lunges and never goes down, so a stumble
// still costs Gap while the husband lies in the road, and braking to dodge a lunge lets him close in.
//
// walk → chase   an attempt from a tag-team round's sign: he walks in where the husband usually
//                does, the husband a step behind him, and they break into a run together
// join → chase   crossing into a tag-team round mid-chase: he runs in from off the left edge (the
//                rubber band brings him up, as it would her) and takes the lead
// → turn → flee → gone   crossing into a round without him (round 10's sign): he skids, turns
//                round and runs off the way he came. He's back in the bush at the end (dog.ts).
// → grab         he caught the chicken.
//
// The husband keeps a step behind him while they both run (keepBehind, called by the run), so the
// two never pile up on one spot. Deterministic like the rest of the simulation.

import type { Chicken } from './chicken.ts';
import { gapSeconds, leashDistance, pursuerBaseSpeed, pursuerSpeed } from './gap.ts';
import { approach } from './geometry.ts';
import type { Pursuer } from './pursuer.ts';
import type { Tuning } from './tuning.ts';

export type HoundState = 'walk' | 'join' | 'chase' | 'turn' | 'flee' | 'grab' | 'gone';

export interface Hound {
  state: HoundState;
  /** s in the current state */
  t: number;
  /** World x, his centre. */
  x: number;
  /** px/s along the street (negative running away). */
  vx: number;
}

export interface HoundEvents {
  caught: boolean;
}

/** How far behind the chicken he gives up running away (px: well off the left of the screen). */
const FLEE_OFF = 500;

/** At a tag-team round's sign: walking in (`x` is the husband's usual walk-in spot). */
export function houndWalkIn(x: number, t: Tuning): Hound {
  return { state: 'walk', t: 0, x, vx: t.walkInSpeed };
}

/** Into a tag-team round mid-chase: he comes running in from behind everyone, off the screen. */
export function houndJoin(c: Chicken, p: Pursuer, t: Tuning): Hound {
  const back = Math.min(c.x - leashDistance(t), p.x) - t.dogJoinBehind;
  return { state: 'join', t: 0, x: back, vx: pursuerBaseSpeed(t) };
}

/** Is he after the chicken (a threat, on the camera's list)? `join` counts: he's coming. */
export const houndChasing = (h: Hound | null): h is Hound => !!h && (h.state === 'walk' || h.state === 'join' || h.state === 'chase');

/** His Gap in seconds (as gap.ts measures hers), or null when he isn't chasing. */
export function houndGap(h: Hound | null, c: Chicken, t: Tuning): number | null {
  return houndChasing(h) ? gapSeconds(c.x, h.x, t) : null;
}

/** He's had enough (a round without him): he turns round and runs off. */
export function houndLeave(h: Hound): void {
  if (h.state === 'grab' || h.state === 'gone' || h.state === 'turn' || h.state === 'flee') return;
  enter(h, 'turn');
}

/**
 * @param cleanTime seconds since the chicken last stumbled (for Gap regrowth)
 * @param god if true he never catches the chicken (debug)
 */
export function stepHound(h: Hound, c: Chicken, t: Tuning, dt: number, cleanTime: number, god = false): HoundEvents {
  const ev: HoundEvents = { caught: false };
  const farthest = c.x - leashDistance(t);
  h.t += dt;
  switch (h.state) {
    case 'walk':
      h.vx = t.walkInSpeed;
      h.x += h.vx * dt;
      leash(h, c, farthest);
      if (grab(h, c, t, god)) ev.caught = true;
      else if (h.t >= t.walkInTime) enter(h, 'chase');
      break;
    case 'join':
    case 'chase': {
      const gap = gapSeconds(c.x, h.x, t);
      h.vx = approach(h.vx, pursuerSpeed(t, gap, cleanTime), t.pursuerAccel * dt);
      h.x += h.vx * dt;
      // Running in, he's off the leash until he reaches it (it would snap him on screen).
      if (h.state === 'join' && h.x >= farthest) enter(h, 'chase');
      if (h.state === 'chase') leash(h, c, farthest);
      if (grab(h, c, t, god)) ev.caught = true;
      break;
    }
    case 'turn':
      // A skid to a stop, then he's turned round.
      h.vx = approach(h.vx, 0, (pursuerBaseSpeed(t) / Math.max(0.05, t.dogTurnTime)) * 2 * dt);
      h.x += h.vx * dt;
      if (h.t >= t.dogTurnTime) {
        enter(h, 'flee');
        h.vx = -pursuerBaseSpeed(t);
      }
      break;
    case 'flee':
      h.vx = -pursuerBaseSpeed(t);
      h.x += h.vx * dt;
      if (h.x < c.x - FLEE_OFF) enter(h, 'gone');
      break;
    case 'grab':
    case 'gone':
      break;
  }
  return ev;
}

/**
 * The husband keeps a step (dogLead) behind his dog while they both run. Ahead of that spot (he
 * got up in front of him, or the dog is still running in), he drops back at dogMakeWay rather than
 * jumping, and never past his own leash. His lunges, and him lying down, aren't touched.
 */
export function keepBehind(p: Pursuer, h: Hound | null, c: Chicken, t: Tuning, dt: number): void {
  if (!h || (h.state !== 'walk' && h.state !== 'chase')) return;
  if (p.state !== 'enter' && p.state !== 'chase' && p.state !== 'warn') return;
  const spot = Math.max(h.x - t.dogLead, c.x - leashDistance(t));
  if (p.x <= spot) return;
  p.x = Math.max(spot, p.x - t.dogMakeWay * dt);
  p.vx = Math.min(p.vx, Math.max(h.vx, 0));
}

function leash(h: Hound, c: Chicken, farthest: number) {
  if (h.x < farthest) {
    h.x = farthest;
    h.vx = Math.max(h.vx, c.vx); // on the leash he runs as fast as the chicken
  }
}

/** Contact: he has it. In god mode he just stays a whisker behind. */
function grab(h: Hound, c: Chicken, t: Tuning, god: boolean): boolean {
  if (c.x - h.x > t.grabReach) return false;
  if (god) {
    h.x = c.x - t.grabReach - 0.01;
    h.vx = Math.min(h.vx, Math.max(0, c.vx));
    return false;
  }
  enter(h, 'grab');
  return true;
}

function enter(h: Hound, state: HoundState) {
  h.state = state;
  h.t = 0;
  if (state === 'grab' || state === 'gone') h.vx = 0;
}
