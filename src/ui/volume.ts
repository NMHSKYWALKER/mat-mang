// The Sound and Music volume sliders. One pair on the Thực đơn page (Settings) and one on the
// pause card (Esc, P or ❚❚). Both pairs follow the mixer, so moving one moves the other, and the
// offline page's switches and M stay in step with them.
// - Letting go of the Sound slider plays the chicken's jump at the new level, so you can hear it.
// - A slider turned up from 0 turns its switch back on (src/audio/mixer.ts).

import type Phaser from 'phaser';
import { mixer, type AudioSwitches } from '../audio/mixer.ts';
import { sfxGain, sfxKey } from '../audio/sfx.ts';

const LABELS: Record<keyof AudioSwitches, string> = { sound: 'Sound', music: 'Music' };

/** Fills `root` (an empty element in index.html) with the two sliders. */
export function mountVolumeSliders(root: HTMLElement, game: Phaser.Game): void {
  const prefix = root.id;
  const rows = (Object.keys(LABELS) as Array<keyof AudioSwitches>).map((which) => {
    const row = document.createElement('label');
    row.className = 'volume-row';
    const name = document.createElement('span');
    name.className = 'volume-name';
    name.textContent = LABELS[which];
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.step = '5';
    slider.id = `${prefix}-${which}`;
    slider.className = 'volume-slider';
    slider.dataset.which = which;
    const value = document.createElement('span');
    value.className = 'volume-value';
    value.setAttribute('aria-hidden', 'true');
    row.append(name, slider, value);

    slider.addEventListener('input', () => mixer.setVolume(which, Number(slider.value)));
    if (which === 'sound') slider.addEventListener('change', () => preview(game));
    return { which, slider, value };
  });
  root.replaceChildren(...rows.map((r) => r.slider.parentElement!));

  const show = () => {
    const levels = mixer.volumes;
    const on = mixer.switches;
    for (const { which, slider, value } of rows) {
      // What you hear: a switched-off bus reads as off, whatever its level.
      const level = levels[which];
      if (document.activeElement !== slider || slider.value !== String(level)) slider.value = String(level);
      const heard = on[which] && level > 0;
      value.textContent = heard ? `${level}%` : 'off';
      slider.setAttribute('aria-valuetext', heard ? `${level}%` : 'off');
      slider.classList.toggle('muted', !on[which]);
    }
  };
  show();
  mixer.onChange(show);
}

/** The chicken's jump at its in-game volume, so the new level can be heard. */
function preview(game: Phaser.Game) {
  const key = sfxKey('jump');
  if (game.cache.audio.exists(key)) game.sound.play(key, { volume: sfxGain('jump') });
}
