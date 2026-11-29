// The street in grey boxes: a skyline at half parallax, the ground, obstacles, bushes, the street
// sign at the start of every round (the alley addresses get deeper each round), and the glowing
// finish line at the end of round 10. The ground and skyline are textures baked once and
// scrolled; everything else is redrawn each frame (only what's on screen).
//
// All of it is on the world layer, which the world camera inverts at night (stage.ts), except
// the finish glow: light stays light, so it's on the front layer.

import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, GROUND_Y } from '../config.ts';
import type { Obstacle } from '../sim/obstacles.ts';
import { roundEnd, type RunState } from '../sim/run.ts';
import { drawBush } from './placeholders.ts';
import type { Stage } from './stage.ts';
import { lineWidth, pixelText, place } from './text.ts';

const GROUND_TILE = 'ground-tile';
const SKYLINE_TILE = 'skyline-tile';
export const GLOW_TEXTURE = 'finish-glow';
const SKYLINE_H = 70;
/** Height of the balconies the flower pots fall from (px above the ground). */
const BALCONY_Y = 118;
/** The plate of a street sign (px above the ground, its bottom edge). */
const SIGN_Y = 62;

/** Small deterministic random numbers, so the street looks the same every time. */
function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function bakeTextures(scene: Phaser.Scene) {
  if (scene.textures.exists(GROUND_TILE)) return;
  const g = scene.make.graphics({}, false);

  // Ground: the line plus dino-style specks under it.
  const rand = rng(7);
  g.fillStyle(COLORS.ink).fillRect(0, 0, 256, 1);
  for (let x = 0; x < 256; x += 3 + Math.floor(rand() * 9)) {
    g.fillStyle(rand() < 0.5 ? COLORS.ink : COLORS.mid).fillRect(x, 3 + Math.floor(rand() * 8), 1 + Math.floor(rand() * 3), 1);
  }
  g.generateTexture(GROUND_TILE, 256, 16);
  g.clear();

  // Skyline: alley house fronts, light grey, with windows and balconies.
  const r2 = rng(42);
  let x = 0;
  while (x < 320) {
    const w = Math.min(320 - x, 34 + Math.floor(r2() * 30));
    const h = 36 + Math.floor(r2() * (SKYLINE_H - 36));
    const top = SKYLINE_H - h;
    g.fillStyle(COLORS.light).fillRect(x, top, w - 2, h);
    g.fillStyle(COLORS.paper);
    for (let wy = top + 6; wy < SKYLINE_H - 14; wy += 14) {
      for (let wx = x + 5; wx < x + w - 9; wx += 11) g.fillRect(wx, wy, 5, 6);
    }
    if (r2() < 0.6) g.fillStyle(COLORS.mid).fillRect(x + 3, top + 18, w - 8, 1); // balcony rail
    x += w;
  }
  g.generateTexture(SKYLINE_TILE, 320, SKYLINE_H);
  g.destroy();

  // The finish line's glow: the one soft, blurry thing in the game.
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 250, 225, 1)');
  grad.addColorStop(0.25, 'rgba(255, 240, 190, 0.75)');
  grad.addColorStop(0.6, 'rgba(255, 225, 150, 0.22)');
  grad.addColorStop(1, 'rgba(255, 220, 140, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  scene.textures.addCanvas(GLOW_TEXTURE, canvas);
}

const sy = (y: number) => GROUND_Y - y; // world height → screen y

export class WorldView {
  private readonly scene: Phaser.Scene;
  private readonly stage: Stage;
  private readonly ground: Phaser.GameObjects.TileSprite;
  private readonly skyline: Phaser.GameObjects.TileSprite;
  private readonly g: Phaser.GameObjects.Graphics;
  /** The glow on the horizon in round 10, then over the finish line (front layer). */
  readonly glow: Phaser.GameObjects.Image;
  private readonly beam: Phaser.GameObjects.Rectangle;
  private signs: Array<{ x: number; text: Phaser.GameObjects.BitmapText }> = [];
  private signsFor: RunState | null = null;
  /** Extra glow during the ending (0–1): it swells until the screen is white. */
  swell = 0;

  constructor(scene: Phaser.Scene, stage: Stage) {
    this.scene = scene;
    this.stage = stage;
    bakeTextures(scene);
    this.skyline = scene.add.tileSprite(0, GROUND_Y - SKYLINE_H + 1, GAME_WIDTH, SKYLINE_H, SKYLINE_TILE).setOrigin(0, 0).setScrollFactor(0).setDepth(0);
    this.ground = scene.add.tileSprite(0, GROUND_Y, GAME_WIDTH, 16, GROUND_TILE).setOrigin(0, 0).setScrollFactor(0).setDepth(1);
    const below = scene.add.rectangle(0, GROUND_Y + 16, GAME_WIDTH, GAME_HEIGHT - GROUND_Y - 16, COLORS.light).setOrigin(0, 0).setScrollFactor(0).setDepth(1);
    this.g = scene.add.graphics().setDepth(2);
    stage.world.add([this.skyline, this.ground, below, this.g]);

    this.glow = scene.add.image(0, GROUND_Y - 30, GLOW_TEXTURE).setScrollFactor(0).setDepth(1).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.beam = scene.add.rectangle(0, 0, 3, GROUND_Y, 0xfff6d8).setOrigin(0.5, 0).setScrollFactor(0).setDepth(1).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    stage.front.add([this.glow, this.beam]);
  }

  /** The street signs, one per round start, made once per attempt. */
  private ensureSigns(run: RunState) {
    if (this.signsFor === run) return;
    this.signsFor = run;
    for (const s of this.signs) s.text.destroy();
    this.signs = run.starts.map((x, i) => {
      // On the plate (16 px tall): 3 px above the capitals, 4 below.
      const text = place(pixelText(this.scene, run.rounds[i]!.address, 0xf7f7f7), x, sy(SIGN_Y) - 13, 'center').setDepth(3);
      this.stage.world.add(text);
      return { x, text };
    });
  }

  update(run: RunState, scrollX: number, time: number) {
    this.ensureSigns(run);
    this.ground.tilePositionX = scrollX;
    this.skyline.tilePositionX = Math.round(scrollX * 0.5);
    const g = this.g.clear();
    const left = scrollX - 60;
    const right = scrollX + GAME_WIDTH + 60;

    // Street signs (the round's checkpoint) with the address on a plate.
    for (const s of this.signs) {
      const w = lineWidth(s.text) + 10;
      const plate = s.text.x - 5; // whole pixels, around the text
      const on = plate + w > scrollX - 10 && plate < scrollX + GAME_WIDTH + 10;
      s.text.setVisible(on);
      if (!on) continue;
      g.fillStyle(COLORS.ink).fillRect(s.x - 1, sy(SIGN_Y), 2, SIGN_Y);
      g.fillRect(plate - 1, sy(SIGN_Y) - 17, w + 2, 18);
      g.fillStyle(COLORS.mid).fillRect(plate, sy(SIGN_Y) - 16, w, 16);
    }

    // Bushes (decoys) and the one Cậu Vàng hides in: it rustles once he's been called.
    for (const p of run.props) if (p.x > left && p.x < right) drawBush(g, p.x, GROUND_Y);
    const d = run.dog;
    if (d && d.bushX > left && d.bushX < right) {
      const wobble = d.state === 'rustle' ? Math.round(Math.sin(time * 40) * 1.5) : 0;
      drawBush(g, d.bushX, GROUND_Y, wobble);
    }

    for (const o of run.obstacles) {
      if (o.box.x + o.box.w < left) continue;
      if (o.box.x > right) break;
      drawObstacle(g, o, time);
    }

    // A chequered line across the road at every round's end but the last.
    for (let i = 0; i < run.rounds.length - 1; i++) {
      const x = roundEnd(run, i);
      if (x > left && x < right) for (let k = 0; k < 4; k++) g.fillStyle(k % 2 ? COLORS.mid : COLORS.ink).fillRect(x - 4 + k * 2, GROUND_Y + 1, 2, 2);
    }

    this.updateGlow(run, scrollX, time);
  }

  /**
   * The finish line glows from the start of the last round: on the horizon at the right edge
   * while it's still ahead, brighter as you get closer, then over the line itself.
   */
  private updateGlow(run: RunState, scrollX: number, time: number) {
    const last = run.rounds.length - 1;
    const isFinale = run.first + last === 9 && run.at === last;
    this.glow.setVisible(isFinale);
    this.beam.setVisible(isFinale);
    if (!isFinale) return;
    const start = run.starts[last]!;
    const end = roundEnd(run, last);
    const k = Phaser.Math.Clamp((run.chicken.x - start) / (end - start), 0, 1);
    const screenX = end - scrollX;
    const x = Math.min(screenX, GAME_WIDTH + 40);
    const pulse = 1 + Math.sin(time * 2.2) * 0.04;
    const swell = this.swell;
    this.glow
      .setPosition(swell > 0 ? Phaser.Math.Linear(x, GAME_WIDTH / 2, swell) : x, Phaser.Math.Linear(GROUND_Y - 40, GAME_HEIGHT / 2, swell))
      .setScale((0.55 + 0.75 * k) * pulse + swell * 6)
      .setAlpha(Math.min(1, 0.35 + 0.65 * k + swell));
    this.beam
      .setPosition(screenX, 0)
      .setVisible(screenX > -10 && screenX < GAME_WIDTH + 10)
      .setAlpha(0.45 + 0.25 * Math.sin(time * 5));
  }
}

function drawObstacle(g: Phaser.GameObjects.Graphics, o: Obstacle, time: number) {
  const { x, y, w, h } = o.box;
  if (o.smashed) {
    drawDebris(g, o);
    return;
  }
  const ink = o.hit ? COLORS.mid : COLORS.ink;
  switch (o.kind) {
    case 'stool': {
      // A plastic stool: seat and two legs.
      g.fillStyle(ink).fillRect(x, sy(h), w, 3);
      g.fillRect(x + 1, sy(h) + 3, 2, h - 3).fillRect(x + w - 3, sy(h) + 3, 2, h - 3);
      g.fillRect(x + 3, sy(h * 0.45), w - 6, 1);
      break;
    }
    case 'pot': {
      // A pot with a leafy plant.
      const potH = Math.round(h * 0.45);
      g.fillStyle(ink).fillRect(x + 1, sy(potH), w - 2, potH).fillRect(x, sy(potH), w, 2);
      g.fillTriangle(x + w / 2, sy(h), x + 1, sy(potH) - 1, x + w - 1, sy(potH) - 1);
      g.fillStyle(COLORS.paper).fillRect(x + w / 2 - 1, sy(h) + 6, 1, h - potH - 7);
      break;
    }
    case 'wires': {
      // A tangle of electric wires sagging between two cables that hang from above, low enough
      // to duck under. (The hitbox reaches the top of the screen: you can't jump over it.)
      const bottom = sy(y);
      g.lineStyle(1, COLORS.mid).lineBetween(x + 3, 0, x + 3, bottom - 8).lineBetween(x + w - 4, 0, x + w - 4, bottom - 10);
      g.fillStyle(o.hit ? COLORS.light : COLORS.mid).fillRect(x + 1, bottom - 9, w - 2, 6);
      g.lineStyle(1, ink);
      for (let i = 0; i < 3; i++) {
        const yy = bottom - 1 - i * 3;
        g.beginPath().moveTo(x - 4, yy - 5 + i);
        g.lineTo(x + w * 0.45, yy).lineTo(x + w + 4, yy - 4 - i).strokePath();
      }
      break;
    }
    case 'clothesline': {
      // Washing on a line across the alley: shirts and a towel hanging down to duck height.
      const bottom = sy(y);
      const line = bottom - 26;
      g.lineStyle(1, COLORS.mid).lineBetween(x - 6, 0, x - 6, line).lineBetween(x + w + 6, 0, x + w + 6, line);
      g.lineStyle(1, ink).lineBetween(x - 6, line, x + w + 6, line + 1);
      const sway = Math.round(Math.sin(time * 2 + x) * 1);
      g.fillStyle(ink);
      // A shirt (with sleeves), a towel, a pair of shorts.
      g.fillRect(x + sway, line + 1, 16, 4).fillRect(x + 3 + sway, line + 5, 10, 21);
      g.fillStyle(o.hit ? COLORS.light : COLORS.mid).fillRect(x + 19 + sway, line + 1, 12, 25);
      g.fillStyle(ink).fillRect(x + 34 + sway, line + 1, 16, 8).fillRect(x + 34 + sway, line + 9, 6, 12).fillRect(x + 44 + sway, line + 9, 6, 12);
      break;
    }
    case 'pothole': {
      // A hole in the road: it cuts the ground line.
      g.fillStyle(COLORS.paper).fillRect(x, GROUND_Y, w, 1);
      g.fillStyle(ink).fillRect(x, GROUND_Y, 1, 4).fillRect(x + w - 1, GROUND_Y, 1, 4).fillRect(x + 1, GROUND_Y + 3, w - 2, 2);
      g.fillStyle(COLORS.mid).fillRect(x + 1, GROUND_Y + 1, w - 2, 2);
      break;
    }
    case 'parked': {
      // A parked motorbike, side on: too long and too tall for a short hop.
      g.fillStyle(ink).fillCircle(x + 7, sy(6), 6).fillCircle(x + w - 7, sy(6), 6);
      g.fillStyle(COLORS.paper).fillCircle(x + 7, sy(6), 2).fillCircle(x + w - 7, sy(6), 2);
      g.fillStyle(ink).fillRect(x + 8, sy(14), w - 16, 7);
      g.fillRect(x + 10, sy(h), 14, 4); // seat
      g.fillRect(x + w - 10, sy(h + 2), 2, 9).fillRect(x + w - 13, sy(h + 2), 7, 2); // handlebar
      g.fillStyle(COLORS.mid).fillRect(x + 4, sy(12), 5, 2); // exhaust
      break;
    }
    case 'moto': {
      // A gate in the wall; the motorbike backs out of it into the lane.
      const tm = o.timed!;
      g.lineStyle(1, COLORS.mid).strokeRect(x - 3, sy(h + 8), w + 6, h + 8);
      if (tm.state === 'warn') {
        const k = tm.t / tm.warn; // backing out: slides in from the gate
        const blink = Math.floor(time * 10) % 2 === 0;
        g.fillStyle(COLORS.mid, 0.5 + 0.5 * k).fillRect(x, sy(h) - 8 + 8 * k, w, h);
        if (blink) g.fillStyle(COLORS.ink).fillRect(x + w / 2 - 1, sy(h + 22), 3, 8).fillRect(x + w / 2 - 1, sy(h + 12), 3, 3);
      } else if (tm.state === 'block' || (o.hit && tm.state !== 'gone')) {
        g.fillStyle(ink).fillRect(x + 2, sy(h), w - 4, h - 8);
        g.fillCircle(x + 7, sy(6), 6).fillCircle(x + w - 7, sy(6), 6);
        g.fillStyle(COLORS.paper).fillCircle(x + 7, sy(6), 2).fillCircle(x + w - 7, sy(6), 2);
        g.fillRect(x + 4, sy(h) + 4, 5, 3); // tail light
      }
      break;
    }
    case 'cart': {
      // A food cart in the lane. Come close and its owner starts pushing it off (it shakes), and
      // then it's gone, rolled back against the wall.
      const tm = o.timed!;
      if (tm.state === 'gone') {
        drawCart(g, x, sy(0) - 14, w, h - 14, COLORS.light, COLORS.light);
        break;
      }
      const moving = tm.state === 'block';
      const k = moving ? tm.t / tm.block : 0;
      const shake = moving ? Math.round(Math.sin(time * 50)) : 0;
      const lift = moving && k > 0.75 ? Math.round(((k - 0.75) / 0.25) * 12) : 0;
      drawCart(g, x + shake, sy(0) - lift, w, h, ink, COLORS.mid);
      if (moving && Math.floor(time * 8) % 2 === 0) {
        // The owner's arms pushing (a hint that it's going).
        g.fillStyle(COLORS.ink).fillRect(x + w + 1, sy(24) - lift, 6, 2).fillRect(x + w + 6, sy(30) - lift, 2, 8);
      }
      break;
    }
    case 'fallpot': {
      // A pot on a balcony. When you come close it tips: its shadow on the road grows while it
      // falls, it drops through chicken height, and smashes on the ground.
      const tm = o.timed!;
      const cx = x + w / 2;
      // A tall house front behind, with the balcony the pot sits on.
      g.fillStyle(COLORS.light).fillRect(cx - 26, sy(BALCONY_Y + 34), 52, BALCONY_Y + 34);
      g.fillStyle(COLORS.paper).fillRect(cx - 8, sy(BALCONY_Y + 26), 16, 20).fillRect(cx - 19, sy(60), 9, 10).fillRect(cx + 10, sy(60), 9, 10);
      g.fillStyle(COLORS.mid).fillRect(cx - 16, sy(BALCONY_Y), 32, 2); // the balcony ledge
      g.fillRect(cx - 16, sy(BALCONY_Y) - 9, 1, 9).fillRect(cx + 15, sy(BALCONY_Y) - 9, 1, 9).fillRect(cx - 16, sy(BALCONY_Y) - 9, 32, 1);
      if (tm.state === 'gone') {
        // Pieces and soil on the ground.
        g.fillStyle(ink).fillRect(cx - 9, sy(2), 5, 2).fillRect(cx + 3, sy(3), 4, 3).fillRect(cx - 2, sy(1), 3, 1);
        g.fillStyle(COLORS.mid).fillRect(cx - 6, sy(1), 12, 1);
        break;
      }
      let potY = BALCONY_Y; // its bottom, px above the ground
      if (tm.state === 'warn') {
        const k = tm.t / tm.warn;
        // The shadow: grows and darkens.
        g.fillStyle(COLORS.ink, 0.25 + 0.45 * k).fillEllipse(cx, GROUND_Y + 1, 6 + 16 * k, 3 + 2 * k);
        const fall = Math.max(0, (k - 0.45) / 0.55); // wobbles first, then drops
        potY = BALCONY_Y - (BALCONY_Y - h) * fall * fall;
        if (fall === 0) potY += Math.round(Math.sin(time * 40)) * 0.5;
      } else if (tm.state === 'block') {
        g.fillStyle(COLORS.ink, 0.7).fillEllipse(cx, GROUND_Y + 1, 22, 5);
        potY = h * (1 - tm.t / tm.block);
      }
      drawSmallPot(g, cx, sy(potY), ink);
      break;
    }
  }
}

function drawCart(g: Phaser.GameObjects.Graphics, x: number, bottom: number, w: number, h: number, ink: number, glass: number) {
  // Wheels, the cabinet, a glass case on top, the umbrella pole.
  g.fillStyle(ink).fillCircle(x + 6, bottom - 4, 4).fillCircle(x + w - 6, bottom - 4, 4);
  g.fillRect(x, bottom - 26, w, 18);
  g.fillStyle(glass).fillRect(x + 2, bottom - 38, w - 4, 12);
  g.fillStyle(ink).fillRect(x + 1, bottom - 39, w - 2, 1).fillRect(x + w / 2, bottom - h, 1, h - 39);
  g.fillRect(x - 4, bottom - h, w + 8, 3);
}

function drawSmallPot(g: Phaser.GameObjects.Graphics, cx: number, bottom: number, ink: number) {
  g.fillStyle(ink).fillRect(cx - 5, bottom - 8, 10, 8).fillRect(cx - 6, bottom - 9, 12, 2);
  g.fillTriangle(cx, bottom - 20, cx - 6, bottom - 9, cx + 6, bottom - 9);
}

/** What's left of an obstacle the husband slid into. */
function drawDebris(g: Phaser.GameObjects.Graphics, o: Obstacle) {
  const { x, w } = o.box;
  g.fillStyle(COLORS.ink);
  if (o.kind === 'wires' || o.kind === 'clothesline') return; // he slid under those
  g.fillRect(x - 2, sy(2), 5, 2).fillRect(x + w / 2, sy(3), 6, 3).fillRect(x + w + 3, sy(2), 4, 2);
  g.fillStyle(COLORS.mid).fillRect(x, sy(1), w + 6, 1);
}
