// The camera. It follows the chicken with room ahead (smoothed), and keeps the pursuer in the
// picture: when she falls far behind, it holds her at the left edge and the chicken runs further
// right on screen, though never so far that less than MIN_AHEAD px of road shows ahead of it.
// (She can't fall further back than the leash, tuning.leashHits, so with the default tuning
// both always fit.) Pure, no Phaser, so the framing is unit tested.

import { GAME_WIDTH } from '../config.ts';
import type { Tuning } from '../sim/tuning.ts';

/** How far the auntie's run frames reach behind and ahead of her centre (px). */
export const AUNTIE_BACK = 18;
export const AUNTIE_REACH = 23;
/** Her back edge stays at least this far inside the left edge of the screen (px). */
export const KEEP_IN = 6;
/**
 * The camera always shows at least this much road ahead of the chicken's centre (px): more than
 * a motorbike's warning distance (190), so every warning starts on screen.
 */
export const MIN_AHEAD = 200;

/** Where the camera's left edge wants to be for the chicken alone. */
export function chickenFraming(chickenX: number, vx: number, t: Tuning): number {
  return chickenX + vx * t.cameraLookahead - t.cameraAnchor * GAME_WIDTH;
}

/**
 * One frame of camera movement.
 * @param camX the camera's left edge now (world px)
 * @param pursuerX where she is (during the Drop: where she'll land), or null to leave her out
 * @returns the new left edge
 */
export function stepCamera(camX: number, chickenX: number, vx: number, pursuerX: number | null, t: Tuning, dt: number): number {
  let x = camX + (chickenFraming(chickenX, vx, t) - camX) * (1 - Math.exp(-t.cameraLerp * dt));
  if (pursuerX !== null) x = Math.min(x, pursuerX - AUNTIE_BACK - KEEP_IN);
  return Math.max(x, chickenX + MIN_AHEAD - GAME_WIDTH);
}
