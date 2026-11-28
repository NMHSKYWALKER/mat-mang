// A simple bot that plays a round: sprints, jumps (and flutters over long holes), ducks under
// wires and eases off for motorbikes. The tests use it to prove a round can be beaten, and the
// debug panel can switch it on to watch a clean run.

import type { ActionFlags, InputFrame } from '../input/input.ts';
import type { Obstacle } from './obstacles.ts';
import type { RunState } from './run.ts';
import type { Tuning } from './tuning.ts';

export class Autopilot {
  private prev: ActionFlags = { left: false, right: false, jump: false, duck: false };

  next(s: RunState, t: Tuning): InputFrame {
    const held = decide(s, t, this.prev);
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

function nextObstacle(s: RunState, t: Tuning): Obstacle | null {
  const back = s.chicken.x - t.boxW / 2;
  for (const o of s.obstacles) {
    if (o.hit || o.timed?.state === 'gone') continue;
    if (o.box.x + o.box.w > back) return o;
  }
  return null;
}

/** Seconds into a full-height jump before the chicken's feet are above `h`. */
function timeToClear(h: number, t: Tuning): number {
  const v = t.jumpVelocity;
  const disc = v * v - 2 * t.gravity * h;
  return disc <= 0 ? Infinity : (v - Math.sqrt(disc)) / t.gravity;
}

function decide(s: RunState, t: Tuning, prev: ActionFlags): ActionFlags {
  const c = s.chicken;
  const out: ActionFlags = { left: false, right: true, jump: false, duck: false };
  const o = nextObstacle(s, t);
  const front = c.x + t.boxW / 2;

  // Mid-jump: hold to the top, then flutter if the landing would come up short.
  if (!c.grounded) {
    const wantFlutter = o?.kind === 'pothole' && o.box.w + t.boxW > (2 * t.jumpVelocity * c.vx) / t.gravity - 6;
    if (c.vy > 60) out.jump = true;
    else if (wantFlutter && !c.fluttered && c.vy > -t.flutterWindow + 10) out.jump = !prev.jump;
    else out.jump = c.flutterT > 0;
    if (o?.kind === 'wires' && o.box.x - front < 40) out.duck = true;
    return out;
  }
  if (!o) return out;
  const d = o.box.x - front;

  switch (o.kind) {
    case 'wires':
      out.duck = d < 25;
      break;
    case 'moto': {
      const tm = o.timed!;
      const left = tm.state === 'idle' ? tm.warn + tm.block : tm.state === 'warn' ? tm.warn - tm.t + tm.block : tm.block - tm.t;
      const triggered = tm.state !== 'idle' || c.x >= o.box.x - tm.trigger - 40;
      if (!triggered || d < 0) break;
      const desired = d / (left + 0.08);
      if (desired < t.sprintSpeed) {
        out.right = c.vx < desired;
        out.left = c.vx > desired + 20 && desired < t.cruiseSpeed;
      }
      break;
    }
    default: {
      const lead = c.vx * timeToClear(o.box.h + 1, t) + 2;
      if (d > 0 && d <= Math.max(lead, 3)) out.jump = true;
    }
  }
  return out;
}
