// Small wrapper over Phaser's sound manager: plays only what was loaded, and keeps a log
// of what played (the automated tests read it).

import type Phaser from 'phaser';

export const playLog: string[] = [];

export function playSound(scene: Phaser.Scene, key: string, config?: Phaser.Types.Sound.SoundConfig): boolean {
  if (!scene.cache.audio.exists(key)) return false;
  const ok = scene.sound.play(key, config);
  playLog.push(key);
  if (playLog.length > 100) playLog.shift();
  return ok;
}

export const voiceKey = (id: string) => `voice/${id}`;
export const musicKey = (id: string) => `music/${id}`;
