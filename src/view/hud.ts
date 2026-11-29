// Things drawn over the world: the death cards (the dish you became), the round banner, the boss
// title card, the red edge glow (one more hit and you're caught), the off-screen marker and
// (debug only) the red Gap bar and hitboxes. The real game has no Gap meter, by design.
//
// It's on the front layer, which isn't inverted at night, so it picks its own night colours
// (the inverted greys) to match the world under it.

import Phaser from 'phaser';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH, GROUND_Y, TEXT_TEST_STRING } from '../config.ts';
import { chickenBox } from '../sim/chicken.ts';
import { gapInHits, gapSeconds } from '../sim/gap.ts';
import { isSolid } from '../sim/obstacles.ts';
import { bellyBox } from '../sim/pursuer.ts';
import { dogBox } from '../sim/dog.ts';
import { runGap, type RunState } from '../sim/run.ts';
import type { Tuning } from '../sim/tuning.ts';
import { AUNTIE_REACH } from './camera.ts';
import { PC, drawDish, type Dish } from './placeholders.ts';
import type { Stage } from './stage.ts';

/** The death card's centre: high enough to leave the catch (and the round's sign) in view. */
const CARD_Y = 80;
const CARD = { w: 300, h: 124 };

/**
 * The debug Gap bar (top left), red. It's as long as the leash (the most Gap there can be) and
 * notched at every whole hit, so you can count the stumbles you can still afford.
 */
const BAR = { x: 6, y: 6, h: 6, perHit: 48 };
const RED = 0xd8312b;
const EDGE_TEXTURE = 'edge-glow';

export interface Palette {
  paper: number;
  ink: number;
  mid: number;
  light: number;
}
const DAY: Palette = COLORS;
/** The night colours: the day greys, inverted (as the world camera inverts the street). */
const NIGHT: Palette = { paper: 0xffffff - COLORS.paper, ink: 0xffffff - COLORS.ink, mid: 0xffffff - COLORS.mid, light: 0xffffff - COLORS.light };
export const palette = (night: boolean): Palette => (night ? NIGHT : DAY);
const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export const DISH_TITLES: Record<Dish, string> = {
  luoc: 'GÀ LUỘC',
  nuong: 'GÀ NƯỚNG',
  vang: 'ĐỒ CHƠI CỦA CẬU VÀNG',
};

const text = (scene: Phaser.Scene, size: number) =>
  scene.add
    .text(0, 0, '', { fontFamily: FONT, fontSize: `${size}px`, color: css(COLORS.ink), align: 'center', lineSpacing: 1, testString: TEXT_TEST_STRING })
    .setScrollFactor(0);

function bakeEdgeGlow(scene: Phaser.Scene) {
  if (scene.textures.exists(EDGE_TEXTURE)) return;
  const canvas = document.createElement('canvas');
  canvas.width = GAME_WIDTH;
  canvas.height = GAME_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  const edge = (x0: number, y0: number, x1: number, y1: number, w: number, h: number, x: number, y: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(216, 49, 43, 0.85)');
    g.addColorStop(1, 'rgba(216, 49, 43, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  };
  const d = 34;
  edge(0, 0, d, 0, d, GAME_HEIGHT, 0, 0);
  edge(GAME_WIDTH, 0, GAME_WIDTH - d, 0, d, GAME_HEIGHT, GAME_WIDTH - d, 0);
  edge(0, 0, 0, d, GAME_WIDTH, d, 0, 0);
  edge(0, GAME_HEIGHT, 0, GAME_HEIGHT - d, GAME_WIDTH, d, 0, GAME_HEIGHT - d);
  scene.textures.addCanvas(EDGE_TEXTURE, canvas);
}

export class Hud {
  private readonly marker: Phaser.GameObjects.Image;
  private readonly markerG: Phaser.GameObjects.Graphics;
  private readonly card: Phaser.GameObjects.Container;
  private readonly cardBg: Phaser.GameObjects.Rectangle;
  private readonly cardDish: Phaser.GameObjects.Graphics;
  private readonly cardTitle: Phaser.GameObjects.Text;
  private readonly cardBody: Phaser.GameObjects.Text;
  private readonly bannerTitle: Phaser.GameObjects.Text;
  private readonly bannerSub: Phaser.GameObjects.Text;
  private readonly boss: Phaser.GameObjects.Container;
  private readonly hint: Phaser.GameObjects.Text;
  private readonly edge: Phaser.GameObjects.Image;
  private readonly debugText: Phaser.GameObjects.Text;
  private readonly debugHud: Phaser.GameObjects.Graphics;
  private readonly debugWorld: Phaser.GameObjects.Graphics;
  private bannerAt = -Infinity;
  /** The dish on the card being shown, if any. */
  cardShown: Dish | null = null;
  /** The red edge glow is on (tests read it). */
  edgeOn = false;

  constructor(scene: Phaser.Scene, stage: Stage) {
    bakeEdgeGlow(scene);
    // Her flip-flop, toe pointing left at her (or, for him, his green bottle).
    this.marker = scene.add.image(8, GROUND_Y - 14, 'sprites', 'slipper/spin7').setScrollFactor(0).setDepth(10).setVisible(false);
    this.markerG = scene.add.graphics().setScrollFactor(0).setDepth(10);

    this.edge = scene.add.image(0, 0, EDGE_TEXTURE).setOrigin(0, 0).setScrollFactor(0).setDepth(15).setVisible(false);

    this.cardBg = scene.add.rectangle(0, 0, CARD.w, CARD.h, COLORS.paper).setStrokeStyle(2, COLORS.ink);
    this.cardDish = scene.add.graphics();
    this.cardTitle = text(scene, 32).setOrigin(0.5, 0.5).setPosition(0, 0);
    this.cardBody = text(scene, 16).setOrigin(0.5, 0).setPosition(0, 18);
    this.card = scene.add
      .container(GAME_WIDTH / 2, CARD_Y, [this.cardBg, this.cardDish, this.cardTitle, this.cardBody])
      .setScrollFactor(0, 0, true)
      .setDepth(20)
      .setVisible(false);

    this.bannerTitle = text(scene, 32).setOrigin(0.5, 0.5).setPosition(GAME_WIDTH / 2, 26).setDepth(12).setAlpha(0);
    this.bannerSub = text(scene, 16).setOrigin(0.5, 0.5).setPosition(GAME_WIDTH / 2, 48).setDepth(12).setAlpha(0);

    // The boss title card: a dark band across the screen.
    const band = scene.add.rectangle(0, 0, GAME_WIDTH + 40, 64, 0x111111);
    const stripe = scene.add.rectangle(0, 26, GAME_WIDTH + 40, 2, RED);
    const name = text(scene, 48).setOrigin(0.5, 0.5).setPosition(0, -8).setColor('#f7f7f7').setText('CHÚ BẢY');
    const title = text(scene, 16).setOrigin(0.5, 0.5).setPosition(0, 18).setColor('#f2c246').setText('· VUA NHẬU ·');
    this.boss = scene.add.container(GAME_WIDTH / 2, 92, [band, stripe, name, title]).setScrollFactor(0, 0, true).setDepth(25).setVisible(false);

    this.hint = text(scene, 16).setOrigin(1, 1).setPosition(GAME_WIDTH - 6, GAME_HEIGHT - 4).setDepth(30).setVisible(false);

    this.debugHud = scene.add.graphics().setScrollFactor(0).setDepth(11);
    this.debugWorld = scene.add.graphics().setDepth(9);
    this.debugText = text(scene, 16).setOrigin(0, 0.5).setAlign('left').setDepth(11);

    stage.front.add([
      this.marker,
      this.markerG,
      this.edge,
      this.card,
      this.bannerTitle,
      this.bannerSub,
      this.boss,
      this.hint,
      this.debugHud,
      this.debugWorld,
      this.debugText,
    ]);
  }

  showCard(dish: Dish, opts: { round: number; deaths: number; touch: boolean; night: boolean; time: number }) {
    const pal = palette(opts.night);
    const again = opts.touch ? 'TAP TO GO AGAIN' : 'PRESS ANY KEY TO GO AGAIN';
    this.cardBg.setFillStyle(pal.paper).setStrokeStyle(2, pal.ink);
    this.cardTitle.setText(DISH_TITLES[dish]).setColor(css(pal.ink)).setFontSize(dish === 'vang' ? 24 : 32);
    this.cardBody.setText(`Round ${opts.round} · Deaths: ${opts.deaths}\n${again}`).setColor(css(pal.ink));
    this.drawCardDish(dish, opts.time);
    this.card.setVisible(true);
    this.cardShown = dish;
  }

  private drawCardDish(dish: Dish, time: number) {
    this.cardDish.clear();
    drawDish(this.cardDish, 0, -18, dish, time);
  }

  hideCard() {
    this.card.setVisible(false);
    this.cardShown = null;
  }

  /** The round's banner at the top (on entering it, or restarting from its sign). */
  banner(round: number, address: string, time: number) {
    this.bannerTitle.setText(`ROUND ${round}`);
    this.bannerSub.setText(address);
    this.bannerAt = time;
  }

  hideBanner() {
    this.bannerAt = -Infinity;
  }

  /** The boss title card: k = 0 off, 1 fully in (it slides in from the right). */
  bossCard(k: number) {
    this.boss.setVisible(k > 0);
    this.boss.x = Math.round(GAME_WIDTH / 2 + (1 - Phaser.Math.Easing.Cubic.Out(k)) * (GAME_WIDTH + 40));
  }

  /** "PRESS ANY KEY TO SKIP" in the corner during a cutscene you've seen before. */
  skipHint(on: boolean, touch: boolean, night: boolean) {
    this.hint.setVisible(on).setText(touch ? 'TAP TO SKIP' : 'PRESS ANY KEY TO SKIP').setColor(css(palette(night).mid));
  }

  update(
    run: RunState,
    scrollX: number,
    pursuerX: number,
    t: Tuning,
    opts: { debug: boolean; hitboxes: boolean; time: number; night: boolean; play: boolean },
  ) {
    const pal = palette(opts.night);
    const p = run.pursuer;

    // The banner fades out after a moment.
    const since = opts.time - this.bannerAt;
    const bannerAlpha = since < 0 ? 0 : since < 1.6 ? 1 : Math.max(0, 1 - (since - 1.6) / 0.4);
    this.bannerTitle.setAlpha(bannerAlpha).setColor(css(pal.ink));
    this.bannerSub.setAlpha(bannerAlpha).setColor(css(pal.ink));
    if (this.cardShown) this.drawCardDish(this.cardShown, opts.time);

    // Red at the edges when one more hit means capture (while being chased).
    const gap = runGap(run, t);
    const chasing = p.state === 'chase' || p.state === 'warn' || p.state === 'landed' || p.state === 'enter' || p.state === 'getup';
    this.edgeOn = opts.play && run.phase === 'play' && chasing && gap !== null && gapInHits(gap, t) < 1;
    this.edge.setVisible(this.edgeOn).setAlpha(0.55 + 0.3 * Math.sin(opts.time * 9));

    // The off-screen marker: where the pursuer is once (all but) off the left edge. A fallback:
    // the camera keeps them on screen (camera.ts) unless the leash is tuned longer than that.
    const onScreen = pursuerX + AUNTIE_REACH - scrollX; // px of them still in view
    const offLeft = opts.play && (p.state === 'chase' || p.state === 'landed' || p.state === 'enter') && !p.ko && onScreen < 6;
    // It bobs with the stride.
    const bob = Math.floor(opts.time * 7) % 2;
    this.marker.setVisible(offLeft && p.kind === 'auntie').setY(GROUND_Y - 14 - bob);
    const mg = this.markerG.clear();
    if (offLeft && p.kind === 'husband') {
      mg.fillStyle(PC.bottle).fillRect(5, GROUND_Y - 20 - bob, 5, 11).fillRect(6, GROUND_Y - 23 - bob, 3, 3);
      mg.fillStyle(PC.bottleHi).fillRect(6, GROUND_Y - 18 - bob, 1, 5);
    }

    // Debug: the Gap bar, hitboxes.
    const hud = this.debugHud.clear();
    const world = this.debugWorld.clear();
    this.debugText.setVisible(opts.debug);
    if (opts.debug) {
      // Before she lands, the Gap is how far you are from her shadow (where she'll land).
      const g = gap ?? gapSeconds(run.chicken.x, p.x, t);
      const full = t.leashHits * BAR.perHit;
      const filled = Math.max(0, Math.min(full, gapInHits(g, t) * BAR.perHit));
      hud.fillStyle(pal.light).fillRect(BAR.x, BAR.y, full, BAR.h);
      hud.fillStyle(RED).fillRect(BAR.x, BAR.y, filled, BAR.h);
      hud.fillStyle(pal.paper);
      for (let i = 1; i < t.leashHits; i++) hud.fillRect(BAR.x + i * BAR.perHit, BAR.y, 1, BAR.h);
      // Right of the bar, clear of where she falls in at the left edge.
      this.debugText
        .setText(`${t.regrowth} · R${run.first + run.at + 1} · hits ${run.stats.hits}`)
        .setColor(css(pal.ink))
        .setPosition(Math.round(BAR.x + full + 6), BAR.y + BAR.h / 2);
    }
    if (opts.hitboxes) {
      const sy = (y: number) => GROUND_Y - y;
      const box = (b: { x: number; y: number; w: number; h: number }, color: number) =>
        world.lineStyle(1, color).strokeRect(b.x, Math.max(0, sy(b.y + b.h)), b.w, Math.min(b.h, sy(b.y)));
      box(chickenBox(run.chicken, t), RED);
      for (const o of run.obstacles) {
        const b = o.box;
        if (b.x > scrollX + GAME_WIDTH || b.x + b.w < scrollX) continue;
        box(b, isSolid(o) ? RED : 0x3a7bd5);
      }
      if (p.kind === 'husband') box(bellyBox(p, t), p.state === 'dive' ? 0x3a7bd5 : RED);
      if (run.dog && run.dog.state === 'leap') box(dogBox(run.dog, t), RED);
      world.lineStyle(1, 0x3a7bd5).lineBetween(pursuerX + t.grabReach, GROUND_Y - 40, pursuerX + t.grabReach, GROUND_Y);
      if (p.lunge && (p.state === 'dash' || p.state === 'dive')) {
        world.lineStyle(1, RED).lineBetween(p.lunge.target, GROUND_Y - 6, p.lunge.target, GROUND_Y + 4);
      }
    }
  }
}
