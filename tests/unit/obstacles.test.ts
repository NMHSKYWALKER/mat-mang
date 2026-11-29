import { describe, expect, it } from 'vitest';
import type { ActionFlags } from '../../src/input/input.ts';
import { SIM_DT } from '../../src/sim/fixed-step.ts';
import { KINDS, type ObstacleKind } from '../../src/sim/obstacles.ts';
import { parseRound } from '../../src/sim/round.ts';
import { createRun, stepRun, type RunState } from '../../src/sim/run.ts';
import { frame, tune } from './helpers.ts';

const t = tune();
const X = 1200;

/**
 * Runs at one obstacle at x 1200 (god mode: the auntie can't interfere) with `controls`, and
 * says whether the chicken hit it.
 */
function attempt(kind: ObstacleKind, controls: (s: RunState, dist: number) => Partial<ActionFlags>): boolean {
  const round = parseRound({ id: 'o', pursuer: 'auntie', length: 2400, obstacles: [{ kind, x: X }] });
  const s = createRun([round], t, { god: true });
  let prevJump = false;
  for (let i = 0; i < 60 * 30 && s.chicken.x < X + 200; i++) {
    const held = { right: true, ...controls(s, X - (s.chicken.x + t.boxW / 2)) };
    stepRun(s, frame(held, { jump: !!held.jump && !prevJump }), t, SIM_DT);
    prevJump = !!held.jump;
  }
  return s.stats.hits > 0;
}

/** Holds jump from `lead` px before the obstacle until the top of the jump. */
const jumpAt = (lead: number, hold = true) => (s: RunState, dist: number) => ({
  jump: (s.chicken.grounded && dist <= lead && dist > 0) || (hold && !s.chicken.grounded && s.chicken.vy > 0),
});

describe('new obstacles', () => {
  it('clothesline: duck under it; standing up runs into it', () => {
    expect(attempt('clothesline', () => ({}))).toBe(true);
    expect(attempt('clothesline', (_s, d) => ({ duck: d < 25 }))).toBe(false);
  });

  it('parked motorbike: a held (long) jump clears it, a short hop does not', () => {
    expect(attempt('parked', () => ({}))).toBe(true);
    expect(attempt('parked', jumpAt(12))).toBe(false);
    expect(attempt('parked', jumpAt(12, false))).toBe(true);
  });

  it('food cart: in the way from the start; sprinting reaches it before it leaves', () => {
    expect(attempt('cart', () => ({}))).toBe(true);
    // Easing off once it starts moving lets it go.
    expect(attempt('cart', (s) => ({ right: s.chicken.x < X - 400 }))).toBe(false);
    // You can't jump it.
    expect(attempt('cart', jumpAt(30))).toBe(true);
  });

  it('falling pot: sprinting puts you under it when it comes down; easing off does not', () => {
    expect(attempt('fallpot', () => ({}))).toBe(true);
    expect(attempt('fallpot', (s) => ({ right: s.chicken.x < X - KINDS.fallpot.timing!.trigger - 100 }))).toBe(false);
    expect(attempt('fallpot', jumpAt(30))).toBe(true);
  });

  it('a smashed obstacle is out of the way', () => {
    const round = parseRound({ id: 'o', pursuer: 'auntie', length: 2400, obstacles: [{ kind: 'pot', x: X }] });
    const s = createRun([round], t, { god: true });
    s.obstacles[0]!.smashed = true;
    for (let i = 0; i < 60 * 15 && s.chicken.x < X + 200; i++) stepRun(s, frame({ right: true }), t, SIM_DT);
    expect(s.stats.hits).toBe(0);
  });
});
