// Every sound effect, as chiptune synth settings for ZzFX (no audio files). Only the chicken makes
// sounds (the user, 2026-11-30: "The only sound effect should be coming from the chicken. The
// music is enough."), in the spirit of the offline dino's three bleeps: square-wave blips, short
// and dry. The one exception is the husband's entrance, a fanfare over his boss card.
//
// An effect is one or more layers mixed together (a chord, a drum's body and its stick).
// Layers use ZzFX's settings by name, so they read without counting commas:
//   https://killedbyapixel.github.io/ZzFX/ explains each one; units here are seconds and Hz.
//
// Keep this file free of imports: the unit tests and the sound review page (/sounds.html) read it.

export type Shape = 'sine' | 'triangle' | 'saw' | 'tan' | 'noise' | 'square';
const SHAPES: Record<Shape, number> = { sine: 0, triangle: 1, saw: 2, tan: 3, noise: 4, square: 5 };

export interface Layer {
  /** s after the start of the effect. */
  at?: number;
  volume?: number;
  /** Hz */
  frequency?: number;
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
  /** 0–1: the level the sustain holds at (after the decay). */
  sustainVolume?: number;
  shape?: Shape;
  /** Squarer (below 1) or thinner (above 1) for sine, triangle, saw, tan. */
  shapeCurve?: number;
  /** Square only: the share of each cycle that's high (0.5 is a plain square, 0.125 is thin). */
  duty?: number;
  /** Hz per second the pitch moves (negative falls). Restarts with every repeat. */
  slideHz?: number;
  /** Hz the pitch jumps by, `pitchJumpTime` s in (and again after every repeat). */
  pitchJump?: number;
  pitchJumpTime?: number;
  /** s: the pitch (and the tremolo's cycle) start over this often. */
  repeatTime?: number;
  /** 0–1: volume wobble, one cycle per repeat. */
  tremolo?: number;
  /** Random wobble on the pitch (0 is none; 1 or more is hiss). */
  noise?: number;
  /** Hz: pitch modulation. */
  modulation?: number;
  /** Fewer samples (crunchier): each one held for bitCrush × 100. */
  bitCrush?: number;
  /** s: an echo. */
  delay?: number;
  /** Hz: cut what's below (highpass) or above (lowpass). */
  highpass?: number;
  lowpass?: number;
}

export interface SfxDef {
  /** What it's for (shown on /sounds.html and in the debug panel). */
  what: string;
  layers: Layer[];
}

/** ZzFX's parameter list for a layer (random pitch off: the same sound every time). */
export function zzfxParams(l: Layer): number[] {
  const shape = l.shape ?? 'sine';
  const curve = shape === 'square' ? (l.duty ?? 0.5) * 2 : (l.shapeCurve ?? 1);
  // ZzFX's filter: positive is a highpass, negative a lowpass, at twice the number given.
  const filter = l.highpass ? l.highpass / 2 : l.lowpass ? -l.lowpass / 2 : 0;
  return [
    l.volume ?? 1,
    0, // randomness
    l.frequency ?? 220,
    l.attack ?? 0,
    l.sustain ?? 0,
    l.release ?? 0.1,
    SHAPES[shape],
    curve,
    (l.slideHz ?? 0) / 500, // ZzFX's slide: 1 = 500 Hz per second
    0, // deltaSlide
    l.pitchJump ?? 0,
    l.pitchJumpTime ?? 0,
    l.repeatTime ?? 0,
    l.noise ?? 0,
    l.modulation ?? 0,
    l.bitCrush ?? 0,
    l.delay ?? 0,
    l.sustainVolume ?? 1,
    l.decay ?? 0,
    l.tremolo ?? 0,
    filter,
  ];
}

/** The loudest a mixed effect gets before the limiter (leaves room for a few at once). */
export const SFX_PEAK = 0.95;

/**
 * Mixes an effect's layers into one buffer.
 * @param build ZzFX's sample builder (ZZFX.buildSamples), passed in so this file has no imports
 */
export function renderSfx(def: SfxDef, build: (...params: number[]) => ArrayLike<number>, rate = 44100): Float32Array {
  const parts = def.layers.map((l) => ({ at: Math.round((l.at ?? 0) * rate), s: build(...zzfxParams(l)) }));
  const length = Math.max(1, ...parts.map((p) => p.at + p.s.length));
  const out = new Float32Array(length);
  for (const { at, s } of parts) for (let i = 0; i < s.length; i++) out[at + i]! += s[i]!;
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > SFX_PEAK) for (let i = 0; i < out.length; i++) out[i]! *= SFX_PEAK / peak;
  return out;
}

const sfx = (what: string, ...layers: Layer[]): SfxDef => ({ what, layers });

/** s into the husband's boss card when his title appears (src/view/hud.ts: 0.15 s, then 6 letters at 0.09 s). */
export const ENTRANCE_TITLE_AT = 0.69;

export const SFX = {
  // ---- The chicken ----
  jump: sfx('The chicken jumps: a short square blip that slides up, like the dino’s.', {
    shape: 'square',
    duty: 0.25,
    frequency: 392,
    attack: 0.002,
    sustain: 0.03,
    release: 0.05,
    slideHz: 2500,
    volume: 0.45,
  }),
  flutter: sfx('A second press near the top of a jump: quick wing flaps.', {
    shape: 'triangle',
    frequency: 660,
    attack: 0.01,
    sustain: 0.18,
    release: 0.08,
    slideHz: 400,
    repeatTime: 0.045,
    tremolo: 0.5,
    volume: 0.45,
  }),
  hit: sfx('The chicken runs into something and stumbles: two low square notes.', {
    shape: 'square',
    duty: 0.25,
    frequency: 247,
    sustain: 0.09,
    release: 0.12,
    pitchJump: -62,
    pitchJumpTime: 0.07,
    volume: 0.5,
  }),
  caught: sfx('Caught: three square notes going down, the last one sagging.',
    { shape: 'square', frequency: 392, sustain: 0.08, release: 0.03, volume: 0.4 },
    { at: 0.12, shape: 'square', frequency: 330, sustain: 0.08, release: 0.03, volume: 0.4 },
    { at: 0.24, shape: 'square', frequency: 262, sustain: 0.2, release: 0.22, slideHz: -60, volume: 0.4 },
  ),
  checkpoint: sfx('A new street sign: the dino’s two quick high beeps.',
    { shape: 'square', duty: 0.25, frequency: 1047, sustain: 0.05, release: 0.03, volume: 0.3 },
    { at: 0.1, shape: 'square', duty: 0.25, frequency: 1319, sustain: 0.07, release: 0.06, volume: 0.3 },
  ),
  finish: sfx('The finish line, when there’s no music: a rising arpeggio.',
    { shape: 'square', duty: 0.25, frequency: 523, sustain: 0.06, release: 0.02, volume: 0.3 },
    { at: 0.08, shape: 'square', duty: 0.25, frequency: 659, sustain: 0.06, release: 0.02, volume: 0.3 },
    { at: 0.16, shape: 'square', duty: 0.25, frequency: 784, sustain: 0.06, release: 0.02, volume: 0.3 },
    { at: 0.24, shape: 'square', duty: 0.25, frequency: 1047, sustain: 0.25, release: 0.3, volume: 0.3 },
  ),

  // ---- The husband's entrance: the one sound that isn't the chicken's (the user picked it, 2026-11-30) ----
  // It plays when his boss card comes up, in the silence after the bonk. The card types his name
  // from 0.15 s and shows his title at ENTRANCE_TITLE_AT, where the fanfare's top note lands.
  entrance: sfx('The husband’s entrance, a drunk fanfare for the King of Drinking: brassy notes climbing as his name types out, a long top note that sags off key as his title lands, then a hiccup.',
    ...[196, 262, 330, 392].map((frequency, i): Layer => ({ at: i * 0.17, shape: 'saw', frequency, sustain: 0.1, release: 0.04, lowpass: 2600, volume: 0.3 })),
    // the top note, sliding flat, with a square an octave down for body
    { at: ENTRANCE_TITLE_AT, shape: 'saw', frequency: 523, attack: 0.01, sustain: 0.65, release: 0.2, slideHz: -70, lowpass: 2600, volume: 0.3 },
    { at: ENTRANCE_TITLE_AT, shape: 'square', duty: 0.25, frequency: 262, attack: 0.01, sustain: 0.65, release: 0.2, slideHz: -35, volume: 0.14 },
    // hic!
    { at: 1.62, shape: 'sine', frequency: 700, sustain: 0.03, release: 0.04, slideHz: 9000, volume: 0.45 },
    { at: 1.62, shape: 'noise', frequency: 2000, sustain: 0.01, release: 0.03, noise: 1, highpass: 1500, volume: 0.15 },
  ),
} satisfies Record<string, SfxDef>;

export type SfxName = keyof typeof SFX;
export const SFX_NAMES = Object.keys(SFX) as SfxName[];

/** How loud the game plays each effect (0–1, before the switches). */
export const SFX_GAIN: Partial<Record<SfxName, number>> = {
  jump: 0.5,
  entrance: 0.75,
};
export const sfxGain = (name: SfxName): number => SFX_GAIN[name] ?? 0.6;

/** The master limiter (src/audio/mixer.ts): a hard compressor just under full scale. */
export const LIMITER = { threshold: -4, knee: 2, ratio: 20, attack: 0.002, release: 0.12 };
