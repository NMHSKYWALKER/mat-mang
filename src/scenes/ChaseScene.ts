// The whole run in one scene: from the offline page through ten rounds, the slipper, the night,
// Cậu Vàng and the finish line, to the truck and back to the offline page.
//
// The simulation (src/sim) runs at a fixed 60 Hz; this scene feeds it input, draws it with the
// views in src/view, plays the chicken's sounds, shows the Gap's cue ("Đứng lại!" in a bubble),
// tells the music what moment it is, runs the cutscenes (cutscenes.ts), and handles
// death → card → restart from the round's sign (the checkpoint).
//
// Flow: offline (the fake page is up) → play ⇄ dead; play → cutscene: slipper → play (night);
// play → cutscene: ending → offline.

import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import {
  ASSIST_OFFER_EVENT,
  OFFLINE_EVENT,
  QUIT_EVENT,
  READY_EVENT,
  RESTART_EVENT,
  SAY_EVENT,
  SKIP_CUTSCENE_EVENT,
  SKIP_TO_EVENT,
  SKIP_TO_SLIPPER,
  START_EVENT,
  START_OVER_EVENT,
  debug,
  input,
  session,
  type StartMode,
} from '../app.ts';
import { LEVEL_LINES, LevelLines, isChasing, levelLine } from '../audio/gap-cues.ts';
import { mixer } from '../audio/mixer.ts';
import type { MusicMoment } from '../audio/music-cues.ts';
import { MusicPlayer, type MusicEntry } from '../audio/music-player.ts';
import { sfxGain } from '../audio/sfx-data.ts';
import { sfxKey, type SfxName } from '../audio/sfx.ts';
import { logPlay, playSound } from '../audio/sound.ts';
import { rlog } from '../debug/remote-log.ts';
import type { InputFrame } from '../input/input.ts';
import { params, reducedMotion } from '../platform.ts';
import { ROUND_CHANGED, getCourse } from '../rounds/index.ts';
import { Autopilot } from '../sim/autopilot.ts';
import { FixedStep, SIM_DT } from '../sim/fixed-step.ts';
import { gapInHits } from '../sim/gap.ts';
import type { PursuerKind } from '../sim/round.ts';
import { createRun, currentRound, isNight, roundEnd, roundNumber, roundProgress, runGap, stepRun, type RunEvents, type RunState } from '../sim/run.ts';
import { ASSIST, withAssist } from '../sim/assist.ts';
import { tuning, type Tuning } from '../sim/tuning.ts';
import type { Obstacle } from '../sim/obstacles.ts';
import { HellRun, bestAfter, formatDelta, formatTime } from '../meta/hell.ts';
import { ActorsView, type ActorPositions } from '../view/actors.ts';
import { Helmet } from '../view/helmet.ts';
import { Juice } from '../view/juice.ts';
import { Bubbles } from '../view/bubbles.ts';
import { CHASE_FRAMING, FRAMING_EASE, HEAP_FRAMING, KEEP_IN, blendFraming, chickenFraming, stepCamera } from '../view/camera.ts';
import { RoadSet } from '../view/ending.ts';
import { Hud } from '../view/hud.ts';
import type { Dish } from '../view/placeholders.ts';
import type { LineId } from '../view/speech-lines.ts';
import { Stage } from '../view/stage.ts';
import { WorldView } from '../view/world.ts';
import { save, unlocked, writeSave } from '../save.ts';
import { EndingCutscene, SlipperCutscene, type Cast, type Cutscene } from './cutscenes.ts';

const NO_PRESSES = { left: false, right: false, jump: false, duck: false };
/**
 * After a death, the catch plays out for this long, then the card shows and the next press goes
 * again (under a second from death to playing). Presses before that are ignored, so mashing jump
 * into the grab doesn't skip the card. The card and the press window open together: a press the
 * moment the card appears always counts.
 */
const CARD_DELAY = 0.4;
/** Presses in the first moment of an attempt are ignored (the one that started it). */
const START_DEAF = 0.12;
/** The error code on the offline page once the truck has sent you back. */
export const ERR_AFTER_TRUCK = 'ERR_CHICKEN_RESET';
/** A catch freezes everything for this long before the shake (s). */
const HIT_STOP = 0.06;
/** Hell mode skips the ending, after this long running into the glow with the timer stopped (s). */
const HELL_FINISH_HOLD = 1.2;
/** The death card offers assist after this many deaths in a row on one round (once ever). */
export const ASSIST_OFFER_AFTER = 10;

export type Flow = 'offline' | 'play' | 'dead' | 'cutscene';
const DISHES: Record<string, Dish> = { auntie: 'luoc', husband: 'nuong', dog: 'vang' };

export class ChaseScene extends Phaser.Scene {
  private run!: RunState;
  flow: Flow = 'offline';
  /** The round (0-based) attempts start from: the last street sign reached. */
  checkpoint = 0;
  cutscene: Cutscene | null = null;
  hud!: Hud;
  stage!: Stage;
  music!: MusicPlayer;
  private readonly stepper = new FixedStep();
  private bot = new Autopilot();
  private world!: WorldView;
  private actors!: ActorsView;
  private bubbles!: Bubbles;
  private road!: RoadSet;
  private overlay!: Phaser.GameObjects.Rectangle;
  private prev = { cx: 0, cy: 0, px: 0, py: 0, dx: 0, hx: 0 };
  private camX = 0;
  /** Cậu Vàng (rounds 7–9) has come into the picture: from now on the camera keeps him in it too. */
  private houndFramed = false;
  /** 0–1: how far the camera has eased into framing the heap (src/view/camera.ts). */
  private heapK = 0;
  /** Whether the page around the canvas is in its night colours (src/style.css). */
  private pageNight = false;
  private clock = 0; // s since the scene started
  private endedAt = 0;
  private deafUntil = 0;
  private debugOn = false;
  // The Gap's cue (src/audio/gap-cues.ts).
  private readonly lines = new LevelLines();
  /** Whose lines have started this attempt (the auntie's landing, the husband breaking into a run). */
  private linesFor: PursuerKind | null = null;
  /** The this.t this frame: the live one, or a copy with assist on (src/sim/assist.ts). */
  t: Tuning = tuning;
  /** Hell mode: no checkpoints, the timer (src/meta/hell.ts). Its splits so far this attempt. */
  hellMode = false;
  hellRun: HellRun | null = null;
  /** Where Hell mode runs start (0-based): round 1, unless debug skipped ahead (then no best is saved). */
  private hellFrom = 0;
  /** The last split against your best, shown under the next round's banner. */
  private pendingSplit: string | null = null;
  private juice!: Juice;
  private helmet!: Helmet;
  private roadHelmet!: Helmet;
  /** Fallen pots already smashed to bits (so the dust only flies once). */
  private readonly burst = new Set<Obstacle>();
  /** The catch's freeze ends at this clock time (0: no freeze on). */
  private freezeUntil = 0;

  constructor() {
    super('Chase');
  }

  create() {
    this.stage = new Stage(this);
    const manifest = this.cache.json.get('audio-manifest') as { music?: Record<string, MusicEntry> } | undefined;
    this.music = new MusicPlayer(this.game, manifest?.music, mixer.musicOut);
    this.world = new WorldView(this, this.stage);
    this.actors = new ActorsView(this, this.stage);
    this.bubbles = new Bubbles(this, this.stage);
    this.hud = new Hud(this, this.stage);
    this.road = new RoadSet(this, this.stage);
    this.juice = new Juice(this, this.stage);
    this.helmet = new Helmet(this, this.actors.chicken, this.stage.front);
    this.roadHelmet = new Helmet(this, this.road.chicken);
    this.overlay = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0xffffff).setOrigin(0, 0).setScrollFactor(0).setDepth(60).setAlpha(0);
    this.stage.front.add(this.overlay);
    this.debugOn = params.has('debug');
    // ?round=7 starts at round 7's sign (testing).
    // Otherwise the saved sign.
    const r = Number(params.get('round'));
    if (Number.isInteger(r) && r >= 1 && r <= getCourse().length) this.checkpoint = r - 1;
    else this.checkpoint = save.checkpoint;
    this.newAttempt();
    // The offline page's theme. Before the first tap the browser holds audio back, so on a first
    // visit it starts with that tap (and a press of play goes straight on into the Drop).
    if (this.flow === 'offline') this.music.cue('offline');

    const onStart = (mode: StartMode = 'normal') => this.onStart(mode);
    const onRestart = () => this.newAttempt();
    const onSkipTo = (n: number) => this.skipTo(n);
    const onSkipCutscene = () => this.skipCutscene();
    const onSay = (id: LineId) => this.say(id);
    const onQuit = () => this.quit();
    const onStartOver = () => this.startOver();
    const events: Array<[string, (...args: never[]) => void]> = [
      [START_EVENT, onStart],
      [RESTART_EVENT, onRestart],
      [SKIP_TO_EVENT, onSkipTo],
      [SKIP_CUTSCENE_EVENT, onSkipCutscene],
      [SAY_EVENT, onSay],
      [QUIT_EVENT, onQuit],
      [START_OVER_EVENT, onStartOver],
    ];
    for (const [name, fn] of events) this.game.events.on(name, fn);
    window.addEventListener(ROUND_CHANGED, onRestart);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const [name, fn] of events) this.game.events.off(name, fn);
      window.removeEventListener(ROUND_CHANGED, onRestart);
    });

    session.ready = true;
    this.game.events.emit(READY_EVENT);
  }

  /** The offline page was dismissed: play from the sign, or a Hell mode run from round 1. */
  private onStart(mode: StartMode) {
    if (this.flow !== 'offline') return;
    if (mode === 'hell' && unlocked(save)) {
      this.setHell(true);
      this.newAttempt();
      return;
    }
    this.flow = 'play';
    this.announce();
  }

  /** Hell mode on or off (assist doesn't apply in it). */
  private setHell(on: boolean) {
    this.hellMode = on;
    session.hell = on;
    this.hellFrom = 0;
    this.hellRun = null;
    this.pendingSplit = null;
    this.tune();
  }

  /** This frame's this.t: assist mode slows the clock (speed) and changes a few numbers (src/sim/assist.ts). */
  private tune() {
    this.t = this.assisted ? withAssist(tuning) : tuning;
  }

  get assisted(): boolean {
    return save.assist && !this.hellMode;
  }

  /** The simulation's clock, × real time. */
  private get speed(): number {
    return this.assisted ? ASSIST.speed : 1;
  }

  /** A fresh attempt from the checkpoint (Hell mode: round 1): the chicken at the round's sign, the pursuer coming. */
  private newAttempt(announce = true) {
    const course = getCourse();
    this.tune();
    this.checkpoint = Math.min(this.checkpoint, course.length - 1);
    const from = this.hellMode ? this.hellFrom : this.checkpoint;
    if (!this.hellMode) this.saveCheckpoint();
    this.run = createRun(course.slice(from), this.t, { first: from, god: debug.god });
    session.run = this.run;
    this.hellRun = this.hellMode ? new HellRun() : null;
    this.pendingSplit = null;
    this.burst.clear();
    this.juice.clear();
    this.endFreeze();
    this.game.events.emit(ASSIST_OFFER_EVENT, false);
    this.bot = new Autopilot();
    this.stepper.reset();
    this.cutscene = null;
    this.hud.hideCard();
    this.hud.bossCard(0);
    this.hud.skipHint(false, session.touch, false);
    this.road.setVisible(false);
    this.road.setTruck(null);
    this.overlay.setAlpha(0);
    this.world.swell = 0;
    this.stage.night = isNight(this.run) ? 1 : 0;
    this.resetPrev();
    this.camX = chickenFraming(this.run.chicken.x, 0, this.t);
    this.heapK = 0;
    this.houndFramed = false;
    this.bubbles.clear();
    this.lines.reset();
    this.linesFor = null;
    this.music.cue('retry');
    this.flow = session.offline ? 'offline' : 'play';
    if (this.flow === 'play' && announce) this.announce();
  }

  private saveCheckpoint() {
    if (save.checkpoint === this.checkpoint) return;
    save.checkpoint = this.checkpoint;
    writeSave();
  }

  /** The offline page's "start over": back to round 1's sign. */
  startOver() {
    this.checkpoint = 0;
    save.streak = { round: 0, deaths: 0 };
    this.newAttempt();
  }

  /** The pause card's "Quit": back to the offline page. The sign is kept; a Hell run ends. */
  private quit() {
    if (session.offline) return;
    const cs = this.cutscene;
    if (cs) {
      // The slipper: night falls and round 6's sign is kept. The ending: it's the truck anyway
      // (endCutscene goes to the offline page itself).
      cs.skip();
      this.bubbles.clear();
      this.endCutscene(cs);
      if (cs.name === 'ending') return;
    }
    if (this.hellMode) this.setHell(false);
    session.offline = true;
    this.newAttempt();
    this.game.events.emit(OFFLINE_EVENT, session.errorCode);
    this.music.cue('truck');
  }

  /** The round's banner and the pursuer's entrance line, as an attempt starts. */
  private announce() {
    const r = currentRound(this.run);
    this.hud.banner(roundNumber(this.run), this.clock);
    this.say(r.pursuer === 'auntie' ? 'auntie-battle-cry' : 'husband-burp');
    // By day every attempt opens with the Drop's sting; by night the husband just walks in.
    this.music.cue(r.pursuer === 'auntie' ? 'day-attempt' : 'night-attempt');
    this.deafUntil = this.clock + START_DEAF;
  }

  private resetPrev() {
    const c = this.run.chicken;
    const p = this.run.pursuer;
    this.prev = { cx: c.x, cy: c.y, px: p.x, py: p.y, dx: this.run.dog?.x ?? 0, hx: this.run.hound?.x ?? 0 };
  }

  /** Debug and tests: start from round n (1–10), play the slipper (SKIP_TO_SLIPPER) or the ending (11). */
  skipTo(n: number) {
    if (n === SKIP_TO_SLIPPER) {
      this.toSlipper();
      return;
    }
    if (n >= getCourse().length + 1) {
      this.toEnding();
      return;
    }
    const at = Phaser.Math.Clamp(Math.round(n) - 1, 0, getCourse().length - 1);
    // In Hell mode, a practice run from that round (its time isn't saved as a best).
    if (this.hellMode) this.hellFrom = at;
    else this.checkpoint = at;
    this.newAttempt();
  }

  /** Skips the cutscene that's playing (seen before, or the debug button), and its bubbles. */
  private skipCutscene() {
    if (!this.cutscene) return;
    this.cutscene.skip();
    this.bubbles.clear();
  }

  /** Debug: straight to the slipper, the auntie on the chicken's heels as it crosses the day's last line. */
  private toSlipper() {
    if (session.offline) return;
    if (this.hellMode) this.setHell(false);
    const course = getCourse();
    const last = course.findIndex((r, i) => course[i + 1] !== undefined && course[i + 1]!.pursuer !== r.pursuer);
    if (last < 0) return;
    this.checkpoint = last;
    this.newAttempt(false);
    const run = this.run;
    run.chicken.x = roundEnd(run) + 1;
    run.chicken.vx = this.t.sprintSpeed;
    run.pursuer.x = run.chicken.x - 150;
    run.pursuer.vx = this.t.sprintSpeed;
    run.phase = 'slipper';
    this.resetPrev();
    this.camX = chickenFraming(run.chicken.x, 0, this.t);
    this.startCutscene(new SlipperCutscene(this.cast(), run, this.t, this.camX));
  }

  /** Debug and tests: straight to the finish line of round 10. */
  private toEnding() {
    if (session.offline) return;
    if (this.hellMode) this.setHell(false);
    this.checkpoint = getCourse().length - 1;
    this.newAttempt(false);
    const run = this.run;
    run.chicken.x = roundEnd(run) + 1;
    run.chicken.vx = this.t.sprintSpeed;
    run.phase = 'finished';
    this.music.cue('skip-to-ending');
    this.resetPrev();
    this.camX = chickenFraming(run.chicken.x, 0, this.t);
    this.startCutscene(new EndingCutscene(this.cast(), run, this.t, this.camX));
  }

  override update(_time: number, deltaMs: number) {
    const dt = deltaMs / 1000;
    this.clock += dt;
    const live = this.clock >= this.deafUntil;
    // Presses stay latched in `input` until read(). While playing, only a sim step reads them:
    // on a 120 or 144 Hz screen most frames run no 60 Hz step at all, and reading every frame
    // threw away the jumps pressed just before those frames (about half of them).
    let frame: InputFrame | undefined;
    const read = () => (frame ??= input.poll());
    const pressed = () => live && Object.values(read().pressed).some(Boolean);
    let alpha = 1;
    this.tune();
    // Assist slows the whole chase (animations and bubbles too), not the cutscenes.
    const speed = this.flow === 'play' ? this.speed : 1;
    if (this.anims.globalTimeScale !== speed && !this.freezeUntil) this.anims.globalTimeScale = speed;
    if (this.freezeUntil && this.clock >= this.freezeUntil) {
      this.endFreeze();
      this.stage.shake(0.16, 5);
    }

    switch (this.flow) {
      case 'play':
        alpha = this.stepper.advance(dt * debug.timeScale * speed, (first) => {
          if (this.flow !== 'play') return;
          this.resetPrev();
          const frame = read();
          const f: InputFrame = debug.autopilot ? this.bot.next(this.run, this.t) : first && live ? frame : { held: frame.held, pressed: NO_PRESSES };
          this.run.god = debug.god;
          const vx = this.run.chicken.vx;
          this.onEvents(stepRun(this.run, f, this.t, SIM_DT));
          this.dustUnderfoot(vx);
        });
        if (this.flow === 'play' && this.run.phase === 'play') this.levelLines();
        break;
      case 'dead': {
        const since = this.clock - this.endedAt;
        if (since >= CARD_DELAY && !this.hud.cardShown) this.showCard();
        else if (this.hud.cardShown && (pressed() || (debug.autopilot && since > 1.5))) this.newAttempt();
        break;
      }
      case 'cutscene': {
        const cs = this.cutscene!;
        // Hell mode skips them all by itself (the ending once the finish has sunk in).
        const hellSkip = this.hellMode && (cs.name === 'slipper' || cs.time >= HELL_FINISH_HOLD);
        if (hellSkip || ((pressed() || debug.autopilot) && session.seen.has(cs.name))) this.skipCutscene();
        // In the ending, the husband and the dog stay where they fell (the cutscene moves the chicken).
        if (cs.name === 'ending') this.actors.update(this.run, this.positions(1), this.t, this.clock);
        cs.update(dt * debug.timeScale);
        this.camX = cs.camX;
        if (cs.done) this.endCutscene(cs);
        break;
      }
      case 'offline':
        break;
    }
    // Every other frame drops the presses nobody read: the ones before the card can skip it
    // (CARD_DELAY), and the ones in an attempt's first moment (START_DEAF).
    const waiting = this.flow === 'play' && frame === undefined && this.clock >= this.deafUntil;
    if (!waiting) read();

    this.render(alpha, dt);
  }

  private onEvents(ev: RunEvents) {
    // Only the chicken makes sounds; everyone else is seen (and speaks in bubbles).
    const c = this.run.chicken;
    if (ev.jumped) this.sfx('jump');
    if (ev.fluttered) this.sfx('flutter');
    // A stumble: an obstacle, the husband lying in the road, or one of her slippers (rounds 4–5).
    if (ev.hit) {
      this.sfx('hit');
      this.juice.stumble(c.x, c.y);
    }
    if (ev.slipperHit) this.stage.shake(0.1, 2);
    // "Đứng lại!" is her throw's warning: it stays up exactly as long as the wind-up.
    if (ev.wound) this.say('auntie-throw', this.run.windUp?.warn);
    if (ev.landed) this.juice.dustAt(c.x, 3, 4, 28);
    if (ev.auntieLanded) {
      this.startLines('auntie'); // "Đứng lại!", calm
      this.stage.shake(0.12, 3);
      this.juice.dustAt(this.run.pursuer.x, 6, 12, 60);
    }
    // The husband. "Hự!" is the lunge's warning: it stays up exactly as long as the crouch.
    if (ev.crouched) this.say('husband-grunt', this.run.pursuer.lunge?.warn);
    if (ev.slammed) {
      this.stage.shake(0.12, 2);
      this.juice.dustAt(this.run.pursuer.x, 6, 16, 70);
    }
    if (ev.crashed) this.stage.shake(0.16, 3);
    if (ev.downed) this.say('husband-groan');
    // Cậu Vàng.
    if (ev.yelled) this.say('husband-vang-oi');
    if (ev.dogLeapt) this.say('dog-bark', this.t.dogLeapTime);
    if (ev.bowled) this.stage.shake(0.2, 4);
    if (ev.newRound !== null) {
      if (this.hellMode) {
        // No checkpoints in Hell mode: the sign flashes your split instead.
        this.split(this.run.first + ev.newRound - 1);
      } else {
        this.checkpoint = this.run.first + ev.newRound;
        save.streak = { round: this.checkpoint + 1, deaths: 0 };
        this.saveCheckpoint();
      }
      this.hud.banner(roundNumber(this.run), this.clock, this.takeSplit());
      this.sfx('checkpoint');
      rlog(`checkpoint: round ${roundNumber(this.run)} · ${this.run.stats.time.toFixed(1)} s · hits ${this.run.stats.hits}`);
    }
    if (ev.caught) {
      this.flow = 'dead';
      this.endedAt = this.clock;
      session.deaths++;
      save.dishes[DISHES[this.run.stats.catcher ?? 'auntie'] ?? 'luoc']++;
      if (!this.hellMode) {
        // Deaths in a row on one round (the assist offer).
        const round = roundNumber(this.run);
        save.streak = save.streak.round === round ? { round, deaths: save.streak.deaths + 1 } : { round, deaths: 1 };
      }
      writeSave();
      this.sfx('caught');
      this.music.cue('caught');
      this.juice.caught(c.x, c.y);
      // A moment's freeze on the catch, then the shake (update()).
      this.freezeUntil = this.clock + HIT_STOP;
      this.anims.pauseAll();
      const s = this.run.stats;
      const hits = (g: number | null) => (g === null ? '–' : gapInHits(g, this.t).toFixed(2));
      rlog(
        `CAUGHT by ${s.catcher} (${s.caughtBy}) in round ${roundNumber(this.run)} at ${Math.round(roundProgress(this.run) * 100)}% · ` +
          `${s.time.toFixed(1)} s · hits ${s.hits} · min gap ${hits(s.minGap)} hits · dodges ${s.dodges} · lures ${s.lures} · deaths ${session.deaths}`,
      );
    }
    if (ev.slipper) {
      if (this.hellMode) this.split(this.run.first + this.run.at);
      this.startCutscene(new SlipperCutscene(this.cast(), this.run, this.t, this.camX));
    }
    if (ev.finished) {
      if (this.hellMode) this.finishHell();
      // The finish-line sting replaces the chime (kept for when there's no music).
      if (!this.music.has('finish-line')) this.sfx('finish');
      this.music.cue('finish');
      rlog(`FINISH · ${this.run.stats.time.toFixed(1)} s from round ${this.run.first + 1} · deaths ${session.deaths}`);
      this.startCutscene(new EndingCutscene(this.cast(), this.run, this.t, this.camX));
    }
  }

  private showCard() {
    const dish = DISHES[this.run.stats.catcher ?? 'auntie'] ?? 'luoc';
    this.hud.showCard(dish, {
      round: roundNumber(this.run),
      deaths: session.deaths,
      touch: session.touch,
      night: isNight(this.run),
      time: this.clock,
      drop: !reducedMotion(),
    });
    // Stuck: the card offers assist, once ever.
    if (!this.hellMode && !save.assist && !save.assistOffered && save.streak.deaths >= ASSIST_OFFER_AFTER) {
      save.assistOffered = true;
      writeSave();
      this.game.events.emit(ASSIST_OFFER_EVENT, true);
    }
  }

  private endFreeze() {
    if (!this.freezeUntil) return;
    this.freezeUntil = 0;
    this.anims.resumeAll();
  }

  /** Hell mode: round `index` (0-based, in the whole game) is over. Keeps its split for the next banner. */
  private split(index: number) {
    const run = this.hellRun;
    if (!run) return;
    const best = this.hellFrom === 0 ? save.hellBest : null;
    const d = run.split(index - this.hellFrom, this.run.stats.time, best);
    this.pendingSplit = d === null ? formatTime(this.run.stats.time) : formatDelta(d);
  }

  private takeSplit(): string | null {
    const s = this.pendingSplit;
    this.pendingSplit = null;
    return s;
  }

  /** Hell mode: over the finish line. The clock stops; a run from round 1 can be a new best. */
  private finishHell() {
    const time = this.run.stats.time;
    this.split(getCourse().length - 1);
    const splits = this.hellRun?.splits ?? [];
    let best = save.hellBest?.time ?? time;
    let isNew = false;
    if (this.hellFrom === 0 && splits.length === getCourse().length) {
      const after = bestAfter(save.hellBest, time, splits);
      save.hellBest = after.best;
      best = after.best.time;
      isNew = after.isNew;
      save.hellClears++;
    }
    session.hellResult = { time, best, isNew };
    writeSave();
    rlog(`HELL FINISH · ${formatTime(time)} · best ${formatTime(best)}${isNew ? ' (new)' : ''}`);
  }

  private startCutscene(cs: Cutscene) {
    this.cutscene = cs;
    this.flow = 'cutscene';
    this.hud.skipHint(session.seen.has(cs.name), session.touch, this.stage.night >= 0.5);
  }

  private endCutscene(cs: Cutscene) {
    session.seen.add(cs.name);
    save.seen = [...session.seen];
    writeSave();
    this.cutscene = null;
    this.hud.skipHint(false, session.touch, false);
    if (cs.name === 'slipper') {
      // Night: the husband's walk-in has begun on the spot. Round 6's sign is the checkpoint.
      if (!this.hellMode) {
        this.checkpoint = this.run.first + this.run.at;
        save.streak = { round: this.checkpoint + 1, deaths: 0 };
        this.saveCheckpoint();
      }
      this.flow = 'play';
      this.stepper.reset();
      this.resetPrev();
      this.hud.banner(roundNumber(this.run), this.clock, this.takeSplit());
      this.deafUntil = this.clock + START_DEAF;
      this.music.cue('night-falls');
    } else {
      // The truck: back to the offline page, and round 1. (The first clear unlocks the helmet
      // and Hell mode.) A Hell run doesn't touch the normal game's sign.
      session.clears++;
      save.clears = session.clears;
      session.offline = true;
      session.errorCode = ERR_AFTER_TRUCK;
      if (this.hellMode) this.setHell(false);
      else this.checkpoint = 0;
      save.streak = { round: 0, deaths: 0 };
      this.newAttempt();
      this.game.events.emit(OFFLINE_EVENT, session.errorCode);
      this.music.cue('truck');
    }
  }

  private cast(): Cast {
    return {
      stage: this.stage,
      world: this.world,
      actors: this.actors,
      hud: this.hud,
      road: this.road,
      overlay: this.overlay,
      sfx: (name, volume) => this.sfx(name, volume),
      say: (id) => this.say(id),
      // Stops the effects; the finish-line sting rings on over the white-out.
      silence: () => this.sound.stopAll(),
      music: (moment: MusicMoment) => this.music.cue(moment),
      mark: (name) => logPlay(`cue/${name}`),
    };
  }

  private positions(alpha: number): ActorPositions {
    const run = this.run;
    const L = Phaser.Math.Linear;
    return {
      chickenX: L(this.prev.cx, run.chicken.x, alpha),
      chickenY: L(this.prev.cy, run.chicken.y, alpha),
      pursuerX: L(this.prev.px, run.pursuer.x, alpha),
      pursuerY: L(this.prev.py, run.pursuer.y, alpha),
      dogX: run.dog ? L(this.prev.dx, run.dog.x, alpha) : 0,
      houndX: run.hound ? L(this.prev.hx, run.hound.x, alpha) : 0,
      lag: (1 - alpha) * SIM_DT,
    };
  }

  private render(alpha: number, dt: number) {
    const run = this.run;
    const pos = this.positions(alpha);

    // Camera: follows the chicken and keeps the pursuer in the picture (src/view/camera.ts), even
    // out cold under the dog (the heap is the joke, framed a little wider) until the chicken runs
    // too far ahead. Frozen once you're caught; the cutscenes move it themselves.
    if (this.flow === 'play' || this.flow === 'offline') {
      this.heapK = Phaser.Math.Clamp(this.heapK + (run.pursuer.ko ? dt : -dt) / FRAMING_EASE, 0, 1);
      const frame = blendFraming(CHASE_FRAMING, HEAP_FRAMING, this.heapK);
      this.camX = stepCamera(this.camX, pos.chickenX, run.chicken.vx, this.rearX(pos), this.t, dt, frame);
      this.stage.night = isNight(run) ? 1 : 0;
    }
    const scrollX = Math.round(this.camX);
    this.stage.scrollX = scrollX;
    this.stage.update(dt);
    // The page around the canvas and the touch buttons follow the night.
    const pageNight = this.stage.night >= 0.5;
    if (pageNight !== this.pageNight) {
      this.pageNight = pageNight;
      document.body.classList.toggle('night', pageNight);
    }

    this.world.update(run, scrollX, this.clock);
    if (this.flow !== 'cutscene' && !this.freezeUntil) this.actors.update(run, pos, this.t, this.clock);
    // The helmet (after the first clear) follows the chicken, in the street and on the dawn road.
    const helmet = unlocked(save);
    this.helmet.update(helmet);
    this.roadHelmet.update(helmet && this.road.visible);
    const simDt = dt * debug.timeScale * (this.flow === 'play' ? this.speed : 1);
    this.smashes(scrollX);
    if (!this.freezeUntil) this.juice.update(simDt);
    this.hud.update(run, scrollX, pos.pursuerX, this.t, {
      debug: this.debugOn && debug.gapMeter,
      hitboxes: debug.hitboxes,
      time: this.clock,
      night: this.stage.night >= 0.5,
      play: this.flow === 'play',
    });
    // Hell mode's timer, top right where the dino keeps its score (not over the death card).
    const timerOn = this.hellMode && this.flow !== 'offline' && !this.hud.cardShown && !this.road.visible;
    this.hud.timer(timerOn ? run.stats.time : null, this.hellFrom === 0 ? (save.hellBest?.time ?? null) : null, {
      night: this.stage.night >= 0.5,
      stopped: run.phase === 'finished',
      time: this.clock,
    });
    this.bubbles.update(this.actors.heads, scrollX, simDt);
  }

  /**
   * Who the camera keeps in the picture: the pursuer, or Cậu Vàng when he's further back (rounds
   * 7–9). Running in at round 7's sign he's left out until he's on screen (no jump back to fetch
   * him), and running off at round 10's he's let go.
   */
  private rearX(pos: ActorPositions): number {
    const h = this.run.hound;
    if (!h || (h.state !== 'walk' && h.state !== 'join' && h.state !== 'chase')) {
      this.houndFramed = false;
      return pos.pursuerX;
    }
    this.houndFramed ||= pos.houndX - CHASE_FRAMING.back - KEEP_IN >= this.camX;
    return this.houndFramed ? Math.min(pos.pursuerX, pos.houndX) : pos.pursuerX;
  }

  /** Dust from the chicken's feet when it brakes hard (`vx` is its speed before the step). */
  private dustUnderfoot(vx: number) {
    const c = this.run.chicken;
    const slowed = vx - c.vx;
    // Harder than easing off (accel) can slow it: the brake. Not while stumbling.
    if (c.grounded && c.stumbleT <= 0 && c.vx > 30 && slowed > this.t.accel * SIM_DT * 1.5) this.juice.brake(c.x, 1, SIM_DT);
  }

  /** Dust and pieces for a flower pot that just hit the road on screen. */
  private smashes(scrollX: number) {
    for (const o of this.run.obstacles) {
      if (o.box.x > scrollX + GAME_WIDTH + 40) break;
      if (this.burst.has(o) || o.box.x + o.box.w < scrollX - 40) continue;
      if (o.kind !== 'fallpot' || o.timed?.state !== 'gone') continue;
      this.burst.add(o);
      this.juice.smash(o.box.x, o.box.w, 4);
    }
  }

  /** The Gap by bubble, every frame of play (src/audio/gap-cues.ts): her "Đứng lại!" levels, his lines at night. */
  private levelLines() {
    const run = this.run;
    const p = run.pursuer;
    const gap = runGap(run, this.t);
    // His lines start when he breaks into a run (hers when she lands, in onEvents).
    if (p.kind === 'husband' && p.state === 'chase' && this.linesFor !== 'husband') this.startLines('husband');
    if (this.linesFor !== p.kind || !isChasing(p.state) || gap === null) return;
    const busy = this.bubbles.saying(p.kind);
    const canSpeak = busy === null || (LEVEL_LINES[p.kind] as readonly string[]).includes(busy);
    const level = this.lines.update(gapInHits(gap, this.t), run.stats.time, canSpeak);
    if (level) this.say(levelLine(p.kind, level));
  }

  /** The pursuer starts chasing: her level lines begin with the calm one. */
  private startLines(kind: PursuerKind) {
    this.linesFor = kind;
    this.lines.reset();
    this.say(levelLine(kind, this.lines.start(this.run.stats.time)));
  }

  /** An effect, at its usual volume (SFX_GAIN) unless given. */
  private sfx(name: SfxName, volume = sfxGain(name)) {
    playSound(this, sfxKey(name), { volume });
  }

  /** A line in a speech bubble over its speaker (src/view/speech-lines.ts). */
  private say(id: LineId, seconds?: number) {
    this.bubbles.say(id, seconds);
  }
}
