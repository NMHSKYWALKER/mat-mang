// State shared between the HTML shell (start screen, touch zones), the Phaser scenes, the debug
// panel and the test hooks.
import { Input } from './input/input.ts';
import type { RunState } from './sim/run.ts';
import { save } from './save.ts';

export const input = new Input();

export const session = {
  /** The chase scene is up and assets are loaded. */
  ready: false,
  /** The player pressed start (audio is unlocked from here on). */
  started: false,
  touch: false,
  /** The fake offline page is showing (at the start, and again after the truck). */
  offline: true,
  /** The error code on the offline page. */
  errorCode: 'ERR_CHICKEN_DISCONNECTED',
  /** The current attempt (from the checkpoint on). */
  run: null as RunState | null,
  /** Deaths this visit (the save file keeps the totals per dish). */
  deaths: 0,
  /** Times the truck was reached. */
  clears: save.clears,
  /** Cutscenes seen (skippable from then on; saved). */
  seen: new Set<string>(save.seen),
  /** The game is paused (src/ui/shell.ts). */
  paused: false,
};

/** Debug switches (the ?debug panel and the Playwright tests set these). */
export const debug = {
  god: false, // she can't catch you
  hitboxes: false,
  autopilot: false, // the bot plays
  timeScale: 1,
  gapMeter: true, // the red Gap bar, top left (?debug only; the real game has no meter)
};

/** The offline page was dismissed: play. */
export const START_EVENT = 'mm-start';
export const READY_EVENT = 'mm-ready';
/** Ask the chase scene to start the round over (debug panel). */
export const RESTART_EVENT = 'mm-restart';
/** The game is over (the truck): the scene asks the shell to show the offline page again. */
export const OFFLINE_EVENT = 'mm-offline';
/** Debug: jump to a round (1–10), the slipper cutscene (SKIP_TO_SLIPPER), or the ending (11). */
export const SKIP_TO_EVENT = 'mm-skip-to';
/** The skip-to value for the slipper cutscene: the end of the day, to see (and hear) the husband's entrance. */
export const SKIP_TO_SLIPPER = 0;
/** Debug: skip the cutscene that's playing. */
export const SKIP_CUTSCENE_EVENT = 'mm-skip-cutscene';
/** Debug: show a speech bubble line over its speaker (src/view/speech-lines.ts). */
export const SAY_EVENT = 'mm-say';
