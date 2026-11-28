// The street in grey boxes: a skyline at half parallax, the ground, obstacles and the finish.
// The ground and skyline are textures baked once and scrolled; obstacles are redrawn each frame
// (only the ones on screen), which is plenty for a few dozen boxes.

import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, GROUND_Y } from '../config.ts';
import type { Obstacle } from '../sim/obstacles.ts';
import type { RunState } from '../sim/run.ts';

const GROUND_TILE = 'ground-tile';
const SKYLINE_TILE = 'skyline-tile';
const SKYLINE_H = 70;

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
}

export class WorldView {
  private readonly ground: Phaser.GameObjects.TileSprite;
  private readonly skyline: Phaser.GameObjects.TileSprite;
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    bakeTextures(scene);
    this.skyline = scene.add.tileSprite(0, GROUND_Y - SKYLINE_H + 1, GAME_WIDTH, SKYLINE_H, SKYLINE_TILE).setOrigin(0, 0).setScrollFactor(0).setDepth(0);
    this.ground = scene.add.tileSprite(0, GROUND_Y, GAME_WIDTH, 16, GROUND_TILE).setOrigin(0, 0).setScrollFactor(0).setDepth(1);
    scene.add.rectangle(0, GROUND_Y + 16, GAME_WIDTH, GAME_HEIGHT - GROUND_Y - 16, COLORS.light).setOrigin(0, 0).setScrollFactor(0).setDepth(1);
    this.g = scene.add.graphics().setDepth(2);
  }

  update(run: RunState, scrollX: number, time: number) {
    this.ground.tilePositionX = scrollX;
    this.skyline.tilePositionX = Math.round(scrollX * 0.5);
    const g = this.g.clear();
    const left = scrollX - 60;
    const right = scrollX + GAME_WIDTH + 60;
    for (const o of run.obstacles) {
      if (o.box.x + o.box.w < left || o.box.x > right) continue;
      drawObstacle(g, o, time);
    }
    const fx = run.round.length;
    if (fx > left && fx < right) drawFinish(g, fx);
  }
}

const sy = (y: number) => GROUND_Y - y; // world height → screen y

function drawObstacle(g: Phaser.GameObjects.Graphics, o: Obstacle, time: number) {
  const { x, y, w, h } = o.box;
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
    case 'pothole': {
      // A hole in the road: it cuts the ground line.
      g.fillStyle(COLORS.paper).fillRect(x, GROUND_Y, w, 1);
      g.fillStyle(ink).fillRect(x, GROUND_Y, 1, 4).fillRect(x + w - 1, GROUND_Y, 1, 4).fillRect(x + 1, GROUND_Y + 3, w - 2, 2);
      g.fillStyle(COLORS.mid).fillRect(x + 1, GROUND_Y + 1, w - 2, 2);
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
  }
}

function drawFinish(g: Phaser.GameObjects.Graphics, x: number) {
  // A street sign on a pole, and a chequered line across the road.
  g.fillStyle(COLORS.ink).fillRect(x, sy(56), 2, 56);
  g.fillRect(x - 14, sy(60), 30, 14);
  g.fillStyle(COLORS.paper).fillRect(x - 12, sy(58), 26, 10);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) g.fillStyle(COLORS.ink).fillRect(x - 10 + i * 6, sy(56) + j * 4, 6, 4);
  for (let i = 0; i < 4; i++) g.fillStyle(i % 2 ? COLORS.mid : COLORS.ink).fillRect(x - 4 + i * 2, GROUND_Y + 1, 2, 2);
}
