// The grey world's sheets (art/*.art, installed by scripts/art/world/install.ts) against what the
// game draws with them (src/view/world.ts, src/view/ending.ts) and the hitboxes the simulation
// uses (src/sim/obstacles.ts). The design's fair-death rule: a drawing may be a little bigger
// than its hitbox, never smaller, so nothing kills you while looking clear.
import { describe, expect, it } from 'vitest';
import { loadSheets } from '../../scripts/art/build.ts';
import type { SheetDef } from '../../scripts/art/parse.ts';
import { KINDS, OBSTACLE_KINDS, type ObstacleKind } from '../../src/sim/obstacles.ts';
import { getCourse } from '../../src/rounds/index.ts';

const sheets = new Map((await loadSheets()).map((s) => [s.name, s]));
const sheet = (name: string) => {
  const s = sheets.get(name);
  if (!s) throw new Error(`no sheet art/${name}.art`);
  return s;
};

/** The frames each obstacle kind is drawn with (src/view/world.ts). */
const FRAMES: Record<ObstacleKind, string[]> = {
  stool: ['idle', 'hit', 'wreck'],
  pot: ['idle', 'hit', 'wreck'],
  parked: ['idle', 'hit', 'wreck'],
  pothole: ['idle', 'hit', 'wreck'],
  wires: ['hit'],
  clothesline: ['hit'],
  moto: ['inside', 'out', 'hit', 'wreck'],
  cart: ['idle', 'hit', 'gone', 'wreck'],
  fallpot: ['idle', 'fall', 'shards'],
};
const ANIMS: Partial<Record<ObstacleKind, string>> = { wires: 'sway', clothesline: 'sway', cart: 'push', fallpot: 'wobble' };

/** Everything else the street and the ending draw. */
const SCENERY: Record<string, string[]> = {
  houses: ['strip'],
  ground: ['tile'],
  cloud: ['idle'],
  stars: ['idle'],
  moon: ['idle'],
  bush: ['idle', 'rustle1'],
  roundend: ['idle'],
  mouth: ['idle'],
  gate: ['closed', 'open1', 'open2', 'open'],
  balcony: ['idle'],
  'fallpot-shadow': ['s1', 's2', 's3', 's4'],
  road: ['dawn'],
  nest: ['colour', 'grey'],
  truck: ['idle'],
};

/** Every obstacle in the course, by kind and width. */
const used = new Map<string, { kind: ObstacleKind; w: number }>();
for (const r of getCourse()) {
  for (const o of r.obstacles) {
    const w = o.w ?? KINDS[o.kind].w;
    used.set(`${o.kind}/${w}`, { kind: o.kind, w });
  }
}
const sheetName = (kind: ObstacleKind, w: number) => (w === KINDS[kind].w ? kind : `${kind}-w${w}`);

/** The opaque pixels' bounds, from the pivot (y up = negative). */
function bounds(s: SheetDef, frame: string, rows?: (y: number) => boolean) {
  const f = s.frames.find((fr) => fr.name === frame)!;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  f.pixels.forEach((ch, i) => {
    const x = (i % s.width) - s.pivotX;
    const y = Math.floor(i / s.width) - s.pivotY;
    if (ch === '.' || (rows && !rows(y))) return;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  });
  return { x0, x1, y0, y1 };
}

describe('the grey world sheets', () => {
  it('draws every obstacle of every round, at its width, in each state', () => {
    for (const { kind, w } of used.values()) {
      const s = sheet(sheetName(kind, w));
      const names = s.frames.map((f) => f.name);
      for (const f of FRAMES[kind]) expect(names, `${s.name}/${f}`).toContain(f);
      const anim = ANIMS[kind];
      if (anim) expect(s.anims.map((a) => a.name), `${s.name}/${anim}`).toContain(anim);
    }
    // And the course uses every kind.
    expect(new Set([...used.values()].map((u) => u.kind))).toEqual(new Set(OBSTACLE_KINDS));
  });

  it('has the street and the ending', () => {
    for (const [name, frames] of Object.entries(SCENERY)) {
      const names = sheet(name).frames.map((f) => f.name);
      for (const f of frames) expect(names, `${name}/${f}`).toContain(f);
    }
    expect(sheet('bush').anims.map((a) => a.name)).toContain('rustle');
  });

  it('covers every hitbox on the ground: at least as wide and as tall, never smaller', () => {
    // Drawn with the pivot at the hitbox's bottom-left corner.
    const solid: Array<[ObstacleKind, string]> = [['stool', 'idle'], ['pot', 'idle'], ['parked', 'idle'], ['moto', 'out'], ['cart', 'idle']];
    for (const [kind, frame] of solid) {
      const { w, h } = KINDS[kind];
      const b = bounds(sheet(kind), frame);
      expect(b.x0, `${kind} left`).toBeLessThanOrEqual(0);
      expect(b.x1, `${kind} right`).toBeGreaterThanOrEqual(w - 1);
      expect(b.y0, `${kind} top`).toBeLessThanOrEqual(-h);
      expect(b.y1, `${kind} bottom`).toBe(-1);
    }
  });

  it('hangs the wires and the washing down to the top of their hitbox, across all of it', () => {
    for (const { kind, w } of used.values()) {
      if (kind !== 'wires' && kind !== 'clothesline') continue;
      const s = sheet(sheetName(kind, w));
      for (const frame of ['idle', 'sway1', 'sway2', 'hit']) {
        // The pivot is the hitbox's bottom-left corner (18 px up): its lowest row is the one above.
        const all = bounds(s, frame);
        expect(all.y1, `${s.name}/${frame} bottom`).toBe(-1);
        // Down at chicken height (the last 4 rows, where a standing chicken's head goes) it spans
        // the hitbox. Up to 4 px in at an end is all right (the shirt narrows under its sleeves,
        // and swings a pixel): the chicken's beak reaches further ahead than its own hitbox, so
        // you see it touch first.
        const low = bounds(s, frame, (y) => y >= -4);
        expect(low.x0, `${s.name}/${frame} left`).toBeLessThanOrEqual(4);
        expect(low.x1, `${s.name}/${frame} right`).toBeGreaterThanOrEqual(w - 1 - 4);
        expect(low.x1, `${s.name}/${frame} right`).toBeLessThanOrEqual(w + 2);
      }
    }
  });

  it('opens each pothole as wide as its hitbox', () => {
    for (const { kind, w } of used.values()) {
      if (kind !== 'pothole') continue;
      const s = sheet(sheetName(kind, w));
      // Row 0 from the pivot is the ground line: the hole breaks it from the hitbox's left edge
      // to its right one.
      const b = bounds(s, 'idle', (y) => y === 0);
      expect(b.x0, `${s.name} left`).toBeLessThanOrEqual(0);
      expect(b.x1, `${s.name} right`).toBeGreaterThanOrEqual(w - 1);
    }
  });

  it('grows the falling pot’s shadow as wide as its hitbox before it comes down', () => {
    // The shadow is the warning that says where not to be; drawn centred on the hitbox.
    const { w } = KINDS.fallpot;
    const b = bounds(sheet('fallpot-shadow'), 's4');
    expect(b.x0).toBeLessThanOrEqual(-w / 2);
    expect(b.x1).toBeGreaterThanOrEqual(w / 2 - 1);
  });

  it('ends the houses where the alley’s mouth ends: 16 px past the finish line', () => {
    const mouth = sheet('mouth');
    expect(mouth.width - mouth.pivotX).toBe(16); // MOUTH_PAST in src/view/world.ts
  });
});
