// Stand-ins drawn in code for everything that has no pixel art yet (Phase 3 replaces them): the
// husband, Cậu Vàng, bushes, the truck, the nest of eggs and the three dishes on the death cards.
// Simple boxes with just enough shape to read: his belly and green bottle, the dog's tail and
// glinting eyes. Each function draws at the feet (x, y) in whatever coordinates `g` uses.

import type Phaser from 'phaser';
import { COLORS } from '../config.ts';

type G = Phaser.GameObjects.Graphics;

/** Characters keep their colours at night (they're drawn on the front camera). */
export const PC = {
  skin: 0xc68a5c,
  skinDark: 0x9a6440,
  shorts: 0x3d5a80,
  hair: 0x2a1f24,
  bottle: 0x2f8f46,
  bottleHi: 0x8fdc9c,
  dog: 0xe0a93a,
  dogDark: 0xa8761e,
  mouth: 0x8a1c1c,
  glint: 0xfff6b0,
  red: 0xd8312b,
  gold: 0xf2c246,
  roast: 0xa0522d,
  roastDark: 0x6e3518,
  nest: 0x8a5a2b,
  egg: 0xf3ead8,
  white: 0xffffff,
} as const;

export type HusbandPose = 'walk' | 'run' | 'idle' | 'burp' | 'crouch' | 'dash' | 'dive' | 'slide' | 'down' | 'getup' | 'grab';

/**
 * The husband: shirtless, beer belly, a plain green bottle. Faces right (flip for left).
 * @param h height off the ground (his leap)
 * @param time seconds, for the walk cycle and the stars
 * @param ko stars spin over his head while he's down
 */
export function drawHusband(g: G, x: number, y: number, pose: HusbandPose, time: number, opts: { flip?: boolean; h?: number; ko?: boolean } = {}) {
  const f = opts.flip ? -1 : 1;
  // Mirror-aware rect: dx is from his centre line, measured forward.
  const rect = (dx: number, dy: number, w: number, hh: number) => g.fillRect(f > 0 ? x + dx : x - dx - w, y + dy, w, hh);
  const ellipse = (dx: number, dy: number, w: number, hh: number) => g.fillEllipse(x + f * dx, y + dy, w, hh);

  if (pose === 'dive' || pose === 'slide' || pose === 'down') {
    // Flat out, belly first: head in front, legs behind.
    const lift = pose === 'dive' ? Math.round(opts.h ?? 0) : 0;
    const top = -13 - lift;
    g.fillStyle(PC.shorts);
    rect(-18, top + 2, 10, 8);
    g.fillStyle(PC.skin);
    rect(-26, top + 4, 9, 5); // legs
    rect(-8, top, 20, 11); // chest
    ellipse(0, top + 9, 26, 10); // belly underneath
    rect(12, top - 1, 10, 10); // head
    g.fillStyle(PC.hair);
    rect(19, top - 1, 3, 10);
    g.fillStyle(PC.skinDark);
    if (pose === 'down') rect(14, top + 4, 2, 1); // a closed eye
    else rect(16, top + 3, 2, 2);
    g.fillStyle(PC.hair);
    rect(-29, top + 4, 3, 5); // flip-flops
    // Arms out front with the bottle (still holding it, of course).
    g.fillStyle(PC.skin);
    rect(20, top + 7, 8, 3);
    g.fillStyle(PC.bottle);
    rect(26, top + 5, 9, 4);
    rect(35, top + 6, 3, 2);
    if (pose === 'slide') {
      // Dust kicked up behind.
      g.fillStyle(COLORS.mid);
      const k = Math.floor(time * 20) % 3;
      g.fillCircle(x - f * (30 + k * 3), y - 3 - k, 3 - k * 0.6).fillCircle(x - f * (36 + k * 2), y - 5, 2);
    }
    if (pose === 'down') {
      // Stars around his head.
      for (let i = 0; i < 3; i++) {
        const a = time * 6 + (i * Math.PI * 2) / 3;
        g.fillStyle(i === 0 && opts.ko ? PC.red : PC.gold);
        g.fillRect(Math.round(x + f * 17 + Math.cos(a) * 9), Math.round(y + top - 6 + Math.sin(a) * 3), 2, 2);
      }
    }
    return;
  }

  const lean = pose === 'crouch' ? 7 : pose === 'dash' ? 9 : 0;
  const running = pose === 'run' || pose === 'dash';
  const walking = pose === 'walk';
  const phase = running ? Math.sin(time * 20) : walking ? Math.sin(time * 8) : 0;
  const bob = running || walking ? Math.round(Math.abs(phase) * (running ? 2 : 1)) : 0;

  // Legs (bent and spread when crouching, folded under him when getting up). The body sits on
  // them, so it sinks as they bend (y grows downwards).
  g.fillStyle(PC.skin);
  let sink: number;
  if (pose === 'getup') {
    rect(-9, -8, 16, 6);
    sink = 6;
  } else {
    const legH = pose === 'crouch' ? 7 : 14;
    sink = 14 - legH;
    const spread = pose === 'crouch' ? 3 : 0;
    rect(-6 - spread + Math.round(phase * 4), -legH, 5, legH);
    rect(1 + spread - Math.round(phase * 4), -legH, 5, legH);
    g.fillStyle(PC.hair);
    rect(-7 - spread + Math.round(phase * 4), -2, 7, 2);
    rect(spread - Math.round(phase * 4), -2, 7, 2);
  }
  const top = sink - bob;
  // Shorts, torso, belly.
  g.fillStyle(PC.shorts);
  rect(-8 + Math.round(lean / 3), top - 22, 16, 9);
  g.fillStyle(PC.skin);
  rect(-8 + lean, top - 42, 15, 21);
  ellipse(6 + lean, top - 27, 20, 18);
  g.fillStyle(PC.skinDark);
  rect(9 + lean, top - 27, 1, 1); // navel
  // Head (thrown back for the burp).
  const back = pose === 'burp' ? -3 : 0;
  const hx = -5 + lean + back;
  const hy = top - 55 + (pose === 'burp' ? 1 : 0);
  g.fillStyle(PC.skin);
  rect(hx, hy, 12, 13);
  g.fillStyle(PC.hair);
  rect(hx, hy, 12, 3);
  rect(hx, hy + 3, 3, 4);
  g.fillStyle(PC.skinDark);
  rect(hx + 8, hy + (pose === 'burp' ? 4 : 5), 2, 2); // eye
  rect(hx + 7, hy + 9, 5, 1); // moustache
  if (pose === 'burp') {
    g.fillStyle(PC.mouth);
    rect(hx + 9, hy + 10, 3, 2);
  }

  // Arm and bottle: swinging, raised to drink, held out to grab, or fists on the ground.
  g.fillStyle(PC.skin);
  if (pose === 'burp') {
    rect(-2 + lean, top - 44, 4, 6);
    rect(0 + lean, top - 50, 9, 3);
    g.fillStyle(PC.bottle);
    rect(5 + lean, top - 57, 4, 9);
    g.fillStyle(PC.bottleHi);
    rect(6 + lean, top - 55, 1, 3);
  } else if (pose === 'grab') {
    rect(4 + lean, top - 50, 4, 12); // arm up, fist at (8, -50)
    g.fillStyle(PC.bottle);
    rect(-12, top - 30, 4, 10);
    rect(-11, top - 33, 2, 3);
  } else if (pose === 'getup') {
    rect(6 + lean, top - 24, 4, 16);
  } else {
    const swing = Math.round(phase * 5);
    rect(-3 + lean + swing, top - 40, 4, 12);
    g.fillStyle(PC.bottle);
    rect(-4 + lean + swing, top - 30, 5, 11);
    rect(-3 + lean + swing, top - 33, 3, 3);
    g.fillStyle(PC.bottleHi);
    rect(-3 + lean + swing, top - 28, 1, 4);
  }

}

/** The top of the husband's head as drawn (where a speech bubble points), from drawHusband's numbers. */
export function husbandHead(x: number, y: number, pose: HusbandPose, opts: { flip?: boolean; h?: number } = {}): { x: number; y: number } {
  const f = opts.flip ? -1 : 1;
  if (pose === 'dive' || pose === 'slide' || pose === 'down') {
    const lift = pose === 'dive' ? Math.round(opts.h ?? 0) : 0;
    return { x: x + f * 17, y: y - 14 - lift };
  }
  const sink = pose === 'getup' ? 6 : pose === 'crouch' ? 7 : 0;
  const lean = pose === 'crouch' ? 7 : pose === 'dash' ? 9 : 0;
  return { x: x + f * (1 + lean), y: y + sink - 55 };
}

/** The top of Cậu Vàng's head (or of his bush) as drawn, from drawDog's numbers. */
export function dogHead(x: number, y: number, pose: DogPose, h = 0): { x: number; y: number } {
  switch (pose) {
    case 'tail':
    case 'eyes':
      return { x, y: y - 28 }; // the top of the bush
    case 'leap':
      return { x: x - 13, y: y - h - 30 };
    case 'run':
      return { x: x - 14, y: y - 26 };
    case 'heap':
      return { x: x - 15, y: y - 12 };
    case 'sit':
      return { x: x - 6, y: y - 29 };
  }
}

/** Where the husband's raised fist is in the 'grab' pose, from his feet (facing right). */
export const HUSBAND_FIST = { x: 8, y: -50 };

export type DogPose = 'tail' | 'eyes' | 'leap' | 'run' | 'heap' | 'sit';

/**
 * Cậu Vàng, facing left (he comes at you from the front). `y` is the ground; `h` is his
 * underside's height in the leap.
 */
export function drawDog(g: G, x: number, y: number, pose: DogPose, time: number, h = 0) {
  switch (pose) {
    case 'tail': {
      // Just his tail, poking out of the right side of the bush, wagging slowly.
      const wag = Math.round(Math.sin(time * 4) * 2);
      g.fillStyle(PC.dog).fillRect(x + 13, y - 10, 5, 3).fillRect(x + 17, y - 15 + wag, 3, 6);
      g.fillStyle(PC.dogDark).fillRect(x + 18, y - 16 + wag, 2, 2);
      return;
    }
    case 'eyes': {
      // The bush rustles, and two eyes glint in the dark.
      const wag = Math.round(Math.sin(time * 18) * 3);
      g.fillStyle(PC.dog).fillRect(x + 13, y - 10, 5, 3).fillRect(x + 17, y - 15 + wag, 3, 6);
      if (Math.floor(time * 5) % 5 !== 0) {
        g.fillStyle(PC.glint).fillRect(x - 8, y - 15, 2, 2).fillRect(x - 3, y - 15, 2, 2);
        g.fillStyle(PC.white).fillRect(x - 8, y - 15, 1, 1).fillRect(x - 3, y - 15, 1, 1);
      }
      return;
    }
    case 'leap': {
      // Flying at you mouth first, legs out: underside at h, about 30 px of dog above it.
      const b = y - h;
      g.fillStyle(PC.dog);
      g.fillRect(x - 8, b - 16, 24, 12); // body
      g.fillRect(x - 20, b - 26, 13, 12); // head
      g.fillRect(x - 15, b - 30, 4, 5); // ear
      g.fillRect(x + 14, b - 22, 3, 8); // tail up
      g.fillRect(x - 16, b - 6, 8, 3).fillRect(x - 22, b - 8, 6, 3); // front legs reaching
      g.fillRect(x + 10, b - 5, 9, 3).fillRect(x + 17, b - 3, 5, 3); // hind legs
      g.fillStyle(PC.dogDark).fillRect(x - 8, b - 16, 24, 2);
      g.fillStyle(PC.mouth).fillRect(x - 21, b - 18, 9, 4); // jaws open
      g.fillStyle(PC.white).fillRect(x - 20, b - 18, 2, 1).fillRect(x - 16, b - 18, 2, 1).fillRect(x - 19, b - 15, 2, 1);
      g.fillStyle(PC.hair).fillRect(x - 21, b - 23, 2, 2).fillRect(x - 15, b - 24, 2, 2); // nose, eye
      return;
    }
    case 'run': {
      const k = Math.sin(time * 26);
      g.fillStyle(PC.dog);
      g.fillRect(x - 10, y - 16, 22, 9);
      g.fillRect(x - 20, y - 22, 11, 10);
      g.fillRect(x - 14, y - 26, 4, 4);
      g.fillRect(x + 12, y - 19, 6, 3);
      g.fillRect(x - 8 + Math.round(k * 4), y - 7, 3, 7).fillRect(x + 6 - Math.round(k * 4), y - 7, 3, 7);
      g.fillStyle(PC.hair).fillRect(x - 21, y - 19, 2, 2).fillRect(x - 15, y - 20, 2, 2);
      return;
    }
    case 'heap': {
      // Sprawled on top of the husband, seeing stars too.
      g.fillStyle(PC.dog);
      g.fillRect(x - 12, y - 8, 24, 8);
      g.fillRect(x - 20, y - 10, 10, 8);
      g.fillRect(x + 12, y - 5, 7, 3);
      g.fillStyle(PC.hair).fillRect(x - 18, y - 7, 2, 1).fillRect(x - 15, y - 7, 2, 1);
      for (let i = 0; i < 2; i++) {
        const a = -time * 7 + i * Math.PI;
        g.fillStyle(PC.gold).fillRect(Math.round(x - 15 + Math.cos(a) * 7), Math.round(y - 15 + Math.sin(a) * 2), 2, 2);
      }
      return;
    }
    case 'sit': {
      // Sitting proudly (the death card).
      g.fillStyle(PC.dog);
      g.fillRect(x - 6, y - 14, 14, 14); // body
      g.fillRect(x - 12, y - 25, 12, 11); // head up
      g.fillRect(x - 7, y - 29, 4, 5);
      g.fillRect(x + 8, y - 6, 6, 3).fillRect(x + 12, y - 11, 3, 6); // tail
      g.fillStyle(PC.dogDark).fillRect(x - 8, y - 4, 4, 4);
      g.fillStyle(PC.hair).fillRect(x - 13, y - 21, 2, 2).fillRect(x - 8, y - 22, 2, 2);
      g.fillStyle(PC.mouth).fillRect(x - 11, y - 16, 4, 2);
      return;
    }
  }
}

/** A bush on the kerb (world scenery: grey, inverted at night). Decoys and the real one match. */
export function drawBush(g: G, x: number, y: number, wobble = 0) {
  g.fillStyle(COLORS.ink);
  g.fillCircle(x - 11 + wobble, y - 9, 10).fillCircle(x + wobble, y - 15, 12).fillCircle(x + 11 + wobble, y - 9, 10);
  g.fillRect(x - 20, y - 6, 40, 6);
  g.fillStyle(COLORS.mid);
  g.fillCircle(x - 11 + wobble, y - 9, 8).fillCircle(x + wobble, y - 15, 10).fillCircle(x + 11 + wobble, y - 9, 8);
  g.fillRect(x - 18, y - 5, 36, 5);
  g.fillStyle(COLORS.light);
  g.fillRect(x - 6 + wobble, y - 21, 3, 2).fillRect(x + 6 + wobble, y - 14, 2, 2).fillRect(x - 14 + wobble, y - 11, 2, 2);
}

/** The truck, coming from the left (front on the right). About 150×74 px. */
export function drawTruck(g: G, x: number, y: number) {
  // Cargo box, cab, wheels, a headlight.
  g.fillStyle(0x6d6d6d).fillRect(x - 150, y - 74, 104, 62);
  g.fillStyle(0x5a5a5a).fillRect(x - 150, y - 74, 104, 4);
  g.fillStyle(0x8a8a8a).fillRect(x - 44, y - 56, 40, 44);
  g.fillStyle(0x8a8a8a).fillRect(x - 44, y - 56, 34, 4);
  g.fillStyle(0xbfd3e0).fillRect(x - 30, y - 50, 18, 14); // windscreen
  g.fillStyle(0x4a4a4a).fillRect(x - 150, y - 14, 146, 4);
  g.fillStyle(PC.glint).fillRect(x - 8, y - 28, 6, 6);
  g.fillStyle(0x222222);
  for (const wx of [-132, -100, -26]) g.fillCircle(x + wx, y - 8, 9);
  g.fillStyle(0x999999);
  for (const wx of [-132, -100, -26]) g.fillCircle(x + wx, y - 8, 3);
}

/** The nest with the eggs, on the far kerb. */
export function drawNest(g: G, x: number, y: number) {
  g.fillStyle(PC.egg).fillEllipse(x - 6, y - 8, 9, 11).fillEllipse(x + 4, y - 9, 9, 12).fillEllipse(x - 1, y - 11, 8, 10);
  g.fillStyle(PC.nest).fillEllipse(x, y - 4, 30, 10);
  g.fillStyle(0x6a4220);
  for (let i = -12; i <= 10; i += 5) g.fillRect(x + i, y - 6 + (i & 1), 4, 1);
}

export type Dish = 'luoc' | 'nuong' | 'vang';

/** The dish you became, for the death card: about 64×44 px around (x, y) = bottom centre. */
export function drawDish(g: G, x: number, y: number, dish: Dish, time: number) {
  if (dish === 'luoc') {
    // Gà luộc: a golden boiled chicken on a plate, a rose in its beak, offering-tray style.
    g.fillStyle(COLORS.ink).fillEllipse(x, y - 4, 64, 10);
    g.fillStyle(PC.white).fillEllipse(x, y - 5, 60, 8);
    g.fillStyle(PC.gold).fillEllipse(x - 2, y - 15, 36, 20);
    g.fillStyle(0xe0a030).fillEllipse(x - 2, y - 11, 34, 10);
    g.fillStyle(PC.gold).fillRect(x + 12, y - 28, 8, 10); // neck and head
    g.fillStyle(PC.red).fillRect(x + 13, y - 31, 6, 3); // comb
    g.fillStyle(0xe07a24).fillRect(x + 20, y - 25, 3, 2); // beak
    g.fillStyle(0x2f8f46).fillRect(x + 22, y - 24, 9, 1);
    g.fillStyle(PC.red).fillCircle(x + 32, y - 25, 3);
    // Steam.
    g.fillStyle(COLORS.mid);
    const k = Math.floor(time * 4) % 2;
    g.fillRect(x - 10 + k, y - 34, 1, 4).fillRect(x - 4 - k, y - 38, 1, 4).fillRect(x + 2 + k, y - 35, 1, 4);
  } else if (dish === 'nuong') {
    // Gà nướng: grilled, sitting next to his beer as mồi nhậu.
    g.fillStyle(0x3a3a3a).fillRect(x - 30, y - 12, 44, 3).fillRect(x - 26, y - 9, 2, 9).fillRect(x + 8, y - 9, 2, 9);
    g.fillStyle(PC.roast).fillEllipse(x - 8, y - 18, 34, 14);
    g.fillStyle(PC.roastDark);
    for (let i = -20; i < 8; i += 6) g.fillRect(x + i, y - 22, 2, 9);
    g.fillStyle(PC.roast).fillRect(x + 4, y - 28, 7, 8);
    g.fillStyle(PC.bottle).fillRect(x + 20, y - 30, 8, 26).fillRect(x + 22, y - 36, 4, 6);
    g.fillStyle(PC.bottleHi).fillRect(x + 22, y - 26, 1, 14);
    // Smoke.
    g.fillStyle(COLORS.mid);
    const k = Math.floor(time * 4) % 2;
    g.fillRect(x - 12 + k, y - 32, 2, 3).fillRect(x - 6 - k, y - 36, 2, 3);
  } else {
    // Đồ chơi của Cậu Vàng: a proud dog and a pile of feathers.
    const colours = [PC.red, 0xe4572e, PC.gold, 0x2a1f24, 0xe07a24];
    for (let i = 0; i < 14; i++) {
      g.fillStyle(colours[i % colours.length]!);
      g.fillRect(x - 30 + ((i * 7) % 22), y - 3 - ((i * 5) % 9), 4, 2);
    }
    drawDog(g, x + 14, y, 'sit', time);
  }
}
