// Which music plays when: one table from the game's moments to what the player does. The chase
// scene names the moment (music.cue('caught')); src/audio/music-player.ts carries it out. Pure
// data plus a tiny state machine, so the unit tests can walk through a whole game.
//
// Keep this file free of imports that pull in Phaser.

import { CHASE_BREAKDOWN } from './music.ts';

export type LoopId = 'menu' | 'chase';
export type StingId = 'drop' | 'finish-line';

export type MusicMoment =
  /** The offline page is up (the first visit). */
  | 'offline'
  /** An attempt starts by day: the auntie's Drop. */
  | 'day-attempt'
  /** An attempt starts by night: the husband's walk-in (no sting). */
  | 'night-attempt'
  /** Caught: the death card. */
  | 'caught'
  /** Any new attempt (after the card, a skip, a reload of the round). */
  | 'retry'
  /** The slipper hits the chicken's head. */
  | 'bonk'
  /** The slipper cutscene ends: night has fallen, the night chase starts. */
  | 'night-falls'
  /** The finish line: the white-out and the road crossing follow, silent until the truck. */
  | 'finish'
  /** Debug and tests: straight to the ending. */
  | 'skip-to-ending'
  /** The truck: back to the offline page (also the pause card's Quit). */
  | 'truck'
  /** Paused (src/ui/pause.ts): the music goes muffled, as under the death card. */
  | 'pause'
  /** Play again after the count-in. */
  | 'unpause';

export type MusicCommand =
  /** Play a loop. Already playing: it carries on (unless `restart`). `afterSting`: hold it back until that sting is over. `fadeIn`: how long it takes to come up, s. `startAt`: where a fresh start begins, s into the source (the slot's own `startAt` if not given). */
  | { do: 'loop'; id: LoopId; restart?: boolean; afterSting?: StingId; fadeIn?: number; startAt?: number }
  | { do: 'sting'; id: StingId }
  /** Stop the loop (stings ring on). */
  | { do: 'stop-loop'; fade: number }
  /** Stop everything, loop and stings. */
  | { do: 'stop'; fade: number }
  | { do: 'muffle'; on: boolean };

export const MUSIC_CUES: Record<MusicMoment, readonly MusicCommand[]> = {
  offline: [{ do: 'loop', id: 'menu' }],
  'day-attempt': [
    { do: 'sting', id: 'drop' },
    // The user (2026-11-30): the chase fades up over about 5 s after the Drop.
    { do: 'loop', id: 'chase', afterSting: 'drop', fadeIn: 5 },
  ],
  'night-attempt': [{ do: 'loop', id: 'chase' }],
  caught: [{ do: 'muffle', on: true }],
  retry: [{ do: 'muffle', on: false }],
  // The user (2026-11-30): not silence, but a quieter part of the song that builds back up. The
  // chase jumps to its breakdown on the bonk and plays on through the cutscene into the night.
  bonk: [{ do: 'loop', id: 'chase', restart: true, startAt: CHASE_BREAKDOWN }],
  'night-falls': [{ do: 'loop', id: 'chase' }],
  finish: [
    { do: 'stop-loop', fade: 0.15 },
    { do: 'sting', id: 'finish-line' },
  ],
  'skip-to-ending': [{ do: 'stop', fade: 0.15 }],
  truck: [{ do: 'loop', id: 'menu', restart: true }],
  pause: [{ do: 'muffle', on: true }],
  unpause: [{ do: 'muffle', on: false }],
};

/** What's playing, as far as the cues are concerned. */
export interface MusicState {
  loop: LoopId | null;
  muffled: boolean;
  /** Loops started from the top so far (a carried-on loop doesn't count). */
  starts: number;
}

export const SILENT: MusicState = { loop: null, muffled: false, starts: 0 };

/** The state after a moment's commands (what the tests check the table against). */
export function afterCue(state: MusicState, moment: MusicMoment): MusicState {
  let { loop, muffled, starts } = state;
  for (const c of MUSIC_CUES[moment]) {
    switch (c.do) {
      case 'loop':
        if (loop !== c.id || c.restart) starts++;
        loop = c.id;
        break;
      case 'stop-loop':
      case 'stop':
        loop = null;
        break;
      case 'muffle':
        muffled = c.on;
        break;
      case 'sting':
        break;
    }
  }
  return { loop, muffled, starts };
}
