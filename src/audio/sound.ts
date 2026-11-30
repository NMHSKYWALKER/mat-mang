// Small wrapper over Phaser's sound manager: plays only what was loaded, and keeps a log of what
// played (the automated tests read it).

import type Phaser from 'phaser';

/** Sounds and music played, newest last, plus `cue/…` marks for moments the tests look for. */
export const playLog: string[] = [];

const LOG_SIZE = 200;

export function logPlay(entry: string): void {
  playLog.push(entry);
  if (playLog.length > LOG_SIZE) playLog.shift();
}

export function playSound(scene: Phaser.Scene, key: string, config?: Phaser.Types.Sound.SoundConfig): boolean {
  if (!scene.cache.audio.exists(key)) return false;
  const ok = scene.sound.play(key, config);
  logPlay(key);
  return ok;
}

export const musicKey = (id: string) => `music/${id}`;
