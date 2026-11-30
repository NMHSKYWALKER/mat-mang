// Things drawn over the world: the death cards (the dish you became), the round banner, the boss
// title card, the red edge glow (one more hit and you're caught), the off-screen marker and
// (debug only) the red Gap bar and hitboxes. The real game has no Gap meter, by design.
//
// The cards are the "Game over" style (approved 2026-11-29, review page: npm run art:cards): bare
// pixel-font text over the frozen scene, no box, like the offline dino's GAME OVER. Grey UI.
// It's on the front layer, which isn't inverted at night, so it picks its own night colours
// (the inverted greys) to match the world under it.

import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, GROUND_Y } from '../config.ts';
import { chickenBox } from '../sim/chicken.ts';
import { gapInHits, gapSeconds } from '../sim/gap.ts';
import { isSolid } from '../sim/obstacles.ts';
import { bellyBox } from '../sim/pursuer.ts';
import { slipperBox } from '../sim/throws.ts';
import { dogBox } from '../sim/dog.ts';
import { houndChasing } from '../sim/dog-chase.ts';
import { runGap, type RunState } from '../sim/run.ts';
import type { Tuning } from '../sim/tuning.ts';
import { AUNTIE_REACH } from './camera.ts';
import { PC, type Dish } from './placeholders.ts';
import type { Stage } from './stage.ts';
import { capHeight, glyphOf, lineWidth, pixelText, place, setColour } from './text.ts';
import { DISH_TITLES, UI_TEXT } from './ui-text.ts';
import { formatTime } from '../meta/hell.ts';

/**
 * The death card, top to bottom (screen px): the numbers in the top right corner at 2× (bigger
 * since Phase 6, the user's call), the dish's name at 2× (two lines if it's long), the dish, the
 * restart arrow, the hint. It all sits in the top half, leaving the catch in view.
 */
const CARD = {
  statsTop: 8,
  statsScale: 2,
  titleTop: 40,
  titleMax: 320,
  /** From a title line's baseline to the next one's capitals: 3 px and the marks' 6 px of room, at 2×. */
  lineGap: 18,
  // Tighter than before the numbers grew (9 and 5), so the dish, arrow and hint stay where they were.
  dishGap: 5,
  dish: { h: 40 },
  iconGap: 3,
  hintGap: 6,
};
/** The round banner, right-aligned in the top right: "ROUND n" at 2× (and in Hell mode, your split under it). */
const BANNER = { right: GAME_WIDTH - 8, top: 24, splitGap: 6 };
/** Hell mode's timer, where the dino keeps its score: "HI 5:58.10  6:02.31", top right. */
const TIMER = { right: GAME_WIDTH - 8, top: 8, gap: 10, hiGap: 5 };
/** The death card drops in from above and bounces once (s, px). */
const CARD_DROP = { time: 0.3, from: -36 };
/** It blinks three times (like the dino's score at every 100), holds, then fades in steps: [s, alpha]. */
const BANNER_STEPS: ReadonlyArray<readonly [number, number]> = [
  [0.12, 1], [0.12, 0], [0.12, 1], [0.12, 0], [0.12, 1], [0.12, 0], [1.6, 1], [0.06, 0.66], [0.06, 0.33],
];
/**
 * The boss card: no box, no portrait (he's right there, walking in). His name is typed out a letter
 * at a time at 3×, then his title appears under it. Deadpan. Times in s from the card's start.
 */
const BOSS = { name: UI_TEXT.bossName, title: UI_TEXT.bossTitle, top: 68, titleGap: 12, delay: 0.15, letter: 0.09, seconds: 2.45 };
const BOSS_LETTERS = [...BOSS.name].filter((c) => c !== ' ').length;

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


/** The banner's alpha `since` s after it was shown. */
function bannerAlpha(since: number): number {
  if (since < 0) return 0;
  let t = since;
  for (const [seconds, alpha] of BANNER_STEPS) {
    if (t < seconds) return alpha;
    t -= seconds;
  }
  return 0;
}

/** A title on one line if it fits `max` px, else on two, split at the space that balances them best. */
function fitLines(t: Phaser.GameObjects.BitmapText, s: string, max: number): string[] {
  const w = (line: string) => lineWidth(t.setText(line));
  if (w(s) <= max) return [s];
  const words = s.split(' ');
  let best = [s];
  let bestW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const lw = Math.max(...lines.map(w));
    if (lw < bestW) [best, bestW] = [lines, lw];
  }
  return best;
}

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
  /** "ROUND", n, " DEATHS", 00012: grey labels, ink numbers (the dino's "HI 00123 00045"). */
  private readonly cardStats: Phaser.GameObjects.BitmapText[];
  private readonly cardTitle: Phaser.GameObjects.BitmapText[];
  private readonly cardDish: Phaser.GameObjects.Sprite;
  /** Cậu Vàng, sitting proud beside what's left of you (his card only). */
  private readonly cardDog: Phaser.GameObjects.Sprite;
  private readonly cardIcon: Phaser.GameObjects.Image;
  private readonly cardHint: Phaser.GameObjects.BitmapText;
  private readonly bannerTitle: Phaser.GameObjects.BitmapText;
  private readonly bannerSplit: Phaser.GameObjects.BitmapText;
  /** "HI", your best, and the clock. */
  private readonly timerText: Phaser.GameObjects.BitmapText[];
  private cardAt = -Infinity;
  private cardDrop = true;
  private readonly boss: Phaser.GameObjects.Container;
  private readonly bossName: Phaser.GameObjects.BitmapText;
  private readonly bossTitle: Phaser.GameObjects.BitmapText;
  private readonly hint: Phaser.GameObjects.BitmapText;
  private readonly edge: Phaser.GameObjects.Image;
  private readonly debugText: Phaser.GameObjects.BitmapText;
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

    const ink = COLORS.ink;
    this.cardStats = [0, 1, 2, 3].map(() => pixelText(scene, '', ink, CARD.statsScale));
    this.cardTitle = [0, 1].map(() => pixelText(scene, '', ink, 2, 1));
    // Sprites are placed by their pivot (Phaser resets the origin to it on every frame change):
    // the dish and the dog at their bottom centre, the restart arrow at its top centre.
    this.cardDish = scene.add.sprite(0, 0, 'sprites', 'card-dish/luoc1');
    this.cardDog = scene.add.sprite(0, 0, 'sprites', 'cauvang/sit1');
    this.cardIcon = scene.add.image(0, 0, 'sprites', 'card-icons/restart');
    this.cardHint = pixelText(scene, '', ink);
    this.card = scene.add
      .container(0, 0, [...this.cardStats, ...this.cardTitle, this.cardDish, this.cardDog, this.cardIcon, this.cardHint])
      .setScrollFactor(0, 0, true)
      .setDepth(20)
      .setVisible(false);

    // Top right, leaving the top left to the auntie's speech bubble as she drops from the sky.
    this.bannerTitle = pixelText(scene, '', ink, 2).setScrollFactor(0).setDepth(12).setAlpha(0);
    this.bannerSplit = pixelText(scene, '', ink).setScrollFactor(0).setDepth(12).setAlpha(0);
    this.timerText = [0, 1, 2].map(() => pixelText(scene, '', ink).setScrollFactor(0).setDepth(12).setVisible(false));

    this.bossName = pixelText(scene, '', ink, 3, 1);
    this.bossTitle = pixelText(scene, BOSS.title, ink, 1, 2);
    this.boss = scene.add.container(0, 0, [this.bossName, this.bossTitle]).setScrollFactor(0, 0, true).setDepth(25).setVisible(false);

    this.hint = pixelText(scene, '', ink).setScrollFactor(0).setDepth(30).setVisible(false);

    this.debugHud = scene.add.graphics().setScrollFactor(0).setDepth(11);
    this.debugWorld = scene.add.graphics().setDepth(9);
    this.debugText = pixelText(scene, '', ink).setScrollFactor(0).setDepth(11);

    stage.front.add([
      this.marker,
      this.markerG,
      this.edge,
      this.card,
      this.bannerTitle,
      this.bannerSplit,
      ...this.timerText,
      this.boss,
      this.hint,
      this.debugHud,
      this.debugWorld,
      this.debugText,
    ]);
  }

  showCard(dish: Dish, opts: { round: number; deaths: number; touch: boolean; night: boolean; time: number; drop?: boolean }) {
    const pal = palette(opts.night);
    const cx = GAME_WIDTH / 2;

    // The numbers, right-aligned in the top right corner.
    const runs: Array<[string, number]> = [
      [UI_TEXT.round, pal.mid],
      [String(opts.round), pal.ink],
      [UI_TEXT.deaths, pal.mid],
      [String(opts.deaths).padStart(5, '0'), pal.ink],
    ];
    const space = (glyphOf(this.cardStats[0]!, ' ')?.xAdvance ?? 3) * CARD.statsScale;
    const widths = runs.map(([s], i) => lineWidth(setColour(this.cardStats[i]!.setText(s), runs[i]![1])) + space);
    let x = GAME_WIDTH - 8 - widths.reduce((a, b) => a + b, 0) + space;
    this.cardStats.forEach((t, i) => {
      place(t, x, CARD.statsTop);
      x += widths[i]!;
    });

    // The dish's name.
    const cap2 = capHeight(this.card.scene) * 2;
    const lines = fitLines(this.cardTitle[0]!, DISH_TITLES[dish], CARD.titleMax);
    let y = CARD.titleTop;
    this.cardTitle.forEach((t, i) => {
      const line = lines[i];
      t.setVisible(line !== undefined);
      if (line === undefined) return;
      if (i) y += CARD.lineGap;
      place(setColour(t.setText(line), pal.ink), cx, y, 'center');
      y += cap2;
    });

    // The dish (Cậu Vàng's card: the feathers, and him beside them).
    y += CARD.dishGap;
    this.cardDish.setPosition(cx, y + CARD.dish.h).play(`card-dish/${dish}`);
    // He sits on the plate's line, right of the feathers, facing them.
    this.cardDog.setVisible(dish === 'vang').setPosition(cx + 14, y + CARD.dish.h - 1);
    if (dish === 'vang') this.cardDog.play('cauvang/sit');
    y += CARD.dish.h + CARD.iconGap;

    // Restart, and how.
    this.cardIcon.setFrame(opts.night ? 'card-icons/restart-night' : 'card-icons/restart');
    this.cardIcon.setPosition(cx, y);
    y += this.cardIcon.height + CARD.hintGap;
    place(setColour(this.cardHint.setText(opts.touch ? UI_TEXT.againTouch : UI_TEXT.again), pal.mid), cx, y, 'center');

    this.card.setVisible(true);
    // The card's numbers say the round; the banner under them would overlap them.
    this.hideBanner();
    this.cardShown = dish;
    this.cardAt = opts.time;
    this.cardDrop = opts.drop ?? true;
    this.card.y = this.cardDrop ? CARD_DROP.from : 0;
  }

  hideCard() {
    this.card.setVisible(false);
    this.cardDish.stop();
    this.cardDog.stop();
    this.cardShown = null;
  }

  /** The round's banner in the top right (on entering it, or restarting from its sign); in Hell mode, the split under it. */
  banner(round: number, time: number, split: string | null = null) {
    const cap = capHeight(this.bannerTitle.scene);
    place(this.bannerTitle.setText(`${UI_TEXT.round} ${round}`), BANNER.right, BANNER.top, 'right');
    place(this.bannerSplit.setText(split ?? ''), BANNER.right, BANNER.top + cap * 2 + BANNER.splitGap, 'right');
    this.bannerAt = time;
  }

  /**
   * Hell mode's timer (null hides it): "HI" and your best in grey, then the clock in ink, like the
   * dino's score. Stopped at the finish line, it blinks.
   */
  timer(seconds: number | null, best: number | null, opts: { night: boolean; stopped: boolean; time: number }) {
    const on = seconds !== null && !(opts.stopped && Math.floor(opts.time * 4) % 2 === 1);
    for (const t of this.timerText) t.setVisible(on);
    if (!on) return;
    const pal = palette(opts.night);
    const [hi, bestText, now] = this.timerText as [Phaser.GameObjects.BitmapText, Phaser.GameObjects.BitmapText, Phaser.GameObjects.BitmapText];
    place(setColour(now.setText(formatTime(seconds)), pal.ink), TIMER.right, TIMER.top, 'right');
    hi.setVisible(best !== null);
    bestText.setVisible(best !== null);
    if (best === null) return;
    const bestRight = now.x - TIMER.gap;
    place(setColour(bestText.setText(formatTime(best)), pal.mid), bestRight, TIMER.top, 'right');
    place(setColour(hi.setText(UI_TEXT.hi), pal.mid), bestText.x - TIMER.hiGap, TIMER.top, 'right');
  }

  hideBanner() {
    this.bannerAt = -Infinity;
  }

  /**
   * The boss title card, `t` s after it starts (0 or less, or past its end: hidden). His name is
   * typed out a letter at a time, then his title appears. It times itself, and cuts off at the end.
   */
  bossCard(t: number) {
    const on = t > 0 && t < BOSS.seconds;
    this.boss.setVisible(on);
    if (!on) return;
    const shown = Phaser.Math.Clamp(Math.floor((t - BOSS.delay) / BOSS.letter) + 1, 0, BOSS_LETTERS);
    let n = 0;
    let name = '';
    for (const ch of BOSS.name) {
      if (ch !== ' ' && n++ >= shown) break;
      name += ch;
    }
    // Typed from where the whole name starts, so it doesn't shift as it grows.
    const full = lineWidth(this.bossName.setText(BOSS.name));
    place(this.bossName.setText(name.trimEnd()), Math.round(GAME_WIDTH / 2 - full / 2), BOSS.top);
    this.bossTitle.setVisible(t >= BOSS.delay + BOSS_LETTERS * BOSS.letter);
    place(this.bossTitle, GAME_WIDTH / 2, BOSS.top + capHeight(this.bossName.scene) * 3 + BOSS.titleGap, 'center');
  }

  /** "PRESS ANY KEY TO SKIP" in the bottom right corner during a cutscene you've seen before. */
  skipHint(on: boolean, touch: boolean, night: boolean) {
    this.hint.setVisible(on);
    if (!on) return;
    setColour(this.hint.setText(touch ? UI_TEXT.skipTouch : UI_TEXT.skip), palette(night).mid);
    place(this.hint, GAME_WIDTH - 8, GAME_HEIGHT - 8 - capHeight(this.hint.scene), 'right');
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

    // The banner blinks, holds, then fades out. The boss card is ink too.
    const a = bannerAlpha(opts.time - this.bannerAt);
    setColour(this.bannerTitle, pal.ink).setAlpha(a);
    setColour(this.bannerSplit, pal.ink).setAlpha(a);
    // The death card drops in and bounces once: the clatter, without a sound.
    if (this.cardShown) {
      const k = Phaser.Math.Clamp((opts.time - this.cardAt) / CARD_DROP.time, 0, 1);
      this.card.y = this.cardDrop ? Math.round(CARD_DROP.from * (1 - Phaser.Math.Easing.Bounce.Out(k))) : 0;
    }
    setColour(this.bossName, pal.ink);
    setColour(this.bossTitle, pal.ink);

    // Red at the edges when one more hit means capture (while being chased).
    const gap = runGap(run, t);
    // (Cậu Vàng counts too, in rounds 7–9: he keeps coming while the husband lies in the road.)
    const chasing = p.state === 'chase' || p.state === 'warn' || p.state === 'landed' || p.state === 'enter' || p.state === 'getup' || houndChasing(run.hound);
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
      setColour(this.debugText.setText(`${t.regrowth} · R${run.first + run.at + 1} · hits ${run.stats.hits}`), pal.ink);
      place(this.debugText, BAR.x + full + 6, BAR.y + BAR.h / 2 - Math.floor(capHeight(this.debugText.scene) / 2));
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
      for (const sl of run.slippers) if (sl.state === 'flying') box(slipperBox(sl), RED);
      world.lineStyle(1, 0x3a7bd5).lineBetween(pursuerX + t.grabReach, GROUND_Y - 40, pursuerX + t.grabReach, GROUND_Y);
      const h = run.hound;
      if (houndChasing(h)) world.lineStyle(1, 0x3a7bd5).lineBetween(h.x + t.grabReach, GROUND_Y - 24, h.x + t.grabReach, GROUND_Y);
      if (p.lunge && (p.state === 'dash' || p.state === 'dive')) {
        world.lineStyle(1, RED).lineBetween(p.lunge.target, GROUND_Y - 6, p.lunge.target, GROUND_Y + 4);
      }
    }
  }
}
