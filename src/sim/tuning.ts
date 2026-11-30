// Every tuning knob lives here so the debug panel (?debug) can change it live.
// Units: pixels, seconds (px/s for speeds). The world is 480×270; the ground is y = 0, up is +.
// "Gap" is the pursuer's lead on you in seconds (see src/sim/gap.ts); one "hit" is the Gap a
// stumble costs, so a Gap of 2 hits means two mistakes from capture.

export type Regrowth = 'A: none' | 'B: slow';
export const REGROWTH_VARIANTS: Regrowth[] = ['A: none', 'B: slow'];

export const tuning = {
  // Chicken: running
  sprintSpeed: 170, // holding →
  cruiseSpeed: 110, // no input (slower than the pursuer, so easing off costs Gap). 0 = stop
  backSpeed: 50, // holding ← once stopped (steps back)
  accel: 700, // px/s² speeding up (and easing off)
  brakeDecel: 1400, // px/s² while holding ←

  // Chicken: jumping
  jumpVelocity: 330, // px/s upward at take-off
  gravity: 1300, // px/s²
  jumpCutVelocity: 140, // letting go of jump early caps the upward speed (short hop)
  fastFallMultiplier: 3, // gravity × this when ducking in the air
  jumpBufferFrames: 6, // a jump pressed this many frames before landing still counts
  coyoteFrames: 4, // a jump this many frames after leaving the ground still counts

  // Chicken: flutter (press jump again near the top of a jump, once per jump)
  flutterWindow: 110, // |vertical speed| px/s that counts as "near the top"
  flutterTime: 0.32, // s of hang
  flutterGravity: 0.15, // gravity × this while fluttering
  flutterLift: 25, // px/s upward when the flutter starts

  // Chicken: hitbox (smaller than the sprite: fair deaths)
  // (sized for the 36×31 rooster: its body and neck, not the comb, beak or tail)
  boxW: 14,
  boxH: 22,
  duckBoxW: 20,
  duckBoxH: 13,

  // Stumble (hitting an obstacle)
  stumbleTime: 1.0, // s
  stumbleSpeedFactor: 0.4, // top speed while stumbling, × sprint speed
  stumbleGrace: 0.3, // s of extra invulnerability after the stumble ends

  // Gap and pursuer
  pursuerSpeedRatio: 1.0, // pursuer's base speed, × sprint speed
  pursuerAccel: 900, // px/s²
  regrowth: 'B: slow' as Regrowth, // the user's pick (2026-11-29): B
  regrowRate: 0.05, // B: Gap seconds won back per second of clean running
  regrowDelay: 2, // B: s since the last hit before it starts
  regrowCapHits: 1.5, // B: stops growing back at this many hits
  rubberBandHits: 2, // above this Gap, the pursuer speeds up…
  rubberBandStrength: 0.6, // …by this × base speed per hit of excess…
  rubberBandMaxBoost: 0.6, // …up to this × base speed
  leashHits: 2.3, // she never falls further behind than this, so she stays on screen (src/view/camera.ts)
  grabReach: 16, // px between her centre and the chicken's when she grabs

  // The Drop (the auntie falls from the sky at the start of a round)
  // Each second you're late costs (sprint − shadow speed) of Gap: a perfect start gives about
  // 2 hits, starting a second late about 1, and about 2 s late she lands on you.
  dropTime: 2.4, // s from the shadow appearing to her landing
  shadowFollowSpeed: 68, // px/s the shadow slides after the chicken
  shadowStartRadius: 8,
  shadowEndRadius: 20, // she lands on anything inside this
  landRecover: 0.1, // s she takes to get up after landing

  // The husband's walk-in (the start of every night round, like the auntie's Drop by day)
  // He lumbers in behind the chicken, then breaks into a run. Each second you're late to start
  // costs about a hit and a half of Gap; a perfect start reaches the leash.
  walkInDistance: 140, // px he starts behind the chicken (centre to centre)
  walkInSpeed: 50, // px/s while lumbering in
  walkInTime: 1.4, // s before he breaks into a run

  // The Lunge: crouch (the warning) → charge → leap → belly-flop and slide → dazed.
  // When the crouch ends he aims at where the chicken will be if it keeps its current speed.
  lungeWarn: 0.6, // s of crouch, unless the round sets its own (shorter in later rounds)
  warnScale: 1, // every crouch × this (assist mode makes it 1.5: src/sim/assist.ts)
  lungeSpeedRatio: 2.4, // his charge, × sprint speed
  diveTime: 0.42, // s in the air at the end of the charge (he can't hurt you up there)
  diveHeight: 30, // px: the top of his leap
  slideTime: 0.32, // s he belly-slides on after landing (at the charge's speed), then faceplants
  bellyH: 12, // px: how tall he is lying down (a chicken above this is safe)
  bellyW: 34,
  dazedTime: 1.4, // s he lies dazed after you dodge (he gets up only once you're past him)
  crashDazedTime: 2.8, // s when he slid into an obstacle (lured)
  getUpClearance: 30, // px you need to be past him before he gets up
  getUpTime: 0.45, // s getting up (harmless)
  lungeLate: 250, // px: a lunge he couldn't start on time (busy) is dropped after this

  // The auntie's slippers (rounds 4–5, src/sim/throws.ts): the warning (her wind-up, with "Đứng
  // lại!" in a bubble for exactly as long), then a flip-flop flies level at head height and catches
  // the chicken up from behind. Duck under it.
  // Its bottom is as high as the wires': over a ducking chicken (13) and its comb (17), into a standing one (22).
  throwWarn: 0.6, // s of warning before the release, unless the round sets its own (round 4's is longer); × warnScale
  slipperSpeed: 430, // px/s along the street
  slipperHeight: 18, // px: its bottom edge while it flies
  throwLate: 150, // px: a throw she couldn't start on time (not chasing yet) is dropped after this

  // Cậu Vàng's ambush (round 10): leaps out of the bush when you're close, high, from the front.
  dogTrigger: 120, // px between the chicken and the bush when he leaps
  dogSpeed: 240, // px/s, towards the chicken
  dogLeapTime: 0.75, // s in the air
  dogBottom: 18, // px: his underside in the air. A ducking chicken (13) fits under; standing (22) doesn't
  dogBodyH: 30, // px: his body and jaws, so jumping takes you into his mouth
  dogBodyW: 24,
  dogCrashDazed: 5, // s the husband lies in a heap when the dog runs into him

  // Cậu Vàng's tag team with the husband (rounds 7–9, src/sim/dog-chase.ts). He runs at the
  // auntie's speed, with her Gap rules (gap.ts), so these only place him.
  dogLead: 30, // px he runs ahead of the husband (the husband keeps a step behind his dog)
  dogMakeWay: 60, // px/s the husband drops back when he's ahead of that spot (after getting up)
  dogJoinBehind: 80, // px further back than everyone he runs in from, at round 7's sign
  dogTurnTime: 0.3, // s he skids and turns round at round 10's sign before running off

  // Camera
  cameraAnchor: 0.36, // chicken's place on screen, from the left (0–1), unless the auntie needs the room
  cameraLookahead: 0.12, // s of the chicken's speed added as look-ahead
  cameraLerp: 6, // how quickly the camera catches up (1/s)
};

export type Tuning = typeof tuning;
export const TUNING_DEFAULTS: Readonly<Tuning> = { ...tuning };

// Touch: the right side can't know at touch-down whether a finger will tap (jump) or swipe down
// (duck), so a new touch waits a moment before it jumps. See src/input/gestures.ts.
export const touchTuning = {
  tapWindowMs: 80, // longest wait before a touch counts as a jump (0 = jump at once, swipes hop first)
  swipeIntentPx: 10, // sliding down this far (CSS px) during the wait makes it a duck
  splitAt: 0.5, // where ◀ ends and ▶ begins: 0 = at ◀'s centre, 1 = at ▶'s centre
};
export const TOUCH_TUNING_DEFAULTS: Readonly<typeof touchTuning> = { ...touchTuning };
