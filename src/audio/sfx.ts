// Chiptune sound effects generated in code with ZzFX (no audio files).
// Each sound is ZzFX's parameter list:
//   volume, randomness, frequency, attack, sustain, release, shape, shapeCurve, slide,
//   deltaSlide, pitchJump, pitchJumpTime, repeatTime, noise, modulation, bitCrush, delay,
//   sustainVolume, decay, tremolo, filter
// Design sounds at https://killedbyapixel.github.io/ZzFX/ and paste the array here.

import Phaser from 'phaser';
import { ZZFX } from 'zzfx';

// Phase 1 placeholders for game feel; the real sound pass is Phase 4.
export const SFX = {
  jump: [0.9, 0, 260, 0.005, 0.03, 0.09, 1, 1, 12],
  start: [0.8, 0, 520, 0, 0.03, 0.08, 0, 1, 0, 0, 260, 0.04],
  flutter: [0.5, 0, 700, 0.01, 0.12, 0.06, 0, 1.5, 0, 0, 0, 0, 0.03, 0, 0, 0, 0, 0.6],
  hit: [1, 0, 140, 0, 0.04, 0.22, 3, 1.6, -6, 0, 0, 0, 0, 1.2, 0, 0.1],
  land: [1.4, 0, 55, 0, 0.06, 0.35, 4, 2, 0, 0, 0, 0, 0, 0.9, 0, 0.3],
  warn: [0.4, 0, 900, 0, 0.03, 0.03, 1, 1, 0, 0, 0, 0, 0.07],
  caught: [0.9, 0, 420, 0, 0.12, 0.45, 2, 1, -9, 0, 0, 0, 0, 0, 0, 0.1],
  clear: [0.8, 0, 523, 0, 0.12, 0.3, 0, 1, 0, 0, 262, 0.08, 0.12],
} satisfies Record<string, (number | undefined)[]>;

export type SfxName = keyof typeof SFX;
export const sfxKey = (name: SfxName) => `sfx/${name}`;

// ZzFX opens its own AudioContext on import. We only use its sample generator and play
// everything through Phaser's context, so close the spare one.
let closedSpare = false;
function closeZzfxContext() {
  if (closedSpare) return;
  closedSpare = true;
  ZZFX.audioContext.close().catch(() => {});
}

/** Generates every effect into Phaser's audio cache, so `scene.sound.play('sfx/jump')` works. */
export function registerSfx(game: Phaser.Game): boolean {
  closeZzfxContext();
  const manager = game.sound;
  if (!(manager instanceof Phaser.Sound.WebAudioSoundManager)) return false;
  const ctx = manager.context;
  for (const [name, params] of Object.entries(SFX)) {
    regenerate(game, ctx, name as SfxName, params);
  }
  return true;
}

/** Rebuilds one effect (the debug panel calls this after editing its numbers). */
export function regenerate(game: Phaser.Game, ctx: BaseAudioContext, name: SfxName, params: (number | undefined)[]): void {
  const p = [...params];
  p[1] = 0; // no random pitch: same sound every time
  const samples = ZZFX.buildSamples(...p);
  const buffer = ctx.createBuffer(1, Math.max(1, samples.length), ZZFX.sampleRate);
  buffer.getChannelData(0).set(samples);
  const key = sfxKey(name);
  if (game.cache.audio.exists(key)) game.cache.audio.remove(key);
  game.cache.audio.add(key, buffer);
}
