// The husband's sheet against the numbers the game uses for it (src/view/husband.ts).
import { describe, expect, it } from 'vitest';
import { loadSheets } from '../../scripts/art/build.ts';
import type { SheetDef } from '../../scripts/art/parse.ts';
import { HUSBAND_ANIMS, HUSBAND_FIST, HUSBAND_HEAD, HUSBAND_ORIGIN } from '../../src/view/husband.ts';

const sheet = (await loadSheets()).find((s) => s.name === 'husband') as SheetDef;
const at = (frame: string, x: number, y: number) => sheet.frames.find((f) => f.name === frame)!.pixels[y * sheet.width + x]!;
const HAIR = 'Hhi';
const SKIN = 'Ss';

describe('the husband sheet', () => {
  it('has every animation the game plays', () => {
    const anims = new Set(sheet.anims.map((a) => `husband/${a.name}`));
    for (const seq of Object.values(HUSBAND_ANIMS)) for (const a of seq) expect(anims, a).toContain(a);
  });

  it('has its origin where the game expects it', () => {
    expect([sheet.pivotX, sheet.pivotY]).toEqual([HUSBAND_ORIGIN.x, HUSBAND_ORIGIN.y]);
  });

  it('knows where his head is in every frame', () => {
    expect(Object.keys(HUSBAND_HEAD).sort()).toEqual(sheet.frames.map((f) => f.name).sort());
    for (const f of sheet.frames) {
      const hair: [number, number][] = [];
      f.pixels.forEach((ch, i) => HAIR.includes(ch) && hair.push([i % sheet.width, Math.floor(i / sheet.width)]));
      const xs = hair.map(([x]) => x);
      const top = Math.min(...hair.map(([, y]) => y));
      const mid = Math.round((Math.min(...xs) + Math.max(...xs)) / 2);
      expect(HUSBAND_HEAD[f.name], f.name).toEqual([mid - sheet.pivotX, top - sheet.pivotY]);
    }
  });

  it('has his fist where the chicken hangs from', () => {
    for (const f of ['grab2', 'hold1', 'hold2']) expect(SKIN, f).toContain(at(f, HUSBAND_FIST.x, HUSBAND_FIST.y));
  });

  it('draws the dive and everything lying down on the ground line', () => {
    const lying = ['dive1', 'dive2', 'slide1', 'slide2', 'down1', 'down2', 'pin1', 'pin2'];
    for (const f of lying) {
      const ground = sheet.frames.find((fr) => fr.name === f)!.pixels.slice((sheet.height - 1) * sheet.width);
      expect(ground.some((ch) => ch !== '.'), f).toBe(true);
    }
  });
});
