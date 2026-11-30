// The rest of the grey world, drawn in the chosen style (B, "Hẻm"): every obstacle's states (idle,
// hit, the wreck the husband leaves), the timed obstacles with their gates and balconies,
// the round-end strip and the alley's mouth. (The bush is the Cậu Vàng session's, cauvang-a-v3-bush.art.)
//
// Pivots: an obstacle's pivot is its hitbox's bottom-left corner (src/sim/obstacles.ts), so the
// game draws it at (box.x, ground − box.y). Façades are drawn behind the obstacle they belong to.

import { parked as parkedIdle, wires as wiresIdle } from './draw.ts';
import { Grid, T } from './grid.ts';
import { POT, STOOL } from './shapes.ts';

/** Turns a tone map upside down. */
const flipY = (g: Grid) => {
  const out = new Grid(g.w, g.h);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) out.set(x, g.h - 1 - y, g.get(x, y));
  return out;
};

/** Slides each row sideways by `dx(y)` (a cheap lean or wobble). */
const shear = (g: Grid, dx: (y: number) => number) => {
  const out = new Grid(g.w, g.h);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const ch = g.get(x, y);
    if (ch !== T) out.set(x + Math.round(dx(y)), y, ch);
  }
  return out;
};

// ── stool ───────────────────────────────────────────────────────────────────

export function stool(state: 'idle' | 'hit' | 'wreck'): Grid {
  if (state === 'idle') return Grid.from(STOOL);
  // Kicked: it flips over and lands on its seat, legs in the air.
  if (state === 'hit') return flipY(Grid.from(STOOL));
  // Belly-slid: the seat split in two, legs snapped off.
  return Grid.from([
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '..b.........b...',
    '..bb..bbbbb.bb..',
    '.bhbbbhhhhbbbsb.',
    'bkkkb.kkkkkk.bb.',
    'bb.bsbb..bbb.bsb',
  ]);
}

// ── pot ─────────────────────────────────────────────────────────────────────

/** 20×25: the pot fills the left 16 columns; knocked-off leaves land to its right. */
export function pot(state: 'idle' | 'hit' | 'wreck'): Grid {
  const g = new Grid(20, 25);
  if (state === 'idle') return g.stamp(0, 0, POT);
  if (state === 'hit') {
    // Cracked, a chip out of the rim, two leaves knocked to the ground.
    g.stamp(0, 0, POT);
    g.rect(12, 13, 4, 1, T).rect(13, 14, 3, 1, T).set(14, 15, T).set(13, 15, 'k');
    g.line(9, 16, 7, 18, 'k').line(7, 18, 8, 20, 'k').line(8, 20, 6, 23, 'k');
    g.rect(13, 0, 2, 2, T).set(2, 0, T);
    g.stamp(16, 22, ['.bb.', 'bhbb', '..bb']);
    return g;
  }
  // Smashed flat: shards, a heap of soil, the bush on its side.
  return g.stamp(0, 15, [
    '......bbb...........',
    '....bbhhbbb.........',
    '..bbhbbcbbbb........',
    '.bhbbbbbbbsbb.......',
    '.bbbcbbbbbbsb..b....',
    'b..kmmbbbbbbbmmmb.b.',
    'bb.mmmmmmmmmmmmmmhb.',
    'bhbmmmmmmmmmmmmmmbbb',
    'bbbbmmmmmmmmmmmmm.bb',
    '.bb.mmmmmmmmmmmm..b.',
  ]);
}

// ── wires ───────────────────────────────────────────────────────────────────

/** Idle (with a little sway), or hit: the bundle shoved up where the chicken ran into it. */
export function wires(state: 'idle' | 'sway1' | 'sway2' | 'hit', w = 34): Grid {
  const g = wiresIdle(w);
  if (state === 'idle') return g;
  const B = 187;
  const out = new Grid(g.w, g.h);
  // Move the loose cables and the coil (everything above the bundle) a pixel or two.
  const dx = state === 'sway1' ? 1 : state === 'sway2' ? -1 : 2;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const ch = g.get(x, y);
    if (ch === T) continue;
    // (A wide one's middle drop, see draw.ts, stays put.)
    const midDrop = w - 34 >= 16 && Math.abs(x - (32 + Math.round((w - 34) / 2))) <= 1;
    const loose = y > B - 24 && y < B - 4 && !midDrop;
    out.set(loose && x > 9 && x < w - 2 ? x + dx : x, y, ch);
  }
  if (state !== 'hit') return out;
  // The bundle bent up in the middle; a spark at the junction box.
  const bent = new Grid(g.w, g.h);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const ch = out.get(x, y);
    if (ch === T) continue;
    const lift = y >= B - 5 ? Math.round(3 * Math.max(0, 1 - Math.abs(x - 20) / 14)) : 0;
    bent.set(x, y - lift, ch);
  }
  bent.set(30, B - 13, 'g').set(32, B - 12, 'g').set(31, B - 14, 'g').set(33, B - 15, 'g');
  return bent;
}

// ── clothesline ─────────────────────────────────────────────────────────────

/**
 * Washing on a line: a shirt on a hanger, a striped towel, a pair of đồ bộ pyjama trousers and a
 * little towel, all hanging right down to duck height so their bottom edge is the hitbox's. 60×190,
 * the line tied up to balconies above the screen at both ends. Pivot (4, 190): the hitbox is
 * columns 4–55.
 */
export function clothesline(state: 'idle' | 'sway1' | 'sway2' | 'hit', w = 52): Grid {
  const g = new Grid(w + 8, 190);
  const B = 189;
  const L = B - 31; // the line's height at the ends
  const span = w + 3;
  const sag = state === 'hit' ? 4 : 2;
  const lineY = (x: number) => Math.round(L + sag * 4 * ((x - 2) / span) * (1 - (x - 2) / span));
  const sw = state === 'sway1' ? 1 : state === 'sway2' ? -1 : 0;
  /** Hangs an item from the line at column x, its bottom on row B; the lower part swings. */
  const hang = (item: Grid, x: number) => {
    for (let y = 0; y < item.h; y++) for (let xx = 0; xx < item.w; xx++) {
      const ch = item.get(xx, y);
      if (ch === T) continue;
      g.set(x + xx + Math.round(sw * (y / item.h) * 1.6), B - item.h + 1 + y, ch);
    }
  };

  // The shirt on a hanger: collar, placket, a pocket, short sleeves.
  const shirt = new Grid(18, 31);
  shirt.line(8, 4, 3, 6, 'k').line(9, 4, 14, 6, 'k').rect(8, 0, 2, 1, 'k').set(9, 1, 'k').vline(8, 2, 4, 'k'); // hanger
  shirt.poly([[3, 6], [15, 6], [18, 9], [18, 14], [15, 14], [15, 31], [3, 31], [3, 14], [0, 14], [0, 9]], 'h');
  shirt.hline(0, 2, 13, 'c').hline(15, 17, 13, 'c');
  shirt.line(6, 6, 9, 10, 'c').line(11, 6, 9, 10, 'c'); // the collar's V
  shirt.vline(9, 10, 30, 'c');
  for (let y = 13; y < 30; y += 5) shirt.set(10, y, 'c');
  shirt.box(4, 11, 4, 4, 'c');
  shirt.vline(14, 8, 30, 'b').hline(15, 17, 12, 'b');
  // The towel, striped near the bottom, with a fringe.
  const towel = new Grid(10, 29);
  towel.rect(0, 0, 10, 28, 'b').hline(0, 9, 1, 'c');
  for (const y of [19, 22]) towel.hline(0, 9, y, 'h');
  towel.vline(8, 2, 27, 's');
  for (let x = 0; x < 10; x += 2) towel.set(x, 28, 'b');
  // Đồ bộ trousers, hung by the waistband: two legs, a flower print.
  const pants = new Grid(12, 29);
  pants.rect(0, 0, 12, 3, 'h').hline(0, 11, 2, 'c');
  pants.poly([[0, 3], [12, 3], [12, 29], [7, 29], [6, 9], [5, 29], [0, 29]], 'h');
  for (const [x, y] of [[2, 6], [8, 5], [2, 13], [9, 12], [2, 20], [9, 19], [2, 26], [9, 25]] as const) pants.set(x, y, 'c').set(x + 1, y, 'c').set(x, y + 1, 'c');
  pants.vline(11, 3, 28, 'b').vline(4, 10, 28, 'b');
  // A little towel, folded over the line.
  const cloth = new Grid(9, 29);
  cloth.rect(0, 0, 9, 29, 'b').rect(0, 0, 9, 7, 'h').hline(0, 8, 7, 'c').vline(7, 8, 28, 's');

  const crooked = state === 'hit' ? shear(shirt, (y) => (y < 3 ? 0 : -Math.min(3, (y - 3) / 7))) : shirt;
  hang(crooked, 4);
  hang(towel, 23);
  hang(pants, 34);
  hang(cloth, 47);
  // The pegs: two on each piece but the shirt (it's on a hanger).
  const pegs = [24, 31, 35, 45, 48, 55];
  // A longer line (some rounds have one) carries more washing after these, one pixel apart; the
  // last piece moves left to end on the hitbox's last column, so the bottom edge covers all of it.
  const right = 4 + w - 1;
  const more: Array<[Grid, [number, number]]> = [
    [towel, [1, 8]],
    [cloth, [1, 8]],
    [pants, [1, 11]],
  ];
  for (let x = 57, i = 0; x - 2 < right; i++) {
    const [item, [p0, p1]] = more[i % more.length]!;
    const at = Math.min(x, right - item.w + 1);
    hang(item, at);
    pegs.push(at + p0, at + p1);
    x = at + item.w + 1;
  }
  // The line over everything, tied off at both ends to cords going up out of the screen.
  g.map((ch, x, y) => (y < lineY(x) && y > L - 8 && x > 3 && x < w + 4 && ch !== 'k' ? T : undefined));
  g.sag(2, L, w + 5, L, sag, 'k');
  g.line(0, 0, 2, L, 'k').line(w + 7, 0, w + 5, L, 'k');
  g.rect(1, L - 1, 2, 2, 'k').rect(w + 5, L - 1, 2, 2, 'k');
  for (const x of pegs) g.vline(x, lineY(x) - 1, lineY(x) + 1, 'k');
  return g;
}

// ── pothole ─────────────────────────────────────────────────────────────────

/**
 * Ổ gà (a pothole, literally a "chicken nest"): the ground line breaks and dips into a bowl of
 * rainwater. 46×14, pivot (1, 7): rows 0–6 are above the ground (splashes, broken edges), row 7
 * is the ground line, the bowl goes down from it. Painted as it is (no outline).
 */
export function pothole(state: 'idle' | 'hit' | 'wreck', w = 44): Grid {
  const g = new Grid(w + 2, 14);
  const Y = 7;
  /** Spreads an x drawn for the approved 44-px hole across a wider one. */
  const sx = (x: number) => Math.round((x * w) / 44);
  // The gap in the line (paper, so the ground's line and specks don't show through).
  g.rect(2, Y, w - 2, 6, 'l');
  g.hline(0, 1, Y, 'k').hline(w, w + 1, Y, 'k');
  // The bowl: down from each edge, a ragged bottom.
  g.line(2, Y, 5, Y + 4, 'k').line(w - 1, Y, w - 4, Y + 4, 'k');
  for (let x = 5; x <= w - 4; x++) g.set(x, Y + 5 - (x % 7 === 3 ? 1 : 0), 'k');
  g.map((ch, _x, y) => (y > Y + 5 && ch === 'l' ? T : undefined));
  // Broken asphalt on the lips.
  g.stamp(0, Y - 2, ['.kk.', 'kbk.']).stamp(w - 2, Y - 2, ['.kk.', '.kbk']);
  g.set(7, Y - 1, 'k').set(w - 6, Y - 1, 'k');
  if (state === 'wreck') {
    // The water's gone (it's all over the husband): a muddy bottom, splats around the hole.
    g.hline(6, w - 5, Y + 4, 'm');
    for (const [x, y] of [[4, Y - 3], [12, Y - 5], [24, Y - 6], [33, Y - 4], [41, Y - 3], [18, Y - 3]] as const) g.rect(sx(x), y, 2, 1, 'm');
    return g;
  }
  // Rainwater with a glint.
  g.hline(5, w - 4, Y + 3, 'h').hline(6, w - 5, Y + 4, 'h');
  for (const x of [sx(11), sx(11) + 1, sx(26), sx(26) + 1, sx(26) + 2]) g.set(x, Y + 3, 'g');
  if (state === 'hit') {
    // A splash: drops thrown up and out.
    for (const [x, y] of [[8, Y - 4], [10, Y - 6], [14, Y - 5], [17, Y - 7], [22, Y - 5], [28, Y - 6], [31, Y - 4], [36, Y - 6], [39, Y - 3]] as const) g.set(sx(x), y, 'h').set(sx(x), y + 1, 'h');
    g.hline(6, w - 5, Y + 3, 'l');
  }
  return g;
}

// ── parked motorbike ────────────────────────────────────────────────────────

export function parked(state: 'idle' | 'hit' | 'wreck'): Grid {
  if (state === 'idle') return parkedIdle();
  if (state === 'hit') {
    // The crate knocked off onto the ground; the mirror spun round.
    const g = parkedIdle();
    g.rect(20, 3, 8, 9, T);
    g.map((ch, x, y) => (y <= 1 && x >= 27 && x <= 31 && ch === 'k' ? T : undefined));
    g.hline(27, 29, 1, 'k').set(30, 1, 'k').hline(31, 32, 0, 'k');
    g.rect(18, 14, 8, 6, 'b').box(18, 14, 8, 6, 'k').hline(19, 24, 15, 'h').hline(20, 23, 17, 'c');
    return g;
  }
  // Knocked on its side by the husband's belly: wheels flat, handlebar up, the crate tumbled.
  const g = new Grid(42, 20);
  g.oval(1, 14, 14, 6, 'k').oval(3, 15, 10, 4, 'g').oval(5, 16, 6, 2, 's');
  g.oval(27, 14, 14, 6, 'k').oval(29, 15, 10, 4, 'g').oval(31, 16, 6, 2, 's');
  g.poly([[5, 13], [34, 12], [37, 15], [33, 17], [8, 17]], 'b');
  g.hline(7, 33, 13, 'h');
  g.rect(9, 11, 14, 2, 'k').hline(11, 18, 11, 'm');
  g.line(33, 12, 37, 7, 'k').line(34, 12, 38, 7, 'k').rect(37, 5, 3, 2, 'k');
  g.rect(0, 12, 2, 2, 'g');
  g.poly([[17, 4], [22, 2], [25, 7], [20, 9]], 'b');
  g.line(18, 5, 22, 3, 'h');
  return g;
}

// ── the motorbike backing out of a gate ─────────────────────────────────────

/**
 * The house the motorbike comes out of: a façade in front of the alley, its folding gate at the
 * bottom. 70×206 (ground to the top of the screen), pivot (18, 206): the moto's hitbox (34 wide)
 * starts at column 18, the gateway is columns 14–55 and 66 px tall. Background tones for the wall,
 * foreground tones (second grid) for the gate, so the gate reads as part of the obstacle.
 */
export function gateFacade(open: 0 | 1 | 2 | 3): { wall: Grid; gate: Grid } {
  const wall = new Grid(70, 206);
  const B = 205;
  wall.rect(0, 0, 70, 206, 'z').vline(0, 0, B, 'e').vline(69, 0, B, 'e');
  // Ground floor: a little roof over the gateway, the house number.
  wall.rect(8, 130, 54, 4, 'r').hline(8, 61, 134, 'e').hline(8, 61, 129, 'e');
  for (let x = 10; x < 61; x += 3) wall.vline(x, 130, 133, 'f');
  wall.rect(58, 146, 8, 5, 'k').hline(59, 64, 148, 'l');
  // First floor: a balcony with a glass door, an air-con unit, a plant.
  wall.hline(0, 69, 118, 'e').hline(0, 69, 119, 'e');
  wall.rect(10, 70, 50, 46, 'n').box(10, 70, 50, 47, 'e').vline(26, 71, 115, 'f').vline(43, 71, 115, 'f');
  wall.rect(4, 100, 62, 16, 'z').hline(3, 66, 100, 'e').hline(3, 66, 116, 'e');
  for (let x = 5; x < 66; x += 3) wall.vline(x, 101, 115, 'f');
  wall.rect(52, 84, 13, 9, 'v').box(52, 84, 13, 9, 'e').ring(55, 85, 7, 7, 'f');
  wall.oval(8, 92, 10, 9, 'e').oval(9, 93, 8, 7, 'n').rect(10, 98, 6, 2, 'e');
  // The roof: a parapet, and a water tank on its stand.
  roof(wall, 54, 42);

  // The gateway and its folding gate (cửa xếp), pushed to the left as it opens.
  const gate = new Grid(70, 206);
  const top = B - 65;
  gate.rect(14, top, 42, 66, 'b'); // the dark inside
  gate.rect(15, top + 1, 40, 4, 's');
  gate.box(13, top - 1, 44, 68, 'k');
  const width = [40, 26, 13, 5][open]!;
  const step = width / 13;
  for (let i = 0; i <= 13; i++) {
    const x = Math.round(15 + i * step);
    gate.vline(x, top + 1, B, 'k');
    if (i < 13 && step >= 2.4) {
      const x2 = Math.round(15 + (i + 1) * step);
      gate.line(x, top + 4, x2, top + 14, 'h').line(x2, top + 4, x, top + 14, 'h');
      gate.line(x, B - 14, x2, B - 4, 'h').line(x2, B - 14, x, B - 4, 'h');
    }
  }
  gate.hline(15, 15 + width, top + 1, 'k').hline(15, 15 + width, B, 'k');
  if (open === 0) gate.rect(33, top + 32, 4, 5, 'g').set(34, top + 34, 'k'); // the padlock
  return { wall, gate };
}

/** Cuts a façade off at row `top` with a parapet, and puts a water tank on the roof at column `tankX`. */
function roof(g: Grid, top: number, tankX: number) {
  g.map((_ch, _x, y) => (y < top ? T : undefined));
  g.rect(0, top, g.w, 5, 'z').hline(-1, g.w, top, 'e').hline(0, g.w - 1, top + 5, 'e');
  for (let x = 3; x < g.w - 2; x += 4) g.rect(x, top + 2, 2, 2, 'f');
  // An inox tank lying on a stand.
  g.vline(tankX + 2, top - 4, top - 1, 'e').vline(tankX + 15, top - 4, top - 1, 'e').hline(tankX + 1, tankX + 16, top - 4, 'e');
  g.oval(tankX, top - 16, 18, 12, 'v').ring(tankX, top - 16, 18, 12, 'e');
  g.vline(tankX + 5, top - 15, top - 6, 'f').vline(tankX + 12, top - 15, top - 6, 'f');
  g.rect(tankX + 7, top - 18, 4, 2, 'e');
}

/**
 * The motorbike and its rider seen from behind, backing out towards us: half-shell helmet, shirt,
 * arms out to the grips, mirrors, tail light, number plate, feet paddling on the ground. 44×54,
 * pivot (5, 54): the hitbox (34×50) is columns 5–38.
 */
export function moto(state: 'inside' | 'out' | 'hit' | 'wreck'): Grid {
  const g = new Grid(44, 54);
  if (state === 'wreck') {
    // On its side in the lane; the rider sat up behind it, dazed, his helmet flying off.
    g.blit(parked('wreck'), 1, 34);
    g.poly([[26, 27], [34, 26], [37, 40], [25, 40]], 'h'); // torso, slumped
    g.line(33, 28, 35, 39, 's');
    g.oval(25, 17, 9, 9, 'h'); // head, facing left
    g.poly([[28, 17], [33, 18], [34, 23], [31, 21], [28, 19]], 'k'); // hair
    g.set(24, 22, 'h').set(27, 21, 'k').hline(26, 27, 24, 'k'); // nose, eye, mouth
    g.line(34, 29, 38, 22, 'h').line(35, 29, 39, 22, 'h').line(38, 21, 34, 16, 'h').line(39, 21, 35, 16, 'h'); // rubbing his head
    g.rect(32, 15, 3, 3, 'h');
    g.oval(4, 14, 11, 8, 'b').oval(6, 15, 4, 2, 'h').hline(4, 14, 20, 'k'); // the helmet
    g.line(16, 19, 19, 21, 'k').line(16, 15, 20, 15, 'k');
    for (const [x, y] of [[24, 15], [31, 11], [39, 14]] as const) g.set(x, y, 'g').set(x - 1, y, 'g').set(x + 1, y, 'g').set(x, y - 1, 'g').set(x, y + 1, 'g');
    return g;
  }
  // Built on the right half; the left is its mirror (the middle falls between columns 21 and 22).
  const half = new Grid(22, 54);
  // The rear tyre and fender.
  half.rect(0, 42, 3, 12, 'k');
  half.rect(0, 40, 5, 2, 's');
  // A leg: thigh out from the seat, shin down to a flip-flop planted wide.
  half.poly([[6, 30], [12, 33], [15, 37], [11, 37], [6, 34]], 'b');
  half.poly([[11, 36], [16, 36], [17, 49], [13, 49]], 'b');
  half.vline(13, 38, 48, 's');
  half.rect(13, 49, 4, 2, 'h');
  half.rect(12, 51, 7, 2, 'k').hline(13, 17, 50, 'h');
  // The scooter's tail: cowl, a tail light across it, the number plate below.
  half.poly([[0, 29], [9, 29], [8, 36], [5, 41], [0, 41]], 'b');
  half.rect(0, 31, 8, 2, 'g');
  half.rect(0, 35, 5, 5, 'l').hline(0, 5, 34, 'k').hline(0, 5, 40, 'k').vline(5, 34, 40, 'k');
  half.hline(1, 3, 37, 'k');
  // Hips on the seat (the seat's rim shows either side), then the shirt.
  half.rect(0, 28, 10, 2, 'k');
  half.rect(0, 24, 8, 5, 'b').hline(0, 7, 24, 's');
  half.poly([[0, 12], [9, 12], [12, 15], [11, 19], [9, 19], [8, 25], [0, 25]], 'h');
  half.vline(7, 15, 24, 's').vline(8, 20, 24, 's');
  // The grip and the mirror on its stalk.
  half.rect(18, 23, 3, 2, 'k');
  half.line(18, 22, 18, 14, 'k');
  half.oval(16, 9, 7, 5, 'b').hline(18, 20, 10, 'g');
  // The arm, out and down to the grip; a short sleeve, the forearm, the hand on the grip.
  const arm = new Grid(22, 54);
  arm.poly([[9, 13], [13, 15], [13, 19], [10, 19]], 'h').hline(10, 13, 19, 'c');
  arm.poly([[11, 20], [14, 20], [18, 23], [15, 24]], 'h');
  arm.rect(16, 22, 3, 3, 'h');
  // Neck, the half-shell helmet, its rim and shine.
  half.rect(0, 10, 3, 3, 'h').set(2, 12, 'c');
  half.poly([[0, 0], [4, 1], [7, 4], [7, 9], [0, 9]], 'b');
  half.hline(0, 7, 9, 'k').hline(0, 6, 10, 'k');
  half.hline(0, 3, 2, 'h').hline(4, 5, 4, 's');
  const body = new Grid(44, 54);
  for (let y = 0; y < 54; y++) for (let x = 0; x < 22; x++) {
    const ch = half.get(x, y);
    if (ch !== T) body.set(22 + x, y, ch).set(21 - x, y, ch);
    const a = arm.get(x, y);
    if (a !== T) {
      body.set(22 + x, y, a);
      if (state !== 'hit') body.set(21 - x, y, a);
    }
  }
  // Lit from the left: the helmet's shine and the shirt's light side only on that side.
  body.map((ch, x, y) => (x >= 22 && ((y < 5 && ch === 'h') || (y > 11 && y < 26 && x > 26 && ch === 'h')) ? (y < 5 ? 'b' : 's') : undefined));
  body.map((ch, x) => (x < 22 && ch === 's' ? 'h' : undefined));
  body.vline(21, 13, 24, 'c'); // the shirt's back seam
  body.set(18, 3, 'g').set(19, 2, 'g');
  if (state === 'hit') {
    // One hand off the grip, shaking a fist; shouting.
    body.poly([[10, 13], [14, 14], [11, 8], [8, 7]], 'h').hline(9, 11, 10, 'c');
    body.rect(6, 3, 4, 4, 'h').set(7, 4, 'c').set(8, 4, 'c');
    for (const [x0, y0, x1, y1] of [[4, 0, 2, -2], [3, 3, 0, 2], [3, 6, 0, 7]] as const) body.line(x0, y0 + 2, x1, y1 + 2, 'k');
  }
  if (state === 'inside') {
    // Further back, in the dark of the gateway: a little higher.
    const back = new Grid(44, 54);
    back.blit(body, 0, -3);
    return back;
  }
  return body;
}

// ── the food cart ───────────────────────────────────────────────────────────

/**
 * A bánh mì cart with its vendor (nón lá, áo bà ba) behind the handle. 46×52, pivot (6, 52): the
 * hitbox (30×46) is columns 6–35; the vendor stands to the right of it. `push` frames rock it as
 * she shoves it back against the wall.
 */
export function cart(state: 'idle' | 'push1' | 'push2' | 'hit' | 'wreck'): Grid {
  const g = new Grid(46, 52);
  if (state === 'wreck') {
    // Tipped over: the case shattered, loaves everywhere, the vendor's hat on the ground.
    g.poly([[4, 51], [6, 38], [36, 36], [38, 51]], 'b');
    g.box(8, 40, 12, 10, 'c').box(22, 39, 12, 11, 'c');
    g.oval(2, 44, 9, 8, 'k').oval(4, 46, 5, 4, 'g');
    for (const [x, y] of [[8, 33], [14, 31], [22, 30], [30, 32], [39, 40], [41, 45]] as const) g.set(x, y, 'g').set(x + 1, y + 1, 'g');
    for (const [x, y] of [[0, 48], [38, 47], [11, 34], [26, 33]] as const) g.oval(x, y, 7, 3, 'h').hline(x + 2, x + 4, y + 1, 'c');
    g.poly([[33, 28], [44, 31], [36, 33]], 'h').line(33, 28, 44, 31, 'k');
    return g;
  }
  const shake = state === 'push1' ? -1 : state === 'push2' ? 1 : 0;
  // The vendor, behind the cart's handle.
  const lean = state === 'push1' || state === 'push2' ? -2 : 0;
  g.poly([[38 + lean, 9], [32 + lean, 15], [45 + lean, 15]], 'h'); // nón lá
  g.hline(32 + lean, 45 + lean, 15, 'k');
  g.rect(35 + lean, 16, 7, 3, 's'); // face in the hat's shade
  g.rect(34 + lean, 19, 9, 15, 'g'); // áo bà ba
  g.rect(35, 34, 8, 16, 'b').vline(38, 40, 49, 'c'); // trousers
  g.hline(33, 39, 51, 'k').hline(40, 45, 51, 'k');
  if (state === 'hit') {
    // Hands on hips, then one up, shouting.
    g.line(42 + lean, 20, 45, 10, 'g').line(43 + lean, 21, 45, 12, 'g').rect(44, 8, 2, 3, 'g');
    g.line(34 + lean, 21, 31, 27, 'g');
    g.line(31, 17, 29, 16, 'k').line(31, 19, 28, 19, 'k');
  } else g.line(34 + lean, 21, 37, 30, 'g').line(35 + lean, 21, 37, 31, 'g');

  const c = new Grid(46, 52);
  // Wheels.
  c.oval(7, 42, 10, 10, 'k').oval(9, 44, 6, 6, 'g').rect(11, 46, 2, 2, 'k');
  c.oval(25, 42, 10, 10, 'k').oval(27, 44, 6, 6, 'g').rect(29, 46, 2, 2, 'k');
  // The cabinet with its two doors; the counter.
  c.rect(6, 29, 30, 16, 'b');
  c.box(8, 31, 12, 11, 'c').box(22, 31, 12, 11, 'c');
  c.rect(17, 35, 2, 2, 'k').rect(23, 35, 2, 2, 'k');
  c.vline(7, 30, 43, 'h');
  c.rect(5, 27, 32, 2, 'h').hline(5, 36, 29, 'k');
  // The glass case, with loaves inside and a sign strip.
  c.rect(7, 13, 28, 14, 'g').box(7, 13, 28, 14, 'k');
  c.rect(8, 14, 26, 3, 'l').hline(10, 13, 15, 'k').hline(15, 17, 15, 'k').hline(19, 24, 15, 'k').hline(26, 31, 15, 'k');
  c.vline(7, 17, 26, 'k').hline(8, 33, 17, 'k');
  for (const [x, y] of [[9, 21], [18, 20], [26, 21], [13, 23], [22, 23]] as const) {
    c.oval(x, y, 9, 4, 'h').hline(x + 2, x + 6, y, 'g');
    c.set(x + 3, y + 1, 'c').set(x + 5, y + 2, 'c');
  }
  // The tin roof on two poles.
  c.vline(9, 9, 12, 'k').vline(32, 9, 12, 'k');
  c.poly([[2, 9], [4, 6], [37, 6], [39, 9]], 'b');
  c.hline(4, 37, 6, 'h');
  for (let x = 5; x < 37; x += 3) c.vline(x, 7, 9, 'c');
  // The push handle.
  c.line(36, 31, 41, 28, 'k').line(36, 32, 41, 29, 'k');
  g.blit(shear(c, () => shake), 0, 0);
  return g;
}

// ── the falling flower pot ──────────────────────────────────────────────────

/**
 * The house the flower pot falls from: a façade with a balcony whose top rail is 118 px above the
 * ground (where the pot sits). 70×206, pivot (28, 206): the falling pot's 14 px box starts at
 * column 28, so it sits on the rail above column 35.
 */
export function balconyFacade(): Grid {
  const g = new Grid(70, 206);
  const B = 205;
  const rail = B - 117; // 118 px up
  g.rect(0, 0, 70, 206, 'w').vline(0, 0, B, 'e').vline(69, 0, B, 'e');
  // Ground floor: an awning, the shop's rolling shutter pulled down (light, so the pot's shadow
  // shows on the road in front of it).
  g.rect(6, 146, 58, 4, 'r').hline(6, 63, 150, 'e');
  for (let x = 8; x < 63; x += 3) g.vline(x, 146, 149, 'f');
  g.rect(10, 158, 50, 48, 'v').box(10, 155, 50, 4, 'e');
  for (let y = 160; y < B; y += 2) g.hline(11, 58, y, 'f');
  g.rect(31, B - 3, 8, 2, 'e');
  g.vline(10, 155, B, 'e').vline(59, 155, B, 'e');
  // First floor: the balcony slab, its railing, the glass door behind.
  g.rect(14, rail - 22, 42, 32, 'n').box(14, rail - 22, 42, 33, 'e').vline(28, rail - 21, rail + 9, 'f').vline(42, rail - 21, rail + 9, 'f');
  g.rect(6, rail, 58, 12, 'w');
  g.rect(5, rail, 60, 2, 'e');
  for (let x = 7; x < 64; x += 3) g.vline(x, rail + 2, rail + 11, 'f');
  g.rect(4, rail + 12, 62, 3, 'e');
  g.hline(0, 69, rail + 22, 'e');
  // A plant that stays put, at the other end of the rail.
  g.oval(9, rail - 9, 8, 7, 'e').oval(10, rail - 8, 6, 5, 'n').rect(10, rail - 3, 6, 3, 'e');
  // An air-con unit beside the door; the roof with its parapet and water tank.
  g.rect(57, rail - 18, 10, 8, 'v').box(57, rail - 18, 10, 8, 'e').ring(59, rail - 17, 6, 6, 'f');
  roof(g, 48, 8);
  return g;
}

/** The pot that falls: 18×22, pivot (9, 22) at its bottom-centre. */
export function fallpot(state: 'idle' | 'wobble1' | 'wobble2' | 'fall' | 'shards'): Grid {
  const g = new Grid(18, 22);
  if (state === 'shards') {
    return g.stamp(0, 14, [
      '......bbb.........',
      '....bbhbbb........',
      '...bhbbbsbb.......',
      '..bbbbcbbsb...b...',
      'b..mmbbbbbmm..bb..',
      'bb.mmmmmmmmmm.hb..',
      'bhbmmmmmmmmmmmbbb.',
      '.b.bb.mmmmmm..bb..',
    ]);
  }
  const p = Grid.from([
    '......b...b.......',
    '....b.bb.bhb......',
    '...bhbbhbhhbb.....',
    '..bhhbbbbbbcbb....',
    '..bhbcbbbbbbsb....',
    '.bbbbbbbcbbssb....',
    '..bhbbbbbbbsb.....',
    '...bbcbbbbsbb.....',
    '....bbbbbbbb......',
    '..bbbbbbbbbbbb....',
    '..bhhhhhhhhhsb....',
    '..kkkkkkkkkkkk....',
    '...bhgbbbbbsb.....',
    '...bhgbbbbbsb.....',
    '...cccccccccc.....',
    '....bhbbbbsb......',
    '....bhbbbbsb......',
    '.....bbbbbb.......',
  ]);
  const placed = new Grid(18, 22);
  placed.blit(p, 2, 4);
  if (state === 'idle') return placed;
  if (state === 'wobble1') return shear(placed, (y) => (y < 12 ? -1 : 0));
  if (state === 'wobble2') return shear(placed, (y) => (y < 12 ? 1 : 0));
  // Falling: tipped over, soil spilling out of the top.
  const tipped = shear(placed, (y) => (21 - y) * 0.45 - 3);
  tipped.set(15, 1, 'm').set(13, 0, 'm').set(16, 3, 'm');
  return tipped;
}

/** The pot's shadow on the road, growing as it falls (s1 → s4). 24×5, pivot (12, 3). */
export function shadow(size: 1 | 2 | 3 | 4): Grid {
  const g = new Grid(24, 5);
  const w = [6, 11, 16, 22][size - 1]!;
  const h = [2, 3, 3, 4][size - 1]!;
  g.oval(12 - Math.floor(w / 2), 4 - h, w, h + 1, (['h', 'b', 'k', 'k'] as const)[size - 1]!);
  return g;
}

// ── round end, alley mouth ──────────────────────────────────────────────────

/** A chequered strip painted across the lane where a round ends. 12×5, its top row on the ground line. */
export function roundEnd(): Grid {
  const g = new Grid(12, 5);
  g.hline(0, 11, 0, 'k');
  for (let y = 1; y < 5; y++) for (let x = 0; x < 12; x++) g.set(x, y, (Math.floor(x / 3) + Math.floor((y - 1) / 2)) % 2 ? 'l' : 'k');
  return g;
}

/**
 * The mouth of the alley, the finish line: the last house on the corner, the hẻm's sign on it, a
 * street lamp leaning out over the gap, and nothing beyond but the light from the big road.
 * 100×206, pivot (84, 206): column 84 is the finish line. Background tones.
 */
export function mouth(): Grid {
  const g = new Grid(100, 206);
  const B = 205;
  // The corner house: front, then a sliver of its side wall turning away.
  g.rect(0, 20, 76, 186, 'z').vline(0, 20, B, 'e').vline(75, 20, B, 'e');
  g.rect(76, 24, 6, 182, 'N').vline(81, 24, B, 'e');
  g.hline(0, 81, 20, 'e').rect(-1, 16, 84, 4, 'r').hline(-1, 82, 15, 'e');
  // Ground floor: a corner shop (tạp hóa), open, stock on shelves; a sign board over it.
  g.rect(6, 128, 64, 10, 'v').box(6, 128, 64, 10, 'e');
  for (let x = 10; x < 64; x += 7) g.hline(x, x + 3, 132 + (x % 2), 'f');
  g.rect(8, 142, 60, 64, 'N').vline(8, 142, B, 'e').vline(67, 142, B, 'e');
  for (let y = 150; y < B; y += 9) {
    g.hline(9, 66, y, 'e');
    for (let x = 11; x < 65; x += 5) g.rect(x, y - 4, 3, 4, 'f');
  }
  // First floor: balcony, door, AC; second floor: windows.
  g.hline(0, 75, 118, 'e').hline(0, 75, 119, 'e');
  g.rect(12, 72, 40, 44, 'n').box(12, 72, 40, 45, 'e').vline(32, 73, 115, 'f');
  g.rect(4, 102, 68, 14, 'z').hline(3, 72, 102, 'e').hline(3, 72, 116, 'e');
  for (let x = 5; x < 72; x += 3) g.vline(x, 103, 115, 'f');
  g.rect(56, 82, 13, 9, 'v').box(56, 82, 13, 9, 'e').ring(59, 83, 7, 7, 'f');
  g.hline(0, 75, 64, 'e').hline(0, 75, 65, 'e');
  for (const x of [8, 42]) {
    g.rect(x, 30, 24, 26, 'n').box(x, 30, 24, 26, 'e');
    for (let xx = x + 2; xx < x + 23; xx += 2) g.vline(xx, 31, 54, 'f');
  }
  // The alley's sign on the corner: HẺM, in little capitals (the hook over the E is the hỏi mark).
  g.rect(66, 94, 21, 13, 'k');
  g.stamp(69, 96, ['....ll.......', '.....l.......', 'l.l.....l...l', 'l.l.lll.ll.ll', 'lll.l...l.l.l', 'l.l.ll..l...l', 'l.l.lll.l...l']);
  g.hline(69, 83, 104, 'l');
  // The street lamp: a pole at the corner, an arm out over the gap, the lamp lit.
  g.rect(82, 34, 3, 172, 'P');
  g.line(84, 36, 94, 32, 'P').line(84, 37, 94, 33, 'P');
  g.rect(92, 34, 6, 3, 'k').rect(93, 37, 4, 2, 'l');
  // The tangle of cables ends here, tied off on the corner.
  for (let i = 0; i < 5; i++) g.sag(0, 6 + i * 3, 82, 40 + i, 6 + i * 3, 'p');
  g.ring(76, 38, 8, 10, 'p');
  return g;
}
