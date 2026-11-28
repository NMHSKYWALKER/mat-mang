import { describe, expect, it } from 'vitest';
import { createChicken, stepChicken, stumble } from '../../src/sim/chicken.ts';
import { SIM_DT } from '../../src/sim/fixed-step.ts';
import { gapInHits, gapSeconds, hitCost, leashDistance, pursuerBaseSpeed, pursuerSpeed } from '../../src/sim/gap.ts';
import { frame, tune } from './helpers.ts';

const t = tune();

describe('the Gap', () => {
  it('is in seconds, and 0 at grabbing distance', () => {
    expect(gapSeconds(100 + t.grabReach, 100, t)).toBe(0);
    expect(gapSeconds(100 + t.grabReach + pursuerBaseSpeed(t), 100, t)).toBeCloseTo(1);
  });

  it('one stumble costs about one hit', () => {
    // Sprinting chicken vs a pursuer at base speed, with and without a stumble.
    const lead = (hit: boolean) => {
      const c = createChicken(0);
      c.vx = t.sprintSpeed;
      let px = -200;
      if (hit) stumble(c, t);
      for (let i = 0; i < 180; i++) {
        stepChicken(c, frame({ right: true }), t, SIM_DT);
        px += pursuerBaseSpeed(t) * SIM_DT;
      }
      return gapSeconds(c.x, px, t);
    };
    const lost = lead(false) - lead(true);
    expect(gapInHits(lost, t)).toBeGreaterThan(0.9);
    expect(gapInHits(lost, t)).toBeLessThan(1.2);
  });

  it('variant A never gives the Gap back', () => {
    const a = tune({ regrowth: 'A: none' });
    expect(pursuerSpeed(a, 0.3, 10)).toBe(pursuerBaseSpeed(a));
  });

  it('variant B grows it back slowly after a clean stretch, up to its cap', () => {
    const b = tune({ regrowth: 'B: slow' });
    const base = pursuerBaseSpeed(b);
    expect(pursuerSpeed(b, 0.3, 0.5)).toBe(base); // just hit: no regrowth yet
    expect(pursuerSpeed(b, 0.3, 5)).toBeCloseTo(base * (1 - b.regrowRate));
    expect(pursuerSpeed(b, hitCost(b) * (b.regrowCapHits + 0.1), 5)).toBe(base); // at the cap
  });

  it('the rubber band speeds her up when you get too far ahead, up to a cap', () => {
    const base = pursuerBaseSpeed(t);
    const band = t.rubberBandHits * hitCost(t);
    expect(pursuerSpeed(t, band - 0.01, 0)).toBe(base);
    expect(pursuerSpeed(t, band + hitCost(t) * 0.5, 0)).toBeGreaterThan(base);
    expect(pursuerSpeed(t, band + 100, 0)).toBeCloseTo(base * (1 + t.rubberBandMaxBoost));
  });

  it('the leash is a Gap of leashHits, beyond the rubber band', () => {
    expect(gapInHits(gapSeconds(100 + leashDistance(t), 100, t), t)).toBeCloseTo(t.leashHits);
    expect(t.leashHits).toBeGreaterThan(t.rubberBandHits);
  });
});
