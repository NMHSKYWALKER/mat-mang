import { describe, expect, it } from 'vitest';
import { Input } from '../../src/input/input.ts';
import { ActionGesture, PadGesture } from '../../src/input/gestures.ts';
import { createChicken, stepChicken } from '../../src/sim/chicken.ts';
import { touchTuning, tuning } from '../../src/sim/tuning.ts';

describe('Input', () => {
  it('latches a tap shorter than a frame', () => {
    const input = new Input();
    input.set('touch', 'jump', true);
    input.set('touch', 'jump', false);
    const f = input.poll();
    expect(f.pressed.jump).toBe(true);
    expect(f.held.jump).toBe(false);
    expect(input.poll().pressed.jump).toBe(false); // consumed
  });

  it('holds while any source holds, and presses only once', () => {
    const input = new Input();
    input.set('keyboard', 'right', true);
    input.set('touch', 'right', true); // already held: no second press
    expect(input.poll().pressed.right).toBe(true);
    input.set('keyboard', 'right', false);
    expect(input.poll().held.right).toBe(true);
    input.set('touch', 'right', false);
    expect(input.poll().held.right).toBe(false);
  });

  it('releaseAll only touches the named source', () => {
    const input = new Input();
    input.set('keyboard', 'left', true);
    input.set('touch', 'duck', true);
    input.releaseAll('touch');
    expect(input.peek()).toEqual({ left: true, right: false, jump: false, duck: false });
  });
});

describe('touch gestures', () => {
  it('pad steers by side of the split line, and a sliding thumb switches', () => {
    const pad = new PadGesture();
    expect(pad.down(1, 40, 100)).toEqual({ left: true, right: false });
    expect(pad.move(1, 160, 100)).toEqual({ left: false, right: true });
    expect(pad.up(1)).toEqual({ left: false, right: false });
  });

  const timing = { tapWindowMs: 80, swipeIntentPx: 10 };
  const NONE = { jump: false, duck: false, pending: false };
  const WAITING = { jump: false, duck: false, pending: true };
  const JUMP = { jump: true, duck: false, pending: false };
  const DUCK = { jump: false, duck: true, pending: false };

  it('a tap waits, jumps when the finger lifts, and holds the jump as long as the finger was down', () => {
    const act = new ActionGesture(timing);
    expect(act.down(5, 300, 100, 0)).toEqual(WAITING);
    expect(act.move(5, 302, 104, 20)).toEqual(WAITING); // finger wobble
    expect(act.up(5, 60)).toEqual(JUMP);
    expect(act.has(5)).toBe(false); // the finger is gone, only its jump is still playing out
    expect(act.nextDeadline()).toBe(120);
    expect(act.tick(119)).toEqual(JUMP);
    expect(act.tick(120)).toEqual(NONE);
    expect(act.nextDeadline()).toBe(null);
  });

  it('a tap too short to measure (down and up in the same ms) still jumps', () => {
    const act = new ActionGesture(timing);
    act.down(6, 300, 100, 500);
    expect(act.up(6, 500)).toEqual(JUMP); // held for a moment, so the input latches a press
    expect(act.tick(501)).toEqual(NONE);
  });

  it('a swipe down inside the wait ducks without ever jumping', () => {
    const act = new ActionGesture(timing);
    const states = [act.down(5, 300, 100, 0), act.move(5, 301, 106, 16), act.move(5, 302, 114, 33)];
    expect(states.at(-1)).toEqual(DUCK);
    states.push(act.tick(100), act.move(5, 302, 90, 150)); // stays ducked even back above the start
    expect(states.some((s) => s.jump)).toBe(false);
    expect(states.at(-1)).toEqual(DUCK);
    expect(act.up(5, 200)).toEqual(NONE);
  });

  it('holding past the wait jumps, and the jump lasts as long as the hold', () => {
    const act = new ActionGesture(timing);
    act.down(5, 300, 100, 0);
    expect(act.nextDeadline()).toBe(80);
    expect(act.tick(79)).toEqual(WAITING);
    expect(act.tick(80)).toEqual(JUMP);
    act.up(5, 300);
    expect(act.tick(379)).toEqual(JUMP); // held 300 ms, released 80 ms late
    expect(act.tick(380)).toEqual(NONE);
  });

  it('a held jump dragged down far enough becomes a duck (fast-fall)', () => {
    const act = new ActionGesture(timing, 18);
    act.down(5, 300, 100, 0);
    act.tick(80);
    expect(act.move(5, 304, 112, 120)).toEqual(JUMP); // under the swipe distance
    expect(act.move(5, 304, 125, 150)).toEqual(DUCK);
    expect(act.up(5, 200)).toEqual(NONE); // no delayed release for a duck
  });

  it('sliding up or sideways jumps straight away; sideways is never a duck', () => {
    const up = new ActionGesture(timing);
    up.down(5, 300, 100, 0);
    expect(up.move(5, 302, 85, 20)).toEqual(JUMP);
    const side = new ActionGesture(timing);
    side.down(6, 300, 100, 0);
    expect(side.move(6, 360, 125, 30)).toEqual(JUMP);
  });

  it('two fingers: one ducking, one tapping', () => {
    const act = new ActionGesture(timing);
    act.down(1, 300, 100, 0);
    act.move(1, 300, 120, 30);
    act.down(2, 400, 100, 200);
    expect(act.state()).toEqual({ jump: false, duck: true, pending: true });
    expect(act.up(2, 250)).toEqual({ jump: true, duck: true, pending: false });
    expect(act.tick(300)).toEqual(DUCK);
  });

  it('a 0 ms wait jumps on touch-down (the old behaviour)', () => {
    const act = new ActionGesture({ tapWindowMs: 0, swipeIntentPx: 10 });
    expect(act.down(5, 300, 100, 0)).toEqual(JUMP);
    expect(act.up(5, 90)).toEqual(NONE);
  });

  it('reports how each touch was decided', () => {
    const act = new ActionGesture(timing, 18);
    const log: string[] = [];
    act.onDecide = (d) => log.push(`${d.how}→${d.as}@${d.afterMs}`);
    act.down(1, 0, 0, 0);
    act.up(1, 50);
    act.down(2, 0, 0, 1000);
    act.move(2, 0, 12, 1030);
    act.up(2, 1100);
    act.down(3, 0, 0, 2000);
    act.tick(2080);
    act.move(3, 0, 30, 2200);
    expect(log).toEqual(['tap→jump@50', 'swipe→duck@30', 'hold→jump@80', 'late-swipe→duck@200']);
  });
});

describe('touch → chicken, frame by frame', () => {
  // Drives the real gesture, Input and movement code at 60 Hz with a finger that lands and
  // slides down 3 CSS px per frame (a gentle swipe), then lifts.
  function swipe(tapWindowMs: number) {
    const act = new ActionGesture({ tapWindowMs, swipeIntentPx: 10 });
    const input = new Input();
    const body = createChicken(100);
    const apply = (s: { jump: boolean; duck: boolean }) => {
      input.set('touch', 'jump', s.jump);
      input.set('touch', 'duck', s.duck);
    };
    let maxY = 0;
    let ducked = false;
    for (let frame = 0; frame < 40; frame++) {
      const now = frame * 1000 / 60;
      if (frame === 0) apply(act.down(1, 300, 100, now));
      else if (frame < 20) apply(act.move(1, 300, 100 + frame * 3, now));
      else if (frame === 20) apply(act.up(1, now));
      apply(act.tick(now));
      stepChicken(body, input.poll(), tuning, 1 / 60);
      maxY = Math.max(maxY, body.y);
      ducked ||= body.ducking;
    }
    return { maxY, ducked };
  }

  it('a swipe down ducks and the chicken never leaves the ground', () => {
    expect(swipe(touchTuning.tapWindowMs)).toEqual({ maxY: 0, ducked: true });
  });

  it('without the wait, the same swipe hops first (the bug this fixes)', () => {
    expect(swipe(0).maxY).toBeGreaterThan(5);
  });
});
