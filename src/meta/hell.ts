// Hell mode's clock: no checkpoints (a catch sends you back to round 1's Drop), a speedrun timer
// where the dino keeps its score, and your best run saved with a split for each round.
//
// The timer is the simulation's own clock (RunState.stats.time): it runs only while you play, so
// cutscenes (skipped automatically in Hell mode) and pauses don't count. It stops at the finish line.
// Pure functions, so the unit tests can check them without Phaser.

import type { HellBest } from '../save.ts';

/** "6:02.31": minutes, seconds, hundredths. */
export function formatTime(s: number): string {
  const cs = Math.max(0, Math.floor(s * 100 + 1e-6));
  const m = Math.floor(cs / 6000);
  const sec = Math.floor(cs / 100) % 60;
  return `${m}:${String(sec).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}

/** A split against your best: "-1.23" ahead, "+0.45" behind (whole minutes too, past 60 s). */
export function formatDelta(d: number): string {
  const cs = Math.round(Math.abs(d) * 100);
  const sign = d < 0 && cs > 0 ? '-' : '+';
  const abs = cs / 100;
  return sign + (abs >= 60 ? formatTime(abs) : abs.toFixed(2));
}

/** One Hell mode run in progress: the clock at the end of each round so far. */
export class HellRun {
  readonly splits: number[] = [];

  /** Round `index` (0-based) ended at `time`. Returns the split against your best, if you have one. */
  split(index: number, time: number, best: HellBest | null): number | null {
    // A round's end is only counted once (the scene may hear about it twice around a cutscene).
    if (index < this.splits.length) return null;
    this.splits[index] = time;
    const theirs = best?.splits[index];
    return theirs === undefined ? null : time - theirs;
  }
}

/** Your best after a finished run: the new one if it's faster (or the first). */
export function bestAfter(best: HellBest | null, time: number, splits: readonly number[]): { best: HellBest; isNew: boolean } {
  if (best && best.time <= time) return { best, isNew: false };
  return { best: { time, splits: [...splits] }, isNew: true };
}
