// Assist mode: one switch (on the Thực đơn page, or offered once on the death card after 10
// deaths in a row on one round). The design's biggest risk is players who never see the husband,
// the dog and the truck, so it turns three things on at once:
// - the whole game runs at 85% speed (the scene slows the simulation's clock: same rules, more time)
// - the husband's crouch (the lunge's warning) lasts 1.5 times as long
// - lost Gap grows back sooner and faster, and further. (Regrowth B is everyone's default now, so
//   assist strengthens it rather than switching it on.)
// Dishes still count. Hell mode ignores it.

import type { Tuning } from './tuning.ts';

export const ASSIST = {
  /** The simulation's clock, × real time. */
  speed: 0.85,
  /** The husband's crouch, × the round's. */
  warnScale: 1.5,
  regrowRate: 0.1, // Gap seconds won back per second of clean running (default 0.05)
  regrowDelay: 1.5, // s since the last hit before it starts (default 2)
  regrowCapHits: 2, // grows back up to this many hits (default 1.5); the rubber band starts here
} as const;

/** The tuning with assist on (a copy; the live tuning isn't touched). */
export function withAssist(t: Tuning): Tuning {
  return {
    ...t,
    warnScale: t.warnScale * ASSIST.warnScale,
    regrowth: 'B: slow',
    regrowRate: ASSIST.regrowRate,
    regrowDelay: ASSIST.regrowDelay,
    regrowCapHits: Math.min(ASSIST.regrowCapHits, t.leashHits),
  };
}
