// State shared between the HTML shell (start screen, touch zones) and the Phaser scenes.
import { Input } from './input/input.ts';
import type { Body } from './sim/test-body.ts';

export const input = new Input();

export const session = {
  /** The test scene is up and assets are loaded. */
  ready: false,
  /** The player pressed start (audio is unlocked from here on). */
  started: false,
  touch: false,
  chicken: null as Body | null,
};

export const START_EVENT = 'mm-start';
export const READY_EVENT = 'mm-ready';
