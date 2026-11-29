// The characters: the chicken (art/chicken.art), the auntie (art/auntie.art) and her shadow during
// the Drop, the husband (a placeholder drawn in code, placeholders.ts), Cậu Vàng (art/cauvang.art),
// and the thrown flip-flop. All on the front layer: they keep their colours at night.
//
// update() poses them from the simulation (positions come in interpolated between sim steps).
// The cutscenes (src/scenes/cutscenes.ts) pose them directly with the show*() methods instead.

import Phaser from 'phaser';
import { COLORS, GROUND_Y } from '../config.ts';
import { pursuerBaseSpeed } from '../sim/gap.ts';
import { shadowRadius } from '../sim/pursuer.ts';
import type { RunState } from '../sim/run.ts';
import type { Tuning } from '../sim/tuning.ts';
import { HUSBAND_FIST, drawHusband, type DogPose, type HusbandPose } from './placeholders.ts';
import type { Stage } from './stage.ts';

/** Her sprite's height: the Drop shows her once she's this close to the top of the screen. */
const AUNTIE_H = 64;
/** How fast she falls in the last moments of the Drop (px/s), so she's only on screen briefly. */
const FALL_SPEED = 520;
/**
 * Where the chicken's origin goes when it hangs from her fist, from hers. Her fist is at (35,25)
 * in her frames (origin 18,64); the chicken's feet are at (16,0) in its grabbed frames (origin
 * 18,31), drawn a pixel above her fist's centre so the fist covers them.
 */
export const HANG = { x: 35 - 18 - 16 + 18, y: 25 - 64 - 1 + 31 };
/** The same for the husband's raised fist (placeholders.ts). */
const HUSBAND_HANG = { x: HUSBAND_FIST.x - 16 + 18, y: HUSBAND_FIST.y + 31 };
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

export interface ActorPositions {
  chickenX: number;
  chickenY: number;
  pursuerX: number;
  pursuerY: number;
  dogX: number;
}

export class ActorsView {
  readonly chicken: Phaser.GameObjects.Sprite;
  readonly auntie: Phaser.GameObjects.Sprite;
  readonly slipper: Phaser.GameObjects.Sprite;
  readonly dog: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Graphics;
  /** The husband (a placeholder, redrawn every frame). */
  private readonly g: Phaser.GameObjects.Graphics;
  /** The animations she's playing, in order (the last one loops); see showAuntie. */
  private auntieSeq = '';
  /** When the current catch happened (the `time` passed to update). */
  private caughtAt: number | null = null;

  constructor(scene: Phaser.Scene, stage: Stage) {
    this.shadow = scene.add.graphics().setDepth(3);
    // The chicken is drawn behind her, so when she holds it her fist covers its feet.
    this.chicken = scene.add.sprite(0, GROUND_Y, 'sprites', 'chicken/idle').setDepth(4);
    this.chicken.play('chicken/idle');
    this.auntie = scene.add.sprite(0, GROUND_Y, 'sprites', 'auntie/fall1').setDepth(5).setVisible(false);
    this.g = scene.add.graphics().setDepth(5);
    // Cậu Vàng goes over the husband (he ends up on top of him) and over the chicken (he pins it).
    this.dog = scene.add.sprite(0, GROUND_Y, 'sprites', 'cauvang/idle1').setDepth(5).setVisible(false);
    this.slipper = scene.add.sprite(0, 0, 'sprites', 'slipper/spin1').setDepth(6).setVisible(false);
    this.slipper.play('slipper/spin');
    stage.front.add([this.shadow, this.chicken, this.auntie, this.g, this.dog, this.slipper]);
  }

  /** Clears what's redrawn every frame. Call before the show*() methods. */
  beginFrame() {
    this.shadow.clear();
    this.g.clear();
    this.dog.setVisible(false);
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
  }

  hideAuntie() {
    this.auntie.setVisible(false);
  }

  /** The auntie's current frame (the cutscene times the slipper's release from it). */
  get auntieFrame(): string {
    return this.auntie.frame.name;
  }

  showHusband(x: number, pose: HusbandPose, time: number, opts: { flip?: boolean; h?: number; ko?: boolean; y?: number } = {}) {
    drawHusband(this.g, Math.round(x), opts.y ?? GROUND_Y, pose, time, opts);
  }

  /** Cậu Vàng in a pose; `h` is his underside's height in the leap. */
  showDog(x: number, pose: DogShow, h = 0) {
    const y = pose === 'leap' ? GROUND_Y - Math.round(h - DOG_LEAP_DRAWN) : GROUND_Y;
    this.dog.play(DOG_ANIMS[pose], true);
    this.dog.setPosition(Math.round(x), y).setVisible(true);
  }

  showSlipper(x: number, y: number, visible = true) {
    this.slipper.setPosition(Math.round(x), Math.round(y)).setVisible(visible);
  }

  /** The Drop's shadow (also the slipper's, in the cutscene). */
  showShadow(x: number, radius: number, alpha: number) {
    this.shadow.fillStyle(COLORS.ink, alpha).fillEllipse(Math.round(x), GROUND_Y + 1, radius * 2, Math.max(4, radius * 0.6));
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
      let pose: HusbandPose;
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
          pose = how === 'lunge' && since < LUNGE_PIN ? 'down' : 'grab';
          break;
        default:
          pose = 'run';
      }
      if (caught && how !== 'dog') {
        if (pose === 'grab') {
          anim = 'chicken/grabbed';
          chickenX = x + HUSBAND_HANG.x;
          chickenY = GROUND_Y + HUSBAND_HANG.y;
        } else {
          visible = false; // under his belly
        }
      }
      this.showHusband(x, pose, time, { flip, h: pos.pursuerY, ko: p.ko });
    }

    // Cậu Vàng: a tail in the bush, then eyes, then the leap; after it, running off (or into the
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

    // The run cycle speeds up and slows down with the chicken.
    const timeScale = anim === 'chicken/run' ? Math.max(0.4, Math.abs(c.vx) / t.sprintSpeed) : 1;
    this.showChicken(chickenX, chickenY, anim, { flip: c.vx < -5 && !caught, timeScale, visible });
  }
}
