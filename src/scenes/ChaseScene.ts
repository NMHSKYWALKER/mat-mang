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
import { OFFLINE_EVENT, READY_EVENT, RESTART_EVENT, SAY_EVENT, SKIP_CUTSCENE_EVENT, SKIP_TO_EVENT, SKIP_TO_SLIPPER, START_EVENT, debug, input, session } from '../app.ts';
import { LEVEL_LINES, LevelLines, isChasing, levelLine } from '../audio/gap-cues.ts';
import { mixer } from '../audio/mixer.ts';
import type { MusicMoment } from '../audio/music-cues.ts';
import { MusicPlayer, type MusicEntry } from '../audio/music-player.ts';
import { sfxGain } from '../audio/sfx-data.ts';
import { sfxKey, type SfxName } from '../audio/sfx.ts';
import { logPlay, playSound } from '../audio/sound.ts';
import { rlog } from '../debug/remote-log.ts';
import type { InputFrame } from '../input/input.ts';
import { params } from '../platform.ts';
import { ROUND_CHANGED, getCourse } from '../rounds/index.ts';
import { Autopilot } from '../sim/autopilot.ts';
import { FixedStep, SIM_DT } from '../sim/fixed-step.ts';
import { gapInHits } from '../sim/gap.ts';
import type { PursuerKind } from '../sim/round.ts';
import { createRun, currentRound, isNight, roundEnd, roundNumber, roundProgress, runGap, stepRun, type RunEvents, type RunState } from '../sim/run.ts';
import { tuning } from '../sim/tuning.ts';
import { ActorsView, type ActorPositions } from '../view/actors.ts';
import { Bubbles } from '../view/bubbles.ts';
import { CHASE_FRAMING, FRAMING_EASE, HEAP_FRAMING, blendFraming, chickenFraming, stepCamera } from '../view/camera.ts';
import { RoadSet } from '../view/ending.ts';
import { Hud } from '../view/hud.ts';
import type { Dish } from '../view/placeholders.ts';
import type { LineId } from '../view/speech-lines.ts';
import { Stage } from '../view/stage.ts';
import { WorldView } from '../view/world.ts';
import { save, writeSave } from '../save.ts';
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
  private prev = { cx: 0, cy: 0, px: 0, py: 0, dx: 0 };
  private camX = 0;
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

    const onStart = () => this.onStart();
    const onRestart = () => this.newAttempt();
    const onSkipTo = (n: number) => this.skipTo(n);
    const onSkipCutscene = () => this.skipCutscene();
    const onSay = (id: LineId) => this.say(id);
    this.game.events.on(START_EVENT, onStart);
    this.game.events.on(RESTART_EVENT, onRestart);
    this.game.events.on(SKIP_TO_EVENT, onSkipTo);
    this.game.events.on(SKIP_CUTSCENE_EVENT, onSkipCutscene);
    this.game.events.on(SAY_EVENT, onSay);
    window.addEventListener(ROUND_CHANGED, onRestart);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(START_EVENT, onStart);
      this.game.events.off(RESTART_EVENT, onRestart);
      this.game.events.off(SKIP_TO_EVENT, onSkipTo);
      this.game.events.off(SKIP_CUTSCENE_EVENT, onSkipCutscene);
      this.game.events.off(SAY_EVENT, onSay);
      window.removeEventListener(ROUND_CHANGED, onRestart);
    });

    session.ready = true;
    this.game.events.emit(READY_EVENT);
  }

  /** The offline page was dismissed. */
  private onStart() {
    if (this.flow !== 'offline') return;
    this.flow = 'play';
    this.announce();
  }

  /** A fresh attempt from the checkpoint: the chicken at the round's sign, the pursuer coming. */
  private newAttempt(announce = true) {
    const course = getCourse();
    this.checkpoint = Math.min(this.checkpoint, course.length - 1);
    this.saveCheckpoint();
    this.run = createRun(course.slice(this.checkpoint), tuning, { first: this.checkpoint, god: debug.god });
    session.run = this.run;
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
    this.camX = chickenFraming(this.run.chicken.x, 0, tuning);
    this.heapK = 0;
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
    this.newAttempt();
  }

  /** The round's banner and the pursuer's entrance line, as an attempt starts. */
  private announce() {
    const r = currentRound(this.run);
    this.hud.banner(roundNumber(this.run), r.address, this.clock);
    this.say(r.pursuer === 'auntie' ? 'auntie-battle-cry' : 'husband-burp');
    // By day every attempt opens with the Drop's sting; by night the husband just walks in.
    this.music.cue(r.pursuer === 'auntie' ? 'day-attempt' : 'night-attempt');
    this.deafUntil = this.clock + START_DEAF;
  }

  private resetPrev() {
    const c = this.run.chicken;
    const p = this.run.pursuer;
    this.prev = { cx: c.x, cy: c.y, px: p.x, py: p.y, dx: this.run.dog?.x ?? 0 };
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
    this.checkpoint = Phaser.Math.Clamp(Math.round(n) - 1, 0, getCourse().length - 1);
    this.newAttempt();
  }

  /** Debug and tests: straight to the finish line of round 10. */
  /** Skips the cutscene that's playing (seen before, or the debug button), and its bubbles. */
  private skipCutscene() {
    if (!this.cutscene) return;
    this.cutscene.skip();
    this.bubbles.clear();
  }

  /** Debug: straight to the slipper, the auntie on the chicken's heels as it crosses the day's last line. */
  private toSlipper() {
    if (session.offline) return;
    const course = getCourse();
    const last = course.findIndex((r, i) => course[i + 1] !== undefined && course[i + 1]!.pursuer !== r.pursuer);
    if (last < 0) return;
    this.checkpoint = last;
    this.newAttempt(false);
    const run = this.run;
    run.chicken.x = roundEnd(run) + 1;
    run.chicken.vx = tuning.sprintSpeed;
    run.pursuer.x = run.chicken.x - 150;
    run.pursuer.vx = tuning.sprintSpeed;
    run.phase = 'slipper';
    this.resetPrev();
    this.camX = chickenFraming(run.chicken.x, 0, tuning);
    this.startCutscene(new SlipperCutscene(this.cast(), run, tuning, this.camX));
  }

  private toEnding() {
    if (session.offline) return;
    this.checkpoint = getCourse().length - 1;
    this.newAttempt(false);
    const run = this.run;
    run.chicken.x = roundEnd(run) + 1;
    run.chicken.vx = tuning.sprintSpeed;
    run.phase = 'finished';
    this.music.cue('skip-to-ending');
    this.resetPrev();
    this.camX = chickenFraming(run.chicken.x, 0, tuning);
    this.startCutscene(new EndingCutscene(this.cast(), run, tuning, this.camX));
  }

  override update(_time: number, deltaMs: number) {
    const dt = deltaMs / 1000;
    this.clock += dt;
    const frame = input.poll();
    const live = this.clock >= this.deafUntil;
    const pressed = live && Object.values(frame.pressed).some(Boolean);
    let alpha = 1;

    switch (this.flow) {
      case 'play':
        alpha = this.stepper.advance(dt * debug.timeScale, (first) => {
          if (this.flow !== 'play') return;
          this.resetPrev();
          const f: InputFrame = debug.autopilot ? this.bot.next(this.run, tuning) : first && live ? frame : { held: frame.held, pressed: NO_PRESSES };
          this.run.god = debug.god;
          this.onEvents(stepRun(this.run, f, tuning, SIM_DT));
        });
        if (this.flow === 'play' && this.run.phase === 'play') this.levelLines();
        break;
      case 'dead': {
        const since = this.clock - this.endedAt;
        if (since >= CARD_DELAY && !this.hud.cardShown) this.showCard();
        else if (this.hud.cardShown && (pressed || (debug.autopilot && since > 1.5))) this.newAttempt();
        break;
      }
      case 'cutscene': {
        const cs = this.cutscene!;
        if ((pressed || debug.autopilot) && session.seen.has(cs.name)) this.skipCutscene();
        // In the ending, the husband and the dog stay where they fell (the cutscene moves the chicken).
        if (cs.name === 'ending') this.actors.update(this.run, this.positions(1), tuning, this.clock);
        cs.update(dt * debug.timeScale);
        this.camX = cs.camX;
        if (cs.done) this.endCutscene(cs);
        break;
      }
      case 'offline':
        break;
    }

    this.render(alpha, dt);
  }

  private onEvents(ev: RunEvents) {
    // Only the chicken makes sounds; everyone else is seen (and speaks in bubbles).
    if (ev.jumped) this.sfx('jump');
    if (ev.fluttered) this.sfx('flutter');
    if (ev.hit) this.sfx('hit');
    if (ev.auntieLanded) {
      this.startLines('auntie'); // "Đứng lại!", calm
      this.stage.shake(0.12, 3);
    }
    // The husband. "Hự!" is the lunge's warning: it stays up exactly as long as the crouch.
    if (ev.crouched) this.say('husband-grunt', this.run.pursuer.lunge?.warn);
    if (ev.slammed) this.stage.shake(0.12, 2);
    if (ev.crashed) this.stage.shake(0.16, 3);
    if (ev.downed) this.say('husband-groan');
    // Cậu Vàng.
    if (ev.yelled) this.say('husband-vang-oi');
    if (ev.dogLeapt) this.say('dog-bark', tuning.dogLeapTime);
    if (ev.bowled) this.stage.shake(0.2, 4);
    if (ev.newRound !== null) {
      this.checkpoint = this.run.first + ev.newRound;
      this.saveCheckpoint();
      this.hud.banner(roundNumber(this.run), currentRound(this.run).address, this.clock);
      this.sfx('checkpoint');
      rlog(`checkpoint: round ${roundNumber(this.run)} · ${this.run.stats.time.toFixed(1)} s · hits ${this.run.stats.hits}`);
    }
    if (ev.caught) {
      this.flow = 'dead';
      this.endedAt = this.clock;
      session.deaths++;
      save.dishes[DISHES[this.run.stats.catcher ?? 'auntie'] ?? 'luoc']++;
      writeSave();
      this.sfx('caught');
      this.music.cue('caught');
      this.stage.shake(0.16, 5);
      const s = this.run.stats;
      const hits = (g: number | null) => (g === null ? '–' : gapInHits(g, tuning).toFixed(2));
      rlog(
        `CAUGHT by ${s.catcher} (${s.caughtBy}) in round ${roundNumber(this.run)} at ${Math.round(roundProgress(this.run) * 100)}% · ` +
          `${s.time.toFixed(1)} s · hits ${s.hits} · min gap ${hits(s.minGap)} hits · dodges ${s.dodges} · lures ${s.lures} · deaths ${session.deaths}`,
      );
    }
    if (ev.slipper) this.startCutscene(new SlipperCutscene(this.cast(), this.run, tuning, this.camX));
    if (ev.finished) {
      // The finish-line sting replaces the chime (kept for when there's no music).
      if (!this.music.has('finish-line')) this.sfx('finish');
      this.music.cue('finish');
      rlog(`FINISH · ${this.run.stats.time.toFixed(1)} s from round ${this.run.first + 1} · deaths ${session.deaths}`);
      this.startCutscene(new EndingCutscene(this.cast(), this.run, tuning, this.camX));
    }
  }

  private showCard() {
    const dish = DISHES[this.run.stats.catcher ?? 'auntie'] ?? 'luoc';
    this.hud.showCard(dish, { round: roundNumber(this.run), deaths: session.deaths, touch: session.touch, night: isNight(this.run), time: this.clock });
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
      this.checkpoint = this.run.first + this.run.at;
      this.saveCheckpoint();
      this.flow = 'play';
      this.stepper.reset();
      this.resetPrev();
      this.hud.banner(roundNumber(this.run), currentRound(this.run).address, this.clock);
      this.deafUntil = this.clock + START_DEAF;
      this.music.cue('night-falls');
    } else {
      // The truck: back to the offline page, and round 1.
      session.clears++;
      save.clears = session.clears;
      session.offline = true;
      session.errorCode = ERR_AFTER_TRUCK;
      this.checkpoint = 0;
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
      this.camX = stepCamera(this.camX, pos.chickenX, run.chicken.vx, pos.pursuerX, tuning, dt, frame);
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
    if (this.flow !== 'cutscene') this.actors.update(run, pos, tuning, this.clock);
    this.hud.update(run, scrollX, pos.pursuerX, tuning, {
      debug: this.debugOn && debug.gapMeter,
      hitboxes: debug.hitboxes,
      time: this.clock,
      night: this.stage.night >= 0.5,
      play: this.flow === 'play',
    });
    this.bubbles.update(this.actors.heads, scrollX, dt * debug.timeScale);
  }

  /** The Gap by bubble, every frame of play (src/audio/gap-cues.ts): her "Đứng lại!" levels, his lines at night. */
  private levelLines() {
    const run = this.run;
    const p = run.pursuer;
    const gap = runGap(run, tuning);
    // His lines start when he breaks into a run (hers when she lands, in onEvents).
    if (p.kind === 'husband' && p.state === 'chase' && this.linesFor !== 'husband') this.startLines('husband');
    if (this.linesFor !== p.kind || !isChasing(p.state) || gap === null) return;
    const busy = this.bubbles.saying(p.kind);
    const canSpeak = busy === null || (LEVEL_LINES[p.kind] as readonly string[]).includes(busy);
    const level = this.lines.update(gapInHits(gap, tuning), run.stats.time, canSpeak);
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
