// Things drawn over the world: the off-screen slipper marker, the death and clear cards, and
// (debug only) the red Gap bar and hitboxes. The real game has no Gap meter, by design.

import Phaser from 'phaser';
import { COLORS, FONT, GAME_WIDTH, GROUND_Y, TEXT_TEST_STRING } from '../config.ts';
import { chickenBox } from '../sim/chicken.ts';
import { gapInHits, gapSeconds } from '../sim/gap.ts';
import { isSolid } from '../sim/obstacles.ts';
import { runGap, type RunState } from '../sim/run.ts';
import type { Tuning } from '../sim/tuning.ts';
import { AUNTIE_REACH } from './camera.ts';

/** The death and clear cards' centre: high enough to leave her (holding the chicken up by the
 * feet) and the finish sign in view under them. */
const CARD_Y = 84;

/**
 * The debug Gap bar (top left), red. It's as long as the leash (the most Gap there can be) and
 * notched at every whole hit, so you can count the stumbles you can still afford.
 */
const BAR = { x: 6, y: 6, h: 6, perHit: 48 };
const RED = 0xd8312b;

const text = (scene: Phaser.Scene, size: number) =>
  scene.add
    .text(0, 0, '', { fontFamily: FONT, fontSize: `${size}px`, color: '#535353', align: 'center', lineSpacing: 1, testString: TEXT_TEST_STRING })
    .setScrollFactor(0);

export class Hud {
  private readonly marker: Phaser.GameObjects.Image;
  private readonly card: Phaser.GameObjects.Container;
  private readonly cardTitle: Phaser.GameObjects.Text;
  private readonly cardBody: Phaser.GameObjects.Text;
  private readonly debugText: Phaser.GameObjects.Text;
  private readonly debugHud: Phaser.GameObjects.Graphics;
  private readonly debugWorld: Phaser.GameObjects.Graphics;
  cardShown: 'caught' | 'cleared' | null = null;

  constructor(scene: Phaser.Scene) {
    // Her flip-flop, toe pointing left at her.
    this.marker = scene.add.image(8, GROUND_Y - 14, 'sprites', 'slipper/spin7').setScrollFactor(0).setDepth(10).setVisible(false);

    const bg = scene.add.rectangle(0, 0, 280, 96, COLORS.paper).setStrokeStyle(2, COLORS.ink);
    this.cardTitle = text(scene, 32).setOrigin(0.5, 0.5).setPosition(0, -24);
    this.cardBody = text(scene, 16).setOrigin(0.5, 0).setPosition(0, -4);
    this.card = scene.add
      .container(GAME_WIDTH / 2, CARD_Y, [bg, this.cardTitle, this.cardBody])
      .setScrollFactor(0, 0, true)
      .setDepth(20)
      .setVisible(false);

    this.debugHud = scene.add.graphics().setScrollFactor(0).setDepth(11);
    this.debugWorld = scene.add.graphics().setDepth(9);
    this.debugText = text(scene, 16).setOrigin(0, 0.5).setAlign('left').setDepth(11);
  }

  showCard(kind: 'caught' | 'cleared', run: RunState, deaths: number, touch: boolean, t: Tuning) {
    const s = run.stats;
    const again = touch ? 'TAP TO GO AGAIN' : 'PRESS ANY KEY TO GO AGAIN';
    const hits = (g: number | null) => (g === null ? '–' : `${gapInHits(g, t).toFixed(1)} hits`);
    if (kind === 'caught') {
      const how = s.caughtBy === 'drop' ? 'She landed on you.' : `Caught ${Math.round((run.chicken.x / run.round.length) * 100)}% of the way.`;
      this.cardTitle.setText('GÀ LUỘC');
      this.cardBody.setText(`${how}  Deaths: ${deaths}\n${again}`);
    } else {
      this.cardTitle.setText('ROUND CLEAR');
      this.cardBody.setText(`${s.time.toFixed(1)} s · ${s.hits} hit${s.hits === 1 ? '' : 's'} · closest ${hits(s.minGap)}\n${again}`);
    }
    this.card.setVisible(true);
    this.cardShown = kind;
  }

  hideCard() {
    this.card.setVisible(false);
    this.cardShown = null;
  }

  update(run: RunState, scrollX: number, pursuerX: number, t: Tuning, opts: { debug: boolean; hitboxes: boolean; time: number }) {
    // The slipper marker: where she is once she's (all but) off the left edge. A fallback: the
    // camera keeps her on screen (camera.ts) unless the leash is tuned longer than the screen.
    const p = run.pursuer;
    const onScreen = pursuerX + AUNTIE_REACH - scrollX; // px of her still in view
    const offLeft = (p.state === 'chase' || p.state === 'landed') && run.phase !== 'cleared' && onScreen < 6;
    // It bobs with her stride (her run cycle is 14 frames a second, a step every other frame).
    this.marker.setVisible(offLeft).setY(GROUND_Y - 14 - (Math.floor(opts.time * 7) % 2));

    // Debug: the Gap bar, hitboxes.
    const hud = this.debugHud.clear();
    const world = this.debugWorld.clear();
    this.debugText.setVisible(opts.debug);
    if (opts.debug) {
      // Before she lands, the Gap is how far you are from her shadow (where she'll land).
      const gap = runGap(run, t) ?? gapSeconds(run.chicken.x, p.x, t);
      const full = t.leashHits * BAR.perHit;
      const filled = Math.max(0, Math.min(full, gapInHits(gap, t) * BAR.perHit));
      hud.fillStyle(COLORS.light).fillRect(BAR.x, BAR.y, full, BAR.h);
      hud.fillStyle(RED).fillRect(BAR.x, BAR.y, filled, BAR.h);
      hud.fillStyle(COLORS.paper);
      for (let i = 1; i < t.leashHits; i++) hud.fillRect(BAR.x + i * BAR.perHit, BAR.y, 1, BAR.h);
      // Right of the bar, clear of where she falls in at the left edge.
      const progress = Math.round((run.chicken.x / run.round.length) * 100);
      this.debugText.setText(`${t.regrowth} · ${progress}% · hits ${run.stats.hits}`).setPosition(Math.round(BAR.x + full + 6), BAR.y + BAR.h / 2);
    }
    if (opts.hitboxes) {
      const sy = (y: number) => GROUND_Y - y;
      const cb = chickenBox(run.chicken, t);
      world.lineStyle(1, RED).strokeRect(cb.x, sy(cb.y + cb.h), cb.w, cb.h);
      for (const o of run.obstacles) {
        const b = o.box;
        if (b.x > scrollX + GAME_WIDTH || b.x + b.w < scrollX) continue;
        world.lineStyle(1, isSolid(o) ? RED : 0x3a7bd5).strokeRect(b.x, Math.max(0, sy(b.y + b.h)), b.w, Math.min(b.h, sy(b.y)));
      }
      world.lineStyle(1, 0x3a7bd5).lineBetween(pursuerX + t.grabReach, GROUND_Y - 40, pursuerX + t.grabReach, GROUND_Y);
    }
  }
}
