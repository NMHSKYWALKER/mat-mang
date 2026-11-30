// The street, in the grey world's art (art/*.art, installed from the approved set by
// scripts/art/world/install.ts): clouds by day, stars and the moon by night, tube houses at half
// parallax, the ground, a street sign at the start of every round (showing the
// round's number), the bushes, every obstacle in each of its states, the round-end strips, and the
// mouth of the alley at the finish of round 10, with its glow.
//
// All of it is on the world layer, which the world camera inverts at night (stage.ts), except
// the finish glow: light stays light, so it's on the front layer.

import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, GROUND_Y } from '../config.ts';
import { KINDS, type Obstacle } from '../sim/obstacles.ts';
import { roundEnd, roundNumber, type RunState } from '../sim/run.ts';
import type { Stage } from './stage.ts';
import { lineWidth, pixelText, place } from './text.ts';

const ATLAS = 'sprites';
export const GLOW_TEXTURE = 'finish-glow';
/** Height of the balconies the flower pots fall from (px above the ground): art/balcony.art's rail. */
const BALCONY_Y = 118;
/** The street sign's plate: its bottom edge, px above the ground (the post is this tall). */
const SIGN_Y = 62;
/** The plate around the number: 3 px of outline and rim, then 16 px for the text. */
const SIGN_RIM = 3;
const SIGN_INNER = 16;
/** The mouth of the alley sheet reaches this far past the finish line (art/mouth.art). */
const MOUTH_PAST = 16;

/** Draw order on the world layer (the paper is at −100). */
const DEPTH = {
  sky: 0,
  houses: 0.5,
  ground: 1,
  /** House fronts at full scroll: the gate, the balcony, the alley's mouth. */
  facade: 1.2,
  sign: 1.5,
  signText: 1.6,
  bush: 1.8,
  roundEnd: 1.9,
  obstacle: 2,
  /** What sits in front of its own obstacle (the falling pot over its shadow). */
  front: 2.1,
} as const;

/** The clouds by day (x, top), at a fifth of the scroll, wrapping every 700 px. */
const CLOUDS = [
  [120, 34],
  [330, 18],
  [560, 44],
  [790, 26],
] as const;

function bakeGlow(scene: Phaser.Scene) {
  if (scene.textures.exists(GLOW_TEXTURE)) return;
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

/** Images handed out afresh every frame: whatever's on screen takes one, the rest hide. */
class ImagePool {
  private readonly scene: Phaser.Scene;
  private readonly layer: Phaser.GameObjects.Layer;
  private readonly items: Phaser.GameObjects.Image[] = [];
  private used = 0;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    this.scene = scene;
    this.layer = layer;
  }

  begin() {
    this.used = 0;
  }

  /** Shows `frame` with its pivot (from the art) at x, y. */
  put(frame: string, x: number, y: number, depth: number) {
    let im = this.items[this.used];
    if (!im) {
      im = this.scene.add.image(0, 0, ATLAS, frame);
      this.layer.add(im);
      this.items.push(im);
    }
    this.used++;
    // setFrame takes the frame's pivot as the origin.
    if (im.frame.name !== frame) im.setFrame(frame);
    im.setPosition(Math.round(x), Math.round(y)).setDepth(depth).setVisible(true);
  }

  end() {
    for (let i = this.used; i < this.items.length; i++) this.items[i]!.setVisible(false);
  }
}

export class WorldView {
  private readonly scene: Phaser.Scene;
  private readonly stage: Stage;
  private readonly clouds: Phaser.GameObjects.Image[];
  private readonly stars: Phaser.GameObjects.TileSprite;
  private readonly moon: Phaser.GameObjects.Image;
  private readonly houses: Phaser.GameObjects.TileSprite;
  private readonly ground: Phaser.GameObjects.TileSprite;
  private readonly signG: Phaser.GameObjects.Graphics;
  private readonly pool: ImagePool;
  /** The glow on the horizon in round 10, then over the finish line (front layer). */
  readonly glow: Phaser.GameObjects.Image;
  private readonly beam: Phaser.GameObjects.Rectangle;
  private signs: Array<{ x: number; text: Phaser.GameObjects.BitmapText }> = [];
  private signsFor: RunState | null = null;
  /** The sheet each obstacle width is drawn from (`pothole-w60` for a 60-px pothole), cached. */
  private readonly sheets = new Map<string, string>();
  /** Extra glow during the ending (0–1): it swells until the screen is white. */
  swell = 0;

  constructor(scene: Phaser.Scene, stage: Stage) {
    this.scene = scene;
    this.stage = stage;
    bakeGlow(scene);
    const fixed = <T extends Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth>(o: T, depth: number) => {
      o.setScrollFactor(0).setDepth(depth);
      return o;
    };
    this.clouds = CLOUDS.map(() => fixed(scene.add.image(0, 0, ATLAS, 'cloud/idle').setOrigin(0, 0), DEPTH.sky));
    this.stars = fixed(scene.add.tileSprite(0, 6, GAME_WIDTH, 60, ATLAS, 'stars/idle').setOrigin(0, 0), DEPTH.sky);
    this.moon = fixed(scene.add.image(0, 18, ATLAS, 'moon/idle').setOrigin(0, 0), DEPTH.sky);
    this.houses = fixed(scene.add.tileSprite(0, GROUND_Y, GAME_WIDTH, 150, ATLAS, 'houses/strip').setOrigin(0, 1), DEPTH.houses);
    // The ground tile's row 2 is the ground line; it reaches the bottom of the screen.
    this.ground = fixed(scene.add.tileSprite(0, GROUND_Y - 2, GAME_WIDTH, GAME_HEIGHT - GROUND_Y + 2, ATLAS, 'ground/tile').setOrigin(0, 0), DEPTH.ground);
    this.signG = scene.add.graphics().setDepth(DEPTH.sign);
    stage.world.add([...this.clouds, this.stars, this.moon, this.houses, this.ground, this.signG]);
    this.pool = new ImagePool(scene, stage.world);

    this.glow = scene.add.image(0, GROUND_Y - 30, GLOW_TEXTURE).setScrollFactor(0).setDepth(1).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.beam = scene.add.rectangle(0, 0, 3, GROUND_Y, 0xfff6d8).setOrigin(0.5, 0).setScrollFactor(0).setDepth(1).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    stage.front.add([this.glow, this.beam]);
  }

  /** The street signs, one per round start showing that round's number, made once per attempt. */
  private ensureSigns(run: RunState) {
    if (this.signsFor === run) return;
    this.signsFor = run;
    for (const s of this.signs) s.text.destroy();
    this.signs = run.starts.map((x, i) => {
      // Inside the plate's rim: 3 px above the capitals (room for the marks), 4 below.
      const text = place(pixelText(this.scene, String(roundNumber(run, i)), COLORS.paper), x, sy(SIGN_Y) - SIGN_RIM - SIGN_INNER + 3, 'center').setDepth(DEPTH.signText);
      this.stage.world.add(text);
      return { x, text };
    });
  }

  update(run: RunState, scrollX: number, time: number) {
    this.ensureSigns(run);
    const left = scrollX - 90;
    const right = scrollX + GAME_WIDTH + 90;
    const last = run.rounds.length - 1;
    /** The finish line, if this attempt runs to the end of round 10. */
    const finish = run.first + last === 9 ? roundEnd(run, last) : null;

    this.updateSky(run, scrollX);
    this.houses.tilePositionX = Math.round(scrollX * 0.5);
    // Past the alley's mouth there are no more houses: that's the big road.
    const housesW = finish === null ? GAME_WIDTH : Phaser.Math.Clamp(Math.round(finish - scrollX) + MOUTH_PAST, 0, GAME_WIDTH);
    this.houses.setVisible(housesW > 0);
    if (housesW > 0 && housesW !== this.houses.width) this.houses.setSize(housesW, this.houses.height);
    this.ground.tilePositionX = Math.round(scrollX);

    this.drawSigns(scrollX);
    const pool = this.pool;
    pool.begin();

    // Bushes (decoys) and the one Cậu Vàng hides in: it rustles once he's been called.
    for (const p of run.props) if (p.x > left && p.x < right) pool.put('bush/idle', p.x, GROUND_Y, DEPTH.bush);
    const d = run.dog;
    if (d && d.bushX > left && d.bushX < right) pool.put(d.state === 'rustle' ? this.animFrame('bush/rustle', time) : 'bush/idle', d.bushX, GROUND_Y, DEPTH.bush);

    for (const o of run.obstacles) {
      if (o.box.x + o.box.w < left) continue;
      if (o.box.x > right) break;
      this.drawObstacle(o, time);
    }

    // A chequered strip across the lane at every round's end but the last.
    for (let i = 0; i < last; i++) {
      const x = roundEnd(run, i);
      if (x > left && x < right) pool.put('roundend/idle', x, GROUND_Y, DEPTH.roundEnd);
    }
    // The last one is the mouth of the alley: the corner house, its HẺM sign, a street lamp.
    if (finish !== null && finish > left && finish < right + 100) pool.put('mouth/idle', finish, GROUND_Y, DEPTH.facade);
    pool.end();

    this.updateGlow(run, scrollX, time);
  }

  /** Clouds by day; stars and the moon by night (drawn dark, so the inversion lights them). */
  private updateSky(run: RunState, scrollX: number) {
    const night = Phaser.Math.Clamp(this.stage.night, 0, 1);
    this.clouds.forEach((c, i) => {
      const [x, y] = CLOUDS[i]!;
      const sx = x - Math.round(scrollX * 0.2);
      c.setPosition((((sx % 700) + 700) % 700) - 100, y)
        .setAlpha(1 - night)
        .setVisible(night < 1);
    });
    this.stars.tilePositionX = Math.round(scrollX * 0.1);
    this.stars.setAlpha(night).setVisible(night > 0);
    // The moon drifts slowly left across a whole night's run, in the top-left sky: the round
    // banner and the death count are top right, a dish's name top centre.
    this.moon
      .setX(70 - Math.round((scrollX - run.starts[0]!) * 0.002))
      .setAlpha(night)
      .setVisible(night > 0);
  }

  /**
   * Each round's street sign: a post, and a plate sized to the number. Drawn the way the approved
   * sign is (art/drafts/world-b-v2-sign.art): a dark plate with a light rim inside a 2 px outline,
   * corners cut, the number in paper.
   */
  private drawSigns(scrollX: number) {
    const g = this.signG.clear();
    for (const s of this.signs) {
      const w = lineWidth(s.text) + 10 + 2 * SIGN_RIM;
      const h = SIGN_INNER + 2 * SIGN_RIM;
      const x = s.text.x - 5 - SIGN_RIM; // whole pixels, around the text
      const y = sy(SIGN_Y) - h;
      const on = x + w > scrollX - 10 && x < scrollX + GAME_WIDTH + 10;
      s.text.setVisible(on);
      if (!on) continue;
      g.fillStyle(COLORS.mid).fillRect(s.x - 1, sy(SIGN_Y), 1, SIGN_Y);
      g.fillStyle(COLORS.ink).fillRect(s.x, sy(SIGN_Y), 1, SIGN_Y);
      g.fillRect(x + 1, y, w - 2, h).fillRect(x, y + 1, w, h - 2);
      g.fillStyle(COLORS.light).fillRect(x + 2, y + 2, w - 4, h - 4);
      g.fillStyle(COLORS.ink).fillRect(x + 3, y + 3, w - 6, h - 6);
    }
  }

  /** The frame an animation (from art/*.art) shows `t` seconds in, looping. */
  private animFrame(key: string, t: number): string {
    const a = this.scene.anims.get(key);
    if (!a) return `${key.split('/')[0]}/idle`;
    const i = Math.floor(t * a.frameRate) % a.frames.length;
    return String(a.frames[Math.max(0, i)]!.textureFrame);
  }

  /** Its sheet: a wider-than-usual pothole, wires or washing has its own drawing. */
  private sheetFor(o: Obstacle): string {
    if (o.box.w === KINDS[o.kind].w) return o.kind;
    const key = `${o.kind}-w${o.box.w}`;
    let sheet = this.sheets.get(key);
    if (sheet === undefined) {
      const frames = this.scene.textures.get(ATLAS);
      sheet = frames.has(`${key}/idle`) || frames.has(`${key}/inside`) ? key : o.kind;
      this.sheets.set(key, sheet);
    }
    return sheet;
  }

  private drawObstacle(o: Obstacle, time: number) {
    const put = (frame: string, x: number, y: number, depth: number = DEPTH.obstacle) => this.pool.put(frame, x, y, depth);
    const s = this.sheetFor(o);
    const { x, y, w, h } = o.box;
    const base = sy(y);
    switch (o.kind) {
      case 'stool':
      case 'pot':
      case 'parked':
      case 'pothole':
        // "hit": the chicken ran into it; "wreck": the husband slid into it.
        put(`${s}/${o.smashed ? 'wreck' : o.hit ? 'hit' : 'idle'}`, x, base);
        return;
      case 'wires':
      case 'clothesline':
        // The husband slides under these: they're never wrecked.
        put(o.hit ? `${s}/hit` : this.animFrame(`${s}/sway`, time + x * 0.01), x, base);
        return;
      case 'moto': {
        // The house's folding gate opens (the warning), then the bike backs out into the lane.
        const tm = o.timed!;
        const k = tm.state === 'warn' ? tm.t / tm.warn : 0;
        const gate = o.smashed || tm.state === 'block' || tm.state === 'gone' ? 'open' : tm.state === 'idle' ? 'closed' : k < 0.3 ? 'open1' : k < 0.6 ? 'open2' : 'open';
        put(`gate/${gate}`, x, GROUND_Y, DEPTH.facade);
        if (o.smashed) put(`${s}/wreck`, x, base);
        else if (tm.state === 'block' || (o.hit && tm.state !== 'gone')) put(`${s}/${o.hit ? 'hit' : 'out'}`, x, base);
        else if (tm.state === 'warn' && k > 0.35) put(`${s}/inside`, x, base);
        return;
      }
      case 'cart': {
        // In the lane until its vendor pushes it off (it rocks), then back against the wall.
        const tm = o.timed!;
        const frame = o.smashed ? 'wreck' : tm.state === 'gone' ? 'gone' : o.hit ? 'hit' : tm.state === 'block' ? null : 'idle';
        put(frame ? `${s}/${frame}` : this.animFrame(`${s}/push`, time), x, base);
        return;
      }
      case 'fallpot': {
        // A pot on a balcony: it wobbles while its shadow on the road grows, falls through
        // chicken height and smashes.
        const tm = o.timed!;
        const cx = x + Math.round(w / 2);
        put('balcony/idle', x, GROUND_Y, DEPTH.facade);
        if (o.smashed || o.hit || tm.state === 'gone') {
          put(`${s}/shards`, cx, GROUND_Y);
          return;
        }
        let potY = BALCONY_Y; // its bottom, px above the ground
        let frame = `${s}/idle`;
        if (tm.state === 'warn') {
          const k = tm.t / tm.warn;
          put(`fallpot-shadow/s${Math.min(4, 1 + Math.floor(k * 4))}`, cx, GROUND_Y);
          const fall = Math.max(0, (k - 0.45) / 0.55); // wobbles first, then drops
          potY = BALCONY_Y - (BALCONY_Y - h) * fall * fall;
          frame = fall > 0 ? `${s}/fall` : this.animFrame(`${s}/wobble`, time);
        } else if (tm.state === 'block') {
          put('fallpot-shadow/s4', cx, GROUND_Y);
          potY = h * (1 - tm.t / tm.block);
          frame = `${s}/fall`;
        }
        put(frame, cx, sy(Math.round(potY)), DEPTH.front);
        return;
      }
    }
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
