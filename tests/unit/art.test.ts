import { mkdtemp, readFile, rm, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildArt, loadSheets } from '../../scripts/art/build.ts';
import { packShelves } from '../../scripts/art/pack.ts';
import { ArtError, parsePalette, parseSheet } from '../../scripts/art/parse.ts';

const palette = parsePalette('D #535353\nW #f7f7f7', 'palette.art');

describe('art parser', () => {
  it('parses frames, pivot and animations', () => {
    const sheet = parseSheet(
      ['sheet box', 'size 3 2', 'pivot 1 2', 'frame a', 'DDD', 'D.D', 'frame b', '.W.', 'DDD  // comment', 'anim blink a b fps 4 loop'].join('\n'),
      'box.art',
      palette,
    );
    expect(sheet.frames.map((f) => f.name)).toEqual(['a', 'b']);
    expect(sheet.anims).toEqual([{ name: 'blink', frames: ['a', 'b'], fps: 4, loop: true }]);
    expect([sheet.pivotX, sheet.pivotY]).toEqual([1, 2]);
  });

  it('points at the exact line of a mistake', () => {
    const bad = ['sheet box', 'size 3 2', 'frame a', 'DDD', 'DD'].join('\n');
    expect(() => parseSheet(bad, 'box.art', palette)).toThrow(/box\.art:5: .*2 wide, expected 3/);
    const unknown = ['sheet box', 'size 3 1', 'frame a', 'DXD'].join('\n');
    expect(() => parseSheet(unknown, 'box.art', palette)).toThrow(ArtError);
    expect(() => parseSheet(unknown, 'box.art', palette)).toThrow(/box\.art:4: "X" is not in the palette/);
  });

  it('rejects animations that use missing frames', () => {
    const text = ['sheet box', 'size 1 1', 'frame a', 'D', 'anim x a b fps 2'].join('\n');
    expect(() => parseSheet(text, 'box.art', palette)).toThrow(/unknown frame "b"/);
  });

  it('reads recolours: a copy of the sheet with some palette keys in other colours', () => {
    const text = (line: string) => ['sheet box', 'size 1 1', 'palette', '  S #e8a97e', '  K #3b4458', line, 'frame a', 'S'].join('\n');
    expect(parseSheet(text('recolour red S #e78d6a'), 'box.art', palette).recolours).toEqual([
      { name: 'red', colours: new Map([['S', [0xe7, 0x8d, 0x6a, 255]]]), line: 6 },
    ]);
    expect(() => parseSheet(text('recolour red S'), 'box.art', palette)).toThrow(/box\.art:6: recolour syntax/);
    expect(() => parseSheet(text('recolour red S red'), 'box.art', palette)).toThrow(/bad colour/);
    expect(() => parseSheet(text('recolour red D #ff0000'), 'box.art', palette)).toThrow(/"D" is not in this sheet's palette/);
  });

  it('every sheet in art/ parses', async () => {
    const sheets = await loadSheets();
    expect(sheets.length).toBeGreaterThan(0);
    expect(sheets.find((s) => s.name === 'chicken')?.anims.map((a) => a.name)).toEqual([
      'idle', 'run', 'jump', 'flutter', 'duck', 'stumble', 'down', 'getup', 'grabbed', 'walk', 'look',
    ]);
    expect(sheets.find((s) => s.name === 'auntie')?.anims.map((a) => a.name)).toEqual([
      'idle', 'run', 'fall', 'land', 'grab', 'hold', 'throw', 'call', 'storm',
    ]);
    expect(sheets.find((s) => s.name === 'slipper')?.anims.map((a) => a.name)).toEqual(['spin']);
    expect(sheets.find((s) => s.name === 'cauvang')?.anims.map((a) => a.name)).toEqual([
      'idle', 'run', 'leap', 'tail', 'rustle', 'heap', 'sit', 'catch',
    ]);
    expect(sheets.find((s) => s.name === 'husband')?.anims.map((a) => a.name)).toEqual([
      'idle', 'walk', 'burp', 'run', 'yell', 'crouch', 'dash', 'dive', 'slide', 'down', 'pin', 'getup', 'grab', 'hold',
    ]);
    // Round 10's red-faced husband: the same sheet, recoloured.
    expect(sheets.find((s) => s.name === 'husband-red')?.anims).toEqual(sheets.find((s) => s.name === 'husband')?.anims);
  });
});

describe('art build', () => {
  it('packs without overlaps', () => {
    const items = Array.from({ length: 40 }, (_, i) => ({ id: `f${i}`, width: 10 + (i % 7) * 5, height: 8 + (i % 5) * 6 }));
    const { placed, width, height } = packShelves(items, 128);
    for (const a of placed) {
      expect(a.x + a.width).toBeLessThanOrEqual(width);
      expect(a.y + a.height).toBeLessThanOrEqual(height);
      for (const b of placed) {
        if (a === b) continue;
        const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
        expect(overlap, `${a.id} overlaps ${b.id}`).toBe(false);
      }
    }
  });

  it('gives byte-identical output from the same sources', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'mm-art-'));
    try {
      await cp('art', path.join(dir, 'art'), { recursive: true });
      await buildArt({ root: dir });
      const png1 = await readFile(path.join(dir, 'public/assets/sprites/sprites.png'));
      const res = await buildArt({ root: dir });
      expect(res.changed).toEqual([]);
      const png2 = await readFile(path.join(dir, 'public/assets/sprites/sprites.png'));
      expect(png2.equals(png1)).toBe(true);
      const anims = JSON.parse(await readFile(path.join(dir, 'public/assets/sprites/anims.json'), 'utf8'));
      expect(anims.anims.map((a: { key: string }) => a.key)).toContain('chicken/run');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
