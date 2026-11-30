// The HTML around the canvas: the fake offline page (the start screen, and where the truck sends
// you back to) with its Sound and Music switches, M to mute, the rotate card, the touch zones.
//
// The offline page grows as you play (Phase 5). A first-time visitor sees the plain page; new
// lines appear once they're earned, in the page's own style:
// - the death counts under the error code ("Gà luộc ×47 · Gà nướng ×12")
// - "Last seen at <address> · Start over" when there's a sign to carry on from
// - a "Details" button that opens the Thực đơn page (src/ui/menu.ts), after the first death
// - after the first clear: the helmet on the chicken, and "Hell mode" under "Try:" (H)
// - after a Hell mode finish: its time, against your best
// Also here: the pause (src/ui/pause.ts) and the death card's assist offer.
import Phaser from 'phaser';
import { ASSIST_OFFER_EVENT, OFFLINE_EVENT, READY_EVENT, SAVE_CHANGED_EVENT, START_EVENT, START_OVER_EVENT, input, session, type StartMode } from '../app.ts';
import { mixer, type AudioSwitches } from '../audio/mixer.ts';
import { attachKeyboard } from '../input/keyboard.ts';
import { attachTouch } from '../input/touch.ts';
import { formatTime } from '../meta/hell.ts';
import { enterFullscreenLandscape, isIOS } from '../platform.ts';
import { getCourse } from '../rounds/index.ts';
import { deathLine, save, totalDeaths, unlocked, writeSave } from '../save.ts';
import { helmetCanvas, helmetInFrame } from '../view/helmet.ts';
import { rlog } from '../debug/remote-log.ts';
import { paintFrame } from './atlas.ts';
import { MenuPage } from './menu.ts';
import { PauseControl } from './pause.ts';

declare const __BUILD__: string;

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} missing from index.html`);
  return found as T;
}

/** Draws the chicken's idle frame from the loaded atlas onto the offline page (in its helmet, once earned). */
function drawChicken(game: Phaser.Game, canvas: HTMLCanvasElement) {
  if (!paintFrame(canvas, game, 'chicken/idle')) return;
  const at = helmetInFrame('idle');
  if (unlocked(save) && at) canvas.getContext('2d')!.drawImage(helmetCanvas(), at.x, at.y);
}

/** The offline page's earned lines, from the save (on load, and each time the page comes back). */
function refreshPage(game: Phaser.Game, chicken: HTMLCanvasElement) {
  drawChicken(game, chicken);
  const deaths = el('start-deaths');
  deaths.textContent = deathLine(save.dishes);
  deaths.hidden = !deaths.textContent;
  // Carry on from the sign (round 1's sign is just the start).
  const course = getCourse();
  const at = Math.min(save.checkpoint, course.length - 1);
  el('start-resume').hidden = at <= 0;
  el('start-address').textContent = course[at]?.address ?? '';
  el('start-details').hidden = totalDeaths(save.dishes) === 0 && save.clears === 0;
  el('start-hell').hidden = !unlocked(save);
  const r = session.hellResult;
  const result = el('start-hell-result');
  result.hidden = !r;
  if (r) result.textContent = r.isNew ? `Hell mode: ${formatTime(r.time)} · new best` : `Hell mode: ${formatTime(r.time)} · best ${formatTime(r.best)}`;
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
  const toast = makeToast();
  const menu = new MenuPage(game, toast);
  const pause = new PauseControl(game);
  game.events.on(Phaser.Core.Events.POST_STEP, () => pause.sync());
  if (typeof __BUILD__ === 'string' && __BUILD__) el('start-version').textContent = `Build ${__BUILD__}`;

  startPrompt.textContent = 'LOADING…';
  const onReady = () => {
    start.classList.add('ready');
    startPrompt.textContent = session.touch ? 'TAP TO PLAY' : 'PRESS SPACE TO PLAY';
    startHelp.textContent = session.touch
      ? 'HOLD ▶ RUN · ◀ BRAKE · TAP JUMP, TAP AGAIN TO FLUTTER · SWIPE ↓ DUCK'
      : '→ RUN · ← BRAKE · SPACE JUMP, AGAIN TO FLUTTER · ↓ DUCK';
    refreshPage(game, chicken);
  };
  if (session.ready) onReady();
  else game.events.once(READY_EVENT, onReady);

  game.events.on(SAVE_CHANGED_EVENT, () => refreshPage(game, chicken));

  // The truck (or the pause card's Quit): the page again, maybe with a new error code.
  game.events.on(OFFLINE_EVENT, (code: string) => {
    startCode.textContent = code;
    start.hidden = false;
    offer.hidden = true;
    refreshPage(game, chicken);
  });

  const begin = (mode: StartMode = 'normal') => {
    if (!session.offline || !session.ready || menu.isOpen) return;
    if (mode === 'hell' && !unlocked(save)) return;
    session.offline = false;
    start.hidden = true;
    // A new Hell mode run clears the last one's result.
    if (mode === 'hell') session.hellResult = null;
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
    game.events.emit(START_EVENT, mode);
  };

  // Dev log: the first use of each control on each device, to confirm a phone test worked.
  const seen = new Set<string>();
  input.onChange((action, down, source) => {
    if (!down || seen.has(source + action)) return;
    seen.add(source + action);
    rlog(`first ${source} ${action}`);
  });

  // pointerup (not pointerdown): mobile browsers only allow fullscreen from a completed tap.
  start.addEventListener('pointerup', () => begin());
  // The credit's link opens shw.in in a new tab; it isn't a start tap. Nor are the page's buttons.
  for (const a of start.querySelectorAll('a, button')) a.addEventListener('pointerup', (e) => e.stopPropagation());
  // Hell mode starts from its line (a real tap, so fullscreen works on phones).
  el('hell-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    begin('hell');
  });
  el('details-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    menu.open();
  });
  el('start-over').addEventListener('click', (e) => {
    e.stopPropagation();
    // Clicked (not tabbed to): let go of focus, so Space plays rather than pressing it again.
    if (e.detail > 0) (e.currentTarget as HTMLElement).blur();
    game.events.emit(START_OVER_EVENT);
    refreshPage(game, chicken);
    toast('BACK TO ROUND 1');
  });
  window.addEventListener('keydown', (e) => {
    if (!session.offline || menu.isOpen || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyH' && unlocked(save)) {
      e.preventDefault();
      begin('hell');
      return;
    }
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    // Space on a focused switch flips it instead; Enter on the credit's link follows it.
    if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
    e.preventDefault();
    begin();
  });

  // The death card's assist offer (once, after 10 deaths in a row on one round). Enter or a tap
  // takes it; any game key just goes again, as the card says.
  const offer = el<HTMLButtonElement>('assist-offer');
  const takeOffer = () => {
    if (offer.hidden) return;
    save.assist = true;
    writeSave();
    offer.hidden = true;
    toast('ASSIST ON');
    rlog('assist: turned on from the death card');
  };
  offer.addEventListener('click', (e) => {
    e.stopPropagation();
    takeOffer();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && !offer.hidden) {
      e.preventDefault();
      takeOffer();
    }
  });
  game.events.on(ASSIST_OFFER_EVENT, (on: boolean) => {
    offer.textContent = session.touch ? 'Too hard? Tap here for Assist' : 'Too hard? Enter turns on Assist';
    offer.hidden = !on;
  });

  // Android: tapping the rotate card goes fullscreen and turns the screen for you.
  // (iPhone can't lock orientation, so there the card just waits for the turn.)
  rotate.addEventListener('pointerup', () => {
    if (isIOS) return;
    if (session.offline) begin();
    else void enterFullscreenLandscape(app).then(() => game.scale.refresh());
  });

  document.addEventListener('fullscreenchange', () => game.scale.refresh());

  setupSwitches(toast);
}

/** How long a toast stays up, ms. */
const TOAST_MS = 1200;

/** A word in the corner for a moment ("MUTED · M", "ASSIST ON"). */
function makeToast(): (text: string) => void {
  const box = el('toast');
  let hideAt = 0;
  return (text) => {
    box.textContent = text;
    box.hidden = false;
    const at = (hideAt = performance.now() + TOAST_MS);
    setTimeout(() => {
      if (hideAt === at) box.hidden = true;
    }, TOAST_MS);
  };
}

/** The offline page's Sound and Music switches, and M to mute (any time). */
function setupSwitches(toast: (text: string) => void) {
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

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return; // typing in ?debug
    toast(mixer.toggleMute() ? 'MUTED · M' : 'SOUND ON');
  });
}
