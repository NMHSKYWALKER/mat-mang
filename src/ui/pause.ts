// Pause: Esc or P on a keyboard; on phones, the small ❚❚ at the top (out of the thumb zones).
// The game also pauses itself when the tab or app is hidden, or when Android's back gesture
// leaves fullscreen. A press (or a tap, or Continue) goes on after a short count-in, so you're
// not dropped straight into a lunge. Quit goes back to the offline page (the sign is kept).
// The card also has the Sound and Music volume sliders (src/ui/volume.ts): touching them, or the
// arrow keys on a focused one, doesn't go on.
//
// Pausing pauses the whole chase scene (Phaser stops its update, its animations and its timers),
// so nothing moves and the simulation's clock (Hell mode's timer) stands still.

import type Phaser from 'phaser';
import { QUIT_EVENT, input, session } from '../app.ts';
import { mountVolumeSliders } from './volume.ts';

/** The count-in after a pause: these, this long each (s). */
export const COUNT_IN = ['3', '2', '1'] as const;
export const COUNT_STEP = 0.35;
const SCENE = 'Chase';
/** Keys a focused slider uses. */
const SLIDER_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} missing from index.html`);
  return found as T;
}

/** What the pause needs to know about the chase scene (kept structural: no import of the scene). */
interface Pausable extends Phaser.Scene {
  flow: string;
  music?: { cue(moment: 'pause' | 'unpause'): void };
}

export class PauseControl {
  private readonly game: Phaser.Game;
  private readonly card = el('pause');
  private readonly title = el('pause-title');
  private readonly hint = el('pause-hint');
  private readonly buttons = el('pause-buttons');
  private readonly button = el<HTMLButtonElement>('pause-btn');
  private countTimer: number | null = null;

  constructor(game: Phaser.Game) {
    this.game = game;
    mountVolumeSliders(el('pause-volume'), game);
    // (No stopPropagation on pointerup here or on the card: the touch controls release a held ◀ ▶
    // on any pointerup, and a thumb lifted over the card must still let go.)
    this.button.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pause();
      this.button.blur();
    });
    // A tap on the card (not on Quit) goes on. A click, not a pointerup: a thumb that was already
    // down on ◀ ▶ and lifts over the card isn't a tap on it.
    this.card.addEventListener('click', (e) => {
      if (e.target instanceof HTMLButtonElement) return;
      if (e.target instanceof Element && e.target.closest('.volume')) return; // the sliders
      this.goOn();
    });
    el('pause-go').addEventListener('click', (e) => {
      e.stopPropagation();
      this.goOn();
    });
    el('pause-quit').addEventListener('click', (e) => {
      e.stopPropagation();
      this.quit();
    });

    window.addEventListener('keydown', (e) => this.onKey(e), { capture: true });
    // Hidden tab or app (a call, the home button, switching apps): pause.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
    });
    // Android's back gesture leaves fullscreen: pause rather than play on in a small window.
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && session.touch) this.pause();
    });
  }

  private get scene(): Pausable | null {
    return (this.game.scene.getScene(SCENE) as Pausable | null) ?? null;
  }

  /** Something to pause: the chase or a cutscene (not the offline page, nor the death card, which waits anyway). */
  get canPause(): boolean {
    const s = this.scene;
    return session.ready && !session.offline && !!s && (s.flow === 'play' || s.flow === 'cutscene');
  }

  get counting(): boolean {
    return this.countTimer !== null;
  }

  /** Call every frame (src/ui/shell.ts): the ❚❚ only shows on touch screens while there's something to pause. */
  sync() {
    this.button.hidden = !(session.touch && this.canPause && !session.paused);
  }

  pause() {
    if (session.paused) {
      // Paused again during the count-in: back to the card.
      if (this.counting) this.stopCount();
      this.showCard();
      return;
    }
    if (!this.canPause) return;
    session.paused = true;
    this.game.scene.pause(SCENE);
    this.scene?.music?.cue('pause');
    this.showCard();
  }

  /** Continue: the count-in, then play. */
  goOn() {
    if (!session.paused || this.counting) return;
    this.buttons.hidden = true;
    this.hint.textContent = '';
    this.card.classList.add('counting');
    let i = 0;
    const step = () => {
      if (i < COUNT_IN.length) {
        this.title.textContent = COUNT_IN[i++]!;
        this.countTimer = window.setTimeout(step, COUNT_STEP * 1000);
        return;
      }
      this.countTimer = null;
      this.resume();
    };
    step();
  }

  private resume() {
    // A slider still focused would take the arrow keys away from the chicken.
    if (document.activeElement instanceof HTMLElement && this.card.contains(document.activeElement)) document.activeElement.blur();
    this.card.hidden = true;
    this.card.classList.remove('counting');
    // Presses made while paused don't carry into the game (keys still held do).
    input.poll();
    session.paused = false;
    this.game.scene.resume(SCENE);
    this.scene?.music?.cue('unpause');
  }

  /** Back to the offline page. */
  quit() {
    if (!session.paused) return;
    this.stopCount();
    this.resume();
    this.game.events.emit(QUIT_EVENT);
  }

  private stopCount() {
    if (this.countTimer !== null) clearTimeout(this.countTimer);
    this.countTimer = null;
    this.card.classList.remove('counting');
  }

  private showCard() {
    this.title.textContent = 'PAUSED';
    this.hint.textContent = session.touch ? 'TAP TO GO ON' : 'ANY KEY TO GO ON · Q TO QUIT';
    this.buttons.hidden = false;
    this.card.hidden = false;
  }

  private onKey(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // A focused volume slider on the card: its keys move it (held arrows repeat), and nothing
    // reaches the game. Other keys work the card as usual.
    const slider = session.paused && !this.counting && e.target instanceof HTMLInputElement && e.target.type === 'range' && this.card.contains(e.target);
    if (slider && SLIDER_KEYS.has(e.code)) {
      e.stopImmediatePropagation();
      return;
    }
    if (e.repeat) return;
    if (!slider && (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) return; // typing in ?debug
    const pauseKey = e.code === 'Escape' || e.code === 'KeyP';
    if (!session.paused) {
      if (pauseKey && this.canPause) {
        e.preventDefault();
        this.pause();
      }
      return;
    }
    if (e.code === 'KeyM') return; // mute still works
    if (this.counting) {
      // Counting in: keys reach the game, so a key held now is held when play starts (the press
      // itself is dropped). Esc or P pauses again.
      if (pauseKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.pause();
      }
      return;
    }
    // On the card: the keys work the card, and nothing reaches the game.
    if (e.code === 'Tab') return; // to the sliders, Continue and Quit
    const onButton = e.target instanceof HTMLButtonElement && this.card.contains(e.target);
    if (onButton && (e.code === 'Enter' || e.code === 'Space')) return; // that button's click
    e.stopImmediatePropagation();
    e.preventDefault();
    if (e.code === 'KeyQ') this.quit();
    else this.goOn();
  }
}
