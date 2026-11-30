// The auntie's slippers (rounds 4–5): thrown at the round's throw points, duck under them, a hit is a stumble.
import { describe, expect, it } from 'vitest';
import { getCourse } from '../../src/rounds/index.ts';
import { Autopilot } from '../../src/sim/autopilot.ts';
import { SIM_DT } from '../../src/sim/fixed-step.ts';
import { parseRound } from '../../src/sim/round.ts';
import { createRun, stepRun, type RunEvents, type RunState } from '../../src/sim/run.ts';
import type { Tuning } from '../../src/sim/tuning.ts';
import { frame, tune } from './helpers.ts';

const course = getCourse();

/** An empty day round with throws (and nothing else). */
const day = (throws: number[]) =>
  parseRound({ id: 'tt', pursuer: 'auntie', length: 3000, obstacles: [], throws: throws.map((at) => ({ at })) });

/** Steps until the first event `k` (or the end); returns the run and when it happened. */
function until(s: RunState, t: Tuning, k: keyof RunEvents, input: (s: RunState) => ReturnType<typeof frame>, max = 60 * 30) {
  for (let i = 0; i < max && s.phase === 'play'; i++) {
    const ev = stepRun(s, input(s), t, SIM_DT);
    if (ev[k]) return { s, ev, at: s.stats.time };
  }
  return { s, ev: null, at: null };
}

describe('the auntie’s slippers', () => {
  it('only rounds 4 and 5 have them, and round 4 is the easier: fewer throws, a longer warning', () => {
    expect(course.map((r) => r.throws.length > 0)).toEqual([false, false, false, true, true, false, false, false, false, false]);
    const [r4, r5] = [course[3]!, course[4]!];
    expect(r4.throws.length).toBeLessThan(r5.throws.length);
    const warn = (r: typeof r4) => r.throwWarn ?? tune().throwWarn;
    expect(warn(r4)).toBeGreaterThan(warn(r5));
    // At least as long a warning as the husband's crouch.
    expect(warn(r5)).toBeGreaterThanOrEqual(tune().lungeWarn);
  });

  it('the warning lasts the round’s throwWarn (× assist’s warnScale)', () => {
    for (const warnScale of [1, 1.5]) {
      const t = tune({ warnScale });
      const s = createRun([parseRound({ id: 'tw', pursuer: 'auntie', length: 3000, obstacles: [], throwWarn: 0.8, throws: [{ at: 1000 }] })], t);
      const wound = until(s, t, 'wound', () => frame({ right: true }));
      expect(s.windUp!.warn).toBeCloseTo(0.8 * warnScale, 6);
      const thrown = until(s, t, 'thrown', () => frame({ right: true }));
      expect(thrown.at! - wound.at!).toBeCloseTo(0.8 * warnScale, 1);
    }
  });

  it('only the auntie throws, and not in the start’s clear stretch', () => {
    expect(() => parseRound({ id: 'x', pursuer: 'husband', length: 3000, obstacles: [], throws: [{ at: 1000 }] })).toThrow(/only the auntie/);
    expect(() => day([300])).toThrow(/between/);
    expect(() => day([1000, 1200])).toThrow(/min 500/);
  });

  it('winds up at the throw point, then the slipper leaves her hand', () => {
    const t = tune();
    const s = createRun([day([1000])], t);
    const wound = until(s, t, 'wound', () => frame({ right: true }));
    expect(s.chicken.x).toBeGreaterThanOrEqual(1000);
    expect(s.windUp).not.toBeNull();
    const thrown = until(s, t, 'thrown', () => frame({ right: true }));
    expect(thrown.at! - wound.at!).toBeCloseTo(t.throwWarn, 1);
    expect(s.slippers).toHaveLength(1);
    expect(s.slippers[0]!.state).toBe('flying');
  });

  it('standing up, it hits: a stumble, like an obstacle', () => {
    const t = tune();
    const s = createRun([day([1000])], t);
    const r = until(s, t, 'slipperHit', () => frame({ right: true }));
    expect(r.ev?.hit).toBe(true);
    expect(s.stats.hits).toBe(1);
    expect(s.chicken.stumbleT).toBeGreaterThan(0);
    expect(s.chicken.vx).toBeLessThanOrEqual(t.sprintSpeed * t.stumbleSpeedFactor + 1e-9);
    // It bounces off and ends up in the road.
    until(s, t, 'landed', () => frame({ right: true }), 120);
    for (let i = 0; i < 120; i++) stepRun(s, frame({ right: true }), t, SIM_DT);
    expect(s.slippers[0]!.state).toBe('down');
    expect(s.slippers[0]!.hit).toBe(true);
  });

  it('ducking, it flies over', () => {
    const t = tune();
    const s = createRun([day([1000])], t);
    until(s, t, 'thrown', () => frame({ right: true }));
    const r = until(s, t, 'slipperHit', () => frame({ right: true, duck: true }), 180);
    expect(r.ev).toBeNull();
    expect(s.stats.hits).toBe(0);
    expect(s.slippers[0]!.state).not.toBe('flying');
  });

  it('she only throws while chasing: during the Drop the point is skipped', () => {
    const t = tune();
    const s = createRun([day([1000])], t);
    // A point just ahead of the start (no round puts one there): passed, and given up on, while she's still falling.
    s.throws[0]!.x = 100;
    const r = until(s, t, 'wound', () => frame({ right: true }), 60 * 3);
    expect(r.ev).toBeNull();
    expect(s.throws[0]!.done).toBe(true);
    expect(s.slippers).toHaveLength(0);
  });

  it('the bot ducks every slipper in rounds 4 and 5 (also with assist’s longer wind-up)', () => {
    for (const warnScale of [1, 1.5]) {
      const t = tune({ warnScale });
      for (const i of [3, 4]) {
        const bot = new Autopilot();
        const s = createRun([course[i]!], t, { first: i });
        let thrown = 0;
        for (let n = 0; n < 60 * 120 && s.phase === 'play'; n++) if (stepRun(s, bot.next(s, t), t, SIM_DT).thrown) thrown++;
        expect(s.phase, `round ${i + 1}`).toBe('finished');
        expect(thrown, `round ${i + 1} throws`).toBe(course[i]!.throws.length);
        expect(s.stats.hits, `round ${i + 1} hits`).toBe(0);
      }
    }
  });

  it('is deterministic', () => {
    const t = tune();
    const once = () => {
      const s = createRun([course[4]!], t, { first: 4 });
      const bot = new Autopilot();
      for (let n = 0; n < 60 * 120 && s.phase === 'play'; n++) stepRun(s, bot.next(s, t), t, SIM_DT);
      return s.slippers.map((sl) => [sl.x, sl.state]);
    };
    expect(once()).toEqual(once());
  });
});
