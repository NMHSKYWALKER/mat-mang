// Phase 1: the chase prototype in grey boxes. One round, the auntie's Drop, chase and grab.
// The simulation (src/sim) runs at a fixed 60 Hz; this scene feeds it input, draws it with the
// views in src/view, plays sounds for its events, and handles death → card → restart.

import Phaser from 'phaser';
import { COLORS } from '../config.ts';
import { READY_EVENT, RESTART_EVENT, START_EVENT, debug, input, session } from '../app.ts';
import { sfxKey, type SfxName } from '../audio/sfx.ts';
import { playSound, voiceKey } from '../audio/sound.ts';
import { rlog } from '../debug/remote-log.ts';
import type { InputFrame } from '../input/input.ts';
import { ROUND_CHANGED, getRound } from '../rounds/index.ts';
import { Autopilot } from '../sim/autopilot.ts';
import { FixedStep, SIM_DT } from '../sim/fixed-step.ts';
import { gapInHits } from '../sim/gap.ts';
import { createRun, stepRun, type RunEvents, type RunState } from '../sim/run.ts';
import { tuning } from '../sim/tuning.ts';
import { ActorsView } from '../view/actors.ts';
import { chickenFraming, stepCamera } from '../view/camera.ts';
import { Hud } from '../view/hud.ts';
import { WorldView } from '../view/world.ts';

const NO_PRESSES = { left: false, right: false, jump: false, duck: false };
/**
 * After a death or a clear, the grab plays out for this long, then the card shows and the next
 * press goes again (under a second from death to playing). Presses before that are ignored, so
 * mashing jump into the grab doesn't skip the card. The card and the press window open together:
 * a press the moment the card appears always counts.
 */
const CARD_DELAY = 0.4;

export class ChaseScene extends Phaser.Scene {
  private run!: RunState;
  private readonly stepper = new FixedStep();
  private bot = new Autopilot();
  private world!: WorldView;
  private actors!: ActorsView;
  private hud!: Hud;
  private prev = { cx: 0, cy: 0, px: 0 };
  private camX = 0;
  private clock = 0; // s since the scene started
  private endedAt: number | null = null;
  private debugOn = false;

  constructor() {
    super('Chase');
  }

  create() {
    this.cameras.main.setBackgroundColor(COLORS.paper);
    this.world = new WorldView(this);
    this.actors = new ActorsView(this);
    this.hud = new Hud(this);
    this.debugOn = new URLSearchParams(location.search).has('debug');
    this.newRun();

    const onStart = () => this.onRunStart();
    const onRestart = () => this.newRun();
    const onRoundChanged = () => this.newRun();
    this.game.events.on(START_EVENT, onStart);
    this.game.events.on(RESTART_EVENT, onRestart);
    window.addEventListener(ROUND_CHANGED, onRoundChanged);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(START_EVENT, onStart);
      this.game.events.off(RESTART_EVENT, onRestart);
      window.removeEventListener(ROUND_CHANGED, onRoundChanged);
    });

    session.ready = true;
    this.game.events.emit(READY_EVENT);
  }

  /** A fresh attempt: the chicken at the start, her shadow about to appear. */
  private newRun() {
    this.run = createRun(getRound(), debug.god);
    session.run = this.run;
    this.bot = new Autopilot();
    this.stepper.reset();
    this.endedAt = null;
    this.hud.hideCard();
    const c = this.run.chicken;
    this.prev = { cx: c.x, cy: c.y, px: this.run.pursuer.x };
    this.camX = chickenFraming(c.x, 0, tuning);
    if (session.started) this.onRunStart();
  }

  private onRunStart() {
    this.voice('auntie-battle-cry');
  }

  override update(_time: number, deltaMs: number) {
    const dt = deltaMs / 1000;
    this.clock += dt;
    const frame = input.poll();
    let alpha = 1;

    if (session.started && this.endedAt === null) {
      alpha = this.stepper.advance(dt * debug.timeScale, (first) => {
        if (this.endedAt !== null) return;
        const c = this.run.chicken;
        this.prev = { cx: c.x, cy: c.y, px: this.run.pursuer.x };
        const f: InputFrame = debug.autopilot ? this.bot.next(this.run, tuning) : first ? frame : { held: frame.held, pressed: NO_PRESSES };
        this.run.god = debug.god;
        this.onEvents(stepRun(this.run, f, tuning, SIM_DT));
      });
    } else if (this.endedAt !== null) {
      const since = this.clock - this.endedAt;
      if (since >= CARD_DELAY && !this.hud.cardShown) {
        this.hud.showCard(this.run.phase === 'cleared' ? 'cleared' : 'caught', this.run, session.deaths, session.touch, tuning);
      } else if (this.hud.cardShown) {
        const pressed = Object.values(frame.pressed).some(Boolean);
        if (pressed || (debug.autopilot && since > 1.5)) this.newRun();
      }
    }

    this.render(alpha, dt);
  }

  private onEvents(ev: RunEvents) {
    if (ev.jumped) this.sfx('jump', 0.5);
    if (ev.fluttered) this.sfx('flutter');
    if (ev.hit) this.sfx('hit');
    if (ev.motoWarn) this.sfx('warn');
    if (ev.auntieLanded) {
      this.sfx('land');
      this.voice('auntie-dung-lai-1');
      this.cameras.main.shake(120, 0.006);
    }
    if (ev.caught || ev.cleared) {
      this.endedAt = this.clock;
      const s = this.run.stats;
      if (ev.caught) {
        session.deaths++;
        this.sfx('caught');
        this.cameras.main.shake(160, 0.01);
      } else {
        session.clears++;
        this.sfx('clear');
      }
      const hits = (g: number | null) => (g === null ? '–' : gapInHits(g, tuning).toFixed(2));
      rlog(
        `${ev.caught ? `CAUGHT (${s.caughtBy})` : 'CLEAR'} at ${Math.round((this.run.chicken.x / this.run.round.length) * 100)}% · ` +
          `${s.time.toFixed(1)} s · hits ${s.hits} · start gap ${hits(s.startGap)} · min gap ${hits(s.minGap)} hits · ` +
          `regrowth ${tuning.regrowth} · deaths ${session.deaths} clears ${session.clears}`,
      );
    }
  }

  private render(alpha: number, dt: number) {
    const run = this.run;
    const c = run.chicken;
    const pos = {
      chickenX: Phaser.Math.Linear(this.prev.cx, c.x, alpha),
      chickenY: Phaser.Math.Linear(this.prev.cy, c.y, alpha),
      pursuerX: Phaser.Math.Linear(this.prev.px, run.pursuer.x, alpha),
    };

    // Camera: follows the chicken and keeps her in the picture (src/view/camera.ts). Frozen at
    // the end.
    if (this.endedAt === null) this.camX = stepCamera(this.camX, pos.chickenX, c.vx, pos.pursuerX, tuning, dt);
    const scrollX = Math.round(this.camX);
    this.cameras.main.scrollX = scrollX;

    this.world.update(run, scrollX, this.clock);
    this.actors.update(run, pos, tuning, this.clock);
    this.hud.update(run, scrollX, pos.pursuerX, tuning, { debug: this.debugOn && debug.gapMeter, hitboxes: debug.hitboxes, time: this.clock });
  }

  private sfx(name: SfxName, volume = 0.6) {
    playSound(this, sfxKey(name), { volume });
  }

  private voice(id: string) {
    const play = () => playSound(this, voiceKey(id));
    if (this.sound.locked) this.sound.once(Phaser.Sound.Events.UNLOCKED, play);
    else play();
  }
}
