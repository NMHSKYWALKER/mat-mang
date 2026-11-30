import { describe, expect, it } from 'vitest';
import type { ActionFlags } from '../../src/input/input.ts';
import { SIM_DT } from '../../src/sim/fixed-step.ts';
import { gapInHits } from '../../src/sim/gap.ts';
import { isSolid } from '../../src/sim/obstacles.ts';
import { parseRound } from '../../src/sim/round.ts';
import { createRun, runGap, stepRun, type RunEvents, type RunState } from '../../src/sim/run.ts';
import { frame, tune } from './helpers.ts';

const t = tune();
/** A night street with one lunge at 1500 and nothing else. */
const night = (extra: Record<string, unknown> = {}) =>
  parseRound({ id: 'n', pursuer: 'husband', length: 4000, obstacles: [], lunges: [{ at: 1500 }], ...extra });

type Controls = (s: RunState, since: { crouch: number | null; leap: number | null }) => Partial<ActionFlags>;

/**
 * Sprints from the start (a perfect walk-in), with `controls` deciding the rest. Hops over him
 * when he's lying just ahead. Returns the run and what happened.
 */
function play(controls: Controls, round = night(), untilX = 3200) {
  const s = createRun([round], t);
  const since = { crouch: null as number | null, leap: null as number | null };
  const events: Array<keyof RunEvents> = [];
  let prevJump = false;
  for (let i = 0; i < 60 * 40 && s.phase === 'play' && s.chicken.x < untilX; i++) {
    const p = s.pursuer;
    let held: Partial<ActionFlags> = { right: true, ...controls(s, since) };
    if (p.state === 'dazed' && p.x - s.chicken.x > 0 && p.x - s.chicken.x < 36 && s.chicken.grounded) held = { right: true, jump: true };
    const jump = !!held.jump;
    const ev = stepRun(s, frame(held, { jump: jump && !prevJump }), t, SIM_DT);
    prevJump = jump;
    for (const k of Object.keys(ev) as Array<keyof RunEvents>) if (ev[k] === true) events.push(k);
    if (ev.crouched) since.crouch = s.stats.time;
    if (ev.leapt) since.leap = s.stats.time;
  }
  return { s, events };
}

const sinceLeap = (s: RunState, since: { leap: number | null }) => (since.leap === null ? -1 : s.stats.time - since.leap);
const sinceCommit = (s: RunState, since: { crouch: number | null }) => (since.crouch === null ? -1 : s.stats.time - since.crouch - t.lungeWarn);

describe('the husband: walk-in', () => {
  it('a perfect start gives about 2 hits of Gap, a second late about 1', () => {
    const startGap = (late: number) => {
      const s = createRun([night({ lunges: [] })], t);
      for (let i = 0; i < 60 * 5; i++) stepRun(s, frame({ right: s.stats.time >= late }), t, SIM_DT);
      expect(s.phase).toBe('play');
      return gapInHits(runGap(s, t)!, t);
    };
    expect(startGap(0)).toBeGreaterThan(1.9);
    expect(startGap(1)).toBeGreaterThan(0.6);
    expect(startGap(1)).toBeLessThan(1.4);
  });

  it('standing still gets you caught within about 2 s, like the Drop', () => {
    const s = createRun([night({ lunges: [] })], t);
    for (let i = 0; i < 60 * 5 && s.phase === 'play'; i++) stepRun(s, frame(), t, SIM_DT);
    expect(s.stats.caughtBy).toBe('grab');
    expect(s.stats.catcher).toBe('husband');
    expect(s.stats.time).toBeLessThan(2.5);
  });
});

describe('the Lunge', () => {
  it('crouches first (the warning), then commits, leaps and lands where you would have been', () => {
    const { s, events } = play(() => ({}));
    expect(events.indexOf('crouched')).toBeGreaterThanOrEqual(0);
    expect(events.indexOf('leapt')).toBeGreaterThan(events.indexOf('crouched'));
    // Sprinting on without jumping: he belly-flops onto you.
    expect(s.phase).toBe('caught');
    expect(s.stats.caughtBy).toBe('lunge');
  });

  it('Dodge A: jump as he leaps and he slides under you, faceplants and lies dazed ahead', () => {
    const { s, events } = play((s, since) => {
      const dt = sinceLeap(s, since);
      return dt >= 0.15 && dt < 0.45 ? { jump: true } : {};
    });
    expect(s.phase).toBe('play');
    expect(s.stats.dodges).toBe(1);
    expect(events).toContain('downed');
    expect(events).toContain('gotUp');
    // Hopping over him won the Gap back, up to the leash.
    expect(gapInHits(runGap(s, t)!, t)).toBeGreaterThan(1.8);
  });

  it('Dodge B: brake once he springs and he flies over you and overshoots', () => {
    let downAhead = -Infinity;
    const { s } = play((s, since) => {
      if (s.pursuer.state === 'dazed') downAhead = Math.max(downAhead, s.pursuer.x - s.chicken.x);
      const dt = sinceCommit(s, since);
      return dt >= 0.1 && dt < 0.6 ? { right: false, left: s.chicken.vx > 0 } : {};
    });
    expect(s.phase).toBe('play');
    expect(s.stats.dodges).toBe(1);
    expect(downAhead).toBeGreaterThan(60); // he landed well ahead of you
  });

  it('braking during the crouch is too early: he aims at the slower chicken', () => {
    const { s } = play((s, since) => {
      const dt = sinceCommit(s, since);
      return dt >= -0.4 && dt < 1.5 ? { right: false, left: s.chicken.vx > 0 } : {};
    });
    expect(s.stats.caughtBy).toBe('lunge');
  });

  it('jumping as he springs is too early: you come down before he has slid past', () => {
    const { s } = play((s, since) => {
      const dt = sinceCommit(s, since);
      return dt >= 0 && dt < 0.1 ? { jump: true } : {};
    });
    expect(s.stats.caughtBy).toBe('lunge');
  });

  it('both dodges have a fair window (jump ≥ 0.2 s, brake ≥ 0.4 s)', () => {
    const works = (dodge: 'jump' | 'brake', at: number) => {
      const { s } = play((s, since) => {
        const dt = dodge === 'jump' ? sinceLeap(s, since) : sinceCommit(s, since);
        if (dt < at) return {};
        return dodge === 'jump' ? (dt < at + 0.3 ? { jump: true } : {}) : dt < at + 0.5 ? { right: false, left: s.chicken.vx > 0 } : {};
      });
      return s.phase === 'play' && s.stats.dodges === 1;
    };
    const window = (dodge: 'jump' | 'brake') => {
      let n = 0;
      for (let at = -0.5; at < 1.2; at += SIM_DT) if (works(dodge, at)) n++;
      return n * SIM_DT;
    };
    expect(window('jump')).toBeGreaterThanOrEqual(0.2);
    expect(window('brake')).toBeGreaterThanOrEqual(0.4);
  });

  it('while he lies there he never catches you, and he only gets up once you are past him', () => {
    // Dodge, then stay behind him for a long time.
    const { s } = play(
      (s, since) => {
        const dt = sinceCommit(s, since);
        if (dt >= 0.1 && dt < 0.6) return { right: false, left: s.chicken.vx > 0 };
        if (dt >= 0.6 && s.pursuer.state === 'dazed' && s.stats.time < since.crouch! + 6) return { right: false };
        return {};
      },
      night(),
      1900,
    );
    expect(s.phase).toBe('play');
    expect(['dazed', 'getup', 'chase']).toContain(s.pursuer.state);
  });

  it('running into him while he is down trips you (a stumble), it does not catch you', () => {
    const s = createRun([night()], t);
    let tripped = false;
    for (let i = 0; i < 60 * 30 && s.phase === 'play' && s.chicken.x < 2600; i++) {
      const dt = s.pursuer.lunge && (s.pursuer.state === 'dash' || s.pursuer.state === 'dive') ? 1 : 0;
      const ev = stepRun(s, frame(dt ? { left: s.chicken.vx > 0 } : { right: true }), t, SIM_DT);
      if (ev.hit && s.pursuer.state === 'dazed') tripped = true;
    }
    expect(s.phase).toBe('play');
    expect(tripped).toBe(true);
    expect(s.stats.hits).toBe(1);
  });

  it('luring: if his slide hits an obstacle he bounces off it and stays down longer; the obstacle stays put', () => {
    // A row of stools where he lands: dodge by braking and he slides into one.
    const round = night({
      obstacles: [
        { kind: 'stool', x: 1760 },
        { kind: 'stool', x: 1840 },
        { kind: 'stool', x: 1920 },
        { kind: 'stool', x: 2000 },
      ],
    });
    const s = createRun([round], t);
    let crashed = false;
    for (let i = 0; i < 60 * 30 && s.phase === 'play' && s.chicken.x < 1700; i++) {
      const p = s.pursuer;
      const committed = p.lunge && (p.state === 'dash' || p.state === 'dive' || p.state === 'slide');
      const ev = stepRun(s, frame(committed ? { left: s.chicken.vx > 0 } : { right: true }), t, SIM_DT);
      if (ev.crashed) crashed = true;
    }
    expect(crashed).toBe(true);
    expect(s.stats.lures).toBe(1);
    expect(s.pursuer.downFor).toBe(t.crashDazedTime);
    // Every stool is still there and still in the way.
    expect(s.obstacles.map((o) => o.box.x)).toEqual([1760, 1840, 1920, 2000]);
    expect(s.obstacles.every((o) => isSolid(o))).toBe(true);
    // He bounced back off the first one, leaving the chicken room to land after hopping him.
    expect(s.obstacles[0]!.box.x - (s.pursuer.x + t.bellyW / 2)).toBeGreaterThanOrEqual(80);
  });

  it('he never ends up lying just in front of or just past an obstacle (you would land on one of them)', () => {
    // Obstacles at every distance past where he lands: he bounces off (or slides under) anything
    // within reach, so there's always room to land after hopping him, and after jumping a pot
    // before hopping him.
    for (let x = 1640; x <= 1900; x += 20) {
      for (const kind of ['pot', 'wires'] as const) {
        const s = createRun([night({ obstacles: [{ kind, x }] })], t);
        for (let i = 0; i < 60 * 20 && s.phase === 'play' && s.pursuer.state !== 'dazed'; i++) {
          const p = s.pursuer;
          const committed = p.lunge && (p.state === 'dash' || p.state === 'dive' || p.state === 'slide');
          stepRun(s, frame(committed ? { left: s.chicken.vx > 0 } : { right: true }), t, SIM_DT);
        }
        expect(s.pursuer.state).toBe('dazed');
        const near = s.pursuer.x - t.bellyW / 2;
        const far = s.pursuer.x + t.bellyW / 2;
        for (const o of s.obstacles) {
          const end = o.box.x + o.box.w;
          if (end <= near) {
            if (kind === 'pot' && end > s.chicken.x) expect(near - end, `${kind} at ${x}, behind him`).toBeGreaterThanOrEqual(80);
            continue;
          }
          expect(o.box.x - far, `${kind} at ${x}`).toBeGreaterThanOrEqual(80);
        }
      }
    }
  });

  it('a lunge he is too busy for (still down from the last one) is dropped, not saved up', () => {
    const round = night({ lunges: [{ at: 1500 }, { at: 2000 }] });
    const { s, events } = play(
      (s, since) => {
        const dt = sinceCommit(s, since);
        if (dt >= 0.1 && dt < 0.6) return { right: false, left: s.chicken.vx > 0 };
        return {};
      },
      round,
      3000,
    );
    expect(s.phase).toBe('play');
    expect(s.lunges.every((l) => l.done)).toBe(true);
    expect(events.filter((e) => e === 'crouched').length).toBeLessThanOrEqual(2);
  });
});

describe('Cậu Vàng', () => {
  const finale = () => parseRound({ id: 'd', pursuer: 'husband', length: 3000, obstacles: [], dog: { yellAt: 1200, bush: 1700 } });

  function face(how: 'run' | 'duck' | 'jump') {
    const s = createRun([finale()], t);
    const events: Array<keyof RunEvents> = [];
    let prevJump = false;
    for (let i = 0; i < 60 * 30 && s.phase === 'play' && s.chicken.x < 2600; i++) {
      const d = s.dog!;
      const near = d.state === 'leap' || (d.state === 'rustle' && d.bushX - s.chicken.x < t.dogTrigger + 10);
      const held: Partial<ActionFlags> = { right: true };
      if (near && how === 'duck') held.duck = true;
      if ((near && how === 'jump') || (!s.chicken.grounded && how === 'jump')) held.jump = true;
      const ev = stepRun(s, frame(held, { jump: !!held.jump && !prevJump }), t, SIM_DT);
      prevJump = !!held.jump;
      for (const k of Object.keys(ev) as Array<keyof RunEvents>) if (ev[k] === true) events.push(k);
    }
    return { s, events };
  }

  it('the husband yells, the bush rustles, then he leaps when you are close', () => {
    const { events } = face('duck');
    expect(events.indexOf('yelled')).toBeGreaterThanOrEqual(0);
    expect(events.indexOf('dogLeapt')).toBeGreaterThan(events.indexOf('yelled'));
  });

  it('ducking is the dodge: he flies over you and bowls the husband over', () => {
    const { s, events } = face('duck');
    expect(s.phase).toBe('play');
    expect(events).toContain('bowled');
    expect(s.pursuer.state === 'dazed' || s.pursuer.state === 'getup').toBe(true);
  });

  it('running on catches you, and jumping takes you straight into his mouth', () => {
    for (const how of ['run', 'jump'] as const) {
      const { s } = face(how);
      expect(s.stats.caughtBy).toBe('dog');
      expect(s.stats.catcher).toBe('dog');
    }
  });

  it('same trigger, same timing every time (deterministic)', () => {
    const when = () => {
      const s = createRun([finale()], t);
      for (let i = 0; i < 60 * 30; i++) {
        if (stepRun(s, frame({ right: true, duck: s.dog!.state !== 'hidden' }), t, SIM_DT).dogLeapt) return [s.stats.time, s.chicken.x];
      }
      return null;
    };
    expect(when()).toEqual(when());
  });
});
