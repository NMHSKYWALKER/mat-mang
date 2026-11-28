// Phase 0 test bed: the test chicken on a ground line, driven by keyboard or touch.
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config.ts';
import { READY_EVENT, START_EVENT, input, session } from '../app.ts';
import { sfxKey } from '../audio/sfx.ts';
import { playSound, voiceKey } from '../audio/sound.ts';
import { rlog } from '../debug/remote-log.ts';
import type { InputFrame } from '../input/input.ts';
import { FixedStep, SIM_DT } from '../sim/fixed-step.ts';
import { createBody, stepBody, type Body } from '../sim/test-body.ts';
import { tuning } from '../sim/tuning.ts';

export const GROUND_Y = 206;
const MIN_X = 16;
const MAX_X = GAME_WIDTH - 16;
const NO_PRESSES = { left: false, right: false, jump: false, duck: false };

export class TestScene extends Phaser.Scene {
  private chicken!: Body;
  private sprite!: Phaser.GameObjects.Sprite;
  private readonly stepper = new FixedStep();
  private prevX = 0;
  private prevY = 0;

  constructor() {
    super('Test');
  }

  create() {
    this.cameras.main.setBackgroundColor(COLORS.paper);
    this.drawGround();

    this.chicken = createBody(96);
    this.prevX = this.chicken.x;
    session.chicken = this.chicken;
    this.sprite = this.add.sprite(this.chicken.x, GROUND_Y, 'sprites', 'chicken/idle');
    this.sprite.play('chicken/idle');

    const help = session.touch ? '◀ ▶ MOVE · TAP JUMP · SWIPE ↓ DUCK' : '← → MOVE · SPACE JUMP · ↓ DUCK';
    this.add
      .text(GAME_WIDTH / 2, 18, `MẤT MẠNG · PHASE 0 TEST\n${help}`, {
        fontFamily: 'VT323, monospace',
        fontSize: '16px',
        color: '#535353',
        align: 'center',
        lineSpacing: 2,
        // Measure with stacked Vietnamese marks so "Ấ" isn't clipped at the top.
        testString: '|MÉqgyẤỰỹ',
      })
      .setOrigin(0.5, 0);

    const onStart = () => this.playStartVoice();
    this.game.events.on(START_EVENT, onStart);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(START_EVENT, onStart));
    if (session.started) this.playStartVoice();

    session.ready = true;
    this.game.events.emit(READY_EVENT);
  }

  private drawGround() {
    const g = this.add.graphics();
    g.fillStyle(COLORS.ink).fillRect(0, GROUND_Y, GAME_WIDTH, 1);
    // Dino-style specks under the line, plus a tick every 40px to judge movement by.
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let x = 0; x < GAME_WIDTH; x += 3 + Math.floor(rand() * 9)) {
      g.fillStyle(rand() < 0.5 ? COLORS.ink : COLORS.mid).fillRect(x, GROUND_Y + 3 + Math.floor(rand() * 8), 1 + Math.floor(rand() * 3), 1);
    }
    g.fillStyle(COLORS.light);
    for (let x = 40; x < GAME_WIDTH; x += 40) g.fillRect(x, GROUND_Y - 4, 1, 4);
    g.fillStyle(COLORS.light).fillRect(0, GROUND_Y + 16, GAME_WIDTH, GAME_HEIGHT - GROUND_Y - 16);
  }

  private playStartVoice() {
    const play = () => {
      const ok = playSound(this, voiceKey('auntie-dung-lai-1'));
      const ctx = this.sound instanceof Phaser.Sound.WebAudioSoundManager ? this.sound.context.state : 'html5';
      rlog(`voice line ${ok ? 'played' : 'FAILED'} · audio ${ctx} · renderer ${this.game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas'}`);
    };
    if (this.sound.locked) this.sound.once(Phaser.Sound.Events.UNLOCKED, play);
    else play();
  }

  override update(_time: number, deltaMs: number) {
    const frame = input.poll();
    const alpha = this.stepper.advance(deltaMs / 1000, (first) => {
      this.prevX = this.chicken.x;
      this.prevY = this.chicken.y;
      const f: InputFrame = first ? frame : { held: frame.held, pressed: NO_PRESSES };
      const ev = stepBody(this.chicken, f, tuning, SIM_DT, MIN_X, MAX_X);
      if (ev.jumped) playSound(this, sfxKey('jump'), { volume: 0.5 });
    });

    const x = Phaser.Math.Linear(this.prevX, this.chicken.x, alpha);
    const y = Phaser.Math.Linear(this.prevY, this.chicken.y, alpha);
    this.sprite.setPosition(x, GROUND_Y - y);

    const c = this.chicken;
    const anim = !c.grounded ? 'chicken/jump' : c.ducking ? 'chicken/duck' : Math.abs(c.vx) > 5 ? 'chicken/run' : 'chicken/idle';
    this.sprite.play(anim, true);
    // The run cycle speeds up and slows down with the chicken.
    if (anim === 'chicken/run') this.sprite.anims.timeScale = Math.max(0.5, Math.abs(c.vx) / tuning.runSpeed);
  }
}
