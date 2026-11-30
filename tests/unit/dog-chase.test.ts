// Cậu Vàng's tag team with the husband (rounds 7–9, src/sim/dog-chase.ts).
import { describe, expect, it } from 'vitest';
import type { ActionFlags } from '../../src/input/input.ts';
import { Autopilot } from '../../src/sim/autopilot.ts';
import { createChicken } from '../../src/sim/chicken.ts';
import { stepHound, type Hound } from '../../src/sim/dog-chase.ts';
import { SIM_DT } from '../../src/sim/fixed-step.ts';
import { gapInHits, leashDistance } from '../../src/sim/gap.ts';
import { createPursuer, stepPursuer } from '../../src/sim/pursuer.ts';
import { parseRound, type Round } from '../../src/sim/round.ts';
import { createRun, runGap, stepRun, type RunEvents, type RunState } from '../../src/sim/run.ts';
import { frame, tune } from './helpers.ts';

const t = tune();
/** A night street with Cậu Vàng running with the husband. */
const tag = (extra: Record<string, unknown> = {}) => parseRound({ id: 'tag', pursuer: 'husband', length: 4000, obstacles: [], dogChase: true, ...extra });
/** A night street without him. */
const night = (extra: Record<string, unknown> = {}) => parseRound({ id: 'n', pursuer: 'husband', length: 3000, obstacles: [], ...extra });

/**
 * Sprints from the start, with `controls` deciding the rest, hopping over the husband when he's
 * lying just ahead. Returns the run and what happened.
 */
function play(rounds: Round[], controls: (s: RunState) => Partial<ActionFlags> = () => ({}), seconds = 40, each?: (s: RunState, ev: RunEvents) => void) {
  const s = createRun(rounds, t);
  const events: Array<keyof RunEvents> = [];
  let prevJump = false;
  for (let i = 0; i < 60 * seconds && s.phase === 'play'; i++) {
    const p = s.pursuer;
    let held: Partial<ActionFlags> = { right: true, ...controls(s) };
    if (p.state === 'dazed' && p.x - s.chicken.x > 0 && p.x - s.chicken.x < 36 && s.chicken.grounded) held = { right: true, jump: true };
    const jump = !!held.jump;
    const ev = stepRun(s, frame(held, { jump: jump && !prevJump }), t, SIM_DT);
    prevJump = jump;
    for (const k of Object.keys(ev) as Array<keyof RunEvents>) if (ev[k] === true) events.push(k);
    each?.(s, ev);
  }
  return { s, events };
}

const hits = (s: RunState) => gapInHits(runGap(s, t)!, t);

describe('Cậu Vàng with the husband: the walk-in', () => {
  it('walks in where the husband would, the husband a step behind him, and they break into a run together', () => {
    const s = createRun([tag()], t);
    expect(s.hound).toMatchObject({ state: 'walk', x: s.chicken.x - t.walkInDistance });
    expect(s.hound!.x - s.pursuer.x).toBe(t.dogLead);
    while (s.pursuer.state === 'enter') stepRun(s, frame({ right: true }), t, SIM_DT);
    expect(s.pursuer.state).toBe('chase');
    expect(s.hound!.state).toBe('chase');
  });

  it('a perfect start gives about 2 hits of Gap with him too; standing still, he has you within about 2 s', () => {
    const fast = createRun([tag()], t);
    for (let i = 0; i < 60 * 5; i++) stepRun(fast, frame({ right: true }), t, SIM_DT);
    expect(hits(fast)).toBeGreaterThan(1.9);

    const still = createRun([tag()], t);
    for (let i = 0; i < 60 * 5 && still.phase === 'play'; i++) stepRun(still, frame(), t, SIM_DT);
    expect(still.stats).toMatchObject({ catcher: 'dog', caughtBy: 'grab' });
    expect(still.stats.time).toBeLessThan(2.5);
  });
});

describe('Cậu Vàng with the husband: the chase', () => {
  it("runs at the auntie's speed, by her rules (Gap regrowth, rubber band, leash)", () => {
    for (const [behind, clean, vx] of [
      [150, 0, 170],
      [150, 5, 170],
      [450, 0, 170],
      [200, 0, 60],
    ] as const) {
      const c = createChicken(2000);
      c.vx = vx;
      const her = createPursuer('auntie', c.x, t);
      Object.assign(her, { state: 'chase', x: c.x - behind, vx: t.sprintSpeed });
      const him: Hound = { state: 'chase', t: 0, x: c.x - behind, vx: t.sprintSpeed };
      for (let i = 0; i < 60; i++) {
        c.x += c.vx * SIM_DT;
        stepPursuer(her, c, t, SIM_DT, clean);
        stepHound(him, c, t, SIM_DT, clean);
        expect(him.x, `${behind} px behind, ${clean} s clean, chicken at ${vx} px/s`).toBeCloseTo(her.x, 9);
      }
    }
  });

  it('leads: the husband keeps a step behind him, and never further back than his own leash', () => {
    let checked = 0;
    play([tag({ length: 3000 })], () => ({}), 15, (s) => {
      const h = s.hound!;
      const p = s.pursuer;
      if (s.stats.time < 4 || h.state !== 'chase' || p.state !== 'chase') return;
      expect(p.x).toBeLessThanOrEqual(h.x - t.dogLead + 1e-6);
      expect(s.chicken.x - p.x).toBeLessThanOrEqual(leashDistance(t) + 1e-6);
      checked++;
    });
    expect(checked).toBeGreaterThan(60);
  });

  it('keeps coming while the husband lies in the road: braking under a lunge lets him catch up', () => {
    // Dodge B (stop as he charges) still makes the husband fly over, but the dog doesn't stop.
    const brake = (s: RunState): Partial<ActionFlags> => (s.pursuer.state === 'dash' || s.pursuer.state === 'dive' ? { right: false, left: s.chicken.vx > 0 } : {});
    let before: number | null = null;
    let after: number | null = null;
    const once = play([tag({ lunges: [{ at: 1500 }] })], brake, 20, (s, ev) => {
      if (ev.crouched) before = hits(s);
      if (ev.downed) after = hits(s);
    });
    expect(once.events).toContain('slammed');
    expect(before! - after!).toBeGreaterThan(1.2);
    // Twice in a row, and he has you.
    const twice = play([tag({ lunges: [{ at: 1500 }, { at: 2200 }] })], brake, 30);
    expect(twice.s.stats).toMatchObject({ catcher: 'dog', caughtBy: 'grab' });
  });

  it('jumping the lunge (and hopping the husband) costs nothing with him; tripping over the husband does', () => {
    // Dodge A, as the bot plays it: jump as the husband lands, then hop him where he lies.
    const bot = new Autopilot('jump');
    const s = createRun([tag({ lunges: [{ at: 1500 }, { at: 2200 }] })], t);
    for (let i = 0; i < 60 * 30 && s.phase === 'play'; i++) stepRun(s, bot.next(s, t), t, SIM_DT);
    expect(s).toMatchObject({ phase: 'finished', stats: { dodges: 2, hits: 0 } });
    expect(gapInHits(s.stats.minGap!, t)).toBeGreaterThan(1.5);
    // Running into him lying there (no hop) is a stumble, and the dog takes that hit's worth of Gap.
    const trip = createRun([tag({ lunges: [{ at: 1500 }] })], t);
    let before: number | null = null;
    let prevJump = false;
    for (let i = 0; i < 60 * 20 && trip.phase === 'play'; i++) {
      const p = trip.pursuer;
      const l = p.lunge;
      const jump = !!l && (p.state === 'dash' || p.state === 'dive') && (trip.chicken.grounded ? l.time - l.t <= 0.22 : trip.chicken.vy > 0);
      const ev = stepRun(trip, frame({ right: true, jump }, { jump: jump && !prevJump }), t, SIM_DT);
      prevJump = jump;
      if (ev.downed) before = hits(trip);
    }
    expect(trip.stats).toMatchObject({ dodges: 1, hits: 1 });
    expect(before! - gapInHits(trip.stats.minGap!, t)).toBeGreaterThan(0.9);
  });
});

describe('Cậu Vàng with the husband: in and out', () => {
  it('comes running in from off the screen at a tag-team round sign, and takes the lead', () => {
    let joined: { dog: number; leash: number } | null = null;
    const { s, events } = play([night(), tag()], () => ({}), 40, (s, ev) => {
      if (ev.dogJoined) joined = { dog: s.hound!.x, leash: s.chicken.x - leashDistance(t) };
    });
    expect(events).toContain('dogJoined');
    expect(joined!.dog).toBeLessThan(joined!.leash - 50);
    expect(s.hound!.state).toBe('chase');
    expect(s.hound!.x).toBeGreaterThan(s.pursuer.x);
  });

  it('turns tail at the first sign after them (round 10) and runs off: no more catching', () => {
    const states: string[] = [];
    const { s, events } = play([tag({ length: 2000 }), night({ rage: true, length: 4000 })], () => ({}), 45, (s) => {
      const st = s.hound!.state;
      if (states[states.length - 1] !== st) states.push(st);
    });
    expect(events).toContain('dogFled');
    expect(states).toEqual(['walk', 'chase', 'turn', 'flee', 'gone']);
    expect(s.phase).toBe('finished');

    // Standing still once he's gone: the husband has you, not him.
    const still = createRun([tag({ length: 2000 }), night({ rage: true })], t);
    while (still.at === 0) stepRun(still, frame({ right: true }), t, SIM_DT);
    for (let i = 0; i < 60 * 6 && still.phase === 'play'; i++) stepRun(still, frame(), t, SIM_DT);
    expect(still.stats.catcher).toBe('husband');
  });
});
