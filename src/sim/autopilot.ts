// A simple bot that plays: sprints, jumps (and flutters over long holes), ducks under wires,
// washing and the auntie's slippers, eases off for motorbikes, carts and falling pots, dodges the
// husband's lunges (by jumping as he lands, or by braking as he charges), hops over him while
// he's down, and ducks under Cậu Vàng. The tests use it to prove every round can be beaten, and the debug panel can
// switch it on to watch a clean run.
// With Cậu Vàng running behind (rounds 7–9) braking under a lunge lets him catch up, so there
// even the braking bot jumps.

import type { ActionFlags, InputFrame } from '../input/input.ts';
import type { Box } from './geometry.ts';
import { houndChasing } from './dog-chase.ts';
import { clearsIn, type Obstacle, type ObstacleKind } from './obstacles.ts';
import { bellyBox } from './pursuer.ts';
import type { RunState } from './run.ts';
import { SLIPPER_W } from './throws.ts';
import type { Tuning } from './tuning.ts';

/** How the bot dodges a lunge: Dodge A (jump as he lands) or Dodge B (brake as he charges). */
export type DodgeStyle = 'jump' | 'brake';

const none = (): ActionFlags => ({ left: false, right: false, jump: false, duck: false });

export class Autopilot {
  private prev: ActionFlags = none();
  readonly style: DodgeStyle;

  constructor(style: DodgeStyle = 'jump') {
    this.style = style;
  }

  next(s: RunState, t: Tuning): InputFrame {
    const held = decide(s, t, this.prev, this.style);
    const pressed: ActionFlags = {
      left: held.left && !this.prev.left,
      right: held.right && !this.prev.right,
      jump: held.jump && !this.prev.jump,
      duck: held.duck && !this.prev.duck,
    };
    this.prev = held;
    return { held, pressed };
  }
}

/** Something in the way, as the bot sees it: an obstacle, or the husband lying in the road. */
interface Thing {
  kind: ObstacleKind | 'husband';
  box: Box;
  obstacle: Obstacle | null;
}

function nextThing(s: RunState, t: Tuning): Thing | null {
  const back = s.chicken.x - t.boxW / 2;
  let found: Thing | null = null;
  for (const o of s.obstacles) {
    if (o.hit || o.timed?.state === 'gone') continue;
    if (o.box.x + o.box.w > back) {
      found = { kind: o.kind, box: o.box, obstacle: o };
      break;
    }
  }
  const p = s.pursuer;
  if (p.state === 'dazed' && !p.tripped) {
    const b = bellyBox(p, t);
    if (b.x + b.w > back && (!found || b.x < found.box.x)) found = { kind: 'husband', box: b, obstacle: null };
  }
  return found;
}

/** Seconds to cover `dist` px from speed `vx`, speeding up to a sprint. */
function arrivalAtSprint(dist: number, vx: number, t: Tuning): number {
  const v0 = Math.max(0, vx);
  const tAcc = Math.max(0, (t.sprintSpeed - v0) / t.accel);
  const dAcc = ((v0 + t.sprintSpeed) / 2) * tAcc;
  if (dist <= dAcc) return (-v0 + Math.sqrt(v0 * v0 + 2 * t.accel * dist)) / t.accel;
  return tAcc + (dist - dAcc) / t.sprintSpeed;
}

/** Seconds into a full-height jump before the chicken's feet are above `h`. */
function timeToClear(h: number, t: Tuning): number {
  const v = t.jumpVelocity;
  const disc = v * v - 2 * t.gravity * h;
  return disc <= 0 ? Infinity : (v - Math.sqrt(disc)) / t.gravity;
}

function decide(s: RunState, t: Tuning, prev: ActionFlags, style: DodgeStyle): ActionFlags {
  const c = s.chicken;
  const p = s.pursuer;
  const out: ActionFlags = { left: false, right: true, jump: false, duck: false };

  // Cậu Vàng: duck from just before he leaps until he's gone past.
  const d = s.dog;
  if (d && ((d.state === 'rustle' && d.bushX - c.x < t.dogTrigger + 30) || (d.state === 'leap' && d.x + t.dogBodyW / 2 > c.x - t.duckBoxW))) {
    out.duck = true;
    return out;
  }

  // The husband's lunge, once he's committed (charging or in the air).
  const l = p.lunge;
  if (l && (p.state === 'dash' || p.state === 'dive')) {
    if (style === 'brake' && !houndChasing(s.hound)) {
      out.right = false;
      out.left = c.vx > 0; // stop, don't step back
      return out;
    }
    const toLand = l.time - l.t;
    if (c.grounded) out.jump = toLand <= 0.22;
    else out.jump = c.vy > 0;
    return out;
  }
  // Still in the air over his slide: keep the jump going.
  if (p.state === 'slide' && !c.grounded) {
    out.jump = c.vy > 0;
    return out;
  }

  const o = nextThing(s, t);
  const front = c.x + t.boxW / 2;

  // A slipper about to catch it up from behind: duck (on the ground) until it's gone past. The
  // rest (easing off, braking) still applies; a jump waits.
  const slipper = c.grounded && slipperComing(s, t);

  // Mid-jump: hold to the top, then flutter if the landing would come up short.
  if (!c.grounded) {
    const wantFlutter = o?.kind === 'pothole' && o.box.w + t.boxW > (2 * t.jumpVelocity * c.vx) / t.gravity - 6;
    if (c.vy > 60) out.jump = true;
    else if (wantFlutter && !c.fluttered && c.vy > -t.flutterWindow + 10) out.jump = !prev.jump;
    else out.jump = c.flutterT > 0;
    if ((o?.kind === 'wires' || o?.kind === 'clothesline') && o.box.x - front < 40) out.duck = true;
    return out;
  }
  if (slipper) out.duck = true;
  if (!o) return out;
  const dist = o.box.x - front;

  switch (o.kind) {
    case 'wires':
    case 'clothesline':
      out.duck ||= dist < 25;
      break;
    case 'moto':
    case 'cart':
    case 'fallpot': {
      // Arrive just after it's out of the way, losing as little as possible: ease off only while
      // sprinting from here would still get there too soon (brake if easing isn't enough).
      const tm = o.obstacle!.timed!;
      const left = clearsIn(o.obstacle!);
      const triggered = tm.state !== 'idle' || c.x >= o.box.x - tm.trigger - 40;
      if (!triggered || dist < 0) break;
      if (arrivalAtSprint(dist, c.vx, t) < left + 0.03) {
        out.right = false;
        out.left = dist / Math.max(1, left) < t.cruiseSpeed - 30 && c.vx > 0;
      }
      break;
    }
    default: {
      const lead = c.vx * timeToClear(o.box.h + 1, t) + 2;
      if (dist > 0 && dist <= Math.max(lead, 3) && !slipper) out.jump = true;
    }
  }
  return out;
}

/** Is one of her slippers in the air and about to reach the chicken (or over it)? */
function slipperComing(s: RunState, t: Tuning): boolean {
  const c = s.chicken;
  const back = c.x - t.duckBoxW / 2;
  for (const sl of s.slippers) {
    if (sl.state !== 'flying') continue;
    const nose = sl.x + SLIPPER_W / 2;
    const tail = sl.x - SLIPPER_W / 2;
    const closing = Math.max(1, sl.vx - c.vx);
    if (tail < c.x + t.duckBoxW / 2 && (back - nose) / closing < 0.15) return true;
  }
  return false;
}
