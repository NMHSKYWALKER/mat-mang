// The HTML around the canvas: the fake offline page (the start screen, and where the truck sends
// you back to) with its Sound and Music switches, M to mute, the rotate card, the touch zones.
import Phaser from 'phaser';
import { OFFLINE_EVENT, READY_EVENT, START_EVENT, input, session } from '../app.ts';
import { mixer, type AudioSwitches } from '../audio/mixer.ts';
import { attachKeyboard } from '../input/keyboard.ts';
import { attachTouch } from '../input/touch.ts';
import { enterFullscreenLandscape, isIOS } from '../platform.ts';
import { rlog } from '../debug/remote-log.ts';

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} missing from index.html`);
  return found as T;
}

/** Draws the chicken's idle frame from the loaded atlas onto the offline page. */
function drawChicken(game: Phaser.Game, canvas: HTMLCanvasElement) {
  if (!game.textures.exists('sprites')) return;
  const frame = game.textures.getFrame('sprites', 'chicken/idle');
  const image = frame?.source.image as CanvasImageSource | undefined;
  const ctx = canvas.getContext('2d');
  if (!frame || !image || !ctx) return;
  canvas.width = frame.realWidth;
  canvas.height = frame.realHeight;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, frame.x, frame.y, frame.cutWidth, frame.cutHeight);
}

export function setupShell(game: Phaser.Game): void {
  const app = el('app');
  const start = el('start');
  const startPrompt = el('start-prompt');
  const startHelp = el('start-help');
  const startCode = el('start-code');
  const chicken = el<HTMLCanvasElement>('offline-chicken');
  const rotate = el('rotate');
  const touchRoot = el('touch');

  startPrompt.textContent = 'LOADING…';
  const onReady = () => {
    start.classList.add('ready');
    startPrompt.textContent = session.touch ? 'TAP TO PLAY' : 'PRESS SPACE TO PLAY';
    startHelp.textContent = session.touch
      ? 'HOLD ▶ RUN · ◀ BRAKE · TAP JUMP, TAP AGAIN TO FLUTTER · SWIPE ↓ DUCK'
      : '→ RUN · ← BRAKE · SPACE JUMP, AGAIN TO FLUTTER · ↓ DUCK';
    drawChicken(game, chicken);
  };
  if (session.ready) onReady();
  else game.events.once(READY_EVENT, onReady);

  // The truck: the page again, with a new error code.
  game.events.on(OFFLINE_EVENT, (code: string) => {
    startCode.textContent = code;
    start.hidden = false;
    drawChicken(game, chicken);
  });

  const begin = () => {
    if (!session.offline || !session.ready) return;
    session.offline = false;
    start.hidden = true;
    if (!session.started) {
      session.started = true;
      // Resume audio inside the gesture (Phaser also does this on its own listeners).
      const sound = game.sound;
      if (sound instanceof Phaser.Sound.WebAudioSoundManager && sound.context.state !== 'running') {
        sound.context.resume().catch(() => {});
      }
      if (session.touch) attachTouch(input, touchRoot);
      attachKeyboard(input);
      if (!session.touch) rlog('started (keyboard)');
    }
    if (session.touch) {
      void enterFullscreenLandscape(app).then(() => {
        game.scale.refresh();
        rlog(`started · fullscreen ${document.fullscreenElement ? 'yes' : 'no'} · ${screen.orientation?.type ?? '?'}`);
      });
    }
    game.events.emit(START_EVENT);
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
  // The credit's link opens shw.in in a new tab; it isn't a start tap.
  for (const a of start.querySelectorAll('a')) a.addEventListener('pointerup', (e) => e.stopPropagation());
  window.addEventListener('keydown', (e) => {
    if (!session.offline || (e.code !== 'Space' && e.code !== 'Enter')) return;
    // Space on a focused switch flips it instead; Enter on the credit's link follows it.
    if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
    e.preventDefault();
    begin();
  });

  // Android: tapping the rotate card goes fullscreen and turns the screen for you.
  // (iPhone can't lock orientation, so there the card just waits for the turn.)
  rotate.addEventListener('pointerup', () => {
    if (isIOS) return;
    if (session.offline) begin();
    else void enterFullscreenLandscape(app).then(() => game.scale.refresh());
  });

  document.addEventListener('fullscreenchange', () => game.scale.refresh());

  setupSwitches();
}

/** How long the M toast stays up, ms. */
const TOAST_MS = 1200;

/** The offline page's Sound and Music switches, and M to mute (any time). */
function setupSwitches() {
  const buttons: Array<[HTMLButtonElement, keyof AudioSwitches, string]> = [
    [el<HTMLButtonElement>('sound-switch'), 'sound', 'Sound'],
    [el<HTMLButtonElement>('music-switch'), 'music', 'Music'],
  ];
  const show = (s: AudioSwitches) => {
    for (const [b, which, label] of buttons) {
      b.textContent = `${label}: ${s[which] ? 'on' : 'off'}`;
      b.setAttribute('aria-pressed', String(s[which]));
    }
  };
  show(mixer.switches);
  mixer.onChange(show);
  for (const [b, which] of buttons) {
    // A switch isn't a start tap: the page under it starts the game on pointerup.
    b.addEventListener('pointerup', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      mixer.set(which, !mixer.switches[which]);
      // Clicked (not tabbed to): let go of focus, so Space plays rather than flipping it back.
      if (e.detail > 0) b.blur();
    });
  }

  const toast = el('toast');
  let hideAt = 0;
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return; // typing in ?debug
    const muted = mixer.toggleMute();
    toast.textContent = muted ? 'MUTED · M' : 'SOUND ON';
    toast.hidden = false;
    const at = (hideAt = performance.now() + TOAST_MS);
    setTimeout(() => {
      if (hideAt === at) toast.hidden = true;
    }, TOAST_MS);
  });
}
