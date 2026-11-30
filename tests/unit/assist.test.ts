// Assist mode: every round can still be beaten with it on (the autopilot plays them), the
// husband's crouch really is 1.5 times as long, and it doesn't touch the live tuning.
import { describe, expect, it } from 'vitest';
import { getCourse } from '../../src/rounds/index.ts';
import { ASSIST, withAssist } from '../../src/sim/assist.ts';
import { Autopilot, type DodgeStyle } from '../../src/sim/autopilot.ts';
import { SIM_DT } from '../../src/sim/fixed-step.ts';
import { beginNight, createRun, stepRun } from '../../src/sim/run.ts';
import { TUNING_DEFAULTS } from '../../src/sim/tuning.ts';
import { frame, tune } from './helpers.ts';

const course = getCourse();

describe('assist mode', () => {
  it('changes a copy of the tuning, not the live one', () => {
    const base = tune();
    const t = withAssist(base);
    expect(t).not.toBe(base);
    expect(base).toEqual({ ...TUNING_DEFAULTS });
    expect(t.warnScale).toBe(ASSIST.warnScale);
    expect(t.regrowth).toBe('B: slow');
    expect(t.regrowRate).toBeGreaterThan(base.regrowRate);
    expect(t.regrowDelay).toBeLessThan(base.regrowDelay);
    expect(t.regrowCapHits).toBeGreaterThan(base.regrowCapHits);
    expect(t.regrowCapHits).toBeLessThanOrEqual(t.leashHits);
    expect(ASSIST.speed).toBe(0.85);
  });

  it("makes the husband's crouch 1.5 times as long", () => {
    const crouches = (t: ReturnType<typeof tune>) => {
      const s = createRun(course.slice(5, 6), t, { first: 5 });
      const bot = new Autopilot();
      const warns: number[] = [];
      while (s.phase === 'play') {
        const ev = stepRun(s, bot.next(s, t), t, SIM_DT);
        if (ev.crouched) warns.push(s.pursuer.lunge!.warn);
      }
      return warns;
    };
    const normal = crouches(tune());
    const assisted = crouches(withAssist(tune()));
    expect(normal.length).toBeGreaterThan(0);
    expect(assisted).toHaveLength(normal.length);
    assisted.forEach((w, i) => expect(w).toBeCloseTo(normal[i]! * 1.5));
  });

  for (const style of ['jump', 'brake'] as DodgeStyle[]) {
    it(`every round can be beaten with it on (dodging by ${style})`, () => {
      const t = withAssist(tune());
      course.forEach((r, i) => {
        const bot = new Autopilot(style);
        const s = createRun([r], t, { first: i });
        for (let n = 0; n < 60 * 120 && s.phase === 'play'; n++) stepRun(s, bot.next(s, t), t, SIM_DT);
        expect(s.phase, `round ${i + 1} (${r.name})`).toBe('finished');
        expect(s.stats.hits, `round ${i + 1} hits`).toBe(0);
      });
    });
  }

  it('the whole game too, from round 1 to the truck', () => {
    const t = withAssist(tune());
    const bot = new Autopilot();
    const s = createRun(course, t);
    for (let n = 0; n < 60 * 60 * 12; n++) {
      if (s.phase === 'slipper') beginNight(s, t);
      if (s.phase !== 'play') break;
      stepRun(s, bot.next(s, t), t, SIM_DT);
    }
    expect(s.phase).toBe('finished');
    expect(s.stats.hits).toBe(0);
  });

  it('still has teeth: holding → alone gets caught in every round', () => {
    const t = withAssist(tune());
    course.forEach((r, i) => {
      const s = createRun([r], t, { first: i });
      for (let n = 0; n < 60 * 120 && s.phase === 'play'; n++) stepRun(s, frame({ right: true }), t, SIM_DT);
      expect(s.phase, `round ${i + 1}`).toBe('caught');
    });
  });
});
