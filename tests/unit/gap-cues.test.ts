// The Gap by bubble: which "Đứng lại!" level shows for each Gap, and the time between lines.
import { describe, expect, it } from 'vitest';
import {
  CUE_TUNING_DEFAULTS,
  LEVEL_LINES,
  LevelLines,
  levelLine,
  nextLevel,
  rawLevel,
  type Level,
} from '../../src/audio/gap-cues.ts';
import { SPEECH_LINES } from '../../src/view/speech-lines.ts';
import { tuning } from '../../src/sim/tuning.ts';

const t = CUE_TUNING_DEFAULTS;

describe('"Đứng lại!" levels', () => {
  it('calm with a comfortable lead, angry one hit from capture, shouting right behind you', () => {
    expect(rawLevel(tuning.leashHits)).toBe(1); // a perfect run: she's on the leash
    expect(rawLevel(1.5)).toBe(1);
    expect(rawLevel(0.99)).toBe(2); // one more stumble and she has you
    expect(rawLevel(0.5)).toBe(2);
    expect(rawLevel(0.39)).toBe(3);
    expect(rawLevel(0)).toBe(3);
  });

  it('goes up at once, but only comes down once the Gap has climbed clear of the line', () => {
    expect(nextLevel(1, 0.9)).toBe(2);
    expect(nextLevel(2, 1.05)).toBe(2); // hovering just over the line: stays angry
    expect(nextLevel(2, 1 + t.levelHysteresis + 0.01)).toBe(1);
    expect(nextLevel(3, 0.45)).toBe(3);
    expect(nextLevel(3, 0.6)).toBe(2);
    expect(nextLevel(3, 2)).toBe(1);
  });

  it('every level has a line, for her and for him, and the top two are shouted or angry', () => {
    for (const kind of ['auntie', 'husband'] as const) {
      for (const level of [1, 2, 3] as Level[]) {
        const line = SPEECH_LINES.find((l) => l.id === levelLine(kind, level));
        expect(line, `${kind} level ${level}`).toBeDefined();
        expect(line!.who).toBe(kind);
      }
      const top = SPEECH_LINES.find((l) => l.id === LEVEL_LINES[kind][2])!;
      expect('shout' in top && top.shout, `${kind}'s level 3 is shouted`).toBe(true);
    }
  });
});

describe('when the lines show', () => {
  /** Runs the lines over a Gap that changes with time; returns [time, level] for every line said. */
  function play(gapAt: (time: number) => number, seconds: number, canSpeak: (time: number) => boolean = () => true) {
    const lines = new LevelLines(t);
    const said: Array<[number, Level]> = [[0, lines.start(0)]];
    for (let time = 1 / 60; time < seconds; time += 1 / 60) {
      const level = lines.update(gapAt(time), time, canSpeak(time));
      if (level) said.push([Math.round(time * 100) / 100, level]);
    }
    return said;
  }

  it('the calm line when she starts, and nothing more while the lead stays comfortable', () => {
    expect(play(() => 2.3, 30)).toEqual([[0, 1]]);
  });

  it('a line each time she moves up a level, never two within the line gap', () => {
    // Two stumbles in quick succession: the Gap drops through level 2 into level 3.
    const said = play((time) => (time < 4 ? 2.3 : time < 5 ? 0.8 : 0.3), 12);
    expect(said.map(([, l]) => l)).toEqual([1, 2, 3]);
    expect(said[1]![0]).toBeCloseTo(4, 1); // angry at once (the calm line was long enough ago)
    expect(said[2]![0] - said[1]![0]).toBeGreaterThanOrEqual(t.lineGap - 1e-9); // waits out the gap
  });

  it('skips straight to the shout when she jumps two levels at once', () => {
    expect(play((time) => (time < 5 ? 2.3 : 0.2), 8).map(([, l]) => l)).toEqual([1, 3]);
  });

  it('never repeats while she stays at a level', () => {
    expect(play((time) => (time < 4 ? 2.3 : 0.8), 60).map(([, l]) => l)).toEqual([1, 2]);
  });

  it('dropping back and closing in again says it again, but not within the repeat gap', () => {
    // Angry at 4 s, clear at 6 s (regrowth), angry again at 8 s and at 20 s.
    const gap = (time: number) => (time < 4 ? 2.3 : time < 6 ? 0.8 : time < 8 ? 1.5 : time < 10 ? 0.8 : time < 20 ? 1.5 : 0.8);
    const said = play(gap, 25);
    expect(said.map(([, l]) => l)).toEqual([1, 2, 2]);
    expect(said[2]![0]).toBeCloseTo(20, 1); // the one at 8 s came too soon after the last
  });

  it('waits while her bubble is busy (his "Hự!"), then says it if she is still up there', () => {
    const said = play(
      (time) => (time < 4 ? 2.3 : 0.8),
      10,
      (time) => time < 4 || time > 4.5,
    );
    expect(said.map(([, l]) => l)).toEqual([1, 2]);
    expect(said[1]![0]).toBeGreaterThan(4.5);
    expect(said[1]![0]).toBeLessThan(4.6);
  });
});
