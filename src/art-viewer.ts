// Dev page (/art.html): every animation from art/*.art, playing at game scale.
import '@fontsource/vt323/latin.css';
import '@fontsource/vt323/vietnamese.css';
import Phaser from 'phaser';
import { ASSET_BASE, COLORS, GAME_HEIGHT, GAME_WIDTH } from './config.ts';

class ArtScene extends Phaser.Scene {
  constructor() {
    super('Art');
  }

  preload() {
    this.load.setPath(ASSET_BASE);
    this.load.atlas('sprites', 'sprites/sprites.png', 'sprites/sprites.json');
    this.load.animation('anims', 'sprites/anims.json');
  }

  create() {
    const groundStyle = { fontFamily: 'VT323, monospace', fontSize: '12px', color: '#535353' };
    const anims = this.anims.toJSON().anims;
    const bySheet = new Map<string, typeof anims>();
    for (const a of anims) {
      const sheet = a.key.split('/')[0] ?? '?';
      bySheet.set(sheet, [...(bySheet.get(sheet) ?? []), a]);
    }

    let y = 40;
    for (const [sheet, list] of bySheet) {
      this.add.text(8, y - 22, sheet.toUpperCase(), { ...groundStyle, fontSize: '16px' });
      let x = 8;
      let rowH = 0;
      for (const a of list) {
        // Playing applies the frame's anchor (e.g. feet centre), so place by that anchor.
        const sprite = this.add.sprite(0, 0, 'sprites', a.frames[0]?.frame as string).play(a.key);
        const w = Math.max(sprite.width, 48);
        if (x + w > GAME_WIDTH - 8) {
          x = 8;
          y += rowH + 20;
          rowH = 0;
        }
        sprite.setPosition(x + sprite.displayOriginX, y + sprite.displayOriginY);
        this.add.rectangle(x, y + sprite.height, w, 1, COLORS.light).setOrigin(0, 0);
        this.add.text(x, y + sprite.height + 2, `${a.key.split('/')[1]} ${a.frameRate}fps`, groundStyle);
        x += w + 12;
        rowH = Math.max(rowH, sprite.height);
      }
      y += rowH + 44;
    }

    document.getElementById('night')?.addEventListener('change', (e) => {
      document.body.classList.toggle('night', (e.target as HTMLInputElement).checked);
    });
    document.getElementById('slow')?.addEventListener('change', (e) => {
      this.anims.globalTimeScale = (e.target as HTMLInputElement).checked ? 0.25 : 1;
    });
  }
}

await document.fonts.load('16px "VT323"').catch(() => {});
new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: COLORS.paper,
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: GAME_WIDTH, height: GAME_HEIGHT },
  input: { keyboard: false, mouse: false, touch: false, gamepad: false },
  banner: false,
  scene: ArtScene,
});
