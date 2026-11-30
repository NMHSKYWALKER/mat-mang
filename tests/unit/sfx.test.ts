// The sound effects: only the chicken makes sounds (the user, 2026-11-30: "The only sound effect
// should be coming from the chicken. The music is enough."), plus the husband's entrance (a fanfare
// over his boss card). Every effect the game names exists and is played, each fits its moment, and
// none of them is all bass (a phone's speaker plays almost nothing under 300 Hz).
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENTRANCE_TITLE_AT, SFX, SFX_GAIN, SFX_NAMES, SFX_PEAK, renderSfx, type SfxName } from '../../src/audio/sfx-data.ts';
import { UI_TEXT } from '../../src/view/ui-text.ts';

// ZzFX makes an AudioContext when it's imported; Node has none, and only the sample builder is used.
(globalThis as { AudioContext?: unknown }).AudioContext ??= class {
  close() {
    return Promise.resolve();
  }
};
const { ZZFX } = (await import('zzfx')) as { ZZFX: { buildSamples: (...p: number[]) => number[]; sampleRate: number } };
const RATE = ZZFX.sampleRate;
const render = (name: SfxName) => renderSfx(SFX[name], (...p) => ZZFX.buildSamples(...p), RATE);
const seconds = (name: SfxName) => render(name).length / RATE;

/** Everything the chicken does that makes a sound. */
const CHICKEN: SfxName[] = ['jump', 'flutter', 'hit', 'caught', 'checkpoint', 'finish'];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? sourceFiles(p) : p.endsWith('.ts') ? [p] : [];
  });
}
// Everything but the effect definitions themselves (and the review pages, which list them all).
const GAME_SOURCE = sourceFiles('src')
  .filter((f) => !f.endsWith('sfx-data.ts') && !f.includes(`${path.sep}debug${path.sep}`))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');

describe('only the chicken makes sounds', () => {
  it('the effects are the chicken’s, and the husband’s entrance', () => {
    expect([...SFX_NAMES].sort()).toEqual([...CHICKEN, 'entrance'].sort());
  });

  it('each sfx(…) call names one of the chicken’s effects, or his entrance', () => {
    const named = [...GAME_SOURCE.matchAll(/\bsfx\(\s*'([a-z-]+)'/g)].map((m) => m[1]!);
    expect(named.length).toBeGreaterThan(4);
    for (const n of named) expect([...CHICKEN, 'entrance'], `sfx('${n}')`).toContain(n);
  });

  it('every effect is played somewhere in the game', () => {
    for (const n of SFX_NAMES) expect(GAME_SOURCE.includes(`'${n}'`), `${n} is never played`).toBe(true);
  });

  it('the volume table only lists real effects', () => {
    for (const n of Object.keys(SFX_GAIN)) expect(SFX_NAMES).toContain(n);
  });
});

describe('each effect fits its moment', () => {
  it('every effect makes a sound, and none clips', () => {
    for (const n of SFX_NAMES) {
      const s = render(n);
      let peak = 0;
      for (const v of s) peak = Math.max(peak, Math.abs(v));
      expect(peak, n).toBeGreaterThan(0.1);
      expect(peak, n).toBeLessThanOrEqual(SFX_PEAK + 1e-6);
    }
  });

  it('the chicken’s are short: a jump is over before the next one', () => {
    expect(seconds('jump')).toBeLessThan(0.15);
    for (const n of CHICKEN) expect(seconds(n), n).toBeLessThan(1);
  });

  it('his entrance is over before his boss card is, with its top note on his title', () => {
    // The card: his name from 0.15 s, a letter every 0.09 s, then his title, gone at 2.45 s (src/view/hud.ts).
    const letters = [...UI_TEXT.bossName].filter((c) => c !== ' ').length;
    expect(ENTRANCE_TITLE_AT).toBeCloseTo(0.15 + letters * 0.09, 6);
    expect(seconds('entrance')).toBeLessThan(2.45);
    expect(SFX.entrance.layers.some((l) => l.at === ENTRANCE_TITLE_AT)).toBe(true);
  });
});

describe('the mix on a phone speaker', () => {
  /** Share of an effect's energy above 300 Hz (a second-order highpass), 0–1. */
  function aboveBass(samples: Float32Array): number {
    const w = Math.tan((Math.PI * 300) / RATE);
    const n = 1 / (1 + Math.SQRT2 * w + w * w);
    const [b0, b1, b2, a1, a2] = [n, -2 * n, n, 2 * (w * w - 1) * n, (1 - Math.SQRT2 * w + w * w) * n];
    let [x1, x2, y1, y2, all, high] = [0, 0, 0, 0, 0, 0];
    for (const x of samples) {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      all += x * x;
      high += y * y;
    }
    return high / all;
  }

  it('every effect keeps at least a third of itself above the bass', () => {
    for (const n of SFX_NAMES) expect(aboveBass(render(n)), n).toBeGreaterThanOrEqual(0.33);
  });
});
