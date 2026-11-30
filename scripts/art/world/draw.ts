// Drawing code for the grey world, shared by the style drafts (gen.ts) and the chosen set (set.ts).
// Each function returns a tone map (see styles.ts) or, where noted, finished colours.

import { Grid, rng, T } from './grid.ts';
import { WHEEL } from './shapes.ts';
import { outlined, type Key, type Style } from './styles.ts';

// ── obstacles ───────────────────────────────────────────────────────────────

/** A parked underbone motorbike, facing right, a crate on its floorboard. 42×20. */
export function parked(): Grid {
  const g = new Grid(42, 20);
  g.stamp(2, 7, WHEEL); // rear, axle (8, 13)
  g.stamp(28, 7, WHEEL); // front, axle (34, 13)
  // The front fender hugging the wheel, and the raked fork down to the axle.
  g.map((_ch, x, y) => {
    const d = Math.hypot(x - 34, y - 13);
    return y <= 9 && d >= 6.6 && d < 8.4 && x >= 28 && x <= 40 ? (d < 7.5 ? 's' : 'b') : undefined;
  });
  g.line(32, 4, 34, 13, 'k').line(33, 4, 35, 12, 'k');
  // The tail and side cover: from the tail light, over the rear wheel, down to the engine.
  g.poly([[0, 4], [21, 4], [23, 6], [23, 10], [18, 11], [14, 9], [9, 7], [3, 7], [0, 6]], 'b');
  g.hline(1, 21, 5, 'h').line(3, 7, 9, 7, 's').line(10, 8, 14, 9, 's').hline(16, 22, 10, 's');
  g.rect(0, 4, 2, 2, 'g');
  // The seat, black vinyl, a shine along it.
  g.poly([[3, 4], [5, 2], [19, 2], [21, 4]], 'k');
  g.hline(7, 13, 3, 'm');
  // The step-through floor, the leg shield rising to the head, the head with its headlight.
  g.rect(18, 11, 12, 2, 's');
  g.poly([[25, 12], [27, 5], [30, 2], [32, 3], [30, 8], [29, 12]], 'b');
  g.line(27, 6, 25, 11, 'h');
  g.poly([[29, 1], [36, 1], [39, 3], [38, 5], [31, 5], [29, 3]], 'b');
  g.hline(30, 35, 1, 'h').hline(31, 37, 5, 's');
  g.rect(37, 2, 2, 2, 'g');
  // A plastic crate on the floor.
  g.rect(20, 5, 7, 6, 'b').box(20, 5, 7, 6, 'k').hline(21, 25, 6, 'h').hline(22, 24, 8, 'c');
  // Handlebar grip and mirror.
  g.hline(27, 29, 1, 'k').vline(30, 0, 1, 'k').hline(28, 30, 0, 'k');
  // The engine, the exhaust running back along the rear wheel, the kickstand.
  g.poly([[12, 9], [21, 9], [22, 13], [13, 14], [11, 12]], 's');
  for (let x = 13; x <= 20; x += 2) g.vline(x, 10, 12, 'm');
  g.line(16, 14, 3, 12, 'h').line(16, 15, 3, 13, 'k').set(2, 12, 'k');
  g.line(17, 15, 15, 19, 'k');
  return g;
}

/**
 * Electric wires: a twisted bundle hanging flat at duck height, loose cables and a coil above it,
 * and the drops from the poles above the screen. 42×188, the bundle's bottom on the last row.
 */
/**
 * `w` is the hitbox's width (34 as approved; some rounds string wider ones). Wider wires get
 * longer slack and one more drop in the middle; the coil and the junction box stay on the left.
 */
export function wires(w = 34): Grid {
  const g = new Grid(w + 8, 188);
  const B = 187;
  const e = w - 34; // how much wider than the approved drawing
  // The drops, from above the screen down into the tangle.
  g.line(7, 0, 9, B - 5, 'k');
  g.line(33 + e, 0, 31 + e, B - 6, 'k');
  g.line(37 + e, 0, 35 + e, B - 8, 'k');
  if (e >= 16) g.line(32 + Math.round(e / 2) - 2, 0, 32 + Math.round(e / 2), B - 6, 'k');
  // Loose cables, slack between the drops, and ends curling off the sides.
  g.sag(1, B - 14, 40 + e, B - 18, 8 + Math.round(e / 8), 'k');
  g.sag(2, B - 21, 39 + e, B - 12, 6 + Math.round(e / 8), 'k');
  // A coil of spare cable hung over the bundle.
  g.ring(14, B - 16, 10, 11, 'k').ring(15, B - 15, 9, 10, 'k');
  // A junction box.
  g.rect(24, B - 10, 6, 6, 'b').hline(25, 28, B - 9, 'h').set(27, B - 7, 'k');
  // The bundle: flat along the bottom across the whole hitbox, twisted like rope.
  for (let x = 1; x < 41 + e; x++) {
    const top = x < 4 || x > 37 + e ? B - 5 : B - 4;
    for (let y = top; y <= B; y++) g.set(x, y, (x + (B - y)) % 4 === 0 ? 'c' : y === top + 1 ? 'h' : 'b');
  }
  return g;
}

// ── the truck ───────────────────────────────────────────────────────────────

export const BIG_WHEEL = (() => {
  const g = new Grid(19, 19);
  g.oval(0, 0, 19, 19, 'k');
  g.ring(3, 3, 13, 13, 'g');
  g.oval(4, 4, 11, 11, 'b');
  g.oval(7, 7, 5, 5, 's');
  g.rect(9, 9, 1, 1, 'k');
  for (const [x, y] of [
    [9, 5],
    [5, 9],
    [13, 9],
    [9, 13],
  ] as const) g.set(x, y, 'k');
  return g;
})();

/** A cab-over lorry with a tarp, facing right. The front bumper ends at x 159. 162×82. */
export function truck(): Grid {
  const g = new Grid(162, 82);
  // Cargo: a canvas tarp on a frame, the drop side below it.
  g.rect(4, 2, 105, 44, 'b');
  for (let x = 4; x <= 106; x += 34) g.rect(x, 2, 3, 44, 'k');
  g.rect(4, 2, 105, 2, 'k');
  for (let x = 7; x < 104; x += 34) {
    // The canvas bulges between the bars: lit on top, shaded below.
    g.rect(x, 4, 31, 3, 'h');
    g.rect(x, 38, 31, 8, 's');
    // The rope, criss-crossed.
    g.line(x, 8, x + 30, 36, 'c').line(x + 30, 8, x, 36, 'c');
  }
  g.rect(4, 46, 105, 13, 'h');
  g.hline(4, 108, 46, 'k').hline(4, 108, 58, 'k');
  for (const y of [50, 54]) g.hline(5, 107, y, 'c');
  for (let x = 4; x <= 106; x += 34) g.rect(x, 46, 3, 13, 'k');
  g.rect(2, 50, 2, 4, 'g'); // tail light
  // The chassis rail and the fuel tank between the wheels.
  g.rect(6, 59, 146, 4, 'k');
  g.rect(72, 63, 26, 8, 'h').hline(72, 97, 63, 'm').vline(80, 63, 70, 'c').vline(90, 63, 70, 'c');
  // The cab: a tall box with a rounded roof at the front.
  g.rect(112, 18, 46, 49, 'b');
  // Round the front-top corner.
  g.map((_ch, x, y) => (x > 149 && y < 26 && (x - 149) ** 2 + (y - 26) ** 2 > 8 ** 2 ? T : undefined));
  g.rect(112, 18, 46, 2, 'h');
  g.vline(157, 26, 66, 's').vline(156, 30, 66, 's');
  // Windscreen edge, side window, door, handle, step.
  g.vline(157, 22, 42, 'g');
  g.rect(132, 24, 20, 17, 'g').box(131, 23, 22, 19, 'k');
  g.line(132, 40, 140, 24, 'h');
  g.box(127, 21, 28, 41, 'c');
  g.rect(130, 46, 4, 1, 'k');
  g.rect(124, 63, 12, 2, 'k');
  // Headlight, grille, bumper, mirror.
  g.rect(152, 49, 6, 5, 'g').box(151, 48, 8, 7, 'k');
  for (let y = 56; y <= 60; y += 2) g.hline(150, 157, y, 'c');
  g.rect(148, 62, 12, 5, 'k').hline(149, 158, 63, 'm');
  g.line(156, 30, 160, 27, 'k');
  g.rect(159, 21, 3, 9, 'k');
  // Wheel arches, then the wheels: two at the back, one under the cab.
  for (const cx of [28, 60]) g.rect(cx - 12, 59, 25, 4, 'k');
  g.map((_ch, x, y) => (y >= 58 && (x - 134) ** 2 + (y - 72) ** 2 < 12 ** 2 ? T : undefined));
  g.map((ch, x, y) => (y >= 58 && (x - 134) ** 2 + (y - 72) ** 2 < 13 ** 2 && (x - 134) ** 2 + (y - 72) ** 2 >= 12 ** 2 && ch === T ? 'k' : undefined));
  for (const cx of [28, 60, 134]) g.blit(BIG_WHEEL, cx - 9, 63);
  return g;
}

// ── the street sign ─────────────────────────────────────────────────────────

export const DIGITS: Record<string, string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
};

export function text(g: Grid, x: number, y: number, s: string, c: string) {
  for (const ch of s) {
    g.stamp(x, y, (DIGITS[ch] ?? DIGITS['0']!).map((r) => r.replaceAll('#', c)));
    x += 4;
  }
}

/** The alley's address plate on its pole. Plate bottom 62 px above the ground. */
export function sign(style: Key): Grid {
  const g = new Grid(30, 76);
  g.rect(14, 13, 2, 63, 'k');
  if (style === 'b') g.vline(14, 13, 75, 'M');
  g.rect(1, 1, 28, 13, 'k');
  // Rounded corners.
  for (const [x, y] of [
    [1, 1],
    [28, 1],
    [1, 13],
    [28, 13],
  ] as const) g.set(x, y, T);
  if (style === 'b') g.box(3, 3, 24, 9, 'L');
  if (style === 'c') g.box(3, 3, 24, 9, 'l');
  text(g, 6, 5, '123/4', 'l');
  return g;
}

// ── the nest (in colour, and in grey) ───────────────────────────────────────

export const NEST_PALETTE = { n: '#c8964e', N: '#8a5a2b', y: '#e8c57e', K: '#4a2e14', e: '#f8f2e4', E: '#c9b48f' };

/** One egg, outlined, lit from the top left. */
export function egg(g: Grid, x: number, y: number) {
  const e = new Grid(9, 11);
  e.oval(0, 0, 9, 11, 'e');
  e.oval(3, 4, 7, 8, 'E').oval(2, 3, 6, 7, 'e');
  e.set(2, 2, 'l').set(2, 3, 'l').set(3, 2, 'l');
  const lined = e.clone();
  for (let yy = 0; yy < 11; yy++) for (let xx = 0; xx < 9; xx++) {
    if (e.get(xx, yy) === T) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => e.get(xx + dx!, yy + dy!) === T)) lined.set(xx, yy, 'E');
  }
  g.blit(lined, x, y);
}

/** The nest: three eggs in a ring of straw, seen a little from above. 32×18. */
export function nest(grey: boolean): Grid {
  const g = new Grid(32, 18);
  const rand = rng(5);
  // The far rim and the dark hollow.
  g.oval(1, 5, 30, 8, 'n');
  g.oval(4, 7, 24, 5, 'K');
  for (let x = 3; x < 29; x += 3) g.set(x, 6 + (x % 2), 'N');
  // The eggs, back ones first.
  egg(g, 6, 1);
  egg(g, 17, 2);
  egg(g, 11, 0);
  // The near rim over their bottoms: a thick band of straw.
  const rim = new Grid(32, 18);
  rim.oval(0, 9, 32, 9, 'n');
  rim.oval(3, 7, 26, 5, T);
  rim.map((ch, _x, y) => (ch === 'n' && y <= 10 ? 'y' : undefined));
  for (let i = 0; i < 60; i++) {
    const x = Math.floor(rand() * 32);
    const y = 10 + Math.floor(rand() * 8);
    if (rim.get(x, y) !== 'n') continue;
    const c = rand() < 0.6 ? 'N' : 'y';
    rim.set(x, y, c);
    if (rim.get(x + 1, y) === 'n') rim.set(x + 1, y, c);
  }
  rim.map((ch, x, y) => (ch !== T && rim.get(x, y + 1) === T ? 'N' : undefined));
  g.blit(rim, 0, 0);
  // Stray straws.
  g.line(0, 10, 2, 9, 'y').line(29, 9, 31, 8, 'n').set(31, 12, 'N');
  if (grey) {
    const map: Record<string, string> = { n: 'M', N: 'D', y: 'L', K: 'D', e: 'W', E: 'M', l: 'W' };
    g.map((ch) => map[ch]);
  } else g.swap('l', 'W');
  return g;
}

// ── sky ─────────────────────────────────────────────────────────────────────

export function cloud(s: Style): Grid {
  const g = new Grid(46, 15);
  g.oval(0, 7, 18, 8, 'x').oval(8, 2, 16, 12, 'x').oval(18, 0, 16, 14, 'x').oval(28, 5, 18, 10, 'x');
  g.rect(4, 11, 38, 4, 'x');
  const edge = outlined(g.clone().swap('x', 'b'));
  const fill: Record<Key, string> = { a: T, b: 'W', c: 'W' };
  const line: Record<Key, string> = { a: 'L', b: 'L', c: 'M' };
  edge.map((ch, x, y) => (ch === 'o' ? (s.key === 'c' ? ((x + y) % 2 ? 'D' : 'W') : line[s.key]) : ch === 'b' ? fill[s.key] : undefined));
  // Flat bottom, like the dino's clouds.
  edge.hline(4, 41, 14, s.key === 'c' ? 'D' : line[s.key]);
  return edge;
}

/** Only seen at night, when the world inverts: drawn dark so it shows up light. */
export function moon(s: Style): Grid {
  const g = new Grid(20, 20);
  g.oval(0, 0, 20, 20, 'D');
  if (s.key === 'b') {
    g.oval(4, 5, 4, 4, 'M').oval(11, 11, 5, 4, 'M').oval(12, 3, 3, 3, 'M');
  } else {
    // A crescent, the dino's way.
    g.oval(6, -2, 20, 20, T);
    if (s.key === 'c') g.map((ch, x, y) => (ch === 'D' && (x + y) % 3 === 0 && x > 2 && x < 9 ? 'M' : undefined));
  }
  return g;
}

export function stars(s: Style): Grid {
  const g = new Grid(240, 60);
  const rand = rng(s.key === 'c' ? 31 : 17);
  for (let i = 0; i < 9; i++) {
    const x = 4 + Math.floor(rand() * 232);
    const y = 2 + Math.floor(rand() * 54);
    if (i % 3 === 0) g.set(x, y, 'D').set(x - 1, y, 'M').set(x + 1, y, 'M').set(x, y - 1, 'M').set(x, y + 1, 'M');
    else g.set(x, y, i % 2 ? 'D' : 'M');
  }
  return g;
}

// ── the ground ──────────────────────────────────────────────────────────────

/** 120 px of ground, tiling sideways. Row 2 is the ground line (two rows above it for bumps). */
export function ground(s: Style): Grid {
  const g = new Grid(120, 66);
  const rand = rng(11);
  const L0 = 2;
  if (s.key === 'a') {
    g.hline(0, 119, L0, 'D');
    // Bumps and dips, like the dino's ground.
    for (const [x, w, up] of [
      [14, 4, 1],
      [47, 3, -1],
      [70, 6, 1],
      [101, 3, -1],
    ] as const) {
      g.hline(x, x + w - 1, L0, T).hline(x + 1, x + w - 2, L0 - up, 'D');
      g.set(x, L0 - (up > 0 ? 0 : -1) * 0, 'D').set(x + w - 1, L0, 'D');
    }
    for (let x = 2; x < 118; x += 4 + Math.floor(rand() * 9)) {
      const y = L0 + 3 + Math.floor(rand() * 10);
      g.hline(x, x + Math.floor(rand() * 3), y, rand() < 0.5 ? 'D' : 'M');
    }
    return g;
  }
  if (s.key === 'b') {
    // Concrete slabs with a gutter along the house fronts, then the rest of the lane.
    g.rect(0, L0 + 1, 120, 63, 'L');
    g.hline(0, 119, L0, 'D');
    g.hline(0, 119, L0 + 4, 'M');
    for (let x = 6; x < 120; x += 8) g.rect(x, L0 + 2, 3, 1, 'M'); // drain slots
    for (const x of [30, 90]) g.vline(x, L0 + 5, 65, 'M');
    g.line(52, L0 + 9, 58, L0 + 13, 'M').line(58, L0 + 13, 61, L0 + 12, 'M');
    for (let i = 0; i < 26; i++) g.set(Math.floor(rand() * 120), L0 + 7 + Math.floor(rand() * 56), rand() < 0.3 ? 'W' : 'M');
    return g;
  }
  // 1-bit: the line, cracked concrete, darkening towards the bottom of the screen.
  g.hline(0, 119, L0, 'D');
  for (let y = L0 + 1; y < 66; y++) {
    const level = y < 12 ? 0.06 : y < 26 ? 0.19 : y < 42 ? 0.31 : 0.44;
    g.dither(0, y, 120, 1, 'D', level);
  }
  g.hline(0, 119, L0 + 1, T).hline(0, 119, L0 + 2, T);
  g.line(40, L0 + 4, 46, L0 + 7, 'D').line(46, L0 + 7, 52, L0 + 6, 'D').line(46, L0 + 7, 47, L0 + 10, 'D');
  g.line(96, L0 + 3, 99, L0 + 6, 'D');
  return g;
}

// ── the houses ──────────────────────────────────────────────────────────────

export interface StreetOpts {
  w: number;
  h: number;
  storey: number;
  groundH: number;
  floors: [number, number];
  widths: [number, number];
  gaps: [number, number];
  poles: number[];
  poleTop: number;
  busy: number;
  grit: boolean;
  /** Spacing of rails, bars and shutter slats (2 = dense, 4 = sparse). */
  fine: number;
  /** Wall tones to pick from per house. */
  walls: string[];
  seed: number;
}

export const STREET_OPTS: Record<Key, StreetOpts> = {
  a: { w: 480, h: 92, storey: 18, groundH: 22, floors: [2, 4], widths: [30, 50], gaps: [3, 16], poles: [150, 390], poleTop: 88, busy: 0.3, grit: false, fine: 4, walls: ['w'], seed: 3 },
  b: { w: 480, h: 150, storey: 25, groundH: 30, floors: [2, 5], widths: [34, 60], gaps: [0, 0], poles: [128, 368], poleTop: 146, busy: 0.85, grit: false, fine: 2, walls: ['w', 'y', 'z', 'w'], seed: 8 },
  c: { w: 480, h: 140, storey: 27, groundH: 32, floors: [2, 4], widths: [44, 66], gaps: [0, 0], poles: [200], poleTop: 136, busy: 0.55, grit: true, fine: 3, walls: ['w'], seed: 21 },
};

/** Draws the tone map of a row of tube houses, tiling sideways. */
export function houses(o: StreetOpts): Grid {
  const g = new Grid(o.w, o.h);
  const rand = rng(o.seed);
  const pick = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const base = o.h - 1;
  let x = 0;
  while (x < o.w) {
    const gap = pick(o.gaps[0], o.gaps[1]);
    x += x === 0 ? Math.floor(gap / 2) : gap;
    let w = pick(o.widths[0], o.widths[1]);
    if (o.w - x - w < o.widths[0] + o.gaps[1] / 2) w = o.w - x - Math.ceil(o.gaps[0] / 2);
    if (w < 16) break;
    house(g, x, w, pick(o.floors[0], o.floors[1]), base, o, rand);
    x += w;
  }
  for (const px of o.poles) pole(g, px, base, o, rand);
  return g;
}

export function house(g: Grid, x0: number, w: number, floors: number, base: number, o: StreetOpts, rand: () => number) {
  const x1 = x0 + w - 1;
  const gTop = base - o.groundH + 1;
  const top = gTop - (floors - 1) * o.storey - 3;
  const wall = o.walls[Math.floor(rand() * o.walls.length)]!;
  g.rect(x0, top, w, base - top + 1, wall);
  g.box(x0, top, w, base - top + 2, 'e');
  const chance = (p: number) => rand() < p * o.busy;

  // Ground floor.
  const kind = Math.floor(rand() * 4);
  const ox = x0 + 3;
  const ow = w - 6;
  const oTop = gTop + 7;
  if (kind === 0) {
    // A rolling shutter, half up: the shop's dark inside below it.
    const half = oTop + Math.floor((base - oTop) * (0.4 + rand() * 0.3));
    g.rect(ox, oTop - 3, ow, 3, 'e');
    g.rect(ox, oTop, ow, half - oTop, 'v');
    for (let y = oTop + 1; y < half; y += o.fine) g.hline(ox, ox + ow - 1, y, 'f');
    g.rect(ox, half, ow, base - half, 'N');
    g.hline(ox, ox + ow - 1, half, 'e');
  } else if (kind === 1) {
    // A folding iron gate across a dark doorway.
    g.rect(ox, oTop, ow, base - oTop, 'N');
    g.box(ox, oTop, ow, base - oTop + 1, 'e');
    for (let xx = ox + 2; xx < ox + ow - 1; xx += o.fine + 1) g.vline(xx, oTop + 1, base - 1, 'f');
    if (o.fine < 4) for (let xx = ox + 2; xx < ox + ow - 4; xx += 6) g.line(xx, oTop + 3, xx + 3, oTop + 8, 'f').line(xx + 3, oTop + 3, xx, oTop + 8, 'f');
  } else if (kind === 2) {
    // An open shop front under a sign board.
    g.rect(ox, gTop + 2, ow, 6, 'v');
    g.box(ox, gTop + 2, ow, 6, 'e');
    for (let xx = ox + 3; xx < ox + ow - 5; xx += 5 + Math.floor(rand() * 3)) g.hline(xx, xx + 2 + Math.floor(rand() * 2), gTop + 4 + Math.floor(rand() * 2), 'f');
    g.rect(ox, oTop + 2, ow, base - oTop - 2, 'N');
    // Shelves and stock inside.
    for (let y = oTop + 6; y < base - 2; y += 6) g.hline(ox + 1, ox + ow - 2, y, 'f');
  } else {
    // A door and a barred window.
    const dw = Math.min(12, Math.floor(ow / 2));
    g.rect(ox, oTop, dw, base - oTop, 'n');
    g.box(ox, oTop, dw, base - oTop + 1, 'e');
    g.vline(ox + Math.floor(dw / 2), oTop + 1, base - 1, 'f');
    const wx = ox + dw + 3;
    const ww = ox + ow - wx;
    if (ww > 5) {
      g.rect(wx, oTop + 2, ww, 9, 'n');
      g.box(wx, oTop + 2, ww, 9, 'e');
      if (o.fine < 4) for (let xx = wx + 2; xx < wx + ww - 1; xx += 2) g.vline(xx, oTop + 3, oTop + 9, 'f');
    }
  }
  if (chance(0.6)) {
    // A slanted awning over it.
    g.rect(x0 + 1, gTop + 1, w - 2, 3, 'r');
    g.hline(x0 + 1, x1 - 1, gTop + 4, 'e');
    for (let xx = x0 + 2; xx < x1; xx += o.fine + 1) g.vline(xx, gTop + 1, gTop + 3, 'f');
  }
  g.hline(x0, x1, gTop, 'e');

  // Upper floors.
  for (let f = 1; f < floors; f++) {
    const yb = gTop - (f - 1) * o.storey; // the slab under this floor
    const yt = yb - o.storey + 1;
    g.hline(x0, x1, yb, 'e');
    g.hline(x0, x1, yb - 1, 'e');
    const balcony = rand() < 0.6;
    if (balcony) {
      // A glass door set back behind a railing.
      const dx = x0 + 4;
      const dw = w - 8;
      g.rect(dx, yt + 3, dw, yb - yt - 4, 'n');
      g.box(dx, yt + 3, dw, yb - yt - 3, 'e');
      for (let xx = dx + Math.floor(dw / 3); xx < dx + dw - 2; xx += Math.floor(dw / 3)) g.vline(xx, yt + 4, yb - 2, 'f');
      const rail = yb - Math.round(o.storey * 0.32);
      g.rect(x0 + 1, rail, w - 2, yb - rail - 1, wall);
      g.hline(x0, x1, rail, 'e');
      for (let xx = x0 + 2; xx < x1; xx += o.fine) g.vline(xx, rail + 1, yb - 2, 'f');
      if (chance(0.5)) {
        // Potted plants on the rail.
        const px = x0 + 3 + Math.floor(rand() * (w - 12));
        g.oval(px, rail - 5, 7, 6, 'e').oval(px + 1, rail - 4, 5, 4, 'n');
        g.rect(px + 2, rail - 1, 3, 1, 'e');
      }
      if (chance(0.4)) {
        // Washing on the rail.
        const lx = x0 + w - 14;
        g.rect(lx, rail + 1, 4, 5, 'v').box(lx, rail + 1, 4, 5, 'e');
        g.rect(lx + 5, rail + 1, 5, 3, 'v').box(lx + 5, rail + 1, 5, 3, 'e');
      }
    } else {
      // Two windows with iron grilles.
      const ww = Math.max(6, Math.floor((w - 12) / 2));
      for (const wx of [x0 + 4, x1 - 3 - ww]) {
        g.rect(wx, yt + 5, ww, o.storey - 10, 'n');
        g.box(wx, yt + 5, ww, o.storey - 10, 'e');
        if (o.fine < 4) for (let xx = wx + 2; xx < wx + ww - 1; xx += 2) g.vline(xx, yt + 6, yt + o.storey - 7, 'f');
        g.hline(wx - 1, wx + ww, yt + 4, 'e');
      }
    }
    if (chance(0.55)) {
      // An air-con unit on the wall.
      const ax = rand() < 0.5 ? x0 + 1 : x1 - 9;
      const ay = yt + 4;
      g.rect(ax, ay, 9, 6, 'v').box(ax, ay, 9, 6, 'e');
      g.ring(ax + 4, ay + 1, 4, 4, 'f');
      g.vline(ax + 1, ay + 1, ay + 4, 'f');
    }
  }

  // The roof.
  const r = rand();
  if (r < 0.35) {
    // A small tiled roof at the front.
    g.rect(x0 - 1, top - 4, w + 2, 4, 'r');
    g.hline(x0 - 1, x1 + 1, top - 5, 'e');
    for (let xx = x0; xx <= x1; xx += 3) g.vline(xx, top - 4, top - 1, 'f');
  } else {
    // A parapet, and a water tank or an aerial.
    g.hline(x0, x1, top + 2, 'e');
    if (r < 0.75) {
      const tx = x0 + 3 + Math.floor(rand() * Math.max(1, w - 18));
      g.rect(tx, top - 9, 12, 7, 'v').box(tx, top - 9, 12, 7, 'e');
      g.set(tx, top - 9, T).set(tx + 11, top - 9, T).set(tx, top - 3, 'e');
      g.vline(tx + 3, top - 2, top - 1, 'e').vline(tx + 8, top - 2, top - 1, 'e');
      g.hline(tx + 2, tx + 9, top - 7, 'f');
    } else {
      const ax = x0 + Math.floor(w / 2);
      g.vline(ax, top - 12, top - 1, 'f');
      g.hline(ax - 4, ax + 4, top - 10, 'f').hline(ax - 3, ax + 3, top - 7, 'f');
    }
  }

  if (o.grit) {
    // Stains, posters, cracks and a drain pipe: the alley's skin.
    for (let i = 0; i < 3; i++) {
      const sx = x0 + 2 + Math.floor(rand() * (w - 8));
      const sy = top + 6 + Math.floor(rand() * (base - top - 14));
      const sw = 4 + Math.floor(rand() * 8);
      for (let yy = 0; yy < 10; yy++) for (let xx = 0; xx < sw; xx++) {
        if (rand() < 0.75 - yy * 0.06 && g.get(sx + xx, sy + yy) === wall) g.set(sx + xx, sy + yy, 'u');
      }
    }
    for (let i = 0; i < 2; i++) {
      const px = x0 + 2 + Math.floor(rand() * (w - 8));
      const py = gTop + 2 + Math.floor(rand() * 6);
      if (g.get(px, py) !== wall || g.get(px + 4, py + 5) !== wall) continue;
      g.rect(px, py, 5, 6, 'v').box(px, py, 5, 6, 'e').hline(px + 1, px + 3, py + 2, 'f').hline(px + 1, px + 2, py + 4, 'f');
    }
    let cx = x0 + 3 + Math.floor(rand() * (w - 6));
    let cy = top + 8 + Math.floor(rand() * 20);
    for (let i = 0; i < 7; i++) {
      if (g.get(cx, cy) === wall || g.get(cx, cy) === 'u') g.set(cx, cy, 'e');
      cx += rand() < 0.5 ? 1 : 0;
      cy += 1;
    }
    if (rand() < 0.6) {
      const px = rand() < 0.5 ? x0 + 1 : x1 - 2;
      g.vline(px, top + 3, base, 'f').vline(px + 1, top + 3, base, 'f');
      for (let y = top + 8; y < base; y += 14) g.hline(px - 1, px + 2, y, 'e');
    }
  }
}

/** A concrete power pole with its crossarm, a transformer and the tangle of cables. */
export function pole(g: Grid, x: number, base: number, o: StreetOpts, rand: () => number) {
  const top = base - o.poleTop + 1;
  g.rect(x - 1, top, 3, base - top + 1, 'P');
  g.rect(x - 7, top + 4, 15, 2, 'P');
  for (const dx of [-6, -2, 3, 7]) g.set(x + dx, top + 3, 'f');
  if (o.busy > 0.6) {
    g.rect(x + 2, top + 14, 6, 9, 'v').box(x + 2, top + 14, 6, 9, 'e');
    g.hline(x + 3, x + 6, top + 17, 'f');
  }
  // Cables to the next pole (wrapping round the tile).
  const next = o.poles[(o.poles.indexOf(x) + 1) % o.poles.length]!;
  const span = ((next - x + o.w - 1) % o.w) + 1;
  const count = o.busy > 0.6 ? 6 : 3;
  for (let i = 0; i < count; i++) {
    const y0 = top + 3 + (i % 4);
    const sag = 8 + i * 4 + Math.floor(rand() * 4);
    for (const shift of [0, -o.w]) g.sag(x + shift + (i % 2 ? 2 : -2), y0, x + span + shift, y0 + (i % 3) - 1, sag, 'p');
  }
  if (o.busy > 0.6) {
    // Loops of spare cable on the pole.
    g.ring(x - 6, top + 9, 9, 11, 'p').ring(x - 5, top + 11, 8, 9, 'p');
    g.ring(x - 4, top + 28, 9, 7, 'p');
  }
}

// ── the road at dawn (the ending) ───────────────────────────────────────────

export function road(s: Style, o: StreetOpts): Grid {
  const g = new Grid(480, 270);
  const rand = rng(77);
  // The far side: trees in front of low houses, a pole.
  const far = new Grid(480, 52);
  const ho = { ...o, h: 52, storey: Math.round(o.storey * 0.62), groundH: Math.round(o.groundH * 0.62), floors: [2, 3] as [number, number], poles: [], seed: o.seed + 1, busy: o.busy * 0.6 };
  far.blit(houses(ho), 0, 0);
  g.blit(far, 0, 88);
  for (const [tx, tw] of [
    [26, 60],
    [170, 70],
    [300, 52],
    [440, 64],
  ] as const) {
    const t = new Grid(tw + 4, 70);
    t.oval(0, 8, Math.floor(tw * 0.55), 34, 'n').oval(Math.floor(tw * 0.3), 0, Math.floor(tw * 0.55), 40, 'n').oval(Math.floor(tw * 0.5), 10, Math.floor(tw * 0.5), 30, 'n');
    for (let i = 0; i < tw / 2; i++) {
      const x = Math.floor(rand() * tw);
      const y = 4 + Math.floor(rand() * 34);
      if (t.get(x, y) === 'n') t.rect(x, y, 2, 1, 'N');
    }
    const edged = outlined(t).swap('o', 'e');
    edged.rect(Math.floor(tw / 2) - 1, 36, 3, 32, 'P');
    edged.line(Math.floor(tw / 2), 44, Math.floor(tw / 2) - 6, 36, 'P');
    g.blit(edged, tx - Math.floor(tw / 2), 72);
  }
  pole(g, 236, 139, { ...o, poles: [236], poleTop: 96, busy: o.busy * 0.8 }, rand);
  // The sun, just up (its glow is drawn by the game).
  g.oval(392, 88, 25, 25, 'v');
  const sun = new Grid(25, 25);
  sun.ring(0, 0, 25, 25, 'e');
  g.blit(sun, 392, 88);
  // The far pavement, its kerb, the road, the near kerb, the near pavement.
  g.rect(0, 140, 480, 9, 't');
  g.hline(0, 479, 140, 'e');
  for (let x = 6; x < 480; x += 16) g.vline(x, 141, 148, 'f');
  const kerb = (y: number) => {
    if (s.key === 'a') {
      g.hline(0, 479, y + 2, 'k');
      return;
    }
    for (let x = 0; x < 480; x++) g.vline(x, y, y + 2, Math.floor(x / 10) % 2 ? 'k' : 'l');
    g.hline(0, 479, y + 2, 'k');
  };
  kerb(149);
  g.rect(0, 152, 480, 86, 'a');
  for (let x = 4; x < 480; x += 30) g.rect(x, 194, 16, 2, 'x');
  if (s.key !== 'a') {
    g.hline(0, 479, 155, 'x');
    g.hline(0, 479, 234, 'x');
  }
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(rand() * 480);
    const y = 158 + Math.floor(rand() * 74);
    if (Math.abs(y - 194) > 2) g.set(x, y, s.key === 'a' ? 'L' : 'M');
  }
  kerb(238);
  g.rect(0, 241, 480, 29, 't');
  for (let y = 248; y < 270; y += 9) g.hline(0, 479, y, 'f');
  for (let x = 12; x < 480; x += 20) g.vline(x + ((x / 20) % 2) * 10, 242, 269, 'f');
  return g;
}

