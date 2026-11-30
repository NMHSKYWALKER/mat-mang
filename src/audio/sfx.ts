// Turns the effects in sfx-data.ts into audio buffers in Phaser's cache, so
// `scene.sound.play('sfx/jump')` works. Everything is generated in code with ZzFX: no files.

import Phaser from 'phaser';
import { ZZFX } from 'zzfx';
import { SFX, renderSfx, type SfxDef, type SfxName } from './sfx-data.ts';

export { SFX, sfxGain, type SfxName } from './sfx-data.ts';

export const sfxKey = (name: SfxName) => `sfx/${name}`;

// ZzFX opens its own AudioContext on import. We only use its sample generator and play
// everything through Phaser's context, so close the spare one.
let closedSpare = false;
function closeZzfxContext() {
  if (closedSpare) return;
  closedSpare = true;
  ZZFX.audioContext.close().catch(() => {});
}

/** Generates every effect into Phaser's audio cache. */
export function registerSfx(game: Phaser.Game): boolean {
  closeZzfxContext();
  const manager = game.sound;
  if (!(manager instanceof Phaser.Sound.WebAudioSoundManager)) return false;
  for (const [name, def] of Object.entries(SFX)) regenerate(game, manager.context, name as SfxName, def);
  return true;
}

/** Builds one effect's buffer. */
export function sfxBuffer(ctx: BaseAudioContext, def: SfxDef): AudioBuffer {
  const samples = renderSfx(def, (...p) => ZZFX.buildSamples(...p), ZZFX.sampleRate);
  const buffer = ctx.createBuffer(1, samples.length, ZZFX.sampleRate);
  buffer.getChannelData(0).set(samples);
  return buffer;
}

/** Rebuilds one effect (after editing its settings). */
export function regenerate(game: Phaser.Game, ctx: BaseAudioContext, name: SfxName, def: SfxDef = SFX[name]): void {
  const key = sfxKey(name);
  if (game.cache.audio.exists(key)) game.cache.audio.remove(key);
  game.cache.audio.add(key, sfxBuffer(ctx, def));
}
