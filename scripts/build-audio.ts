// npm run audio [-- --force]
// Converts voice lines to MP3 and cuts the game's music out of one track (MUSIC_SOURCE in
// src/audio/music.ts). MP3 plays in every browser, Safari included.
//
// Voice: audio-src/voice/<id>.<wav|m4a|aiff|mp3|...>  (your recordings, these win)
//        audio-src/voice-placeholder/<id>.aiff          (macOS "Linh" placeholders)
//   → trim silence, cut rumble below 80 Hz, even out loudness, 5 ms fades → public/assets/audio/voice/<id>.mp3
// Music: MUSIC_SOURCE → public/assets/audio/music/<slot id>.mp3
// Writes public/assets/audio/manifest.json, which the game reads to know what exists.
//
// Loudness: one gain for every clip, taken from the whole track, so the clips keep the levels the
// track has between its sections.
//
// Loops: an MP3 starts and ends with a few ms of encoder padding, and browsers don't all trim it,
// so a file that is exactly one loop long clicks or gaps at the seam. Instead each loop file is
//   [last MARGIN s of the loop] [the loop] [first MARGIN s of the loop]
// and the manifest gives loopStart/loopEnd inside it. The player (Phase 4) loops that region with
// Web Audio, so a few ms of padding only shifts where in the (repeating) audio it plays.

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MUSIC_SLOTS, MUSIC_SOURCE, type MusicSlot } from '../src/audio/music.ts';
import { VOICE_LINES } from '../src/audio/voice-lines.ts';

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
interface VoiceEntry {
  file: string;
  source: string;
  placeholder?: boolean;
}
interface Manifest {
  voice: Record<string, VoiceEntry>;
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
  const audio = frames(pcm, at(m.from), at(m.to));
  const n = audio.length / 2;
  const fi = at(m.fadeIn ?? 0.005);
  const fo = at(m.fadeOut ?? 0.05);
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

let prev: Manifest = { voice: {}, music: {} };
try {
  prev = JSON.parse(readFileSync(MANIFEST, 'utf8')) as Manifest;
} catch {
  // first run
}
const next: Manifest = { voice: {}, music: {} };

// ---- Voice ----
const SRC = 'audio-src';
const INPUT_EXT = ['.wav', '.m4a', '.aiff', '.aif', '.mp3', '.caf', '.flac', '.ogg', '.opus', '.webm', '.aac', '.mp4'];
const TRIM = 'silenceremove=start_periods=1:start_duration=0:start_threshold=-50dB:start_silence=0.03';
const VOICE_FILTER = [
  'highpass=f=80',
  TRIM, // leading silence
  'areverse',
  TRIM.replace('0.03', '0.08'), // trailing silence (keeps a little tail)
  'areverse',
  'loudnorm=I=-16:TP=-1.5:LRA=11',
  'afade=t=in:d=0.005',
  'areverse,afade=t=in:d=0.005,areverse', // fade out
].join(',');

function findSource(dir: string, id: string): string | null {
  if (!existsSync(dir)) return null;
  const hit = readdirSync(dir)
    .filter((f) => path.parse(f).name === id && INPUT_EXT.includes(path.extname(f).toLowerCase()))
    .sort()[0];
  return hit ? path.join(dir, hit) : null;
}

mkdirSync(path.join(OUT, 'voice'), { recursive: true });
let voiceBuilt = 0;
const missing: string[] = [];
for (const v of VOICE_LINES) {
  const recording = findSource(path.join(SRC, 'voice'), v.id);
  const src = recording ?? findSource(path.join(SRC, 'voice-placeholder'), v.id);
  const out = path.join(OUT, 'voice', `${v.id}.mp3`);
  if (!src) {
    const kept = prev.voice?.[v.id];
    if (existsSync(out) && kept) next.voice[v.id] = kept; // a committed MP3 whose source isn't on this machine
    else missing.push(v.id);
    continue;
  }
  const old = prev.voice?.[v.id];
  if (force || !existsSync(out) || !old || old.source !== src || statSync(src).mtimeMs > statSync(out).mtimeMs) {
    ffmpeg(['-i', src, '-af', VOICE_FILTER, '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', out]);
    voiceBuilt++;
    console.log(`voice: ${v.id} ← ${src}${recording ? '' : ' (placeholder)'}`);
  }
  next.voice[v.id] = { file: `voice/${v.id}.mp3`, source: src, ...(recording ? {} : { placeholder: true }) };
}
console.log(`audio: voice ${voiceBuilt} converted, ${Object.keys(next.voice).length}/${VOICE_LINES.length} lines.`);
if (missing.length) console.log(`no source yet for: ${missing.join(', ')} (run \`npm run audio:placeholders\`)`);

// ---- Music ----
if (!existsSync(MUSIC_SOURCE)) {
  console.log(`audio: no source track at "${MUSIC_SOURCE}"; the music already built is kept.`);
  next.music = prev.music ?? {};
  writeFileSync(MANIFEST, JSON.stringify(next, null, 2) + '\n');
  process.exit(0);
}
mkdirSync(path.join(OUT, 'music'), { recursive: true });

const srcStamp = `${statSync(MUSIC_SOURCE).size}:${statSync(MUSIC_SOURCE).mtimeMs}`;
const cutHash = (m: MusicSlot) =>
  createHash('sha1')
    .update(JSON.stringify([srcStamp, MARGIN, TARGET_LUFS, m.from, m.to, m.loop, m.seam, m.fadeIn, m.fadeOut]))
    .digest('hex')
    .slice(0, 12);

const todo = MUSIC_SLOTS.filter((m) => {
  const out = path.join(OUT, 'music', `${m.id}.mp3`);
  return force || !existsSync(out) || prev.music?.[m.id]?.cut !== cutHash(m);
});

let pcm: Float32Array | null = null;
let gain = 1;
if (todo.length) {
  const lufs = loudnessOf(MUSIC_SOURCE);
  gain = 10 ** ((TARGET_LUFS - lufs) / 20);
  console.log(`audio: source is ${lufs} LUFS → ${(TARGET_LUFS - lufs).toFixed(1)} dB to reach ${TARGET_LUFS}`);
  pcm = decode(MUSIC_SOURCE);
}

for (const m of MUSIC_SLOTS) {
  const file = `music/${m.id}.mp3`;
  const out = path.join(OUT, file);
  if (!todo.includes(m)) {
    next.music[m.id] = prev.music[m.id]!;
    continue;
  }
  let entry: ManifestEntry;
  if (m.loop) {
    const { audio, loopStart, loopEnd } = cutLoop(pcm!, m);
    encode(audio, gain, out);
    entry = { file, cut: cutHash(m), duration: round(audio.length / 2 / RATE), loopStart: round(loopStart), loopEnd: round(loopEnd) };
    console.log(`music: ${m.id} ← ${m.from.toFixed(3)}–${m.to.toFixed(3)} s, loops every ${(loopEnd - loopStart).toFixed(3)} s`);
  } else {
    const audio = cutOneShot(pcm!, m);
    encode(audio, gain, out);
    entry = { file, cut: cutHash(m), duration: round(audio.length / 2 / RATE) };
    console.log(`music: ${m.id} ← ${m.from.toFixed(3)}–${m.to.toFixed(3)} s`);
  }
  next.music[m.id] = entry;
}

writeFileSync(MANIFEST, JSON.stringify(next, null, 2) + '\n');
console.log(`audio: music ${todo.length} built, ${MUSIC_SLOTS.length - todo.length} unchanged.`);
