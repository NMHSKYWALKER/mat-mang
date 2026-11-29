// Cậu Vàng, the family dog, at the end of round 10. The first threat that comes from the front.
//
// hidden → rustle → leap → run → gone
// - hidden: a suspicious bush with a tail poking out. When the chicken passes the yell point, the
//   husband yells "VÀNG ƠI!" and the bush starts rustling (the warning).
// - leap: when the chicken is within `dogTrigger` px of the bush, he leaps out at it, high, with
//   his underside at `dogBottom`: a ducking chicken fits under him, a standing one doesn't, and a
//   jumping one goes straight into his mouth. Same trigger, same timing, same dodge every time.
// - run: he lands behind the chicken and keeps running, straight into the husband if he's there
//   (they go down in a heap), or off the screen.
// Deterministic like the rest of the simulation.

import type { Chicken } from './chicken.ts';
import { chickenBox } from './chicken.ts';
import { overlaps, type Box } from './geometry.ts';
import type { Pursuer } from './pursuer.ts';
import type { Tuning } from './tuning.ts';

export type DogState = 'hidden' | 'rustle' | 'leap' | 'run' | 'gone';

export interface Dog {
  state: DogState;
  t: number;
  /** World x of the bush's centre. */
  bushX: number;
  /** World x where the husband yells. */
  yellX: number;
  x: number; // centre
  y: number; // underside, px above the ground
  /** He ran into the husband. */
  hitHusband: boolean;
}

export interface DogEvents {
  yelled: boolean;
  leapt: boolean;
  caught: boolean;
  /** He ran into the husband and knocked him down. */
  bowled: boolean;
}

/** How far past the chicken's start he gives up running (px off the left of the screen). */
const RUN_OFF = 400;

export function createDog(yellX: number, bushX: number): Dog {
  return { state: 'hidden', t: 0, bushX, yellX, x: bushX, y: 0, hitHusband: false };
}

/** His body in the air (for catching the chicken). */
export function dogBox(d: Dog, t: Tuning): Box {
  return { x: d.x - t.dogBodyW / 2, y: d.y, w: t.dogBodyW, h: t.dogBodyH };
}

/** His height during the leap: up out of the bush fast, level across, down at the end. */
function leapY(time: number, t: Tuning): number {
  const rise = 0.06;
  const fall = 0.16;
  if (time < rise) return 4 + ((t.dogBottom - 4) * time) / rise;
  const left = t.dogLeapTime - time;
  if (left < fall) return Math.max(0, (t.dogBottom * left) / fall);
  return t.dogBottom;
}

/**
 * @param husband the pursuer, for the collision after the leap (null if there's none)
 * @param canBowl whether the husband is somewhere the dog can run into him
 */
export function stepDog(d: Dog, c: Chicken, t: Tuning, dt: number, husband: Pursuer | null, canBowl: boolean, god = false): DogEvents {
  const ev: DogEvents = { yelled: false, leapt: false, caught: false, bowled: false };
  d.t += dt;
  switch (d.state) {
    case 'hidden':
      if (c.x >= d.yellX) {
        d.state = 'rustle';
        d.t = 0;
        ev.yelled = true;
      }
      break;
    case 'rustle':
      if (d.bushX - c.x <= t.dogTrigger) {
        d.state = 'leap';
        d.t = 0;
        d.x = d.bushX;
        d.y = leapY(0, t);
        ev.leapt = true;
      }
      break;
    case 'leap':
      d.x -= t.dogSpeed * dt;
      d.y = leapY(d.t, t);
      if (!god && overlaps(dogBox(d, t), chickenBox(c, t))) {
        ev.caught = true;
        d.state = 'gone';
        break;
      }
      if (d.t >= t.dogLeapTime) {
        d.state = 'run';
        d.t = 0;
        d.y = 0;
      }
      break;
    case 'run':
      d.x -= t.dogSpeed * dt;
      if (husband && canBowl && !d.hitHusband && d.x <= husband.x + 10) {
        d.hitHusband = true;
        ev.bowled = true;
        d.state = 'gone';
      } else if (d.x < c.x - RUN_OFF) {
        d.state = 'gone';
      }
      break;
    case 'gone':
      break;
  }
  return ev;
}
