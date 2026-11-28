// npm run audio [-- --force]
// Converts voice lines and music to MP3 (plays in every browser, Safari included).
//
// Voice: audio-src/voice/<id>.<wav|m4a|aiff|mp3|...>  (your recordings, these win)
//        audio-src/voice-placeholder/<id>.aiff          (macOS "Linh" placeholders)
//   → trim silence, cut rumble below 80 Hz, even out loudness, 5 ms fades → public/assets/audio/voice/<id>.mp3
// Music: audio-src/music/<slot id>.<any>  → loudness only (no trimming, so loop points stay put)
//   → public/assets/audio/music/<slot id>.mp3
// Writes public/assets/audio/manifest.json, which the game reads to know what exists.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { MUSIC_SLOTS } from '../src/audio/music.ts';
import { VOICE_LINES } from '../src/audio/voice-lines.ts';

const SRC = 'audio-src';
const OUT = path.join('public', 'assets', 'audio');
const MANIFEST = path.join(OUT, 'manifest.json');
const INPUT_EXT = ['.wav', '.m4a', '.aiff', '.aif', '.mp3', '.caf', '.flac', '.ogg', '.opus', '.webm', '.aac', '.mp4'];
const force = process.argv.includes('--force');

interface ManifestEntry {
  file: string;
  source: string;
  placeholder?: boolean;
}
interface Manifest {
  voice: Record<string, ManifestEntry>;
  music: Record<string, ManifestEntry>;
}

function findSource(dir: string, id: string): string | null {
  if (!existsSync(dir)) return null;
  const hit = readdirSync(dir)
    .filter((f) => path.parse(f).name === id && INPUT_EXT.includes(path.extname(f).toLowerCase()))
    .sort()[0];
  return hit ? path.join(dir, hit) : null;
}

function needsBuild(src: string, out: string, prev: ManifestEntry | undefined): boolean {
  if (force || !existsSync(out) || !prev) return true;
  if (prev.source !== src) return true; // e.g. a recording replaced the placeholder
  return statSync(src).mtimeMs > statSync(out).mtimeMs;
}

function ffmpeg(args: string[]) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
}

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

let prev: Manifest = { voice: {}, music: {} };
try {
  prev = JSON.parse(readFileSync(MANIFEST, 'utf8')) as Manifest;
} catch {
  // first run
}
const next: Manifest = { voice: {}, music: {} };
mkdirSync(path.join(OUT, 'voice'), { recursive: true });
mkdirSync(path.join(OUT, 'music'), { recursive: true });

let built = 0;
const missing: string[] = [];
for (const v of VOICE_LINES) {
  const recording = findSource(path.join(SRC, 'voice'), v.id);
  const src = recording ?? findSource(path.join(SRC, 'voice-placeholder'), v.id);
  const out = path.join(OUT, 'voice', `${v.id}.mp3`);
  if (!src) {
    const kept = prev.voice[v.id];
    if (existsSync(out) && kept) {
      next.voice[v.id] = kept; // keep a committed MP3 whose source isn't on this machine
    } else {
      missing.push(v.id);
    }
    continue;
  }
  if (needsBuild(src, out, prev.voice[v.id])) {
    ffmpeg(['-i', src, '-af', VOICE_FILTER, '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', out]);
    built++;
    console.log(`voice: ${v.id} ← ${src}${recording ? '' : ' (placeholder)'}`);
  }
  next.voice[v.id] = { file: `voice/${v.id}.mp3`, source: src, ...(recording ? {} : { placeholder: true }) };
}

for (const m of MUSIC_SLOTS) {
  const src = findSource(path.join(SRC, 'music'), m.id);
  const out = path.join(OUT, 'music', `${m.id}.mp3`);
  if (!src) {
    const kept = prev.music[m.id];
    if (existsSync(out) && kept) next.music[m.id] = kept;
    continue;
  }
  if (needsBuild(src, out, prev.music[m.id])) {
    ffmpeg(['-i', src, '-af', 'loudnorm=I=-18:TP=-1.5:LRA=11', '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '160k', out]);
    built++;
    console.log(`music: ${m.id} ← ${src}`);
  }
  next.music[m.id] = { file: `music/${m.id}.mp3`, source: src };
}

writeFileSync(MANIFEST, JSON.stringify(next, null, 2) + '\n');
const voiceCount = Object.keys(next.voice).length;
const placeholders = Object.values(next.voice).filter((e) => e.placeholder).length;
console.log(
  `audio: ${built} converted. Voice ${voiceCount}/${VOICE_LINES.length} (${placeholders} placeholder${placeholders === 1 ? '' : 's'}), ` +
    `music ${Object.keys(next.music).length}/${MUSIC_SLOTS.length} slots filled.`,
);
if (missing.length) console.log(`no source yet for: ${missing.join(', ')} (run \`npm run audio:placeholders\`)`);
