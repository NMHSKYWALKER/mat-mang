// The Thực đơn page: a restaurant menu in the offline page's style, opened by its "Details" button.
// - The three dishes with their art and how many times you've been each (where a menu has prices),
//   and a Share button (src/ui/share.ts). One you haven't been turned into yet is "???", with a hint.
// - Finishes, your Hell mode best, the Sound and Music volume sliders (src/ui/volume.ts), the
//   assist and screen-shake switches, the credits.
// - "Delete save", which asks first, in the page's own style (no browser pop-up).
// It works with the keyboard (Tab, Enter or Space, Esc to close) and with touch.

import type Phaser from 'phaser';
import { formatTime } from '../meta/hell.ts';
import { DISH_IDS, DISH_NAMES, deleteSave, save, shakeOn, totalDeaths, writeSave, type DishId } from '../save.ts';
import { paintDish } from './atlas.ts';
import { shareDish } from './share.ts';
import { mountVolumeSliders } from './volume.ts';

/** Under each dish, deadpan, like a menu's descriptions. */
export const DISH_NOTES: Record<DishId, string> = {
  luoc: 'Boiled whole. The auntie’s speciality.',
  nuong: 'Chargrilled over the coals. Goes with a beer.',
  vang: 'Not on the menu. Ask the dog.',
};
/** For a dish you haven't been yet: who serves it, without saying. */
export const DISH_HINTS: Record<DishId, string> = {
  luoc: 'Ask the auntie.',
  nuong: 'Only served after dark.',
  vang: 'Ask the bush in the last street.',
};

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} missing from index.html`);
  return found as T;
}

export class MenuPage {
  private readonly root = el('menu');
  private readonly dishes = el<HTMLUListElement>('menu-dishes');
  private readonly stats = el('menu-stats');
  private readonly assist = el<HTMLButtonElement>('assist-switch');
  private readonly shake = el<HTMLButtonElement>('shake-switch');
  private readonly confirm = el('delete-confirm');
  private readonly deleteBtn = el<HTMLButtonElement>('delete-save');
  private returnFocus: HTMLElement | null = null;
  private readonly game: Phaser.Game;
  private readonly toast: (text: string) => void;

  constructor(game: Phaser.Game, toast: (text: string) => void) {
    this.game = game;
    this.toast = toast;
    // Nothing in here is a start tap on the offline page underneath.
    this.root.addEventListener('pointerup', (e) => e.stopPropagation());
    mountVolumeSliders(el('menu-volume'), game);
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close(); // a tap outside the card
    });
    el('menu-close').addEventListener('click', () => this.close());
    this.assist.addEventListener('click', () => {
      save.assist = !save.assist;
      writeSave();
      this.refresh();
    });
    this.shake.addEventListener('click', () => {
      save.shake = !shakeOn();
      writeSave();
      this.refresh();
    });
    this.deleteBtn.addEventListener('click', () => {
      this.confirm.hidden = false;
      this.deleteBtn.hidden = true;
      el('delete-no').focus();
    });
    el('delete-no').addEventListener('click', () => this.cancelDelete());
    el('delete-yes').addEventListener('click', () => {
      deleteSave();
      // Start clean everywhere (the scene's sign, the cutscenes seen, the page).
      location.reload();
    });
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || e.code !== 'Escape') return;
      e.preventDefault();
      if (!this.confirm.hidden) this.cancelDelete();
      else this.close();
    });
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open() {
    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.cancelDelete();
    this.refresh();
    this.root.hidden = false;
    this.root.scrollTop = 0;
    el('menu-close').focus();
  }

  close() {
    if (!this.isOpen) return;
    this.root.hidden = true;
    this.returnFocus?.focus();
    // Clicked shut (not with the keyboard): don't leave focus on a button Space would press.
    if (this.returnFocus instanceof HTMLButtonElement) this.returnFocus.blur();
  }

  private cancelDelete() {
    this.confirm.hidden = true;
    this.deleteBtn.hidden = false;
  }

  /** Fills the page from the save. */
  refresh() {
    this.dishes.replaceChildren(...DISH_IDS.map((d) => this.dishRow(d)));
    const parts = [`Finished: ${save.clears}`, `Deaths: ${totalDeaths(save.dishes)}`];
    if (save.hellBest) parts.push(`Hell mode best: ${formatTime(save.hellBest.time)}`);
    this.stats.textContent = parts.join(' · ');
    this.assist.textContent = `Assist: ${save.assist ? 'on' : 'off'}`;
    this.assist.setAttribute('aria-pressed', String(save.assist));
    const shaking = shakeOn();
    this.shake.textContent = `Screen shake: ${shaking ? 'on' : 'off'}`;
    this.shake.setAttribute('aria-pressed', String(shaking));
  }

  private dishRow(dish: DishId): HTMLLIElement {
    const count = save.dishes[dish];
    const known = count > 0;
    const li = document.createElement('li');
    li.className = known ? 'dish' : 'dish unknown';
    li.dataset.dish = dish;

    const art = document.createElement('canvas');
    art.className = 'dish-art';
    art.setAttribute('aria-hidden', 'true');
    if (known) paintDish(art, this.game, dish);
    else {
      art.width = 48;
      art.height = 40;
    }

    const text = document.createElement('div');
    text.className = 'dish-text';
    const line = document.createElement('p');
    line.className = 'dish-line';
    const name = document.createElement('span');
    name.className = 'dish-name';
    name.textContent = known ? DISH_NAMES[dish] : '???';
    const dots = document.createElement('span');
    dots.className = 'dish-dots';
    dots.setAttribute('aria-hidden', 'true');
    const price = document.createElement('span');
    price.className = 'dish-count';
    price.textContent = known ? `×${count}` : '';
    line.append(name, dots, price);
    const note = document.createElement('p');
    note.className = 'dish-note';
    note.textContent = known ? DISH_NOTES[dish] : DISH_HINTS[dish];
    text.append(line, note);

    li.append(art, text);
    if (known) {
      const share = document.createElement('button');
      share.type = 'button';
      share.className = 'switch dish-share';
      share.textContent = 'Share';
      share.setAttribute('aria-label', `Share ${DISH_NAMES[dish]} ×${count}`);
      share.addEventListener('click', () => {
        void shareDish(this.game, dish, count)
          .then((how) => {
            if (how === 'downloaded') this.toast('SAVED AS A PICTURE');
          })
          .catch(() => this.toast('COULDN’T MAKE THE PICTURE'));
      });
      li.append(share);
    }
    return li;
  }
}
