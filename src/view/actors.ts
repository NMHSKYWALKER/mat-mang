// The characters: the chicken (art/chicken.art), the auntie (art/auntie.art) and her shadow during
// the Drop, the husband (art/husband.art; red in the face in round 10), Cậu Vàng (art/cauvang.art:
// running with the husband in rounds 7–9, and in the bush at the end) and the thrown flip-flops
// (the cutscene's, and the ones she throws in rounds 4–5). All on the front layer: they keep their colours at night.
//
// update() poses them from the simulation (positions come in interpolated between sim steps).
// The cutscenes (src/scenes/cutscenes.ts) pose them directly with the show*() methods instead.

import Phaser from 'phaser';
import { COLORS, GROUND_Y } from '../config.ts';
import type { Hound } from '../sim/dog-chase.ts';
import { pursuerBaseSpeed } from '../sim/gap.ts';
import { isSolid } from '../sim/obstacles.ts';
import { bellyBox, shadowRadius } from '../sim/pursuer.ts';
import { currentRound, type RunState } from '../sim/run.ts';
import type { Tuning } from '../sim/tuning.ts';
import type { Point } from './bubbles.ts';
import { HUSBAND_HANG, holdsChicken, husbandAnims, husbandHeadAt, type HusbandShow } from './husband.ts';
import { dogHead, type DogPose } from './placeholders.ts';
import type { Speaker } from './speech-lines.ts';
import type { Stage } from './stage.ts';

/** Her sprite's height: the Drop shows her once she's this close to the top of the screen. */
const AUNTIE_H = 64;
/** From the top of her frames to the top of her head (px). */
const AUNTIE_HEAD = 4;
/** How fast she falls in the last moments of the Drop (px/s), so she's only on screen briefly. */
const FALL_SPEED = 520;
/**
 * Where the chicken's origin goes when it hangs from her fist, from hers. Her fist is at (35,25)
 * in her frames (origin 18,64); the chicken's feet are at (16,0) in its grabbed frames (origin
 * 18,31), drawn a pixel above her fist's centre so the fist covers them.
 */
export const HANG = { x: 35 - 18 - 16 + 18, y: 25 - 64 - 1 + 31 };
/** After a lunge lands on the chicken he lies on it this long, then gets up holding it (s). */
const LUNGE_PIN = 0.45;
/** Cậu Vàng's poses: the sim's, plus the catch (paws on the chicken). */
type DogShow = DogPose | 'catch';
const DOG_ANIMS: Record<DogShow, string> = {
  tail: 'cauvang/tail',
  eyes: 'cauvang/rustle',
  leap: 'cauvang/leap',
  run: 'cauvang/run',
  heap: 'cauvang/heap',
  sit: 'cauvang/sit',
  catch: 'cauvang/catch',
};
/** His leap frames are drawn with his underside this high (px), the default dogBottom. */
const DOG_LEAP_DRAWN = 18;
/** Running with the husband he bounds over the low things in the road (px before and after them; over their top). */
const HOP_RUNUP = 16;
const HOP_CLEAR = 6;
/** Taller things than this he just runs past, like the auntie does (px). */
const HOP_MAX = 26;
/** Round 10's sign: the husband flushes red, flickering this long first (s), every FLICKER_STEP. */
const RAGE_FLICKER = 0.6;
const FLICKER_STEP = 0.1;
/** Her throw animation lets go of the flip-flop this long in, at its own speed (after throw2: frame 6 at 12 fps). */
const THROW_RELEASE = 5 / 12;
/** After a release she holds her follow-through this long before running on (s). */
const FOLLOW_THROUGH = 0.3;

export interface ActorPositions {
  chickenX: number;
  chickenY: number;
  pursuerX: number;
  pursuerY: number;
  dogX: number;
  /** Cậu Vàng running with the husband (rounds 7–9). */
  houndX: number;
  /** s the drawing is behind the simulation (interpolation), for what's drawn straight from it (the flying slippers). */
  lag: number;
}

export class ActorsView {
  readonly chicken: Phaser.GameObjects.Sprite;
  readonly auntie: Phaser.GameObjects.Sprite;
  readonly husband: Phaser.GameObjects.Sprite;
  readonly slipper: Phaser.GameObjects.Sprite;
  readonly dog: Phaser.GameObjects.Sprite;
  /** Cậu Vàng running with the husband (rounds 7–9): his own sprite, apart from the one in the bush. */
  readonly hound: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Graphics;
  /** The flip-flops she throws in rounds 4–5, one sprite each (made as needed). */
  private readonly thrown: Phaser.GameObjects.Sprite[] = [];
  private readonly scene: Phaser.Scene;
  private readonly stage: Stage;
  /** The animations she's playing, in order (the last one loops); see showAuntie. */
  private auntieSeq = '';
  /** The same for the husband; see showHusband. */
  private husbandSeq = '';
  private husbandPose: HusbandShow | null = null;
  /** Round 10's flush: the attempt it's tracked for, whether he was red last frame, when he went red (null: not during this attempt). */
  private rageRun: RunState | null = null;
  private wasRed = false;
  private redAt: number | null = null;
  /** When the current catch happened (the `time` passed to update). */
  private caughtAt: number | null = null;

  constructor(scene: Phaser.Scene, stage: Stage) {
    this.scene = scene;
    this.stage = stage;
    this.shadow = scene.add.graphics().setDepth(3);
    // The chicken is drawn behind her, so when she holds it her fist covers its feet.
    this.chicken = scene.add.sprite(0, GROUND_Y, 'sprites', 'chicken/idle').setDepth(4);
    this.chicken.play('chicken/idle');
    this.auntie = scene.add.sprite(0, GROUND_Y, 'sprites', 'auntie/fall1').setDepth(5).setVisible(false);
    // The husband is drawn behind the chicken: when he holds it up it hangs in front of his belly.
    this.husband = scene.add.sprite(0, GROUND_Y, 'sprites', 'husband/idle1').setDepth(3.5).setVisible(false);
    // Cậu Vàng goes over the husband (he ends up on top of him) and over the chicken (he pins it).
    this.dog = scene.add.sprite(0, GROUND_Y, 'sprites', 'cauvang/idle1').setDepth(5).setVisible(false);
    // Running with the husband he's in front of him (he leads) and behind the chicken.
    this.hound = scene.add.sprite(0, GROUND_Y, 'sprites', 'cauvang/run1').setDepth(3.75).setVisible(false);
    this.slipper = scene.add.sprite(0, 0, 'sprites', 'slipper/spin1').setDepth(6).setVisible(false);
    this.slipper.play('slipper/spin');
    stage.front.add([this.shadow, this.husband, this.hound, this.chicken, this.auntie, this.dog, this.slipper]);
  }

  /** Where each speaker's head was drawn this frame (world px), for the speech bubbles. */
  readonly heads: Partial<Record<Speaker, Point>> = {};

  /** Clears what's redrawn every frame. Call before the show*() methods. */
  beginFrame() {
    delete this.heads.auntie;
    delete this.heads.husband;
    delete this.heads.dog;
    this.shadow.clear();
    this.husband.setVisible(false);
    this.dog.setVisible(false);
    this.hound.setVisible(false);
  }

  showChicken(x: number, y: number, anim: string, opts: { flip?: boolean; timeScale?: number; visible?: boolean } = {}) {
    this.chicken.play(anim, true);
    this.chicken.anims.timeScale = opts.timeScale ?? 1;
    this.chicken.setPosition(Math.round(x), Math.round(y)).setFlipX(!!opts.flip).setVisible(opts.visible ?? true);
  }

  /** Plays her animations one after another (the last one loops), unless they're already on. */
  showAuntie(x: number, y: number, seq: string[], opts: { flip?: boolean; timeScale?: number; visible?: boolean } = {}) {
    const key = seq.join(' ');
    if (key !== this.auntieSeq) {
      this.auntieSeq = key;
      this.auntie.anims.chain(); // drop anything still queued from before
      this.auntie.play(seq[0]!);
      if (seq.length > 1) this.auntie.chain(seq.slice(1));
    }
    this.auntie.anims.timeScale = opts.timeScale ?? 1;
    this.auntie.setPosition(Math.round(x), Math.round(y)).setFlipX(!!opts.flip).setVisible(opts.visible ?? true);
    // Her head, for speech bubbles (also while she's still up in the sky, out of sight).
    this.heads.auntie = { x: Math.round(x), y: Math.round(this.auntie.getBounds().top) + AUNTIE_HEAD };
  }

  hideAuntie() {
    this.auntie.setVisible(false);
  }

  /** The auntie's current frame (the cutscene times the slipper's release from it). */
  get auntieFrame(): string {
    return this.auntie.frame.name;
  }

  /** Plays his animations for a pose one after another (the last one loops), unless they're already on. */
  showHusband(x: number, pose: HusbandShow, opts: { flip?: boolean; h?: number; y?: number; timeScale?: number; red?: boolean } = {}) {
    const seq = husbandAnims(pose, opts.red);
    const key = seq.join(' ');
    if (key !== this.husbandSeq) {
      // Only his colour changed (round 10's flush): carry on from the same frame.
      const current = this.husband.anims.currentAnim?.key ?? '';
      const at = pose === this.husbandPose ? seq.findIndex((k) => sameAnim(k, current)) : -1;
      const progress = this.husband.anims.getProgress();
      this.husbandSeq = key;
      this.husbandPose = pose;
      this.husband.anims.chain(); // drop anything still queued from before
      this.husband.play(seq[Math.max(0, at)]!);
      if (at >= 0) this.husband.anims.setProgress(progress);
      if (Math.max(0, at) < seq.length - 1) this.husband.chain(seq.slice(Math.max(0, at) + 1));
    }
    this.husband.anims.timeScale = opts.timeScale ?? 1;
    // The dive is drawn on the ground line; the simulation says how high he is.
    const lift = pose === 'dive' ? Math.round(opts.h ?? 0) : 0;
    this.husband.setPosition(Math.round(x), (opts.y ?? GROUND_Y) - lift).setFlipX(!!opts.flip).setVisible(true);
    this.heads.husband = husbandHeadAt(this.husband.frame.name, this.husband.x, this.husband.y, !!opts.flip);
  }

  /** Cậu Vàng in a pose; `h` is his underside's height in the leap. */
  showDog(x: number, pose: DogShow, h = 0) {
    const y = pose === 'leap' ? GROUND_Y - Math.round(h - DOG_LEAP_DRAWN) : GROUND_Y;
    this.dog.play(DOG_ANIMS[pose], true);
    this.dog.setPosition(Math.round(x), y).setVisible(true);
    this.heads.dog = dogHead(Math.round(x), GROUND_Y, pose === 'catch' ? 'run' : pose, h);
  }

  /**
   * Cậu Vàng running with the husband. His frames face left (he comes at you from the front at
   * the end), so running after the chicken he's flipped. `h` lifts him off the road (a bound).
   */
  showHound(x: number, anim: string, opts: { right: boolean; h?: number; timeScale?: number; front?: boolean }) {
    this.hound.play(anim, true);
    this.hound.anims.timeScale = opts.timeScale ?? 1;
    this.hound
      .setPosition(Math.round(x), GROUND_Y - Math.round(opts.h ?? 0))
      .setFlipX(opts.right)
      .setDepth(opts.front ? 5 : 3.75)
      .setVisible(true);
  }

  showSlipper(x: number, y: number, visible = true) {
    this.slipper.setPosition(Math.round(x), Math.round(y)).setVisible(visible);
  }

  /** The Drop's shadow (also the slipper's, in the cutscene). */
  showShadow(x: number, radius: number, alpha: number) {
    this.shadow.fillStyle(COLORS.ink, alpha).fillEllipse(Math.round(x), GROUND_Y + 1, radius * 2, Math.max(4, radius * 0.6));
  }

  /** Just after a release: the newest slipper only just left her hand. */
  private followingThrough(run: RunState): boolean {
    const last = run.slippers[run.slippers.length - 1];
    return !!last && last.state === 'flying' && last.t < FOLLOW_THROUGH;
  }

  /** Her flip-flops: spinning through the air, then lying in the road. */
  private showThrown(run: RunState, lag: number) {
    run.slippers.forEach((sl, i) => {
      let sprite = this.thrown[i];
      if (!sprite) {
        sprite = this.scene.add.sprite(0, 0, 'sprites', 'slipper/spin1').setDepth(6);
        this.stage.front.add(sprite);
        this.thrown.push(sprite);
      }
      if (sl.state === 'down') {
        sprite.anims.stop();
        sprite.setFrame('slipper/spin3');
      } else if (!sprite.anims.isPlaying) sprite.play('slipper/spin');
      // Its box's centre is 3 px over its bottom edge; lying down, the sprite rests on the road (as in the cutscene).
      const x = sl.x - sl.vx * lag;
      const y = sl.y - sl.vy * lag;
      sprite.setPosition(Math.round(x), Math.round(GROUND_Y - Math.max(0, y) - 3)).setVisible(true);
    });
    for (let i = run.slippers.length; i < this.thrown.length; i++) this.thrown[i]!.setVisible(false);
  }

  /** Everything posed from the simulation (play, and a catch playing out). */
  update(run: RunState, pos: ActorPositions, t: Tuning, time: number) {
    this.beginFrame();
    this.slipper.setVisible(false);
    const c = run.chicken;
    const p = run.pursuer;
    const caught = run.phase === 'caught';
    if (!caught) this.caughtAt = null;
    else this.caughtAt ??= time;
    const since = this.caughtAt === null ? 0 : time - this.caughtAt;
    const how = run.stats.caughtBy;
    const x = pos.pursuerX;

    // The chicken's own animation from its state (overridden below when someone has it).
    let anim = 'chicken/idle';
    if (caught) anim = 'chicken/stumble';
    else if (c.stumbleT > 0) anim = 'chicken/stumble';
    else if (c.flutterT > 0) anim = 'chicken/flutter';
    else if (!c.grounded) anim = 'chicken/jump';
    else if (c.ducking) anim = 'chicken/duck';
    else if (Math.abs(c.vx) > 5) anim = 'chicken/run';
    let chickenX = pos.chickenX;
    let chickenY = GROUND_Y - pos.chickenY;
    let visible = true;

    if (p.kind === 'auntie') {
      let y = GROUND_Y;
      let auntieVisible = true;
      if (p.state === 'drop') {
        const r = shadowRadius(p, t);
        this.showShadow(x, r, 0.3 + 0.4 * (p.t / t.dropTime));
        const height = Math.max(0, (t.dropTime - p.t) * FALL_SPEED);
        y = Math.round(GROUND_Y - height);
        auntieVisible = height < GROUND_Y + AUNTIE_H;
        this.showAuntie(x, y, ['auntie/fall'], { visible: auntieVisible });
      } else if (p.state === 'grab') {
        // Landed on it: the landing, then up with it. Ran it down: the snatch, then up with it.
        this.showAuntie(x, y, how === 'drop' ? ['auntie/land', 'auntie/hold'] : ['auntie/grab', 'auntie/hold']);
      } else if (p.state === 'landed') {
        this.showAuntie(x, y, ['auntie/land']);
      } else if (run.windUp || this.followingThrough(run)) {
        // A slipper: her throw, still on the move, stretched so it lets go as the warning ends.
        this.showAuntie(x, y, ['auntie/throw'], { timeScale: run.windUp ? THROW_RELEASE / run.windUp.warn : 1 });
      } else {
        // Her legs blur faster the faster she runs.
        this.showAuntie(x, y, ['auntie/run'], { timeScale: Phaser.Math.Clamp(p.vx / pursuerBaseSpeed(t), 0.4, 1.6) });
      }
      // In her fist once she has it up (from the second frame of the snatch on); just before
      // that, flailing where it was; landed on, out of sight under her.
      const frame = this.auntie.frame.name;
      if (caught && how !== 'dog' && (frame === 'auntie/grab2' || frame.startsWith('auntie/hold'))) {
        anim = 'chicken/grabbed';
        chickenX = x + HANG.x;
        chickenY = y + HANG.y;
      } else if (caught && how === 'drop') {
        visible = false;
      }
    } else {
      this.hideAuntie();
      const flip = false;
      let pose: HusbandShow;
      switch (p.state) {
        case 'enter':
          pose = 'walk';
          break;
        case 'warn':
          pose = 'crouch';
          break;
        case 'dash':
          pose = 'dash';
          break;
        case 'dive':
          pose = 'dive';
          break;
        case 'slide':
          pose = 'slide';
          break;
        case 'dazed':
          pose = 'down';
          break;
        case 'getup':
          pose = 'getup';
          break;
        case 'grab':
          // Landed on it: lying on it a moment, then up with it. Ran it down: the snatch.
          pose = how === 'lunge' && since < LUNGE_PIN ? 'pin' : 'grab';
          break;
        default:
          // "VÀNG ƠI!" while Cậu Vàng's bush rustles.
          pose = run.dog?.state === 'rustle' ? 'yell' : 'run';
      }
      // Like hers, his legs go faster the faster he runs.
      const running = pose === 'run' || pose === 'yell';
      const timeScale = running ? Phaser.Math.Clamp(p.vx / pursuerBaseSpeed(t), 0.4, 1.6) : 1;
      this.showHusband(x, pose, { flip, h: pos.pursuerY, timeScale, red: this.redNow(run, time) });
      // In his fist once he has it up (from the second frame of the snatch on); just before that,
      // where it was; landed on, out of sight under his belly.
      if (caught && how !== 'dog') {
        if (holdsChicken(this.husband.frame.name)) {
          anim = 'chicken/grabbed';
          chickenX = x + HUSBAND_HANG.x;
          chickenY = GROUND_Y + HUSBAND_HANG.y;
        } else if (pose === 'pin') {
          visible = false;
        }
      }
    }

    // Cậu Vàng at the husband's side (rounds 7–9). His catch: up on the chicken from behind.
    const hd = run.hound;
    if (hd && hd.state !== 'gone') {
      if (caught && hd.state === 'grab') {
        this.showHound(chickenX - 16, DOG_ANIMS.catch, { right: true, front: true });
        anim = 'chicken/down';
        chickenY = GROUND_Y;
      } else this.poseHound(run, hd, pos.houndX, t);
    }

    // Cậu Vàng's ambush: a tail in the bush, then eyes, then the leap; after it, running off (or into the
    // husband: they go down in a heap).
    const d = run.dog;
    if (d) {
      if (d.state === 'hidden') this.showDog(d.bushX, 'tail');
      else if (d.state === 'rustle') this.showDog(d.bushX, 'eyes');
      else if (d.state === 'leap') this.showDog(pos.dogX, 'leap', d.y);
      else if (d.state === 'run') this.showDog(pos.dogX, 'run');
      else if (d.hitHusband && p.state === 'dazed') this.showDog(x, 'heap');
      if (caught && how === 'dog') {
        // Got it: his front paws on it, barking.
        this.showDog(chickenX + 16, 'catch');
        anim = 'chicken/down';
        chickenY = GROUND_Y;
      }
    }

    this.showThrown(run, pos.lag);

    // The run cycle speeds up and slows down with the chicken.
    const timeScale = anim === 'chicken/run' ? Math.max(0.4, Math.abs(c.vx) / t.sprintSpeed) : 1;
    this.showChicken(chickenX, chickenY, anim, { flip: c.vx < -5 && !caught, timeScale, visible });
  }

  /**
   * Cậu Vàng with the husband: walking in beside him, running after the chicken (bounding over the
   * husband lying in the road and over the low things), and at round 10's sign skidding to a stop,
   * turning round and running off the way he came.
   */
  private poseHound(run: RunState, h: Hound, x: number, t: Tuning) {
    const base = pursuerBaseSpeed(t);
    switch (h.state) {
      case 'walk':
        this.showHound(x, DOG_ANIMS.run, { right: true, timeScale: t.walkInSpeed / base });
        break;
      case 'join':
      case 'chase':
        this.showHound(x, DOG_ANIMS.run, { right: true, h: hopHeight(run, x, t), timeScale: Phaser.Math.Clamp(h.vx / base, 0.4, 1.6) });
        break;
      case 'turn':
        // Braced, still facing the chicken while he skids; then he's turned round.
        this.showHound(x, 'cauvang/idle', { right: h.t < t.dogTurnTime / 2 });
        break;
      case 'flee':
        this.showHound(x, DOG_ANIMS.run, { right: false, timeScale: 1.2 });
        break;
      default:
        break;
    }
  }

  /**
   * Is the husband red in the face this frame? In the rounds marked "rage" (round 10). Turning red
   * at the sign during an attempt, he flickers between the two for a moment first.
   */
  private redNow(run: RunState, time: number): boolean {
    const red = currentRound(run).rage;
    if (run !== this.rageRun) {
      // A new attempt: one that starts in round 10 starts red, no flicker.
      this.rageRun = run;
      this.redAt = null;
    } else if (red && !this.wasRed) this.redAt = time;
    this.wasRed = red;
    if (!red || this.redAt === null || time - this.redAt >= RAGE_FLICKER) return red;
    return Math.floor((time - this.redAt) / FLICKER_STEP) % 2 === 0;
  }
}

/** The same animation, red in the face or not. */
const sameAnim = (a: string, b: string): boolean => a.replace('husband-red/', 'husband/') === b.replace('husband-red/', 'husband/');

/**
 * How high Cậu Vàng bounds at `x` (px): an arc over the husband lying in the road and over the low
 * solid things (stools, pots, parked bikes, holes). Only drawn: he can't trip, like the auntie.
 */
function hopHeight(run: RunState, x: number, t: Tuning): number {
  let h = 0;
  const over = (x0: number, x1: number, top: number) => {
    const a = x0 - HOP_RUNUP;
    const b = x1 + HOP_RUNUP;
    if (x <= a || x >= b) return;
    const k = (x - a) / (b - a);
    h = Math.max(h, (top + HOP_CLEAR) * 4 * k * (1 - k));
  };
  const p = run.pursuer;
  if (p.kind === 'husband' && (p.state === 'slide' || p.state === 'dazed' || p.state === 'getup')) {
    const b = bellyBox(p, t);
    over(b.x, b.x + b.w, b.h);
  }
  for (const o of run.obstacles) {
    if (o.box.x > x + HOP_RUNUP) break;
    if (o.timed || !isSolid(o) || o.box.y > 0 || o.box.h > HOP_MAX) continue;
    over(o.box.x, o.box.x + o.box.w, o.box.h);
  }
  return h;
}
