// Which music slot plays in each part of the game: the cue table (src/audio/music-cues.ts)
// walked through a whole game, from the offline page to the truck and back.
import { describe, expect, it } from 'vitest';
import { MUSIC_CUES, SILENT, afterCue, type MusicMoment, type MusicState } from '../../src/audio/music-cues.ts';
import { CHASE_BREAKDOWN, MUSIC_SLOTS, slotStartOffset } from '../../src/audio/music.ts';

/** The state after each moment in turn. */
function walk(moments: MusicMoment[], from: MusicState = SILENT): MusicState[] {
  const out: MusicState[] = [];
  let s = from;
  for (const m of moments) out.push((s = afterCue(s, m)));
  return out;
}

describe('the music cues', () => {
  it('only name slots that exist, loops as loops and stings as one-shots', () => {
    for (const cmds of Object.values(MUSIC_CUES)) {
      for (const c of cmds) {
        if (c.do !== 'loop' && c.do !== 'sting') continue;
        const slot = MUSIC_SLOTS.find((m) => m.id === c.id);
        expect(slot, c.id).toBeDefined();
        expect(slot!.loop, c.id).toBe(c.do === 'loop');
      }
    }
  });

  it('every slot is used somewhere', () => {
    const used = new Set(Object.values(MUSIC_CUES).flatMap((cmds) => cmds.flatMap((c) => ('id' in c ? [c.id] : []))));
    for (const m of MUSIC_SLOTS) expect(used.has(m.id as never), m.id).toBe(true);
  });

  it('a whole game: the offline page, the day, a death, the slipper, the night, the finish, the truck', () => {
    const moments: MusicMoment[] = [
      'offline', // the page's theme
      'retry', // pressing play starts an attempt…
      'day-attempt', // …with the Drop
      'caught',
      'retry',
      'day-attempt', // round 1 again
      'bonk', // end of round 5: the chase drops to its quiet breakdown
      'night-falls',
      'caught', // a night death
      'retry',
      'night-attempt', // the husband walks in again
      'finish',
      'truck',
    ];
    const states = walk(moments);
    const at = (i: number) => ({ loop: states[i]!.loop, muffled: states[i]!.muffled });
    expect(at(0)).toEqual({ loop: 'menu', muffled: false });
    expect(at(2)).toEqual({ loop: 'chase', muffled: false });
    expect(at(3)).toEqual({ loop: 'chase', muffled: true }); // muffled under the card
    expect(at(5)).toEqual({ loop: 'chase', muffled: false });
    // The restart doesn't start the chase over.
    expect(states[5]!.starts).toBe(states[2]!.starts);
    expect(at(6)).toEqual({ loop: 'chase', muffled: false }); // the bonk: the breakdown, a fresh start
    expect(states[6]!.starts).toBe(states[5]!.starts + 1);
    expect(at(7)).toEqual({ loop: 'chase', muffled: false }); // it carries on as night falls
    expect(states[7]!.starts).toBe(states[6]!.starts);
    expect(at(8)).toEqual({ loop: 'chase', muffled: true });
    // Night retries carry on with the same loop.
    expect(at(10)).toEqual({ loop: 'chase', muffled: false });
    expect(states[10]!.starts).toBe(states[7]!.starts);
    // The finish line: no loop from here to the truck (the road crossing is silent on purpose).
    expect(at(11)).toEqual({ loop: null, muffled: false });
    expect(at(12)).toEqual({ loop: 'menu', muffled: false });
  });

  it('the Drop plays its sting first, and holds the day chase back until it is over', () => {
    expect(MUSIC_CUES['day-attempt']).toEqual([
      { do: 'sting', id: 'drop' },
      { do: 'loop', id: 'chase', afterSting: 'drop', fadeIn: 5 },
    ]);
  });

  it('the husband has no sting: the chase from the bonk plays on when night falls', () => {
    expect(MUSIC_CUES['night-attempt'].some((c) => c.do === 'sting')).toBe(false);
    expect(MUSIC_CUES['night-falls']).toEqual([{ do: 'loop', id: 'chase' }]);
  });

  it('the bonk drops the chase to its quiet breakdown, inside the loop, on a hit (1:23.16 of the pass)', () => {
    expect(MUSIC_CUES.bonk).toEqual([{ do: 'loop', id: 'chase', restart: true, startAt: CHASE_BREAKDOWN }]);
    const chase = MUSIC_SLOTS.find((m) => m.id === 'chase')!;
    expect(CHASE_BREAKDOWN).toBeGreaterThan(chase.from);
    expect(CHASE_BREAKDOWN).toBeLessThan(chase.to);
    expect(CHASE_BREAKDOWN - chase.from).toBeCloseTo(83.14, 2);
    expect(slotStartOffset('chase', CHASE_BREAKDOWN)).toBeCloseTo(83.14, 2);
    // Without it, a fresh start is the slot's own (the quieter stretch at 0:28.1).
    expect(slotStartOffset('chase')).toBeCloseTo(28.1, 2);
  });

  it('the finish line lets its sting ring out over the white-out', () => {
    expect(MUSIC_CUES.finish[0]).toMatchObject({ do: 'stop-loop' });
    expect(MUSIC_CUES.finish[1]).toEqual({ do: 'sting', id: 'finish-line' });
  });

  it('the truck starts the menu theme over', () => {
    const before = afterCue(SILENT, 'offline');
    expect(afterCue(before, 'truck').starts).toBe(before.starts + 1);
  });
});
