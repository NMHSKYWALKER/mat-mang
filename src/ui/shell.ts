// The HTML around the canvas: start screen, rotate card, touch zones.
import Phaser from 'phaser';
import { READY_EVENT, START_EVENT, input, session } from '../app.ts';
import { attachKeyboard } from '../input/keyboard.ts';
import { attachTouch } from '../input/touch.ts';
import { enterFullscreenLandscape, isIOS } from '../platform.ts';
import { rlog } from '../debug/remote-log.ts';

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} missing from index.html`);
  return found as T;
}

export function setupShell(game: Phaser.Game): void {
  const app = el('app');
  const start = el('start');
  const startPrompt = el('start-prompt');
  const startHelp = el('start-help');
  const rotate = el('rotate');
  const touchRoot = el('touch');

  startPrompt.textContent = 'LOADING…';
  const onReady = () => {
    start.classList.add('ready');
    startPrompt.textContent = session.touch ? 'TAP TO START' : 'PRESS SPACE TO START';
    startHelp.textContent = session.touch
      ? 'HOLD ▶ RUN · ◀ BRAKE · TAP JUMP, TAP AGAIN TO FLUTTER · SWIPE ↓ DUCK'
      : '→ RUN · ← BRAKE · SPACE JUMP, AGAIN TO FLUTTER · ↓ DUCK';
  };
  if (session.ready) onReady();
  else game.events.once(READY_EVENT, onReady);

  const begin = () => {
    if (session.started || !session.ready) return;
    session.started = true;
    start.hidden = true;
    // Resume audio inside the gesture (Phaser also does this on its own listeners).
    const sound = game.sound;
    if (sound instanceof Phaser.Sound.WebAudioSoundManager && sound.context.state !== 'running') {
      sound.context.resume().catch(() => {});
    }
    if (session.touch) {
      void enterFullscreenLandscape(app).then(() => {
        game.scale.refresh();
        rlog(`started · fullscreen ${document.fullscreenElement ? 'yes' : 'no'} · ${screen.orientation?.type ?? '?'}`);
      });
      attachTouch(input, touchRoot);
    }
    attachKeyboard(input);
    game.events.emit(START_EVENT);
    if (!session.touch) rlog('started (keyboard)');
  };

  // Dev log: the first use of each control on each device, to confirm a phone test worked.
  const seen = new Set<string>();
  input.onChange((action, down, source) => {
    if (!down || seen.has(source + action)) return;
    seen.add(source + action);
    rlog(`first ${source} ${action}`);
  });

  // pointerup (not pointerdown): mobile browsers only allow fullscreen from a completed tap.
  start.addEventListener('pointerup', begin);
  window.addEventListener('keydown', (e) => {
    if (session.started || (e.code !== 'Space' && e.code !== 'Enter')) return;
    e.preventDefault();
    begin();
  });

  // Android: tapping the rotate card goes fullscreen and turns the screen for you.
  // (iPhone can't lock orientation, so there the card just waits for the turn.)
  rotate.addEventListener('pointerup', () => {
    if (isIOS) return;
    if (!session.started) begin();
    else void enterFullscreenLandscape(app).then(() => game.scale.refresh());
  });

  document.addEventListener('fullscreenchange', () => game.scale.refresh());
}
