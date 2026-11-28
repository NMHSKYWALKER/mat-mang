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
  /** The current attempt at the round. */
  run: null as RunState | null,
  deaths: 0,
  clears: 0,
};

/** Debug switches (the ?debug panel and the Playwright tests set these). */
export const debug = {
  god: false, // she can't catch you
  hitboxes: false,
  autopilot: false, // the bot plays
  timeScale: 1,
  gapMeter: true, // the red Gap bar, top left (?debug only; the real game has no meter)
};

export const START_EVENT = 'mm-start';
export const READY_EVENT = 'mm-ready';
/** Ask the chase scene to start the round over (debug panel). */
export const RESTART_EVENT = 'mm-restart';
