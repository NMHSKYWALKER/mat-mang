// Debug panel, only loaded with ?debug in the URL. A slider for every tuning knob.
import GUI from 'lil-gui';
import type Phaser from 'phaser';
import { input, session } from '../app.ts';
import { SFX, sfxKey, type SfxName } from '../audio/sfx.ts';
import { playSound, voiceKey } from '../audio/sound.ts';
import { VOICE_LINES } from '../audio/voice-lines.ts';
import { touchTuning, tuning } from '../sim/tuning.ts';

export function createDebugPanel(game: Phaser.Game): GUI {
  const gui = new GUI({ title: 'Debug' });
  const scene = () => game.scene.getScene('Test');

  const move = gui.addFolder('Test chicken');
  move.add(tuning, 'runSpeed', 20, 300, 1);
  move.add(tuning, 'backSpeed', 20, 300, 1);
  move.add(tuning, 'accel', 100, 4000, 10);
  move.add(tuning, 'jumpVelocity', 100, 600, 1);
  move.add(tuning, 'gravity', 300, 4000, 10);
  move.add(tuning, 'jumpCutVelocity', 0, 400, 1);
  move.add(tuning, 'fastFallMultiplier', 1, 6, 0.1);
  move.add(tuning, 'jumpBufferFrames', 0, 15, 1);
  move.add(tuning, 'coyoteFrames', 0, 15, 1);
  const defaults = { ...tuning };
  move.add({ reset: () => (Object.assign(tuning, defaults), move.controllers.forEach((c) => c.updateDisplay())) }, 'reset').name('reset to defaults');

  const touch = gui.addFolder('Touch (right side)');
  touch.add(touchTuning, 'tapWindowMs', 0, 200, 5).name('tap wait (ms)');
  touch.add(touchTuning, 'swipeIntentPx', 2, 40, 1).name('swipe intent (px)');

  const sound = gui.addFolder('Sound');
  const sfxActions = Object.fromEntries((Object.keys(SFX) as SfxName[]).map((n) => [n, () => playSound(scene(), sfxKey(n))]));
  for (const n of Object.keys(sfxActions)) sound.add(sfxActions, n).name(`▶ sfx: ${n}`);
  const voice = { line: VOICE_LINES[0]?.id ?? '', play: () => playSound(scene(), voiceKey(voice.line)) };
  sound.add(voice, 'line', VOICE_LINES.map((v) => v.id)).name('voice line');
  sound.add(voice, 'play').name('▶ play voice line');

  const view = gui.addFolder('View');
  const opts = { touchUI: session.touch };
  view.add(opts, 'touchUI').name('touch zones').onChange((on: boolean) => document.body.classList.toggle('touch', on));

  const live = gui.addFolder('Live');
  const state = { input: '', chicken: '', fps: '' };
  live.add(state, 'input').disable().listen();
  live.add(state, 'chicken').disable().listen();
  live.add(state, 'fps').disable().listen();
  const tick = () => {
    const h = input.peek();
    state.input = (Object.keys(h) as (keyof typeof h)[]).filter((k) => h[k]).join(' ') || '–';
    const c = session.chicken;
    state.chicken = c ? `x ${c.x.toFixed(0)} y ${c.y.toFixed(0)} ${c.grounded ? (c.ducking ? 'duck' : 'ground') : 'air'}` : '–';
    state.fps = game.loop.actualFps.toFixed(0);
    requestAnimationFrame(tick);
  };
  tick();
  return gui;
}
