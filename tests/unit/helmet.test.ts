// The helmet (placeholder) against the chicken's sheet: every frame knows where the head is, the
// helmet covers the comb, and the eye stays visible.
import { describe, expect, it } from 'vitest';
import { loadSheets } from '../../scripts/art/build.ts';
import type { SheetDef } from '../../scripts/art/parse.ts';
import { CHICKEN_HEAD, HELMET_H, HELMET_W, helmetInFrame } from '../../src/view/helmet.ts';

const sheet = (await loadSheets()).find((s) => s.name === 'chicken') as SheetDef;
const pixels = (frame: string, chars: string) => {
  const f = sheet.frames.find((f) => f.name === frame)!;
  const out: Array<[number, number]> = [];
  f.pixels.forEach((ch, i) => chars.includes(ch) && out.push([i % sheet.width, Math.floor(i / sheet.width)]));
  return out;
};

describe('the helmet', () => {
  it('knows where the head is in every chicken frame', () => {
    expect(Object.keys(CHICKEN_HEAD).sort()).toEqual(sheet.frames.map((f) => f.name).sort());
    expect([sheet.pivotX, sheet.pivotY]).toEqual([18, 31]);
  });

  it('covers the top of the comb and leaves the eye showing', () => {
    let withEyes = 0;
    for (const f of sheet.frames) {
      const at = helmetInFrame(f.name)!;
      const inside = ([x, y]: [number, number]) => x >= at.x && x < at.x + HELMET_W && y >= at.y && y < at.y + HELMET_H;
      const comb = pixels(f.name, 'Rr');
      const top = Math.min(...comb.map(([, y]) => y));
      const crest = comb.filter(([, y]) => y === top);
      expect(crest.every(inside), `${f.name}: the comb's top`).toBe(true);
      // The eye: the dark pixel in the head (K), below the helmet.
      // (Blinking or dazed, it has its eyes shut.)
      const eyes = pixels(f.name, 'K').filter(([x, y]) => y > top && Math.abs(x - CHICKEN_HEAD[f.name]![0]) < 6);
      if (eyes.length) {
        withEyes++;
        expect(eyes.some((e) => !inside(e)), `${f.name}: the eye shows`).toBe(true);
      }
    }
    expect(withEyes).toBeGreaterThan(20);
  });
});
