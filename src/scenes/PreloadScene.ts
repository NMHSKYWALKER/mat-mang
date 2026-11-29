import Phaser from 'phaser';
import { ASSET_BASE, COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { registerSfx } from '../audio/sfx.ts';
import { musicKey, voiceKey } from '../audio/sound.ts';
import { loadFont } from '../view/text.ts';

interface AudioManifest {
  voice: Record<string, { file: string }>;
  music: Record<string, { file: string }>;
}

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload() {
    const barW = 120;
    const bar = this.add.rectangle(GAME_WIDTH / 2 - barW / 2, GAME_HEIGHT / 2, 0, 2, COLORS.ink).setOrigin(0, 0.5);
    this.load.on('progress', (v: number) => bar.setSize(Math.round(barW * v), 2));

    this.load.setPath(ASSET_BASE);
    this.load.atlas('sprites', 'sprites/sprites.png', 'sprites/sprites.json');
    this.load.animation('anims', 'sprites/anims.json');
    loadFont(this.load);

    const manifest = this.cache.json.get('audio-manifest') as AudioManifest | undefined;
    for (const [id, entry] of Object.entries(manifest?.voice ?? {})) {
      this.load.audio(voiceKey(id), `audio/${entry.file}`);
    }
    for (const [id, entry] of Object.entries(manifest?.music ?? {})) {
      this.load.audio(musicKey(id), `audio/${entry.file}`);
    }
  }

  create() {
    registerSfx(this.game);
    this.scene.start('Chase');
  }
}
