// The Gap: the pursuer's distance behind the chicken, measured in seconds (how long until she
// reaches you if you stopped), so it means the same thing at any speed. The game is balanced
// around it. Pure functions, unit tested.

import type { Tuning } from './tuning.ts';

/** The pursuer's normal running speed. */
export const pursuerBaseSpeed = (t: Tuning): number => t.sprintSpeed * t.pursuerSpeedRatio;

/** Gap seconds one stumble costs a sprinting chicken (the unit "1 hit"). */
export const hitCost = (t: Tuning): number => (t.stumbleTime * (1 - t.stumbleSpeedFactor)) / t.pursuerSpeedRatio;

/** Gap in seconds. 0 means she's close enough to grab. */
export function gapSeconds(chickenX: number, pursuerX: number, t: Tuning): number {
  return (chickenX - pursuerX - t.grabReach) / pursuerBaseSpeed(t);
}

export const gapInHits = (gap: number, t: Tuning): number => gap / hitCost(t);

/**
 * The leash: the furthest she can be behind the chicken (px between their centres), a Gap of
 * `leashHits`. However well you run, she keeps up from there, so she never leaves the screen.
 */
export const leashDistance = (t: Tuning): number => t.leashHits * hitCost(t) * pursuerBaseSpeed(t) + t.grabReach;

/**
 * How fast the pursuer runs right now.
 * - Variant A (no regrowth): always the base speed, so a lost Gap never comes back.
 * - Variant B (slow regrowth): after `regrowDelay` s without a hit, and while the Gap is under
 *   `regrowCapHits`, she runs a little slower and the Gap grows back at `regrowRate` s per s.
 * - Rubber band (both): above `rubberBandHits` she speeds up, so nobody escapes the pressure.
 */
export function pursuerSpeed(t: Tuning, gap: number, cleanTime: number): number {
  const base = pursuerBaseSpeed(t);
  const hit = hitCost(t);
  let v = base;
  if (t.regrowth === 'B: slow' && cleanTime >= t.regrowDelay && gap < t.regrowCapHits * hit) {
    v = base * (1 - t.regrowRate);
  }
  const band = t.rubberBandHits * hit;
  if (gap > band) v += base * Math.min(t.rubberBandMaxBoost, (t.rubberBandStrength * (gap - band)) / hit);
  return v;
}
