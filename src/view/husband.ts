// The husband's sprite sheet (art/husband.art): which animations each pose plays, where he holds
// the chicken, and where his head is in every frame (for anything that points at him).
// In round 10 he's red in the face: the same frames recoloured, husband-red/* (the sheet's
// `recolour red` line), so every lookup here takes either name.

import type { HusbandPose } from './placeholders.ts';

/** The simulation's poses, plus lying on a caught chicken and yelling "VÀNG ƠI!" on the run. */
export type HusbandShow = HusbandPose | 'pin' | 'yell';

/** The animations each pose plays, one after another (the last one loops or holds). */
export const HUSBAND_ANIMS: Record<HusbandShow, readonly string[]> = {
  idle: ['husband/idle'],
  walk: ['husband/walk'],
  burp: ['husband/burp'],
  run: ['husband/run'],
  yell: ['husband/yell'],
  crouch: ['husband/crouch'],
  dash: ['husband/dash'],
  dive: ['husband/dive'],
  slide: ['husband/slide'],
  down: ['husband/down'],
  pin: ['husband/pin'],
  getup: ['husband/getup'],
  grab: ['husband/grab', 'husband/hold'],
};

/** The red-faced copy of an animation key ('husband/run' → 'husband-red/run'). */
export const redAnim = (key: string): string => key.replace(/^husband\//, 'husband-red/');

/** The animations a pose plays, red in the face or not. */
export const husbandAnims = (pose: HusbandShow, red = false): readonly string[] => (red ? HUSBAND_ANIMS[pose].map(redAnim) : HUSBAND_ANIMS[pose]);

/** A frame's name in his sheet ('husband/run3' or 'husband-red/run3' → 'run3'). */
const frameOf = (frame: string): string => frame.replace(/^husband(-red)?\//, '');

/** His frames' origin (the sheet's pivot). */
export const HUSBAND_ORIGIN = { x: 36, y: 64 };
/** His near fist in the grab2 and hold frames. */
export const HUSBAND_FIST = { x: 50, y: 26 };
/**
 * Where the chicken's origin goes when it hangs from his fist, from his. The chicken's feet are at
 * (16,0) in its grabbed frames (origin 18,31), drawn a pixel above the fist's centre so the fist
 * shows round them. The chicken is drawn in front of him (his belly would hide it).
 */
export const HUSBAND_HANG = {
  x: HUSBAND_FIST.x - HUSBAND_ORIGIN.x - 16 + 18,
  y: HUSBAND_FIST.y - HUSBAND_ORIGIN.y - 1 + 31,
};

/** True in the frames where he has the chicken up in his fist. */
export const holdsChicken = (frame: string): boolean => frameOf(frame) === 'grab2' || frameOf(frame).startsWith('hold');

/**
 * The top of his head (its middle, and the top row of hair) in each frame, from his origin.
 * Measured from art/husband.art; tests/unit/husband-art.test.ts checks it still matches the art.
 */
export const HUSBAND_HEAD: Readonly<Record<string, readonly [number, number]>> = {
  idle1: [1, -59], idle2: [1, -58],
  walk1: [-1, -58], walk2: [-1, -60], walk3: [-1, -59], walk4: [-1, -58], walk5: [-1, -60], walk6: [-1, -59],
  drink1: [-3, -59], drink2: [-5, -59], burp1: [-4, -59], burp2: [-5, -60],
  run1: [5, -58], run2: [5, -57], run3: [5, -60], run4: [5, -58], run5: [5, -57], run6: [5, -60],
  yell1: [5, -58], yell2: [5, -57], yell3: [5, -60], yell4: [5, -58], yell5: [5, -57], yell6: [5, -60],
  crouch1: [10, -50], crouch2: [10, -50], dash1: [15, -45], dash2: [15, -46],
  dive1: [18, -25], dive2: [18, -24], slide1: [20, -16], slide2: [20, -16],
  down1: [20, -16], down2: [20, -16], pin1: [20, -16], pin2: [20, -16],
  getup1: [16, -31], getup2: [9, -49], getup3: [6, -54],
  grab1: [13, -51], grab2: [1, -59], hold1: [-2, -59], hold2: [-2, -58],
};

/** Where his head is, given the frame he's showing ('husband/run3', 'husband-red/run3') and where the sprite is. */
export function husbandHeadAt(frame: string, x: number, y: number, flip = false): { x: number; y: number } {
  const [dx, dy] = HUSBAND_HEAD[frameOf(frame)] ?? [1, -59];
  return { x: x + (flip ? -dx : dx), y: y + dy };
}
