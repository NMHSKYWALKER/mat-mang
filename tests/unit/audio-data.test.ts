import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MUSIC_SLOTS } from '../../src/audio/music.ts';
import { VOICE_LINES } from '../../src/audio/voice-lines.ts';

describe('audio data', () => {
  it('voice line ids are unique and safe as file names', () => {
    const ids = VOICE_LINES.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it('music slot ids are unique and safe as file names', () => {
    const ids = MUSIC_SLOTS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it('the recording sheet and music doc list every file name', () => {
    const sheet = readFileSync('docs/voice-lines.md', 'utf8');
    for (const v of VOICE_LINES) expect(sheet, `docs/voice-lines.md is missing ${v.id}`).toContain(`\`${v.id}\``);
    const music = readFileSync('docs/music-slots.md', 'utf8');
    for (const m of MUSIC_SLOTS) expect(music, `docs/music-slots.md is missing ${m.id}`).toContain(`\`${m.id}\``);
  });
});
