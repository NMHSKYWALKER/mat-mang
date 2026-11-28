import { describe, expect, it } from 'vitest';
import type { InputFrame } from '../../src/input/input.ts';
import { Autopilot } from '../../src/sim/autopilot.ts';
import { SIM_DT } from '../../src/sim/fixed-step.ts';
import { gapInHits } from '../../src/sim/gap.ts';
import { parseRound } from '../../src/sim/round.ts';
import { createRun, stepRun, type RunState } from '../../src/sim/run.ts';
import type { Tuning } from '../../src/sim/tuning.ts';
import testRoundRaw from '../../src/rounds/test-round.json';
import { frame, tune } from './helpers.ts';

const round = parseRound(testRoundRaw);

function play(t: Tuning, controls: (s: RunState) => InputFrame): RunState {
  const s = createRun(round);
  for (let i = 0; i < 60 * 120 && (s.phase === 'drop' || s.phase === 'chase'); i++) stepRun(s, controls(s), t, SIM_DT);
  return s;
}

describe('the test round', () => {
  for (const regrowth of ['A: none', 'B: slow'] as const) {
    it(`can be beaten without a hit (regrowth ${regrowth})`, () => {
      const t = tune({ regrowth });
      const bot = new Autopilot();
      const s = play(t, (s) => bot.next(s, t));
      expect(s.phase).toBe('cleared');
      expect(s.stats.hits).toBe(0);
      expect(gapInHits(s.stats.minGap!, t)).toBeGreaterThan(0.5);
    });
  }

  it('has teeth: holding → and never jumping gets you caught', () => {
    const s = play(tune(), () => frame({ right: true }));
    expect(s.phase).toBe('caught');
    expect(s.stats.caughtBy).toBe('grab');
    expect(s.stats.hits).toBeGreaterThanOrEqual(1);
    expect(s.stats.hits).toBeLessThanOrEqual(3);
  });

  it('is the same every time (deterministic)', () => {
    const t = tune();
    const runOnce = () => {
      const bot = new Autopilot();
      const s = play(t, (s) => bot.next(s, t));
      return [s.chicken.x, s.pursuer.x, s.stats.time];
    };
    expect(runOnce()).toEqual(runOnce());
  });
});
