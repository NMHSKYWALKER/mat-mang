// Every tuning knob lives here so the debug panel (?debug) can change it live.
// Units: pixels, seconds. Phase 0 only has the test chicken's movement.

export const tuning = {
  runSpeed: 120, // px/s holding →
  backSpeed: 80, // px/s holding ←
  accel: 900, // px/s² towards the target speed
  jumpVelocity: 330, // px/s upward at take-off
  gravity: 1300, // px/s²
  jumpCutVelocity: 140, // letting go of jump early caps the upward speed (short hop)
  fastFallMultiplier: 3, // gravity × this when ducking in the air
  jumpBufferFrames: 6, // a jump pressed this many frames before landing still counts
  coyoteFrames: 4, // a jump this many frames after running off an edge still counts
};

export type Tuning = typeof tuning;

// Touch: the right side can't know at touch-down whether a finger will tap (jump) or swipe down
// (duck), so a new touch waits a moment before it jumps. See src/input/gestures.ts.
export const touchTuning = {
  tapWindowMs: 80, // longest wait before a touch counts as a jump (0 = jump at once, swipes hop first)
  swipeIntentPx: 10, // sliding down this far (CSS px) during the wait makes it a duck
};
