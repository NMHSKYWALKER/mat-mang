// The pursuer: one small state machine. Phase 1 has the auntie's states:
//   drop → landed → chase → grab
// - drop: her shadow appears on the chicken and grows for `dropTime`, sliding after it at
//   `shadowFollowSpeed`. She lands where the shadow is; anything inside it is caught.
// - landed: she gets up (`landRecover`), then chases.
// - chase: runs at the speed from gap.ts (base, regrowth, rubber band). Grabs on contact.
// In every state she's on the leash (gap.ts): never further behind than leashDistance, so she
// stays on screen however well you run.
// Phase 2 adds the husband's warn → dash → dive → dazed to the same machine.

import type { Chicken } from './chicken.ts';
import { gapSeconds, leashDistance, pursuerSpeed } from './gap.ts';
import { approach } from './geometry.ts';
import type { Tuning } from './tuning.ts';

export type PursuerState = 'drop' | 'landed' | 'chase' | 'grab';

export interface Pursuer {
  state: PursuerState;
  t: number; // s in the current state
  x: number; // world px, her centre (during the drop: where she will land)
  vx: number;
  shadowX: number;
}

export interface PursuerEvents {
  /** She landed and the chicken was clear. */
  landed: boolean;
  /** She caught the chicken: landed on it, or grabbed it. */
  caught: 'drop' | 'grab' | null;
}

export function createPursuer(chickenX: number): Pursuer {
  return { state: 'drop', t: 0, x: chickenX, vx: 0, shadowX: chickenX };
}

/** The shadow's radius during the drop: it grows as she falls. */
export function shadowRadius(p: Pursuer, t: Tuning): number {
  const k = Math.min(1, p.t / t.dropTime);
  return t.shadowStartRadius + (t.shadowEndRadius - t.shadowStartRadius) * k;
}

/**
 * @param cleanTime seconds since the chicken last stumbled (for Gap regrowth)
 * @param god if true she never catches the chicken (debug)
 */
export function stepPursuer(p: Pursuer, c: Chicken, t: Tuning, dt: number, cleanTime: number, god = false): PursuerEvents {
  const ev: PursuerEvents = { landed: false, caught: null };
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
    case 'chase': {
      const gap = gapSeconds(c.x, p.x, t);
      p.vx = approach(p.vx, pursuerSpeed(t, gap, cleanTime), t.pursuerAccel * dt);
      p.x += p.vx * dt;
      if (p.x < farthest) {
        p.x = farthest;
        p.vx = Math.max(p.vx, c.vx); // on the leash she runs as fast as the chicken
      }
      if (c.x - p.x <= t.grabReach) {
        if (god) {
          p.x = c.x - t.grabReach - 0.01;
          p.vx = Math.min(p.vx, Math.max(0, c.vx));
        } else {
          enter(p, 'grab');
          ev.caught = 'grab';
        }
      }
      break;
    }
    case 'grab':
      break;
  }
  return ev;
}

function enter(p: Pursuer, state: PursuerState) {
  p.state = state;
  p.t = 0;
  if (state !== 'chase') p.vx = 0;
}
