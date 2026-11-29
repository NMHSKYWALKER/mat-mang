// State shared between the HTML shell (start screen, touch zones), the Phaser scenes, the debug
// panel and the test hooks.
import { Input } from './input/input.ts';
import type { RunState } from './sim/run.ts';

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
  deaths: 0,
  /** Times the truck was reached. */
  clears: 0,
  /** Cutscenes seen this visit (skippable from then on; saving them is Phase 5). */
  seen: new Set<string>(),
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
/** Debug: jump to a round (1–10), or to the ending (11). */
export const SKIP_TO_EVENT = 'mm-skip-to';
/** Debug: skip the cutscene that's playing. */
export const SKIP_CUTSCENE_EVENT = 'mm-skip-cutscene';
/** Debug: show a speech bubble line over its speaker (src/view/speech-lines.ts). */
export const SAY_EVENT = 'mm-say';
