import '@fontsource/vt323/latin.css';
import '@fontsource/vt323/latin-ext.css';
import '@fontsource/vt323/vietnamese.css';
import './style.css';

import Phaser from 'phaser';
import { session } from './app.ts';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from './config.ts';
import { isIOS, isTouchDevice, params } from './platform.ts';
import { BootScene } from './scenes/BootScene.ts';
import { PreloadScene } from './scenes/PreloadScene.ts';
import { ChaseScene } from './scenes/ChaseScene.ts';
import { setupShell } from './ui/shell.ts';
import { installRemoteLog } from './debug/remote-log.ts';

if (import.meta.env.DEV) installRemoteLog();

session.touch = isTouchDevice();
document.body.classList.toggle('touch', session.touch);
document.body.classList.toggle('ios', isIOS);

// Phaser draws text with the font, so wait for it (it's tiny and bundled).
await document.fonts.load('16px "VT323"').catch(() => {});

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: COLORS.paper,
  // Crisp pixels: no smoothing, positions rounded to whole pixels.
  pixelArt: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
  },
  // Input comes from our own keyboard/touch layer (src/input), not Phaser's.
  input: { keyboard: false, mouse: false, touch: false, gamepad: false },
  disableContextMenu: true,
  banner: false,
  scene: [BootScene, PreloadScene, ChaseScene],
});

setupShell(game);

if (params.has('debug')) {
  void import('./debug/panel.ts').then((m) => m.createDebugPanel(game));
}
if (import.meta.env.DEV || params.has('test')) {
  void import('./debug/test-hooks.ts').then((m) => m.installTestHooks(game));
}
