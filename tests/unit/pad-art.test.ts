import { describe, expect, it } from 'vitest';
import { PAD_ART, maskUrl } from '../../src/input/pad-art.ts';

describe('pixel ◀ ▶ buttons', () => {
  it('are square and the same size in every state', () => {
    for (const rows of Object.values(PAD_ART)) {
      expect(rows.length).toBe(19);
      for (const r of rows) expect(r.length).toBe(19);
    }
  });
  it('◀ is ▶ mirrored, and holding fills the key but leaves the arrow open', () => {
    expect(PAD_ART.left.map((r) => [...r].reverse().join(''))).toEqual(PAD_ART.right);
    const arrow = PAD_ART.right.flatMap((r, y) => [...r].map((c, x) => (c === 'T' ? [x, y] : null))).filter(Boolean);
    expect(arrow.length).toBeGreaterThan(0);
    for (const [x, y] of arrow as [number, number][]) expect(PAD_ART.rightOn[y]![x]).toBe('.');
    expect(PAD_ART.rightOn[9]![3]).toBe('#');
  });
  it('makes a CSS url', () => {
    expect(maskUrl(PAD_ART.right)).toMatch(/^url\("data:image\/svg\+xml,/);
  });
});
