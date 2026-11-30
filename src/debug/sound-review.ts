// Dev page (/sounds.html): the husband's entrance (alone, and over a copy of his boss card), then
// every sound the chicken makes, played the way the game plays them (same volumes, same limiter).
// Nothing else in the game makes a sound: the music does the rest.
import '@fontsource/vt323/latin.css';
import '@fontsource/vt323/vietnamese.css';
import { ZZFX } from 'zzfx';
import { ENTRANCE_TITLE_AT, LIMITER, SFX, SFX_NAMES, renderSfx, sfxGain, type SfxName } from '../audio/sfx-data.ts';
import { UI_TEXT } from '../view/ui-text.ts';

const CHICKEN: SfxName[] = ['jump', 'flutter', 'hit', 'caught', 'checkpoint', 'finish'];

/** The boss card's clock (src/view/hud.ts, BOSS): his name types out, then his title, then it goes. */
const CARD = { delay: 0.15, letter: 0.09, seconds: 2.45 };

const ctx = ZZFX.audioContext;
// The game's chain: effects → limiter → speakers, with the phone-speaker filter switchable in front.
const limiter = ctx.createDynamicsCompressor();
limiter.threshold.value = LIMITER.threshold;
limiter.knee.value = LIMITER.knee;
limiter.ratio.value = LIMITER.ratio;
limiter.attack.value = LIMITER.attack;
limiter.release.value = LIMITER.release;
limiter.connect(ctx.destination);
const phoneLow = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 350, Q: 0.7 });
const phoneLow2 = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 350, Q: 0.7 });
const phoneHigh = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 7000, Q: 0.7 });
phoneLow.connect(phoneLow2).connect(phoneHigh).connect(limiter);
const input = ctx.createGain();
input.connect(limiter);
const phoneBox = document.getElementById('phone') as HTMLInputElement;
phoneBox.addEventListener('change', () => {
  input.disconnect();
  input.connect(phoneBox.checked ? phoneLow : limiter);
});

const buffers = new Map<string, AudioBuffer>();
function bufferFor(name: SfxName): AudioBuffer {
  let b = buffers.get(name);
  if (!b) {
    const samples = renderSfx(SFX[name], (...p) => ZZFX.buildSamples(...p), ZZFX.sampleRate);
    b = ctx.createBuffer(1, samples.length, ZZFX.sampleRate);
    b.getChannelData(0).set(samples);
    buffers.set(name, b);
  }
  return b;
}

function play(name: SfxName): void {
  void ctx.resume();
  const source = ctx.createBufferSource();
  source.buffer = bufferFor(name);
  source.connect(new GainNode(ctx, { gain: sfxGain(name) })).connect(input);
  source.start();
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

const rows = new Map<string, HTMLElement>();
function fxRow(name: SfxName, ...buttons: HTMLButtonElement[]) {
  const detail = `${bufferFor(name).duration.toFixed(2)} s · plays at ${sfxGain(name)}`;
  const row = el(
    'div',
    { className: 'fx' },
    el('span', { className: 'name' }, name),
    el('span', { className: 'what' }, SFX[name].what, el('small', {}, detail)),
    el('span', { className: 'buttons' }, el('button', { textContent: '▶', onclick: () => play(name) }), ...buttons),
  );
  rows.set(name, row);
  return row;
}

// A copy of the boss card, to hear each draft against the moments it's timed to.
const card = el('div', { className: 'card' }, el('div', { className: 'boss-name' }), el('div', { className: 'boss-title' }));
let cardRun = 0;
function withCard(name: SfxName) {
  const run = ++cardRun;
  const [nameEl, titleEl] = [card.children[0] as HTMLElement, card.children[1] as HTMLElement];
  const letters = [...UI_TEXT.bossName];
  const start = performance.now();
  play(name);
  const tick = (now: number) => {
    if (run !== cardRun) return;
    const t = (now - start) / 1000;
    const on = t < CARD.seconds;
    card.classList.toggle('on', on);
    let shown = Math.floor((t - CARD.delay) / CARD.letter) + 1;
    nameEl.textContent = letters.map((c) => (c === ' ' ? ' ' : shown-- > 0 ? c : ' ')).join('');
    titleEl.textContent = t >= ENTRANCE_TITLE_AT ? UI_TEXT.bossTitle : '';
    if (on) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function main() {
  const root = document.getElementById('sections')!;

  root.append(
    el('h2', {}, 'The husband’s entrance'),
    el(
      'p',
      { className: 'hint' },
      'It plays as his boss card comes up, in the silence after the bonk. “with the card” plays it over a copy of the card: his name typing out, then his title, where the top note lands. ',
      'In the game: ?debug → Test → skip to “the slipper (his entrance)”, then ⏭ go there.',
    ),
    card,
    fxRow('entrance', el('button', { textContent: '▶ with the card', onclick: () => withCard('entrance') })),
  );

  root.append(el('h2', {}, 'The chicken'));
  for (const n of CHICKEN) root.append(fxRow(n));
  const leftOut = SFX_NAMES.filter((n) => !CHICKEN.includes(n) && n !== 'entrance');
  if (leftOut.length) {
    root.append(el('h2', {}, 'Other'));
    for (const n of leftOut) root.append(fxRow(n));
  }

  document.getElementById('all')!.addEventListener('click', () => playAll());
}

async function playAll() {
  for (const n of CHICKEN) {
    const row = rows.get(n);
    row?.classList.add('playing');
    play(n);
    await new Promise((r) => setTimeout(r, bufferFor(n).duration * 1000 + 450));
    row?.classList.remove('playing');
  }
}

main();
