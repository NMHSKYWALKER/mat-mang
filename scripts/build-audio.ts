// npm run audio [-- --force]
// Cuts the game's music out of its source tracks (MUSIC_SOURCE, or a slot's own `source`, in
// src/audio/music.ts) and converts it to MP3 (plays in every browser, Safari included). The
// characters have no voices: their lines are speech bubbles (src/view/speech-lines.ts).
//
//   source tracks → public/assets/audio/music/<slot id>.mp3 + public/assets/audio/manifest.json
//
// Loudness: one gain per source track, taken from the whole track, so the clips keep the levels
// the track has between its sections. Clips of slots that no longer exist are deleted.
//
// Loops: an MP3 starts and ends with a few ms of encoder padding, and browsers don't all trim it,
// so a file that is exactly one loop long clicks or gaps at the seam. Instead each loop file is
//   [last MARGIN s of the loop] [the loop] [first MARGIN s of the loop]
// and the manifest gives loopStart/loopEnd inside it. The player (Phase 4) loops that region with
// Web Audio, so a few ms of padding only shifts where in the (repeating) audio it plays.

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MUSIC_SLOTS, MUSIC_SOURCE, type MusicSlot } from '../src/audio/music.ts';

const OUT = path.join('public', 'assets', 'audio');
const MANIFEST = path.join(OUT, 'manifest.json');
const RATE = 44100;
const MARGIN = 0.25; // s of wrap-around audio on each side of a loop
const TARGET_LUFS = -18;
const force = process.argv.includes('--force');

interface ManifestEntry {
  file: string;
  /** Hash of the source file's mtime and the slot's cut: a change rebuilds the clip. */
  cut: string;
  /** Length of the file, s. */
  duration: number;
  /** Loops: the region to loop, s into the file. Start playback at loopStart. */
  loopStart?: number;
  loopEnd?: number;
}
interface Manifest {
  music: Record<string, ManifestEntry>;
}

function ffmpeg(args: string[], input?: Buffer): Buffer {
  return execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
    input,
    maxBuffer: 1 << 30,
    stdio: [input ? 'pipe' : 'ignore', 'pipe', 'inherit'],
  });
}

/** Integrated loudness of the whole source, LUFS (ebur128 prints its summary on stderr). */
function loudnessOf(src: string): number {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', src, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${src}: ${r.stderr}`);
  return parseLoudness(r.stderr);
}

function parseLoudness(text: string): number {
  const m = /I:\s+(-?[\d.]+) LUFS/.exec(text);
  if (!m) throw new Error('could not read the loudness of the source');
  return Number(m[1]);
}

/** Decodes the whole source to interleaved stereo float32 at RATE. */
function decode(src: string): Float32Array {
  const buf = ffmpeg(['-i', src, '-ac', '2', '-ar', String(RATE), '-f', 'f32le', '-']);
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}

/** Frames [a, b) of interleaved stereo audio, as a copy. */
function frames(pcm: Float32Array, a: number, b: number): Float32Array {
  if (a < 0 || b * 2 > pcm.length) throw new Error(`cut ${a}–${b} is outside the source`);
  return pcm.slice(a * 2, b * 2);
}

const at = (s: number) => Math.round(s * RATE);

function cutLoop(pcm: Float32Array, m: MusicSlot): { audio: Float32Array; loopStart: number; loopEnd: number } {
  const s = at(m.from);
  const e = at(m.to);
  const len = e - s;
  const f = at(m.seam ?? 0.02);
  const body = frames(pcm, s, e);
  // The last f frames fade from the audio before `to` into the audio before `from`, which then
  // runs straight on into the loop's first frame.
  const before = frames(pcm, s - f, s);
  for (let i = 0; i < f; i++) {
    const k = (i + 0.5) / f;
    const out = Math.cos((k * Math.PI) / 2);
    const inn = Math.sin((k * Math.PI) / 2);
    for (let c = 0; c < 2; c++) {
      const j = (len - f + i) * 2 + c;
      body[j] = body[j]! * out + before[i * 2 + c]! * inn;
    }
  }
  const mg = at(MARGIN);
  const audio = new Float32Array((len + 2 * mg) * 2);
  audio.set(body.subarray((len - mg) * 2), 0);
  audio.set(body, mg * 2);
  audio.set(body.subarray(0, mg * 2), (mg + len) * 2);
  return { audio, loopStart: mg / RATE, loopEnd: (mg + len) / RATE };
}

function cutOneShot(pcm: Float32Array, m: MusicSlot): Float32Array {
  const first = cutRegion(pcm, m.from, m.to, m.fadeIn ?? 0.005, m.fadeOut ?? 0.05);
  if (!m.overlay) return first;
  const o = m.overlay;
  const over = cutRegion(pcm, o.from, o.to, o.fadeIn ?? 0.005, o.fadeOut ?? 0.05);
  const start = at(o.at) * 2;
  const audio = new Float32Array(Math.max(first.length, start + over.length));
  audio.set(first, 0);
  for (let i = 0; i < over.length; i++) audio[start + i]! += over[i]!;
  return audio;
}

function cutRegion(pcm: Float32Array, from: number, to: number, fadeIn: number, fadeOut: number): Float32Array {
  const audio = frames(pcm, at(from), at(to));
  const n = audio.length / 2;
  const fi = at(fadeIn);
  const fo = at(fadeOut);
  for (let i = 0; i < n; i++) {
    let g = 1;
    if (i < fi) g = Math.sin(((i + 0.5) / fi) * (Math.PI / 2));
    if (i >= n - fo) g *= Math.sin(((n - i - 0.5) / fo) * (Math.PI / 2));
    audio[i * 2]! *= g;
    audio[i * 2 + 1]! *= g;
  }
  return audio;
}

function encode(audio: Float32Array, gain: number, out: string) {
  let peak = 0;
  for (const v of audio) peak = Math.max(peak, Math.abs(v));
  const g = Math.min(gain, 0.97 / Math.max(peak, 1e-6)); // never clip
  for (let i = 0; i < audio.length; i++) audio[i]! *= g;
  const raw = Buffer.from(audio.buffer, audio.byteOffset, audio.byteLength);
  ffmpeg(['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '160k', out], raw);
}

const round = (s: number) => Math.round(s * 1e6) / 1e6;

const sourceOf = (m: MusicSlot) => m.source ?? MUSIC_SOURCE;
const sources = [...new Set(MUSIC_SLOTS.map(sourceOf))];
const missing = new Set(sources.filter((src) => !existsSync(src)));
for (const src of missing) console.log(`audio: no source track at "${src}"; its clips already built are kept.`);
if (missing.size === sources.length) process.exit(0);

let prev: Manifest = { music: {} };
try {
  prev = JSON.parse(readFileSync(MANIFEST, 'utf8')) as Manifest;
} catch {
  // first run
}
const next: Manifest = { music: {} };
mkdirSync(path.join(OUT, 'music'), { recursive: true });

const stampOf = (src: string) => `${statSync(src).size}:${statSync(src).mtimeMs}`;
const cutHash = (m: MusicSlot) =>
  createHash('sha1')
    .update(JSON.stringify([stampOf(sourceOf(m)), MARGIN, TARGET_LUFS, m.from, m.to, m.loop, m.seam, m.fadeIn, m.fadeOut, m.overlay]))
    .digest('hex')
    .slice(0, 12);

const todo = MUSIC_SLOTS.filter((m) => {
  if (missing.has(sourceOf(m))) return false;
  const out = path.join(OUT, 'music', `${m.id}.mp3`);
  return force || !existsSync(out) || prev.music[m.id]?.cut !== cutHash(m);
});

/** Each source decoded once, with the gain that brings it to TARGET_LUFS. */
const decoded = new Map<string, { pcm: Float32Array; gain: number }>();
function source(src: string) {
  let d = decoded.get(src);
  if (!d) {
    const lufs = loudnessOf(src);
    console.log(`audio: "${src}" is ${lufs} LUFS → ${(TARGET_LUFS - lufs).toFixed(1)} dB to reach ${TARGET_LUFS}`);
    d = { pcm: decode(src), gain: 10 ** ((TARGET_LUFS - lufs) / 20) };
    decoded.set(src, d);
  }
  return d;
}

for (const m of MUSIC_SLOTS) {
  const file = `music/${m.id}.mp3`;
  const out = path.join(OUT, file);
  if (!todo.includes(m)) {
    if (prev.music[m.id]) next.music[m.id] = prev.music[m.id]!;
    else console.log(`audio: ${m.id} isn't built (its source is missing).`);
    continue;
  }
  const { pcm, gain } = source(sourceOf(m));
  let entry: ManifestEntry;
  if (m.loop) {
    const { audio, loopStart, loopEnd } = cutLoop(pcm, m);
    encode(audio, gain, out);
    entry = { file, cut: cutHash(m), duration: round(audio.length / 2 / RATE), loopStart: round(loopStart), loopEnd: round(loopEnd) };
    console.log(`music: ${m.id} ← ${m.from.toFixed(3)}–${m.to.toFixed(3)} s, loops every ${(loopEnd - loopStart).toFixed(3)} s`);
  } else {
    const audio = cutOneShot(pcm, m);
    encode(audio, gain, out);
    entry = { file, cut: cutHash(m), duration: round(audio.length / 2 / RATE) };
    console.log(`music: ${m.id} ← ${m.from.toFixed(3)}–${m.to.toFixed(3)} s${m.overlay ? ` + ${m.overlay.from.toFixed(3)}–${m.overlay.to.toFixed(3)} s at ${m.overlay.at} s` : ''}`);
  }
  next.music[m.id] = entry;
}

// Clips of slots that no longer exist.
const kept = new Set(Object.values(next.music).map((e) => path.basename(e.file)));
for (const f of readdirSync(path.join(OUT, 'music'))) {
  if (!f.endsWith('.mp3') || kept.has(f)) continue;
  unlinkSync(path.join(OUT, 'music', f));
  console.log(`audio: deleted music/${f} (no slot uses it now)`);
}

writeFileSync(MANIFEST, JSON.stringify(next, null, 2) + '\n');
console.log(`audio: ${todo.length} built, ${MUSIC_SLOTS.length - todo.length} unchanged.`);
