// Pure gesture logic for the touch zones (no DOM), so it can be unit tested. Times are in ms
// (performance.now() in the game, plain numbers in tests).
//
// Left zone ("pad"): each finger steers by which side of the split line it is on.
//   Sliding a thumb across the line switches direction without lifting.
// Right zone ("action"): tap to jump (hold for higher), swipe down to duck. A finger landing
//   could be either, so a new touch waits up to tapWindowMs to see whether it slides down:
//   - slides down swipeIntentPx or more: a duck, and the chicken never leaves the ground;
//   - lifts, holds past the window, or slides another way: a jump.
//   A jump that starts late is released just as late, so it lasts as long as the finger was
//   down and tap and hold heights match the keyboard's. A held jump that is then dragged down
//   swipeDistance turns into a duck (fast-fall).

export interface PadState {
  left: boolean;
  right: boolean;
}

export class PadGesture {
  private readonly fingers = new Map<number, 'left' | 'right'>();

  down(id: number, x: number, splitX: number): PadState {
    this.fingers.set(id, x < splitX ? 'left' : 'right');
    return this.state();
  }

  move(id: number, x: number, splitX: number): PadState {
    if (this.fingers.has(id)) this.fingers.set(id, x < splitX ? 'left' : 'right');
    return this.state();
  }

  up(id: number): PadState {
    this.fingers.delete(id);
    return this.state();
  }

  has(id: number): boolean {
    return this.fingers.has(id);
  }

  clear(): PadState {
    this.fingers.clear();
    return this.state();
  }

  state(): PadState {
    const dirs = [...this.fingers.values()];
    return { left: dirs.includes('left'), right: dirs.includes('right') };
  }
}

export interface ActionState {
  jump: boolean;
  duck: boolean;
  /** A finger is down but it isn't known yet whether it's a tap or a swipe. */
  pending: boolean;
}

export interface ActionTiming {
  /** How long (ms) a new touch waits to see whether it's a swipe down. 0 = jump at once. */
  tapWindowMs: number;
  /** Downward movement (CSS px) within that wait that makes it a duck. */
  swipeIntentPx: number;
}

/** How a touch was decided (for the dev log, to tune the window from real thumbs). */
export interface Decision {
  as: 'jump' | 'duck';
  how: 'tap' | 'hold' | 'move' | 'swipe' | 'late-swipe';
  afterMs: number;
}

interface Finger {
  startX: number;
  startY: number;
  startT: number;
  mode: 'pending' | 'jump' | 'duck';
  /** How long after landing the jump started; its release is delayed by the same amount. */
  lag: number;
  /** Set when the finger has lifted but its delayed jump release hasn't happened yet. */
  releaseAt: number | null;
}

export class ActionGesture {
  private readonly fingers = new Map<number, Finger>();
  readonly timing: ActionTiming;
  /** Downward drag (CSS px) that turns a held jump into a duck. */
  swipeDistance: number;
  onDecide: ((d: Decision) => void) | null = null;

  constructor(timing: ActionTiming, swipeDistance = 18) {
    this.timing = timing;
    this.swipeDistance = swipeDistance;
  }

  down(id: number, x: number, y: number, now: number): ActionState {
    this.fingers.set(id, { startX: x, startY: y, startT: now, mode: 'pending', lag: 0, releaseAt: null });
    return this.tick(now); // a 0 ms window decides straight away
  }

  move(id: number, x: number, y: number, now: number): ActionState {
    const f = this.live(id);
    if (f) {
      const dy = y - f.startY;
      const dx = Math.abs(x - f.startX);
      const downward = dy > dx;
      if (f.mode === 'pending') {
        if (downward && dy >= this.timing.swipeIntentPx) this.decide(f, 'duck', 'swipe', now);
        else if (!downward && Math.max(dx, -dy) >= this.timing.swipeIntentPx) this.decide(f, 'jump', 'move', now);
      } else if (f.mode === 'jump' && downward && dy >= this.swipeDistance) {
        f.mode = 'duck';
        this.onDecide?.({ as: 'duck', how: 'late-swipe', afterMs: now - f.startT });
      }
    }
    return this.tick(now);
  }

  up(id: number, now: number): ActionState {
    const f = this.live(id);
    if (f) {
      if (f.mode === 'pending') {
        this.decide(f, 'jump', 'tap', now);
        // Even a tap too short for the clock to measure (Safari counts whole ms) has to jump.
        f.lag = Math.max(f.lag, 1);
      }
      if (f.mode === 'jump' && f.lag > 0) f.releaseAt = now + f.lag;
      else this.fingers.delete(id);
    }
    return this.tick(now);
  }

  /** Ends waits and delayed releases that are due. Call it at nextDeadline(). */
  tick(now: number): ActionState {
    for (const [id, f] of this.fingers) {
      if (f.mode === 'pending' && now - f.startT >= this.timing.tapWindowMs) this.decide(f, 'jump', 'hold', now);
      if (f.releaseAt !== null && now >= f.releaseAt) this.fingers.delete(id);
    }
    return this.state();
  }

  /** When tick() next has something to do, or null if nothing is waiting. */
  nextDeadline(): number | null {
    let next = Infinity;
    for (const f of this.fingers.values()) {
      if (f.mode === 'pending') next = Math.min(next, f.startT + this.timing.tapWindowMs);
      if (f.releaseAt !== null) next = Math.min(next, f.releaseAt);
    }
    return next === Infinity ? null : next;
  }

  /** True while this finger is still on the screen. */
  has(id: number): boolean {
    return this.live(id) !== undefined;
  }

  clear(): ActionState {
    this.fingers.clear();
    return this.state();
  }

  state(): ActionState {
    const s: ActionState = { jump: false, duck: false, pending: false };
    for (const f of this.fingers.values()) {
      if (f.mode === 'pending') s.pending = true;
      else s[f.mode] = true;
    }
    return s;
  }

  private live(id: number): Finger | undefined {
    const f = this.fingers.get(id);
    return f && f.releaseAt === null ? f : undefined;
  }

  private decide(f: Finger, as: 'jump' | 'duck', how: Decision['how'], now: number) {
    f.mode = as;
    f.lag = as === 'jump' ? now - f.startT : 0;
    this.onDecide?.({ as, how, afterMs: now - f.startT });
  }
}
