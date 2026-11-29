// The ten rounds as a game: each can be beaten from its checkpoint, each has teeth, and the whole
// game can be played from round 1 to the finish line without a hit.
import { describe, expect, it } from 'vitest';
import type { InputFrame } from '../../src/input/input.ts';
import { getCourse } from '../../src/rounds/index.ts';
import { Autopilot, type DodgeStyle } from '../../src/sim/autopilot.ts';
import { SIM_DT } from '../../src/sim/fixed-step.ts';
import { gapInHits } from '../../src/sim/gap.ts';
import { beginNight, createRun, roundNumber, stepRun, type RunEvents, type RunState } from '../../src/sim/run.ts';
import type { Tuning } from '../../src/sim/tuning.ts';
import { frame, tune } from './helpers.ts';

const course = getCourse();

/** Plays from round `from` (0-based), to the end of that round only or of the game. */
function play(t: Tuning, from: number, controls: (s: RunState) => InputFrame, onlyThatRound: boolean) {
  const s = createRun(onlyThatRound ? [course[from]!] : course.slice(from), t, { first: from });
  const seen: Array<keyof RunEvents> = [];
  for (let i = 0; i < 60 * 60 * 12; i++) {
    if (s.phase === 'slipper') beginNight(s, t); // the cutscene, skipped
    if (s.phase !== 'play') break;
    const ev = stepRun(s, controls(s), t, SIM_DT);
    for (const k of ['slipper', 'yelled', 'dogLeapt', 'bowled'] as const) if (ev[k]) seen.push(k);
  }
  return { s, seen };
}

describe('every round, from its checkpoint', () => {
  for (const regrowth of ['A: none', 'B: slow'] as const) {
    for (const style of ['jump', 'brake'] as DodgeStyle[]) {
      it(`can be beaten without a hit (regrowth ${regrowth}, dodging by ${style})`, () => {
        const t = tune({ regrowth });
        course.forEach((r, i) => {
          const bot = new Autopilot(style);
          const { s } = play(t, i, (s) => bot.next(s, t), true);
          expect(s.phase, `round ${i + 1} (${r.name})`).toBe('finished');
          expect(s.stats.hits, `round ${i + 1} hits`).toBe(0);
          expect(gapInHits(s.stats.minGap!, t), `round ${i + 1} closest call`).toBeGreaterThan(0.5);
          // About 30–45 s per round, as designed (a little more when braking for every lunge).
          expect(s.stats.time, `round ${i + 1} length`).toBeGreaterThan(28);
          expect(s.stats.time, `round ${i + 1} length`).toBeLessThan(style === 'brake' ? 52 : 46);
        });
      });
    }
  }

  it('has teeth: holding → and never jumping gets you caught in every round', () => {
    const t = tune();
    course.forEach((r, i) => {
      const { s } = play(t, i, () => frame({ right: true }), true);
      expect(s.phase, `round ${i + 1}`).toBe('caught');
      expect(s.stats.catcher).toBe(r.pursuer);
    });
  });
});

describe('the whole game', () => {
  for (const style of ['jump', 'brake'] as DodgeStyle[]) {
    it(`can be played from round 1 to the finish line without a hit (dodging by ${style})`, () => {
      const t = tune();
      const bot = new Autopilot(style);
      const { s, seen } = play(t, 0, (s) => bot.next(s, t), false);
      expect(s.phase).toBe('finished');
      expect(roundNumber(s)).toBe(10);
      expect(s.stats.hits).toBe(0);
      expect(seen).toEqual(['slipper', 'yelled', 'dogLeapt', 'bowled']);
      // A clean run takes about 6–8 minutes, cutscenes included.
      expect(s.stats.time / 60).toBeGreaterThan(5.5);
      expect(s.stats.time / 60).toBeLessThan(7.5);
    });
  }

  it('is the same every time (deterministic)', () => {
    const t = tune();
    const once = () => {
      const bot = new Autopilot();
      const { s } = play(t, 0, (s) => bot.next(s, t), false);
      return [s.chicken.x, s.pursuer.x, s.stats.time, s.stats.dodges, s.stats.lures];
    };
    expect(once()).toEqual(once());
  });

  it('a restart from a night checkpoint starts with the husband walking in', () => {
    const s = createRun(course.slice(7), tune(), { first: 7 });
    expect(roundNumber(s)).toBe(8);
    expect(s.pursuer.kind).toBe('husband');
    expect(s.pursuer.state).toBe('enter');
  });

  it('crossing into the next round moves the checkpoint', () => {
    const t = tune();
    const bot = new Autopilot();
    const s = createRun(course.slice(0, 3), t);
    const entered: number[] = [];
    while (s.phase === 'play') {
      const ev = stepRun(s, bot.next(s, t), t, SIM_DT);
      if (ev.newRound !== null) entered.push(roundNumber(s));
    }
    expect(entered).toEqual([2, 3]);
  });
});
