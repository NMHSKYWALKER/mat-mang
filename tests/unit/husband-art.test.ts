// The husband's sheet against the numbers the game uses for it (src/view/husband.ts).
import { describe, expect, it } from 'vitest';
import { loadSheets } from '../../scripts/art/build.ts';
import type { SheetDef } from '../../scripts/art/parse.ts';
import { HUSBAND_ANIMS, HUSBAND_FIST, HUSBAND_HEAD, HUSBAND_ORIGIN, holdsChicken, husbandAnims, husbandHeadAt, type HusbandShow } from '../../src/view/husband.ts';

const sheets = await loadSheets();
const sheet = sheets.find((s) => s.name === 'husband') as SheetDef;
const red = sheets.find((s) => s.name === 'husband-red') as SheetDef;
const at = (frame: string, x: number, y: number) => sheet.frames.find((f) => f.name === frame)!.pixels[y * sheet.width + x]!;
const HAIR = 'Hhi';
const SKIN = 'Ss';

describe('the husband sheet', () => {
  it('has every animation the game plays', () => {
    const anims = new Set(sheet.anims.map((a) => `husband/${a.name}`));
    for (const seq of Object.values(HUSBAND_ANIMS)) for (const a of seq) expect(anims, a).toContain(a);
  });

  it('has a red-faced copy for round 10: every animation, only his skin a different colour', () => {
    const anims = new Set(red.anims.map((a) => `husband-red/${a.name}`));
    for (const pose of Object.keys(HUSBAND_ANIMS) as HusbandShow[]) for (const a of husbandAnims(pose, true)) expect(anims, a).toContain(a);
    expect(red.frames).toBe(sheet.frames);
    const changed = [...sheet.palette.keys()].filter((k) => sheet.palette.get(k)!.join() !== red.palette.get(k)!.join());
    expect(changed.sort()).toEqual(['S', 'n', 'r', 's', 't', 'v'].sort()); // skin, shade, belly shine, far limbs, flush, creases
    // Redder: more red than green in every one, by more than before.
    for (const k of changed) {
      const [r0, g0] = sheet.palette.get(k)!;
      const [r1, g1] = red.palette.get(k)!;
      expect(r1 - g1, k).toBeGreaterThan(r0 - g0);
    }
    // Red or not, the game finds his head and his fist the same.
    expect(husbandHeadAt('husband-red/run3', 100, 200)).toEqual(husbandHeadAt('husband/run3', 100, 200));
    expect(holdsChicken('husband-red/hold1')).toBe(true);
    expect(holdsChicken('husband-red/run1')).toBe(false);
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
