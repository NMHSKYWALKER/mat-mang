import Phaser from 'phaser';
import { ASSET_BASE } from '../config.ts';

/** Loads the small manifests that tell Preload what else to load. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    this.load.setPath(ASSET_BASE);
    this.load.json('audio-manifest', 'audio/manifest.json');
  }

  create() {
    this.scene.start('Preload');
  }
}
