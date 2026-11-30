// The Gap, by bubble: the design's meter-less cue for how close the pursuer is.
//
// "Đứng lại!" (and his lines at night) in three levels: calm while you have a comfortable lead,
// angry once one more hit would catch you, shouting when she's right behind you. A bubble shows
// when she moves up a level, never on repeat, with a few seconds between lines.
//
// (Her footsteps used to follow the Gap by ear too. The user dropped them on 2026-11-30: only the
// chicken makes sounds, and the music is enough.)
//
// Pure functions and a small state object (no Phaser), so the unit tests can drive them. Every
// number is a slider in ?debug (the "Gap cues" folder).

import type { PursuerKind } from '../sim/round.ts';
import type { PursuerState } from '../sim/pursuer.ts';

export const cueTuning = {
  // "Đứng lại!" levels, by the Gap in hits (1 hit = what one stumble costs)
  angryBelow: 1, // level 2 under this: one more hit would catch you
  closeBelow: 0.4, // level 3 under this: right behind you
  levelHysteresis: 0.15, // hits the Gap must climb back past a line before her level drops
  lineGap: 3, // s at least between two lines
  repeatGap: 10, // s before the same line can show again
};
export type CueTuning = typeof cueTuning;
export const CUE_TUNING_DEFAULTS: Readonly<CueTuning> = { ...cueTuning };

export type Level = 1 | 2 | 3;

/** Her level for a Gap, ignoring the past: 3 right behind you, 2 one hit away, 1 otherwise. */
export function rawLevel(gapHits: number, t: CueTuning = cueTuning): Level {
  if (gapHits < t.closeBelow) return 3;
  if (gapHits < t.angryBelow) return 2;
  return 1;
}

/**
 * Her level now. Going up is immediate; coming down needs the Gap to climb `levelHysteresis` past
 * the line, so a Gap hovering on a line doesn't flicker between levels.
 */
export function nextLevel(prev: Level, gapHits: number, t: CueTuning = cueTuning): Level {
  const raw = rawLevel(gapHits, t);
  if (raw >= prev) return raw;
  return Math.min(prev, rawLevel(gapHits - t.levelHysteresis, t)) as Level;
}

/** Whose lines, by level (src/view/speech-lines.ts). */
export const LEVEL_LINES = {
  auntie: ['auntie-dung-lai-1', 'auntie-dung-lai-2', 'auntie-dung-lai-3'],
  husband: ['husband-chase-1', 'husband-chase-2', 'husband-chase-3'],
} as const satisfies Record<PursuerKind, readonly [string, string, string]>;

export type LevelLineId = (typeof LEVEL_LINES)[PursuerKind][number];
export const levelLine = (kind: PursuerKind, level: Level): LevelLineId => LEVEL_LINES[kind][level - 1]!;

/**
 * When to say which level's line during one attempt.
 * - start(): the pursuer starts chasing (the auntie lands, the husband breaks into a run): the
 *   calm line.
 * - update(): every frame while she chases. Returns a level to say when she has moved up past the
 *   last one said, the last line was long enough ago, and that line wasn't said too recently.
 *   If now isn't a good moment (`canSpeak` false: her bubble is busy with another line) it waits,
 *   and says it once it can, if she's still up there.
 */
export class LevelLines {
  level: Level = 1;
  /** The highest level said since her level last dropped. */
  private said: Level | 0 = 0;
  private lastAt = -Infinity;
  private readonly lastOf: Record<Level, number> = { 1: -Infinity, 2: -Infinity, 3: -Infinity };
  private readonly t: CueTuning;

  constructor(t: CueTuning = cueTuning) {
    this.t = t;
  }

  reset(): void {
    this.level = 1;
    this.said = 0;
    this.lastAt = -Infinity;
    this.lastOf[1] = this.lastOf[2] = this.lastOf[3] = -Infinity;
  }

  /** She starts chasing: the calm line, always. */
  start(now: number): Level {
    this.level = 1;
    this.mark(1, now);
    return 1;
  }

  update(gapHits: number, now: number, canSpeak: boolean): Level | null {
    this.level = nextLevel(this.level, gapHits, this.t);
    if (this.said > this.level) this.said = this.level; // she dropped back: going up again counts
    if (this.level <= this.said || !canSpeak) return null;
    if (now - this.lastAt < this.t.lineGap || now - this.lastOf[this.level] < this.t.repeatGap) return null;
    this.mark(this.level, now);
    return this.level;
  }

  private mark(level: Level, now: number) {
    this.said = level;
    this.lastAt = now;
    this.lastOf[level] = now;
  }
}

/** Is she running after the chicken (so her lines apply)? */
export const isChasing = (state: PursuerState): boolean => state === 'chase';
