import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHASE_REPEAT, CHASE_SOURCE, MUSIC_BEAT, MUSIC_SLOTS } from '../../src/audio/music.ts';
import { SPEECH_LINES } from '../../src/view/speech-lines.ts';

describe('speech bubble lines', () => {
  it('ids are unique, and every line has text', () => {
    const ids = SPEECH_LINES.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of SPEECH_LINES) expect(l.text.trim(), l.id).not.toBe('');
  });

  it('each id starts with its speaker', () => {
    for (const l of SPEECH_LINES) expect(l.id.startsWith(l.who), l.id).toBe(true);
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

  it('the menu theme and the stings come from the first track; one loop of the new track plays in every round', () => {
    expect(MUSIC_SLOTS.map((m) => m.id).sort()).toEqual(['chase', 'drop', 'finish-line', 'menu']);
    for (const m of MUSIC_SLOTS) expect(m.source, m.id).toBe(m.id === 'chase' ? CHASE_SOURCE : undefined);
    expect(MUSIC_BEAT).toBeGreaterThan(0);
  });

  it('the chase loop is one whole pass of the track’s repeating passage, so the seam joins like the track does', () => {
    const m = MUSIC_SLOTS.find((s) => s.id === 'chase')!;
    expect(m.loop).toBe(true);
    expect(m.to - m.from).toBeCloseTo(CHASE_REPEAT, 6);
    expect(m.from).toBeCloseTo(CHASE_REPEAT, 6); // the seam fades into the end of the first pass, just before `from`
  });

  it('the music is credited on the offline page, in the docs and in the README', () => {
    for (const f of ['index.html', 'docs/music-slots.md', 'README.md']) {
      const text = readFileSync(f, 'utf8');
      for (const part of ['Matsuri-bayashi', '祭り囃子', 'SHW', 'https://shw.in/']) expect(text, `${f}: ${part}`).toContain(part);
    }
  });

  it('the built manifest has every slot, with loop points for the loops', () => {
    const manifest = JSON.parse(readFileSync('public/assets/audio/manifest.json', 'utf8')) as {
      music: Record<string, { file: string; duration: number; loopStart?: number; loopEnd?: number }>;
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
        expect(e.duration, m.id).toBeCloseTo(Math.max(m.to - m.from, m.overlay ? m.overlay.at + m.overlay.to - m.overlay.from : 0), 3);
      }
    }
  });
});
