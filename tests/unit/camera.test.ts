import { describe, expect, it } from 'vitest';
import { GAME_WIDTH } from '../../src/config.ts';
import { Autopilot } from '../../src/sim/autopilot.ts';
import { SIM_DT } from '../../src/sim/fixed-step.ts';
import { leashDistance } from '../../src/sim/gap.ts';
import { parseRound } from '../../src/sim/round.ts';
import { createRun, stepRun } from '../../src/sim/run.ts';
import { AUNTIE_BACK, KEEP_IN, MIN_AHEAD, chickenFraming, stepCamera } from '../../src/view/camera.ts';
import testRoundRaw from '../../src/rounds/test-round.json';
import { tune } from './helpers.ts';

const t = tune();

/**
 * Steps the camera until it settles, with both actors running at sprint speed. Returns where the
 * camera's left edge ends up, relative to the chicken.
 * @param behind how far she runs behind the chicken (px), or null to leave her out
 */
function settle(behind: number | null): number {
  let chickenX = 1000;
  let cam = chickenFraming(chickenX, t.sprintSpeed, t);
  for (let i = 0; i < 600; i++) {
    chickenX += t.sprintSpeed * SIM_DT;
    cam = stepCamera(cam, chickenX, t.sprintSpeed, behind === null ? null : chickenX - behind, t, SIM_DT);
  }
  return cam - chickenX;
}

describe('the camera', () => {
  it('frames the chicken alone while she is close behind', () => {
    expect(settle(60)).toBeCloseTo(settle(null), 6);
  });

  it('holds her at the left edge when she is far behind', () => {
    const behind = leashDistance(t);
    expect(settle(behind)).toBeCloseTo(-behind - AUNTIE_BACK - KEEP_IN, 6);
  });

  it('the default leash leaves her and the road ahead on screen at once', () => {
    expect(leashDistance(t) + AUNTIE_BACK + KEEP_IN + MIN_AHEAD).toBeLessThanOrEqual(GAME_WIDTH);
  });

  for (const regrowth of ['A: none', 'B: slow'] as const) {
    it(`keeps her on screen through a perfect run of the test round (regrowth ${regrowth})`, () => {
      const tr = tune({ regrowth });
      const s = createRun(parseRound(testRoundRaw));
      const bot = new Autopilot();
      let cam = chickenFraming(s.chicken.x, 0, tr);
      let leftmost = Infinity; // her back edge, px from the screen's left edge
      let roadAhead = Infinity; // px of road shown ahead of the chicken
      while (s.phase === 'drop' || s.phase === 'chase') {
        stepRun(s, bot.next(s, tr), tr, SIM_DT);
        cam = stepCamera(cam, s.chicken.x, s.chicken.vx, s.pursuer.x, tr, SIM_DT);
        leftmost = Math.min(leftmost, s.pursuer.x - AUNTIE_BACK - cam);
        roadAhead = Math.min(roadAhead, cam + GAME_WIDTH - s.chicken.x);
      }
      expect(s.phase).toBe('cleared');
      expect(leftmost).toBeGreaterThanOrEqual(KEEP_IN - 1e-6);
      expect(roadAhead).toBeGreaterThanOrEqual(MIN_AHEAD);
    });
  }
});
