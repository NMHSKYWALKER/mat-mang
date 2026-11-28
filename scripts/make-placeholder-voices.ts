// npm run audio:placeholders
// Synthesises a placeholder for every voice line with macOS's Vietnamese voice ("Linh"),
// into audio-src/voice-placeholder/. Real recordings go in audio-src/voice/ and always win.
// Then run `npm run audio` to convert them to MP3.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { VOICE_LINES } from '../src/audio/voice-lines.ts';

const OUT = path.join('audio-src', 'voice-placeholder');
const force = process.argv.includes('--force');

if (process.platform !== 'darwin') {
  console.error('Placeholders need macOS (the `say` command). Skipping.');
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
let made = 0;
for (const v of VOICE_LINES) {
  const file = path.join(OUT, `${v.id}.aiff`);
  if (existsSync(file) && !force) continue;
  execFileSync('say', ['-v', 'Linh', '-r', String(v.placeholderRate ?? 170), '-o', file, v.placeholder]);
  made++;
  console.log(`placeholder: ${v.id}  "${v.placeholder}"`);
}
console.log(made ? `${made} placeholder(s) written to ${OUT}/` : 'placeholders already exist (use --force to remake)');
