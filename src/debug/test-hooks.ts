// window.__mm: read-only hooks for the Playwright tests (dev server, or ?test in a build).
import Phaser from 'phaser';
import { input, session } from '../app.ts';
import { playLog } from '../audio/sound.ts';

export interface TestHooks {
  game: Phaser.Game;
  ready: () => boolean;
  started: () => boolean;
  touch: () => boolean;
  chicken: () => { x: number; y: number; grounded: boolean; ducking: boolean } | null;
  input: () => ReturnType<typeof input.peek>;
  sounds: () => string[];
  audioState: () => string;
  renderer: () => 'webgl' | 'canvas';
}

declare global {
  interface Window {
    __mm?: TestHooks;
  }
}

export function installTestHooks(game: Phaser.Game): void {
  window.__mm = {
    game,
    ready: () => session.ready,
    started: () => session.started,
    touch: () => session.touch,
    chicken: () => {
      const c = session.chicken;
      return c ? { x: c.x, y: c.y, grounded: c.grounded, ducking: c.ducking } : null;
    },
    input: () => input.peek(),
    sounds: () => [...playLog],
    audioState: () => (game.sound instanceof Phaser.Sound.WebAudioSoundManager ? game.sound.context.state : 'html5'),
    renderer: () => (game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas'),
  };
}
