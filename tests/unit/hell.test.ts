// Hell mode's clock: the timer, the splits against your best, and what counts as a new best.
// The timer is the simulation's own clock, so cutscenes (and pauses) don't count.
import { describe, expect, it } from 'vitest';
import { HellRun, bestAfter, formatDelta, formatTime } from '../../src/meta/hell.ts';
import { getCourse } from '../../src/rounds/index.ts';
import { Autopilot } from '../../src/sim/autopilot.ts';
import { SIM_DT } from '../../src/sim/fixed-step.ts';
import { beginNight, createRun, stepRun } from '../../src/sim/run.ts';
import { frame, tune } from './helpers.ts';

describe('the timer', () => {
  it('reads minutes, seconds and hundredths', () => {
    expect(formatTime(0)).toBe('0:00.00');
    expect(formatTime(7.5)).toBe('0:07.50');
    expect(formatTime(362.316)).toBe('6:02.31');
    expect(formatTime(59.999)).toBe('0:59.99');
    expect(formatTime(-1)).toBe('0:00.00');
  });

  it('shows splits as ahead (-) or behind (+)', () => {
    expect(formatDelta(-1.234)).toBe('-1.23');
    expect(formatDelta(0.45)).toBe('+0.45');
    expect(formatDelta(0)).toBe('+0.00');
    expect(formatDelta(-0.001)).toBe('+0.00');
    expect(formatDelta(75.5)).toBe('+1:15.50');
  });
});

describe('splits and bests', () => {
  it('compares each round against your best run, once per round', () => {
    const run = new HellRun();
    const best = { time: 100, splits: [30, 70, 100] };
    expect(run.split(0, 29, best)).toBeCloseTo(-1);
    expect(run.split(0, 31, best)).toBeNull(); // already counted
    expect(run.split(1, 72.5, best)).toBeCloseTo(2.5);
    expect(run.split(2, 99, null)).toBeNull(); // no best yet: nothing to compare
    expect(run.splits).toEqual([29, 72.5, 99]);
  });

  it('keeps the faster run, and the first one', () => {
    expect(bestAfter(null, 380, [190, 380])).toEqual({ best: { time: 380, splits: [190, 380] }, isNew: true });
    const best = { time: 370, splits: [180, 370] };
    expect(bestAfter(best, 380, [190, 380])).toEqual({ best, isNew: false });
    expect(bestAfter(best, 360, [175, 360]).isNew).toBe(true);
  });

  it('the clock stands still outside play (the slipper cutscene, the finish)', () => {
    const t = tune();
    const course = getCourse();
    const bot = new Autopilot();
    const s = createRun(course, t);
    let steps = 0;
    let slipperAt = -1;
    while (s.phase !== 'finished' && steps < 60 * 60 * 10) {
      if (s.phase === 'slipper') {
        slipperAt = s.stats.time;
        // However long the cutscene plays, the sim isn't stepped in play: no time passes.
        for (let i = 0; i < 600; i++) stepRun(s, frame({ right: true }), t, SIM_DT);
        expect(s.stats.time).toBe(slipperAt);
        beginNight(s, t);
      }
      stepRun(s, bot.next(s, t), t, SIM_DT);
      steps++;
    }
    expect(s.phase).toBe('finished');
    expect(slipperAt).toBeGreaterThan(0);
    // Every second on the clock is a second of play.
    expect(s.stats.time).toBeCloseTo(steps * SIM_DT, 6);
    const end = s.stats.time;
    stepRun(s, frame({ right: true }), t, SIM_DT);
    expect(s.stats.time).toBe(end); // stopped at the finish line
  });
});
