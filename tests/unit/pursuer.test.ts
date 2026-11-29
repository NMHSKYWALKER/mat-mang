import { describe, expect, it } from 'vitest';
import { createChicken, stepChicken } from '../../src/sim/chicken.ts';
import { SIM_DT } from '../../src/sim/fixed-step.ts';
import { gapInHits, gapSeconds, leashDistance } from '../../src/sim/gap.ts';
import { createPursuer, shadowRadius, stepPursuer } from '../../src/sim/pursuer.ts';
import { frame, tune } from './helpers.ts';

const t = tune();

/** Plays the Drop with the chicken sprinting after `delay` s. Returns the outcome. */
function drop(delay: number) {
  const c = createChicken(60);
  const p = createPursuer('auntie', 60, t);
  for (let i = 0; i < 600; i++) {
    const time = i * SIM_DT;
    stepChicken(c, frame({ right: time >= delay }), t, SIM_DT);
    const ev = stepPursuer(p, c, t, SIM_DT, time);
    if (ev.caught) return { caught: ev.caught, hits: 0 };
    if (p.state === 'chase') return { caught: null, hits: gapInHits(gapSeconds(c.x, p.x, t), t) };
  }
  throw new Error('drop never ended');
}

describe('the Drop', () => {
  it('the shadow grows while she falls', () => {
    const p = createPursuer('auntie', 0, t);
    const c = createChicken(0);
    const r0 = shadowRadius(p, t);
    for (let i = 0; i < 90; i++) stepPursuer(p, c, t, SIM_DT, 0);
    expect(shadowRadius(p, t)).toBeGreaterThan(r0);
  });

  it('a perfect start (→ at once) gives about 2 hits of Gap', () => {
    const r = drop(0);
    expect(r.caught).toBeNull();
    expect(r.hits).toBeGreaterThan(1.7);
    expect(r.hits).toBeLessThan(2.4);
  });

  it('a normal start (a second late) gives about 1 hit', () => {
    const r = drop(1);
    expect(r.caught).toBeNull();
    expect(r.hits).toBeGreaterThan(0.8);
    expect(r.hits).toBeLessThan(1.5);
  });

  it('standing still, or starting very late, gets you caught', () => {
    expect(drop(99).caught).toBe('drop');
    expect(drop(2.2).caught).not.toBeNull();
  });

  it('just jogging (never pressing →) gets you caught within a few seconds', () => {
    const c = createChicken(60);
    c.awake = true;
    const p = createPursuer('auntie', 60, t);
    let caught = null;
    let i = 0;
    for (; i < 60 * 10 && !caught; i++) {
      stepChicken(c, frame(), t, SIM_DT);
      caught = stepPursuer(p, c, t, SIM_DT, i * SIM_DT).caught;
    }
    expect(caught).not.toBeNull();
    expect(i * SIM_DT).toBeLessThan(t.dropTime + 3);
  });
});

describe('the chase', () => {
  it('she grabs a chicken that stops', () => {
    const c = createChicken(500);
    const p = createPursuer('auntie', 500, t);
    p.state = 'chase';
    p.x = 400;
    let caught = null;
    for (let i = 0; i < 300 && !caught; i++) {
      stepChicken(c, frame({ left: true }), t, SIM_DT);
      caught = stepPursuer(p, c, t, SIM_DT, 0).caught;
    }
    expect(caught).toBe('grab');
  });

  it('she never falls further behind than the leash, even after a chicken faster than her', () => {
    const c = createChicken(60);
    const p = createPursuer('auntie', 60, t);
    const states = new Set<string>();
    let most = 0;
    for (let i = 0; i < 60 * 8; i++) {
      c.x += 2 * t.sprintSpeed * SIM_DT; // twice her speed: only the leash keeps up
      c.vx = 2 * t.sprintSpeed;
      stepPursuer(p, c, t, SIM_DT, i * SIM_DT);
      states.add(p.state);
      most = Math.max(most, c.x - p.x);
    }
    expect([...states]).toEqual(['drop', 'landed', 'chase']);
    expect(most).toBeCloseTo(leashDistance(t), 6);
    expect(p.vx).toBe(c.vx); // on the leash she runs as fast as the chicken
  });

  it('god mode never catches', () => {
    const c = createChicken(500);
    const p = createPursuer('auntie', 500, t);
    p.state = 'chase';
    p.x = 400;
    for (let i = 0; i < 300; i++) {
      stepChicken(c, frame(), tune({ cruiseSpeed: 0 }), SIM_DT);
      expect(stepPursuer(p, c, t, SIM_DT, 0, [], true).caught).toBeNull();
    }
    expect(p.x).toBeLessThan(c.x);
  });
});
