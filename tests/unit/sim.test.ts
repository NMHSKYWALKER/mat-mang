import { describe, expect, it } from 'vitest';
import type { ActionFlags, InputFrame } from '../../src/input/input.ts';
import { FixedStep, SIM_DT } from '../../src/sim/fixed-step.ts';
import { createBody, stepBody } from '../../src/sim/test-body.ts';
import { tuning } from '../../src/sim/tuning.ts';

const flags = (p: Partial<ActionFlags> = {}): ActionFlags => ({ left: false, right: false, jump: false, duck: false, ...p });
const frame = (held: Partial<ActionFlags> = {}, pressed: Partial<ActionFlags> = {}): InputFrame => ({ held: flags(held), pressed: flags(pressed) });

function peakHeight(holdFrames: number): number {
  const b = createBody(100);
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    const holding = i < holdFrames;
    stepBody(b, frame({ jump: holding }, { jump: i === 0 }), tuning, SIM_DT, 0, 1000);
    peak = Math.max(peak, b.y);
  }
  return peak;
}

describe('fixed timestep', () => {
  it('runs the same number of steps at 60 Hz and 120 Hz', () => {
    let a = 0;
    let b = 0;
    const s60 = new FixedStep();
    const s120 = new FixedStep();
    for (let i = 0; i < 60; i++) s60.advance(1 / 60 + 1e-9, () => a++);
    for (let i = 0; i < 120; i++) s120.advance(1 / 120 + 1e-9, () => b++);
    expect(a).toBe(60);
    expect(b).toBe(60);
  });

  it("doesn't fast-forward after a long pause", () => {
    let n = 0;
    new FixedStep().advance(5, () => n++);
    expect(n).toBeLessThanOrEqual(15);
  });
});

describe('test chicken', () => {
  it('holding jump goes higher than a tap', () => {
    const tap = peakHeight(1);
    const hold = peakHeight(60);
    expect(hold).toBeGreaterThan(tap * 1.5);
    expect(hold).toBeCloseTo(tuning.jumpVelocity ** 2 / (2 * tuning.gravity), -1);
  });

  it('buffers a jump pressed just before landing', () => {
    const b = createBody(100);
    stepBody(b, frame({ jump: true }, { jump: true }), tuning, SIM_DT, 0, 1000);
    expect(b.grounded).toBe(false);
    let landedAt = -1;
    for (let i = 0; i < 120 && landedAt < 0; i++) {
      // press jump again while still falling, a few frames before touching down
      const nearGround = b.vy < 0 && b.y < 6;
      const ev = stepBody(b, frame({}, { jump: nearGround }), tuning, SIM_DT, 0, 1000);
      if (ev.landed) landedAt = i;
    }
    expect(landedAt).toBeGreaterThan(0);
    stepBody(b, frame(), tuning, SIM_DT, 0, 1000);
    expect(b.grounded).toBe(false); // the buffered press fired on landing
  });

  it('runs right, steps back left, and stays inside the bounds', () => {
    const b = createBody(100);
    for (let i = 0; i < 60; i++) stepBody(b, frame({ right: true }), tuning, SIM_DT, 16, 464);
    expect(b.x).toBeGreaterThan(200);
    for (let i = 0; i < 600; i++) stepBody(b, frame({ left: true }), tuning, SIM_DT, 16, 464);
    expect(b.x).toBe(16);
  });

  it('ducking in the air falls faster', () => {
    const fall = (duck: boolean) => {
      const b = createBody(100);
      let n = 0;
      stepBody(b, frame({ jump: true }, { jump: true }), tuning, SIM_DT, 0, 1000);
      while (!b.grounded && n < 200) {
        stepBody(b, frame({ jump: !duck, duck }), tuning, SIM_DT, 0, 1000);
        n++;
      }
      return n;
    };
    expect(fall(true)).toBeLessThan(fall(false));
  });
});
