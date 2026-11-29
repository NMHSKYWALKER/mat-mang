import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MUSIC_BEAT, MUSIC_SLOTS } from '../../src/audio/music.ts';
import { VOICE_LINES } from '../../src/audio/voice-lines.ts';

describe('voice lines', () => {
  it('ids are unique and safe as file names', () => {
    const ids = VOICE_LINES.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it('the recording sheet lists every file name', () => {
    const sheet = readFileSync('docs/voice-lines.md', 'utf8');
    for (const v of VOICE_LINES) expect(sheet, `docs/voice-lines.md is missing ${v.id}`).toContain(`\`${v.id}\``);
  });
});

describe('music data', () => {
  it('slot ids are unique and safe as file names', () => {
    const ids = MUSIC_SLOTS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it('the music doc lists every slot', () => {
    const music = readFileSync('docs/music-slots.md', 'utf8');
    for (const m of MUSIC_SLOTS) expect(music, `docs/music-slots.md is missing ${m.id}`).toContain(`\`${m.id}\``);
  });

  it('every cut is a forward stretch of the track, and its fades fit inside it', () => {
    for (const m of MUSIC_SLOTS) {
      expect(m.from, m.id).toBeGreaterThan(0);
      expect(m.to, m.id).toBeGreaterThan(m.from);
      const len = m.to - m.from;
      if (m.loop) expect(m.seam ?? 0.02, m.id).toBeLessThan(len / 4);
      else expect((m.fadeIn ?? 0) + (m.fadeOut ?? 0), m.id).toBeLessThan(len);
    }
  });

  it('the chase loops are whole bars, so the beat carries on through the seam', () => {
    for (const id of ['day-chase', 'night-chase']) {
      const m = MUSIC_SLOTS.find((s) => s.id === id)!;
      const bars = (m.to - m.from) / (4 * MUSIC_BEAT);
      expect(Math.abs(bars - Math.round(bars)), id).toBeLessThan(1e-6);
    }
  });

  it('the built manifest has every slot, with loop points for the loops', () => {
    const manifest = JSON.parse(readFileSync('public/assets/audio/manifest.json', 'utf8')) as {
      music: Record<string, { file: string; duration: number; loopStart?: number; loopEnd?: number }>;
      voice: Record<string, unknown>;
    };
    expect(Object.keys(manifest.music).sort()).toEqual(MUSIC_SLOTS.map((m) => m.id).sort());
    for (const m of MUSIC_SLOTS) {
      const e = manifest.music[m.id]!;
      expect(e.file, m.id).toBe(`music/${m.id}.mp3`);
      if (m.loop) {
        expect(e.loopEnd! - e.loopStart!, m.id).toBeCloseTo(m.to - m.from, 3);
        expect(e.loopEnd!, m.id).toBeLessThan(e.duration);
      } else {
        expect(e.loopStart, m.id).toBeUndefined();
        expect(e.duration, m.id).toBeCloseTo(m.to - m.from, 3);
      }
    }
  });
});
