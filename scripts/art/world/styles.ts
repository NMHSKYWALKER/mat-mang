// The three style directions for the grey world. Each turns tone letters (shapes.ts, and the
// tone maps drawn in code) into palette colours. D M L W come from art/palette.art; Q is a
// darker mid grey only direction B uses.

import { bayer, Grid, T } from './grid.ts';

export type Key = 'a' | 'b' | 'c';
type Ink = string | ((x: number, y: number) => string);

const dither = (level: number, on = 'D', off = 'W'): Ink => (x, y) => (bayer(x, y, level) ? on : off);

export interface Style {
  key: Key;
  caption: string[];
  palette: Record<string, string>;
  /** Obstacles, the truck: things you meet. */
  fg: Record<string, Ink>;
  /** Houses, the road: things behind. */
  bg: Record<string, Ink>;
}

// Background tones:
//   w wall · y a paler wall · z a darker wall · e edge of a shape · f fine line (rails, bars, tiles) · n window or opening
//   N deep opening (a shop's inside) · u stain (only gritty) · v bright fill (signs, AC units, tanks)
//   p cable, thin pole · P concrete pole · r roof tiles, awning · a road · t pavement
//   k always ink · l always paper

export const STYLES: Record<Key, Style> = {
  a: {
    key: 'a',
    caption: [
      'A · Dino: solid silhouettes on a line drawing',
      'Closest to the offline page. Everything you can hit is a solid ink shape with a few cut-outs, like the cactus.',
      'The alley is drawn in faint lines only, like the dino\'s clouds: low, airy, lots of sky. Ground: one line and specks.',
    ],
    palette: {},
    fg: { o: 'D', b: 'D', s: 'D', h: 'D', k: 'D', c: 'W', g: 'W', l: 'W', m: 'D' },
    bg: { w: T, y: T, z: T, e: 'L', f: 'L', n: T, N: T, u: T, v: T, p: 'L', P: 'L', r: 'L', a: T, t: T, k: 'D', l: 'W', M: 'M', L: 'L' },
  },
  b: {
    key: 'b',
    caption: [
      'B · Hẻm: flat greys, drawn like an illustration',
      'Obstacles are the darkest things on screen, with an ink outline and shading, so you can see what they are (the slots in the stool, the crate).',
      'The alley is a dense row of tube houses in light grey: shutters, balconies, AC units, water tanks, a pole with its tangle.',
    ],
    palette: { Q: '#7b7b7b', S: '#c6c6c6' },
    fg: { o: 'D', b: 'Q', s: 'D', h: 'M', k: 'D', c: 'D', g: 'L', l: 'W', m: 'D' },
    bg: { w: 'L', y: 'W', z: 'S', e: 'M', f: 'M', n: 'S', N: 'M', u: 'L', v: 'W', p: 'M', P: 'M', r: 'S', a: 'L', t: 'W', k: 'D', l: 'W', M: 'M', L: 'L' },
  },
  c: {
    key: 'c',
    caption: [
      'C · 1-bit: ink and paper only, greys made of dots',
      'Like a handheld\'s screen. Obstacles are dark dot-shaded shapes with a paper rim; at night it all turns to white dots on black.',
      'The alley is gritty and close: stains, posters, cracks, pipes, rusty shutters. Every grey is a dot pattern.',
    ],
    palette: {},
    fg: { o: 'D', b: dither(0.75), s: 'D', h: dither(0.5), k: 'D', c: 'W', g: 'W', l: 'W', m: 'D' },
    bg: { w: 'W', y: 'W', z: 'W', e: 'D', f: dither(0.5), n: dither(0.19), N: dither(0.31), u: dither(0.13), v: 'W', p: dither(0.5), P: dither(0.5), r: dither(0.25), a: dither(0.13), t: 'W', k: 'D', l: 'W', M: dither(0.5), L: dither(0.25) },
  },
};

/** The outermost pixels of a shape become outline ('o'). Ink, glass and paper keep their tone. */
export function outlined(g: Grid): Grid {
  const out = g.clone();
  const keep = new Set(['k', 'g', 'l']);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const ch = g.get(x, y);
    if (ch === T || keep.has(ch)) continue;
    const edge = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(([dx, dy]) => g.get(x + dx!, y + dy!) === T);
    if (edge) out.set(x, y, 'o');
  }
  return out;
}

/** Paints a tone map in a style. Unknown tones are left as they are (already colours). */
export function paintTones(g: Grid, inks: Record<string, Ink>): Grid {
  const out = new Grid(g.w, g.h);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const ch = g.get(x, y);
    if (ch === T) continue;
    const ink = inks[ch];
    out.set(x, y, ink === undefined ? ch : typeof ink === 'function' ? ink(x, y) : ink);
  }
  return out;
}
