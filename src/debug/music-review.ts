// Dev page (/music.html): every music clip from public/assets/audio, looped the way the game will
// loop it (Web Audio, between the manifest's loopStart and loopEnd), with a jump to each seam.
import '@fontsource/vt323/latin.css';
import '@fontsource/vt323/vietnamese.css';
import { MUSIC_SLOTS, type MusicSlot } from '../audio/music.ts';
import { ASSET_BASE } from '../config.ts';

interface Entry {
  file: string;
  duration: number;
  loopStart?: number;
  loopEnd?: number;
}

const ctx = new AudioContext();
let playing: { source: AudioBufferSourceNode; stop: () => void } | null = null;

const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

async function main() {
  const root = document.getElementById('slots')!;
  const manifest = (await fetch(`${ASSET_BASE}audio/manifest.json`, { cache: 'no-store' }).then((r) => r.json())) as {
    music: Record<string, Entry>;
  };
  for (const slot of MUSIC_SLOTS) root.append(await slotRow(slot, manifest.music[slot.id]));
}

async function slotRow(slot: MusicSlot, entry: Entry | undefined) {
  const status = el('div', { className: 'status' });
  const head = el('div', { className: 'head' });
  const track = el('div', { className: 'track' }, head);
  const cut = slot.loop
    ? `loops ${fmt(slot.from)} → ${fmt(slot.to)} (${(slot.to - slot.from).toFixed(2)} s)`
    : `${fmt(slot.from)} → ${fmt(slot.to)} (${(slot.to - slot.from).toFixed(2)} s, plays once)`;
  const row = el(
    'section',
    { className: 'slot' },
    el('h2', {}, slot.label, el('small', {}, slot.id)),
    el('div', { className: 'meta' }, `${slot.when}`, el('br'), `You asked for ${slot.asked}. Cut: ${cut}.`),
  );
  if (!entry) {
    row.append(el('div', { className: 'missing' }, 'Not built yet: run npm run audio.'));
    return row;
  }

  const bytes = await fetch(`${ASSET_BASE}audio/${entry.file}?v=${Date.now()}`).then((r) => r.arrayBuffer());
  const buffer = await ctx.decodeAudioData(bytes);
  const loopStart = entry.loopStart ?? 0;
  const loopEnd = entry.loopEnd ?? buffer.duration;
  if (slot.loop) {
    const band = el('div', { className: 'loop' });
    band.style.left = `${(loopStart / buffer.duration) * 100}%`;
    band.style.width = `${((loopEnd - loopStart) / buffer.duration) * 100}%`;
    track.prepend(band);
  }

  const play = (offset: number) => {
    playing?.stop();
    void ctx.resume();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = slot.volume;
    source.connect(gain).connect(ctx.destination);
    if (slot.loop) {
      source.loop = true;
      source.loopStart = loopStart;
      source.loopEnd = loopEnd;
    }
    const t0 = ctx.currentTime;
    source.start(t0, offset);
    let raf = 0;
    head.style.display = 'block';
    const tick = () => {
      const t = offset + (ctx.currentTime - t0);
      let pos = t;
      let seams = 0;
      if (slot.loop && t >= loopEnd) {
        const len = loopEnd - loopStart;
        seams = Math.floor((t - loopStart) / len);
        pos = loopStart + ((t - loopStart) % len);
      }
      head.style.left = `${Math.min(1, pos / buffer.duration) * 100}%`;
      status.textContent = slot.loop ? `▶ ${(pos - loopStart).toFixed(1)} s into the loop · looped ${seams}×` : `▶ ${pos.toFixed(1)} s`;
      raf = requestAnimationFrame(tick);
    };
    tick();
    const stop = () => {
      cancelAnimationFrame(raf);
      source.onended = null;
      try {
        source.stop();
      } catch {
        // already stopped
      }
      head.style.display = 'none';
      status.textContent = '';
      if (playing?.source === source) playing = null;
    };
    source.onended = stop;
    playing = { source, stop };
  };

  const buttons = el(
    'div',
    { className: 'buttons' },
    el('button', { textContent: '▶ Play', onclick: () => play(loopStart > 0 ? loopStart : 0) }),
  );
  if (slot.loop) buttons.append(el('button', { textContent: '⤺ Hear the seam', onclick: () => play(Math.max(loopStart, loopEnd - 4)) }));
  buttons.append(el('button', { textContent: '■ Stop', onclick: () => playing?.stop() }));
  row.append(buttons, track, status);
  return row;
}

void main();
