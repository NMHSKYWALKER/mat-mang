import { describe, expect, it } from 'vitest';
import { chickenBox, createChicken, stepChicken, stumble } from '../../src/sim/chicken.ts';
import { FixedStep, SIM_DT } from '../../src/sim/fixed-step.ts';
import { KINDS } from '../../src/sim/obstacles.ts';
import { frame, tune } from './helpers.ts';

const t = tune();

function peakHeight(holdFrames: number): number {
  const c = createChicken(100);
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    stepChicken(c, frame({ jump: i < holdFrames }, { jump: i === 0 }), t, SIM_DT);
    peak = Math.max(peak, c.y);
  }
  return peak;
}

/** Frames from take-off to landing, pressing jump again at the top if `flutter`. */
function airFrames(flutter: boolean): number {
  const c = createChicken(0);
  stepChicken(c, frame({ jump: true }, { jump: true }), t, SIM_DT);
  let n = 1;
  let pressedAgain = false;
  while (!c.grounded && n < 300) {
    const press = flutter && !pressedAgain && c.vy < 20;
    if (press) pressedAgain = true;
    stepChicken(c, frame({ jump: c.vy > 20 || press || c.flutterT > 0 }, { jump: press }), t, SIM_DT);
    n++;
  }
  return n;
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

describe('chicken: running', () => {
  const speedAfter = (held: Parameters<typeof frame>[0], seconds = 1, start = 0) => {
    const c = createChicken(0);
    c.awake = true;
    c.vx = start;
    for (let i = 0; i < seconds * 60; i++) stepChicken(c, frame(held), t, SIM_DT);
    return c.vx;
  };

  it('→ sprints, no input cruises, ← brakes and steps back', () => {
    expect(speedAfter({ right: true })).toBe(t.sprintSpeed);
    expect(speedAfter({}, 1, t.sprintSpeed)).toBe(t.cruiseSpeed);
    expect(speedAfter({ left: true }, 1, t.sprintSpeed)).toBe(-t.backSpeed);
  });

  it('braking stops much sooner than letting go', () => {
    const framesToSlow = (held: Parameters<typeof frame>[0]) => {
      const c = createChicken(0);
      c.awake = true;
      c.vx = t.sprintSpeed;
      let n = 0;
      while (c.vx > t.cruiseSpeed && n < 600) {
        stepChicken(c, frame(held), t, SIM_DT);
        n++;
      }
      return n;
    };
    expect(framesToSlow({ left: true })).toBeLessThan(framesToSlow({}));
  });

  it('stands still at the start until the first input, then jogs', () => {
    const c = createChicken(0);
    for (let i = 0; i < 30; i++) stepChicken(c, frame(), t, SIM_DT);
    expect(c.x).toBe(0);
    stepChicken(c, frame({ right: true }, { right: true }), t, SIM_DT);
    for (let i = 0; i < 60; i++) stepChicken(c, frame(), t, SIM_DT);
    expect(c.vx).toBe(t.cruiseSpeed);
  });

  it('cruise speed 0 stops the chicken when you let go (Phase 0 feel)', () => {
    const c = createChicken(0);
    c.vx = 100;
    for (let i = 0; i < 60; i++) stepChicken(c, frame(), tune({ cruiseSpeed: 0 }), SIM_DT);
    expect(c.vx).toBe(0);
  });
});

describe('chicken: jumping', () => {
  it('holding jump goes higher than a tap', () => {
    const tap = peakHeight(1);
    const hold = peakHeight(60);
    expect(hold).toBeGreaterThan(tap * 1.5);
    expect(hold).toBeCloseTo(t.jumpVelocity ** 2 / (2 * t.gravity), -1);
  });

  it('buffers a jump pressed just before landing', () => {
    const c = createChicken(100);
    stepChicken(c, frame({ jump: true }, { jump: true }), t, SIM_DT);
    let landed = false;
    for (let i = 0; i < 120 && !landed; i++) {
      const nearGround = c.vy < -t.flutterWindow && c.y < 10; // falling fast: not a flutter
      landed = stepChicken(c, frame({ jump: c.vy > 0 }, { jump: nearGround }), t, SIM_DT).landed;
    }
    expect(landed).toBe(true);
    expect(stepChicken(c, frame(), t, SIM_DT).jumped).toBe(true);
  });

  it('ducking in the air falls faster', () => {
    const fall = (duck: boolean) => {
      const c = createChicken(100);
      let n = 0;
      stepChicken(c, frame({ jump: true }, { jump: true }), t, SIM_DT);
      while (!c.grounded && n < 200) {
        stepChicken(c, frame({ jump: !duck, duck }), t, SIM_DT);
        n++;
      }
      return n;
    };
    expect(fall(true)).toBeLessThan(fall(false));
  });
});

describe('chicken: flutter', () => {
  it('a second press near the top keeps the chicken in the air longer', () => {
    const plain = airFrames(false);
    const flutter = airFrames(true);
    expect(flutter - plain).toBeGreaterThanOrEqual(Math.round(t.flutterTime * 60 * 0.6));
  });

  it('works once per jump', () => {
    const c = createChicken(0);
    stepChicken(c, frame({ jump: true }, { jump: true }), t, SIM_DT);
    let flutters = 0;
    for (let i = 0; i < 120 && !c.grounded; i++) {
      const press = Math.abs(c.vy) < t.flutterWindow; // mash it near the top
      if (stepChicken(c, frame({ jump: true }, { jump: press }), t, SIM_DT).fluttered) flutters++;
    }
    expect(flutters).toBe(1);
  });

  it('a press while falling fast is a buffered jump, not a flutter', () => {
    const c = createChicken(0);
    c.grounded = false;
    c.y = 5;
    c.vy = -300;
    expect(stepChicken(c, frame({}, { jump: true }), t, SIM_DT).fluttered).toBe(false);
    expect(c.jumpBuffer).toBeGreaterThan(0);
  });
});

describe('chicken: stumble', () => {
  it('a stumble slows to 40% for a second, then lets you sprint again', () => {
    const c = createChicken(0);
    c.vx = t.sprintSpeed;
    stumble(c, t);
    expect(c.vx).toBeCloseTo(t.sprintSpeed * t.stumbleSpeedFactor);
    for (let i = 0; i < 50; i++) stepChicken(c, frame({ right: true }), t, SIM_DT);
    expect(c.vx).toBeCloseTo(t.sprintSpeed * t.stumbleSpeedFactor);
    for (let i = 0; i < 40; i++) stepChicken(c, frame({ right: true }), t, SIM_DT);
    expect(c.vx).toBe(t.sprintSpeed);
  });

  it("can't jump while stumbling", () => {
    const c = createChicken(0);
    stumble(c, t);
    expect(stepChicken(c, frame({ jump: true }, { jump: true }), t, SIM_DT).jumped).toBe(false);
  });

  it('stays invulnerable a little past the stumble', () => {
    const c = createChicken(0);
    stumble(c, t);
    for (let i = 0; i < Math.round(t.stumbleTime * 60) + 2; i++) stepChicken(c, frame(), t, SIM_DT);
    expect(c.stumbleT).toBe(0);
    expect(c.invulnT).toBeGreaterThan(0);
  });
});

describe('chicken: hitbox', () => {
  it('ducking makes it low enough to pass under wires', () => {
    const c = createChicken(0);
    stepChicken(c, frame({ duck: true }), t, SIM_DT);
    expect(c.ducking).toBe(true);
    expect(chickenBox(c, t).h).toBeLessThan(KINDS.wires.y);
    stepChicken(c, frame(), t, SIM_DT);
    expect(chickenBox(c, t).h).toBeGreaterThan(KINDS.wires.y);
  });
});
