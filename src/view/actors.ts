// The chicken (art/chicken.art) and the auntie (art/auntie.art), plus her shadow during the Drop.
// Positions come in already interpolated between sim steps.
//
// The auntie: falls during the Drop, lands, runs. When she catches the chicken she grabs it (or,
// landing on it, gets up with it) and holds it up by the feet. When it gets away she storms off.

import Phaser from 'phaser';
import { COLORS, GROUND_Y } from '../config.ts';
import { pursuerBaseSpeed } from '../sim/gap.ts';
import { shadowRadius } from '../sim/pursuer.ts';
import type { RunState } from '../sim/run.ts';
import type { Tuning } from '../sim/tuning.ts';

/** Her sprite's height: the Drop shows her once she's this close to the top of the screen. */
const AUNTIE_H = 64;
/** How fast she falls in the last moments of the Drop (px/s), so she's only on screen briefly. */
const FALL_SPEED = 520;
/** How fast she stomps off to the left when the chicken gets away (px/s). */
const STORM_SPEED = 36;
/**
 * Where the chicken's origin goes when it hangs from her fist, from hers. Her fist is at (35,25)
 * in her frames (origin 18,64); the chicken's feet are at (16,0) in its grabbed frames (origin
 * 18,31), drawn a pixel above her fist's centre so the fist covers them.
 */
const HANG = { x: 35 - 18 - 16 + 18, y: 25 - 64 - 1 + 31 };

export interface ActorPositions {
  chickenX: number;
  chickenY: number;
  pursuerX: number;
}

export class ActorsView {
  readonly chicken: Phaser.GameObjects.Sprite;
  readonly auntie: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Graphics;
  /** The animations she's playing, in order (the last one loops); see playAuntie. */
  private auntieSeq = '';
  /** When the chicken got away (the `time` passed to update), for her storming off. */
  private clearedAt: number | null = null;

  constructor(scene: Phaser.Scene) {
    this.shadow = scene.add.graphics().setDepth(3);
    // The chicken is drawn behind her, so when she holds it her fist covers its feet.
    this.chicken = scene.add.sprite(0, GROUND_Y, 'sprites', 'chicken/idle').setDepth(4);
    this.chicken.play('chicken/idle');
    this.auntie = scene.add.sprite(0, GROUND_Y, 'sprites', 'auntie/fall1').setDepth(5).setVisible(false);
  }

  update(run: RunState, pos: ActorPositions, t: Tuning, time: number) {
    const c = run.chicken;
    const p = run.pursuer;
    const caught = run.phase === 'caught';
    const caughtBy = run.stats.caughtBy;
    if (run.phase !== 'cleared') this.clearedAt = null;
    else this.clearedAt ??= time;

    // Auntie and her shadow.
    const sh = this.shadow.clear();
    let x = Math.round(pos.pursuerX);
    let y = GROUND_Y;
    let flip = false;
    let visible = true;
    if (p.state === 'drop') {
      const r = shadowRadius(p, t);
      sh.fillStyle(COLORS.ink, 0.3 + 0.4 * (p.t / t.dropTime)).fillEllipse(x, GROUND_Y + 1, r * 2, Math.max(4, r * 0.6));
      const height = Math.max(0, (t.dropTime - p.t) * FALL_SPEED);
      y = Math.round(GROUND_Y - height);
      visible = height < GROUND_Y + AUNTIE_H;
      this.playAuntie('auntie/fall');
    } else if (p.state === 'grab') {
      // Landed on it: the landing, then up with it. Ran it down: the snatch, then up with it.
      this.playAuntie(caughtBy === 'drop' ? 'auntie/land' : 'auntie/grab', 'auntie/hold');
    } else if (this.clearedAt !== null) {
      x = Math.round(pos.pursuerX - (time - this.clearedAt) * STORM_SPEED);
      flip = true;
      this.playAuntie('auntie/storm');
    } else if (p.state === 'landed') {
      this.playAuntie('auntie/land');
    } else {
      this.playAuntie('auntie/run');
    }
    // Her legs blur faster the faster she runs.
    this.auntie.anims.timeScale = p.state === 'chase' && this.clearedAt === null ? Phaser.Math.Clamp(p.vx / pursuerBaseSpeed(t), 0.4, 1.6) : 1;
    this.auntie.setPosition(x, y).setFlipX(flip).setVisible(visible);

    // Chicken: in her fist once she has it up (from the second frame of the snatch on); just
    // before that, flailing where it was; landed on, out of sight under her. Past the finish
    // line (the simulation has stopped) it runs on out of the picture, landing first if it
    // crossed in the air; the camera stays at the line.
    const frame = this.auntie.frame.name;
    const inFist = caught && (frame === 'auntie/grab2' || frame.startsWith('auntie/hold'));
    let chickenX = pos.chickenX;
    let chickenY = pos.chickenY;
    let speed = Math.abs(c.vx);
    if (this.clearedAt !== null) {
      const away = time - this.clearedAt;
      speed = Math.max(c.vx, t.cruiseSpeed);
      chickenX += speed * away;
      chickenY = Math.max(0, chickenY + c.vy * away - (t.gravity * away * away) / 2);
    }
    let anim = 'chicken/idle';
    if (inFist) anim = 'chicken/grabbed';
    else if (this.clearedAt !== null) anim = chickenY > 0 ? 'chicken/jump' : 'chicken/run';
    else if (caught || c.stumbleT > 0) anim = 'chicken/stumble';
    else if (c.flutterT > 0) anim = 'chicken/flutter';
    else if (!c.grounded) anim = 'chicken/jump';
    else if (c.ducking) anim = 'chicken/duck';
    else if (speed > 5) anim = 'chicken/run';
    this.chicken.play(anim, true);
    // The run cycle speeds up and slows down with the chicken.
    this.chicken.anims.timeScale = anim === 'chicken/run' ? Math.max(0.4, speed / t.sprintSpeed) : 1;
    if (inFist) this.chicken.setPosition(x + HANG.x, y + HANG.y);
    else this.chicken.setPosition(chickenX, GROUND_Y - chickenY);
    this.chicken.setFlipX(c.vx < -5 && !caught);
    this.chicken.setVisible(inFist || !(caught && caughtBy === 'drop'));
  }

  /** Plays her animations one after another (the last one loops), unless they're already on. */
  private playAuntie(first: string, ...then: string[]) {
    const seq = [first, ...then].join(' ');
    if (seq === this.auntieSeq) return;
    this.auntieSeq = seq;
    this.auntie.anims.chain(); // drop anything still queued from before
    this.auntie.play(first);
    if (then.length) this.auntie.chain(then);
  }
}
