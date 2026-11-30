// The two cutscenes, played inside the chase scene on the same street (so night falls on the spot
// where the slipper hit). Each is a script on a clock: the same every time, and skippable once
// you've seen it.
//
// The slipper (end of round 5): the chicken crosses the line and stops, relieved; the auntie
// throws her flip-flop; bonk (it always hits; the chicken's hit sound, the music drops to its
// quiet breakdown). She calls her husband ("Ông ơi!"), night falls, he lumbers in and
// burps, she storms off, the boss card, the chicken gets up, and the night chase starts on the
// spot (beginNight).
//
// The ending (past round 10's finish line): the glow swells to white; a road at dawn; the chicken
// crosses it in silence, stopping to look; just short of its eggs, the truck. Black, then the
// offline page.
//
// Sound: only the chicken makes any (src/audio/sfx-data.ts: its hit on the bonk), and the music.
// The one exception is the husband's entrance, as his boss card comes up.

import Phaser from 'phaser';
import type { MusicMoment } from '../audio/music-cues.ts';
import type { SfxName } from '../audio/sfx.ts';
import { GROUND_Y } from '../config.ts';
import { beginNight, type RunState } from '../sim/run.ts';
import type { Tuning } from '../sim/tuning.ts';
import type { ActorsView } from '../view/actors.ts';
import { stepCamera } from '../view/camera.ts';
import { ROAD, type RoadSet } from '../view/ending.ts';
import type { Hud } from '../view/hud.ts';
import type { Stage } from '../view/stage.ts';
import type { LineId } from '../view/speech-lines.ts';
import type { WorldView } from '../view/world.ts';

/** What a cutscene can move and play. */
export interface Cast {
  stage: Stage;
  world: WorldView;
  actors: ActorsView;
  hud: Hud;
  road: RoadSet;
  /** A full-screen rectangle above everything, for the white-out and the black. */
  overlay: Phaser.GameObjects.Rectangle;
  sfx(name: SfxName, volume?: number): void;
  /** A line in a speech bubble over its speaker. */
  say(id: LineId): void;
  /** Stops every sound effect that's playing. */
  silence(): void;
  /** Tells the music what moment it is (src/audio/music-cues.ts). */
  music(moment: MusicMoment): void;
  /** Marks a moment in the sound log (the tests check what plays around it). */
  mark(name: string): void;
}

export type CutsceneName = 'slipper' | 'ending';

export abstract class Cutscene {
  abstract readonly name: CutsceneName;
  /** Seconds since it started. */
  time = 0;
  done = false;
  /** Where the camera looks (the scene copies it every frame). */
  camX: number;
  protected readonly cast: Cast;
  protected readonly run: RunState;
  protected readonly t: Tuning;
  private readonly fired = new Set<string>();

  constructor(cast: Cast, run: RunState, t: Tuning, camX: number) {
    this.cast = cast;
    this.run = run;
    this.t = t;
    this.camX = camX;
  }

  update(dt: number) {
    if (this.done) return;
    this.time += dt;
    this.frame(dt);
  }

  /** Runs `fn` once, the first frame the clock passes `at`. */
  protected cue(at: number, key: string, fn: () => void) {
    if (this.time >= at && !this.fired.has(key)) {
      this.fired.add(key);
      fn();
    }
  }

  protected abstract frame(dt: number): void;
  /** Jumps to the end. */
  abstract skip(): void;
}

const clamp01 = (v: number) => Phaser.Math.Clamp(v, 0, 1);

// ---------------------------------------------------------------------------------------------

/** The slipper's timeline (s). */
const SL = {
  brake: 0.45, // the chicken stops this long after crossing the line
  throwAt: 0.2, // she starts the throw
  release: 0.2 + 5 / 12, // the flip-flop leaves her hand (frame throw3)
  flight: 0.7,
  get hit() {
    return this.release + this.flight;
  },
  get call() {
    return this.hit + 0.5;
  },
  get night() {
    return this.hit + 1.0;
  },
  nightFade: 1.2,
  get walk() {
    return this.hit + 2.0;
  },
  walkTime: 2.2,
  get storm() {
    return this.hit + 2.4;
  },
  get arrive() {
    return this.walk + this.walkTime;
  },
  get boss() {
    return this.arrive + 1.3;
  },
  get getup() {
    return this.boss + 2.0;
  },
  get end() {
    return this.getup + 1.15;
  },
};

export class SlipperCutscene extends Cutscene {
  readonly name = 'slipper';
  private readonly cx0: number;
  private readonly cv0: number;
  private readonly ax0: number;
  private readonly av0: number;
  private ax: number;
  private stormX: number | null = null;
  private slipper = { x: 0, y: 0, vx: 0, vy: 0, from: { x: 0, y: 0 }, resting: false };
  private readonly mark: number;
  private husbandFrom: number | null = null;

  constructor(cast: Cast, run: RunState, t: Tuning, camX: number) {
    super(cast, run, t, camX);
    const c = run.chicken;
    this.cx0 = c.x;
    this.cv0 = Math.max(0, c.vx);
    this.ax0 = run.pursuer.x;
    this.av0 = Math.max(0, run.pursuer.vx);
    this.ax = this.ax0;
    this.mark = this.chickenX(SL.brake) - t.walkInDistance;
  }

  /** The chicken slows to a stop past the line. */
  private chickenX(time: number) {
    const s = Math.min(time, SL.brake);
    return this.cx0 + this.cv0 * (s - (s * s) / (2 * SL.brake));
  }

  protected frame(dt: number) {
    const { actors, hud, stage } = this.cast;
    const time = this.time;
    actors.beginFrame();

    // The chicken: brakes, looks around (looking back just as it arrives), bonk, down, up.
    const cx = this.chickenX(time);
    if (time < SL.brake) actors.showChicken(cx, GROUND_Y, 'chicken/run', { timeScale: 1 - time / SL.brake + 0.3 });
    else if (time < SL.hit) actors.showChicken(cx, GROUND_Y, 'chicken/look');
    else if (time < SL.getup) actors.showChicken(cx, GROUND_Y, 'chicken/down');
    else if (time < SL.end - 0.1) actors.showChicken(cx, GROUND_Y, 'chicken/getup');
    else actors.showChicken(cx, GROUND_Y, 'chicken/idle');

    // The auntie: stops, throws, calls him, storms off.
    if (time < SL.throwAt) {
      const s = time;
      this.ax = this.ax0 + this.av0 * (s - (s * s) / (2 * SL.throwAt));
      actors.showAuntie(this.ax, GROUND_Y, ['auntie/run']);
    } else if (time < SL.call) {
      actors.showAuntie(this.ax, GROUND_Y, ['auntie/throw']);
    } else if (time < SL.storm) {
      actors.showAuntie(this.ax, GROUND_Y, ['auntie/call']);
    } else {
      this.stormX ??= this.ax;
      this.stormX -= 62 * dt;
      const on = this.stormX > this.camX - 40;
      actors.showAuntie(this.stormX, GROUND_Y, ['auntie/storm'], { flip: true, visible: on });
    }

    // The flip-flop: from her hand to the chicken's head in an arc, then it bounces off.
    this.cue(SL.release, 'release', () => {
      this.slipper.from = { x: this.ax - 18 + 40, y: GROUND_Y - 64 + 27 };
    });
    const sl = this.slipper;
    if (time >= SL.release && time < SL.hit) {
      const k = (time - SL.release) / SL.flight;
      const to = { x: this.chickenX(SL.hit) + 3, y: GROUND_Y - 24 };
      sl.x = Phaser.Math.Linear(sl.from.x, to.x, k);
      sl.y = Phaser.Math.Linear(sl.from.y, to.y, k) - Math.sin(Math.PI * k) * 46;
      actors.showSlipper(sl.x, sl.y);
    }
    this.cue(SL.hit, 'hit', () => {
      sl.vx = -80;
      sl.vy = -170;
      this.cast.sfx('hit'); // the chicken's hit, as on any slipper
      this.cast.music('bonk'); // the chase drops to its quiet breakdown and builds back up from there
      stage.shake(0.15, 3);
    });
    if (time >= SL.hit) {
      if (!sl.resting) {
        sl.vy += 900 * dt;
        sl.x += sl.vx * dt;
        sl.y += sl.vy * dt;
        if (sl.y >= GROUND_Y - 3 && sl.vy > 0) {
          sl.y = GROUND_Y - 3;
          sl.resting = true;
          actors.slipper.anims.stop();
          actors.slipper.setFrame('slipper/spin3');
        }
      }
      actors.showSlipper(sl.x, sl.y);
    }

    this.cue(SL.call + 0.15, 'ong-oi', () => this.cast.say('auntie-ong-oi'));
    stage.night = clamp01((time - SL.night) / SL.nightFade);

    // The husband: lumbers in from off the left edge to his mark, stops, burps.
    if (time >= SL.walk) {
      this.husbandFrom ??= Math.min(this.camX - 30, this.mark - 40);
      const k = clamp01((time - SL.walk) / SL.walkTime);
      const hx = Phaser.Math.Linear(this.husbandFrom, this.mark, k);
      const burping = time >= SL.arrive + 0.1 && time < SL.arrive + 1.3;
      actors.showHusband(hx, k < 1 ? 'walk' : burping ? 'burp' : 'idle');
    }
    this.cue(SL.arrive + 0.1, 'burp', () => this.cast.say('husband-burp'));

    // The boss card (it times itself: his name typed out, then his title), and his fanfare.
    hud.bossCard(time - SL.boss);
    this.cue(SL.boss, 'entrance', () => this.cast.sfx('entrance'));

    // The camera: on the chicken, keeping her (then him) in the picture.
    const keep = time < SL.storm ? this.ax : time >= SL.walk ? this.mark : null;
    this.camX = stepCamera(this.camX, cx, 0, keep, this.t, dt);

    if (time >= SL.end) this.finish();
  }

  private finish() {
    if (this.done) return;
    this.cast.stage.night = 1;
    this.cast.hud.bossCard(0);
    this.cast.actors.slipper.setVisible(false);
    this.cast.actors.slipper.play('slipper/spin');
    this.cast.actors.hideAuntie();
    beginNight(this.run, this.t, this.chickenX(SL.brake));
    this.done = true;
  }

  skip() {
    this.time = Math.max(this.time, SL.end);
    this.camX = stepCamera(this.camX, this.chickenX(SL.brake), 0, this.mark, this.t, 10);
    this.finish();
  }
}

// ---------------------------------------------------------------------------------------------

/** The ending's timeline (s). */
const EN = {
  swell: 1.4, // the glow fills the screen
  whiteFrom: 0.5,
  swap: 1.7, // behind the white: the road
  reveal: 2.0,
  revealTime: 0.8,
  /** The crossing: [start, end, from, to] as fractions of the way to the nest; looks between. */
  walks: [
    [3.0, 5.2, 0, 0.32],
    [7.2, 9.6, 0.32, 0.72],
    [10.6, 12.4, 0.72, 0.94],
  ] as const,
  look: 12.05, // the chicken freezes and looks back: the truck
  truckFrom: 12.17,
  truckSpeed: 900,
  black: 1.8, // silence in the dark before the offline page
};

export class EndingCutscene extends Cutscene {
  readonly name = 'ending';
  private readonly cx0: number;
  private hitAt: number | null = null;
  private onRoad = false;

  constructor(cast: Cast, run: RunState, t: Tuning, camX: number) {
    super(cast, run, t, camX);
    this.cx0 = run.chicken.x;
  }

  /** Fraction of the way to the nest at `time`. */
  private along(time: number): { k: number; walking: boolean } {
    let k = 0;
    for (const [a, b, from, to] of EN.walks) {
      if (time < a) return { k, walking: false };
      if (time < b) return { k: from + ((to - from) * (time - a)) / (b - a), walking: true };
      k = to;
    }
    return { k, walking: false };
  }

  protected frame() {
    const { actors, world, overlay, road, stage, hud } = this.cast;
    const time = this.time;

    if (time < EN.swap) {
      // Into the light: the chicken runs on, the glow swells, the screen goes white.
      const x = this.cx0 + this.t.sprintSpeed * time;
      actors.showChicken(x, GROUND_Y, 'chicken/run');
      world.swell = Phaser.Math.Easing.Quadratic.In(clamp01(time / EN.swell));
      overlay.setFillStyle(0xffffff).setAlpha(clamp01((time - EN.whiteFrom) / (EN.swell - EN.whiteFrom)));
    }
    // White: from here to the truck, nothing new plays (the finish-line sting rings out).
    this.cue(EN.swell, 'silence', () => {
      this.cast.silence();
      this.cast.mark('white-out');
    });
    this.cue(EN.swap, 'swap', () => {
      this.onRoad = true;
      world.swell = 0;
      stage.night = 0;
      road.setVisible(true);
      road.setTruck(null);
      hud.hideBanner();
    });
    if (!this.onRoad) return;

    if (this.hitAt === null) overlay.setFillStyle(0xffffff).setAlpha(1 - clamp01((time - EN.reveal) / EN.revealTime));

    // The crossing.
    const { k, walking } = this.along(Math.min(time, EN.look + 0.1));
    const x = Phaser.Math.Linear(ROAD.start.x, ROAD.end.x, k);
    const y = Phaser.Math.Linear(ROAD.start.y, ROAD.end.y, k);
    if (time < EN.look + 0.1) road.showChicken(x, y, walking ? 'chicken/walk' : time < EN.walks[0][0] ? 'chicken/idle' : 'chicken/look');
    else {
      // Frozen, looking back at it.
      road.chicken.anims.stop();
      road.chicken.setFrame('chicken/look-back');
    }

    this.cue(EN.look, 'truck', () => this.cast.mark('truck'));
    if (time >= EN.truckFrom && this.hitAt === null) {
      const front = -10 + (time - EN.truckFrom) * EN.truckSpeed;
      road.setTruck(front);
      if (front >= x - 6) {
        // Cut to black on the impact. No crash sound, no death card: it's the ending.
        this.hitAt = time;
        overlay.setFillStyle(0x000000).setAlpha(1);
        this.cast.silence();
      }
    }
    if (this.hitAt !== null && time >= this.hitAt + EN.black) this.done = true;
  }

  skip() {
    const { overlay } = this.cast;
    this.cast.silence();
    overlay.setFillStyle(0x000000).setAlpha(1);
    this.cast.world.swell = 0;
    this.done = true;
  }
}
