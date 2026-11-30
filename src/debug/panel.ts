// Debug panel, only loaded with ?debug in the URL. A slider for every tuning knob, switches for
// testing (god mode, hitboxes, autopilot, slow motion), and live readouts.
//
// Slider changes are saved in this browser (localStorage) and come back on reload, so tuning on
// the phone survives live reloads. "send tuning to terminal" prints them in the dev server's
// terminal, so Claude can read the numbers you settled on. The Touch folder lays out the phone
// controls (◀ ▶ size and place, how wide the steering side is) the same way, and the Gap cues
// folder sets the "Đứng lại!" levels (src/audio/gap-cues.ts).

import GUI, { type Controller } from 'lil-gui';
import type Phaser from 'phaser';
import { RESTART_EVENT, SAVE_CHANGED_EVENT, SAY_EVENT, SKIP_CUTSCENE_EVENT, SKIP_TO_EVENT, SKIP_TO_SLIPPER, debug, input, session } from '../app.ts';
import { save as saveFile, writeSave } from '../save.ts';
import { CUE_TUNING_DEFAULTS, cueTuning, rawLevel, type CueTuning } from '../audio/gap-cues.ts';
import { mixer } from '../audio/mixer.ts';
import { SFX_NAMES, sfxGain } from '../audio/sfx-data.ts';
import { sfxKey } from '../audio/sfx.ts';
import { playSound } from '../audio/sound.ts';
import { SPEECH_LINES, type LineId } from '../view/speech-lines.ts';
import { TOUCH_LAYOUT_DEFAULTS, applyTouchLayout, touchLayout, type TouchLayout } from '../input/touch-layout.ts';
import { gapInHits, hitCost } from '../sim/gap.ts';
import { roundNumber, roundProgress, runGap } from '../sim/run.ts';
import { REGROWTH_VARIANTS, TOUCH_TUNING_DEFAULTS, TUNING_DEFAULTS, touchTuning, tuning, type Tuning } from '../sim/tuning.ts';
import { rlog } from './remote-log.ts';

const STORAGE_KEY = 'mm-tuning-v1';
const TOUCH_KEY = 'mm-touch-v1';
const SOUND_KEY = 'mm-sound-v1';

type NumKey = { [K in keyof Tuning]: Tuning[K] extends number ? K : never }[keyof Tuning];
type Slider = [NumKey, number, number, number, string?];

const GROUPS: Array<[string, Slider[]]> = [
  [
    'Chicken: running',
    [
      ['sprintSpeed', 60, 400, 1, 'sprint speed (→)'],
      ['cruiseSpeed', 0, 300, 1, 'cruise speed (no input)'],
      ['backSpeed', 0, 200, 1, 'step-back speed (←)'],
      ['accel', 100, 4000, 10],
      ['brakeDecel', 100, 6000, 10, 'brake decel'],
    ],
  ],
  [
    'Chicken: jump + flutter',
    [
      ['jumpVelocity', 100, 600, 1],
      ['gravity', 300, 4000, 10],
      ['jumpCutVelocity', 0, 400, 1],
      ['fastFallMultiplier', 1, 6, 0.1],
      ['jumpBufferFrames', 0, 15, 1],
      ['coyoteFrames', 0, 15, 1],
      ['flutterWindow', 0, 300, 1, 'flutter window (|vy|)'],
      ['flutterTime', 0, 1, 0.01],
      ['flutterGravity', 0, 1, 0.01],
      ['flutterLift', 0, 200, 1],
    ],
  ],
  [
    'Chicken: hitbox',
    [
      ['boxW', 4, 24, 1],
      ['boxH', 4, 30, 1],
      ['duckBoxW', 4, 30, 1],
      ['duckBoxH', 4, 20, 1],
    ],
  ],
  [
    'Stumble',
    [
      ['stumbleTime', 0.1, 3, 0.05],
      ['stumbleSpeedFactor', 0, 1, 0.05, 'speed while stumbling'],
      ['stumbleGrace', 0, 1, 0.05],
    ],
  ],
  [
    'Gap + pursuer',
    [
      ['pursuerSpeedRatio', 0.5, 1.5, 0.01, 'her speed × sprint'],
      ['pursuerAccel', 100, 4000, 10],
      ['regrowRate', 0, 0.3, 0.005, 'B: regrow (s per s)'],
      ['regrowDelay', 0, 10, 0.1, 'B: clean time before'],
      ['regrowCapHits', 0, 4, 0.1, 'B: regrow up to (hits)'],
      ['rubberBandHits', 0.5, 5, 0.1, 'rubber band above (hits)'],
      ['rubberBandStrength', 0, 3, 0.05],
      ['rubberBandMaxBoost', 0, 2, 0.05],
      ['leashHits', 0.5, 5, 0.05, 'leash: most Gap (hits)'],
      ['grabReach', 0, 40, 1],
    ],
  ],
  [
    'The Drop',
    [
      ['dropTime', 0.5, 6, 0.1],
      ['shadowFollowSpeed', 0, 300, 1],
      ['shadowStartRadius', 0, 40, 1],
      ['shadowEndRadius', 2, 60, 1, 'landing radius'],
      ['landRecover', 0, 2, 0.05],
    ],
  ],
  [
    'Husband: walk-in',
    [
      ['walkInDistance', 40, 400, 5, 'starts behind (px)'],
      ['walkInSpeed', 0, 200, 1, 'walk speed (px/s)'],
      ['walkInTime', 0, 4, 0.05, 'walks for (s)'],
    ],
  ],
  [
    'Husband: lunge',
    [
      ['lungeWarn', 0.1, 1.5, 0.01, 'crouch (default, s)'],
      ['lungeSpeedRatio', 1, 5, 0.05, 'charge speed × sprint'],
      ['diveTime', 0.1, 1, 0.01, 'in the air (s)'],
      ['diveHeight', 0, 80, 1, 'leap height (px)'],
      ['slideTime', 0, 1, 0.01, 'belly slide (s)'],
      ['bellyW', 10, 60, 1],
      ['bellyH', 4, 30, 1],
      ['dazedTime', 0, 5, 0.05, 'down after a miss (s)'],
      ['crashDazedTime', 0, 8, 0.05, 'down after a lure (s)'],
      ['getUpClearance', 0, 120, 1, 'gets up once you are this far past (px)'],
      ['getUpTime', 0, 2, 0.05],
      ['lungeLate', 0, 600, 5, 'drop a lunge this late (px)'],
    ],
  ],
  [
    'Auntie: slippers (rounds 4–5)',
    [
      ['throwWarn', 0.1, 1.5, 0.01, 'warning before the release (default, s)'],
      ['slipperSpeed', 200, 900, 5, 'flight speed (px/s)'],
      ['slipperHeight', 0, 40, 1, 'flies this high (bottom, px)'],
      ['throwLate', 0, 600, 5, 'drop a throw this late (px)'],
    ],
  ],
  [
    'Cậu Vàng',
    [
      ['dogTrigger', 20, 300, 1, 'leaps when you are this close (px)'],
      ['dogSpeed', 60, 600, 5],
      ['dogLeapTime', 0.2, 2, 0.01],
      ['dogBottom', 0, 40, 1, 'underside in the leap (px)'],
      ['dogBodyH', 4, 60, 1],
      ['dogBodyW', 4, 60, 1],
      ['dogCrashDazed', 0, 10, 0.1, 'husband down after the crash (s)'],
      ['dogLead', 0, 120, 1, 'rounds 7–9: ahead of the husband (px)'],
      ['dogMakeWay', 0, 300, 5, 'husband drops back behind him (px/s)'],
      ['dogJoinBehind', 0, 400, 5, 'runs in from this far back (px)'],
      ['dogTurnTime', 0.05, 2, 0.01, 'round 10 sign: skid and turn (s)'],
    ],
  ],
  [
    'Camera',
    [
      ['cameraAnchor', 0.1, 0.7, 0.01],
      ['cameraLookahead', 0, 1, 0.01],
      ['cameraLerp', 0.5, 30, 0.5],
    ],
  ],
];

type Knobs = Record<string, unknown>;

/** Copies saved values over the knobs, keeping only known keys of the right type. */
function merge(into: object, defaults: object, saved: unknown) {
  if (!saved || typeof saved !== 'object') return;
  for (const [k, v] of Object.entries(saved)) {
    if (k in defaults && typeof v === typeof (defaults as Knobs)[k]) (into as Knobs)[k] = v;
  }
}

function loadSaved() {
  try {
    merge(tuning, TUNING_DEFAULTS, JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
    if (!REGROWTH_VARIANTS.includes(tuning.regrowth)) tuning.regrowth = TUNING_DEFAULTS.regrowth;
    const touch = JSON.parse(localStorage.getItem(TOUCH_KEY) ?? 'null') as { tuning?: unknown; layout?: unknown } | null;
    merge(touchTuning, TOUCH_TUNING_DEFAULTS, touch?.tuning);
    merge(touchLayout, TOUCH_LAYOUT_DEFAULTS, touch?.layout);
    const sound = JSON.parse(localStorage.getItem(SOUND_KEY) ?? 'null') as { cues?: unknown } | null;
    merge(cueTuning, CUE_TUNING_DEFAULTS, sound?.cues);
  } catch {
    // ignore a broken save
  }
}

const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(tuning));
const saveTouch = () => localStorage.setItem(TOUCH_KEY, JSON.stringify({ tuning: touchTuning, layout: touchLayout }));
const saveSound = () => localStorage.setItem(SOUND_KEY, JSON.stringify({ cues: cueTuning }));

type CueSlider = [keyof CueTuning, number, number, number, string];
const CUE_SLIDERS: CueSlider[] = [
  ['angryBelow', 0.2, 2.3, 0.05, 'level 2 below (hits)'],
  ['closeBelow', 0, 1.5, 0.05, 'level 3 below (hits)'],
  ['levelHysteresis', 0, 0.6, 0.01, 'level drops after (hits)'],
  ['lineGap', 0, 10, 0.1, 'between lines (s)'],
  ['repeatGap', 0, 30, 0.5, 'same line again after (s)'],
];

/** Only the knobs that differ from their defaults (what to copy into the source). */
function changed(knobs: object, defaults: object): Knobs {
  const out: Knobs = {};
  for (const [k, v] of Object.entries(knobs)) if (v !== (defaults as Knobs)[k]) out[k] = v;
  return out;
}

export function createDebugPanel(game: Phaser.Game): GUI {
  loadSaved();
  const touchRoot = document.getElementById('touch');
  if (touchRoot) applyTouchLayout(touchRoot);
  const gui = new GUI({ title: 'Debug' });
  gui.domElement.style.maxHeight = '100vh';
  // Inside #app: on phones the start tap puts #app in fullscreen, which hides everything else.
  document.getElementById('app')?.appendChild(gui.domElement);
  const scene = () => game.scene.getScene('Chase');
  const controllers: Controller[] = [];

  // Testing switches.
  const test = gui.addFolder('Test');
  test.add({ restart: () => game.events.emit(RESTART_EVENT) }, 'restart').name('↺ restart round');
  const jump = { round: 1, go: () => game.events.emit(SKIP_TO_EVENT, jump.round) };
  const rounds = (from: number, to: number) => Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [`round ${from + i}`, from + i]));
  test.add(jump, 'round', { ...rounds(1, 5), 'the slipper (his entrance)': SKIP_TO_SLIPPER, ...rounds(6, 10), 'the ending': 11 }).name('skip to');
  test.add(jump, 'go').name('⏭ go there (also ?round=7)');
  test.add({ skip: () => game.events.emit(SKIP_CUTSCENE_EVENT) }, 'skip').name('⏭ skip cutscene');
  test.add(tuning, 'regrowth', REGROWTH_VARIANTS).name('Gap regrowth').onChange(save).listen();
  test.add(debug, 'god').name("god mode (can't be caught)").listen();
  test.add(debug, 'hitboxes').name('show hitboxes').listen();
  test.add(debug, 'autopilot').name('autopilot (bot plays)').listen();
  test.add(debug, 'timeScale', { '¼×': 0.25, '½×': 0.5, '1×': 1, '2×': 2 }).name('speed').listen();
  test.add(debug, 'gapMeter').name('show Gap bar (top left)').listen();
  test
    .add(
      {
        send: () => {
          const all = {
            tuning: changed(tuning, TUNING_DEFAULTS),
            touch: changed(touchTuning, TOUCH_TUNING_DEFAULTS),
            layout: changed(touchLayout, TOUCH_LAYOUT_DEFAULTS),
            cues: changed(cueTuning, CUE_TUNING_DEFAULTS),
          };
          rlog(`tuning (changed from defaults): ${JSON.stringify(all)}`);
          console.info('tuning (changed from defaults)', all);
        },
      },
      'send',
    )
    .name('send tuning to terminal');
  test
    .add(
      {
        reset: () => {
          Object.assign(tuning, TUNING_DEFAULTS);
          Object.assign(touchTuning, TOUCH_TUNING_DEFAULTS);
          Object.assign(touchLayout, TOUCH_LAYOUT_DEFAULTS);
          Object.assign(cueTuning, CUE_TUNING_DEFAULTS);
          if (touchRoot) applyTouchLayout(touchRoot);
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(TOUCH_KEY);
          localStorage.removeItem(SOUND_KEY);
          controllers.forEach((c) => c.updateDisplay());
        },
      },
      'reset',
    )
    .name('reset all to defaults');

  // Phase 5: try the unlocks and the assist offer without playing for them.
  const meta = gui.addFolder('Save (Phase 5)').close();
  const saved = () => {
    writeSave();
    game.events.emit(SAVE_CHANGED_EVENT);
  };
  meta
    .add(
      {
        clear: () => {
          saveFile.clears = Math.max(1, saveFile.clears);
          session.clears = saveFile.clears;
          saved();
        },
      },
      'clear',
    )
    .name('pretend a clear (helmet + Hell mode)');
  meta.add(saveFile, 'assist').name('assist mode').onChange(saved).listen();
  meta
    .add(
      {
        streak: () => {
          const run = session.run;
          saveFile.streak = { round: run ? roundNumber(run) : 1, deaths: 9 };
          saveFile.assistOffered = false;
          saveFile.assist = false;
          saved();
        },
      },
      'streak',
    )
    .name('9 deaths here (the next offers assist)');

  // Live readouts.
  const live = gui.addFolder('Live');
  const state = { gap: '', pursuer: '', chicken: '', run: '', audio: '', input: '', fps: '' };
  for (const k of Object.keys(state) as (keyof typeof state)[]) live.add(state, k).disable().listen();

  // Tuning sliders.
  for (const [name, sliders] of GROUPS) {
    const folder = gui.addFolder(name).close();
    for (const [key, min, max, step, label] of sliders) {
      const c = folder.add(tuning, key, min, max, step).onChange(save);
      if (label) c.name(label);
      controllers.push(c);
    }
  }
  controllers.push(...test.controllers);

  // Phone controls: the right side's tap/swipe timing, and the layout (try it with your thumbs).
  const touch = gui.addFolder('Touch (phone)').close();
  controllers.push(
    touch.add(touchTuning, 'tapWindowMs', 0, 200, 5).name('tap wait (ms)').onChange(saveTouch),
    touch.add(touchTuning, 'swipeIntentPx', 2, 40, 1).name('swipe intent (px)').onChange(saveTouch),
    touch.add(touchTuning, 'splitAt', 0, 1, 0.05).name('◀|▶ line (0 at ◀, 1 at ▶)').onChange(saveTouch),
  );
  const layoutSliders: Array<[keyof TouchLayout, number, number, number, string]> = [
    ['padZone', 25, 70, 1, 'steering side (% width)'],
    ['padSize', 8, 30, 0.5, '◀ ▶ size (% height)'],
    ['padBottom', 0, 50, 0.5, '◀ ▶ up from bottom (% height)'],
    ['padLeft', 0, 25, 0.5, '◀ in from left (% width)'],
    ['padGap', 0, 120, 1, 'gap ◀ to ▶ (px)'],
    ['padOpacity', 0.05, 1, 0.01, '◀ ▶ visibility'],
  ];
  const relayout = () => {
    if (touchRoot) applyTouchLayout(touchRoot);
    saveTouch();
  };
  for (const [key, min, max, step, label] of layoutSliders) {
    controllers.push(touch.add(touchLayout, key, min, max, step).name(label).onChange(relayout));
  }

  // Sound: the limiter, every effect, the speech bubbles. (/sounds.html lists the effects with what
  // each is for.)
  const sound = gui.addFolder('Sound').close();
  const limiter = { on: true };
  sound.add(limiter, 'on').name('limiter on the master').onChange((on: boolean) => mixer.setLimiter(on));
  const sfxActions: Record<string, () => void> = Object.fromEntries(SFX_NAMES.map((n) => [n, () => playSound(scene(), sfxKey(n), { volume: sfxGain(n) })]));
  for (const n of Object.keys(sfxActions)) sound.add(sfxActions, n).name(`▶ ${n}`);
  const speech = { line: SPEECH_LINES[0].id as LineId, show: () => game.events.emit(SAY_EVENT, speech.line) };
  sound.add(speech, 'line', SPEECH_LINES.map((l) => l.id)).name('speech bubble');
  sound.add(speech, 'show').name('▶ show it (over its speaker)');

  // The Gap by bubble: the "Đứng lại!" levels.
  const cues = gui.addFolder('Gap cues (Đứng lại! bubbles)').close();
  for (const [key, min, max, step, label] of CUE_SLIDERS) {
    controllers.push(cues.add(cueTuning, key, min, max, step).name(label).onChange(saveSound));
  }

  const view = gui.addFolder('View').close();
  const opts = { touchUI: session.touch };
  view.add(opts, 'touchUI').name('touch zones').onChange((on: boolean) => document.body.classList.toggle('touch', on));

  // On a phone the panel covers the game: start it collapsed there.
  if (session.touch) gui.close();

  const tick = () => {
    const r = session.run;
    const gap = r ? runGap(r, tuning) : null;
    state.gap = gap === null ? '–' : `${gap.toFixed(2)} s · ${gapInHits(gap, tuning).toFixed(2)} hits (1 hit = ${hitCost(tuning).toFixed(2)} s)`;
    state.pursuer = r ? `${r.pursuer.kind} ${r.pursuer.state} · ${r.pursuer.vx.toFixed(0)} px/s${r.hound ? ` · Vàng ${r.hound.state}` : ''}${r.dog ? ` · dog ${r.dog.state}` : ''}` : '–';
    const c = r?.chicken;
    state.chicken = c
      ? `${c.vx.toFixed(0)} px/s · ${c.stumbleT > 0 ? 'stumbling' : c.grounded ? (c.ducking ? 'duck' : 'ground') : c.flutterT > 0 ? 'flutter' : 'air'}`
      : '–';
    state.run = r
      ? `round ${roundNumber(r)} ${Math.round(roundProgress(r) * 100)}% · ${r.phase} · hits ${r.stats.hits} · dodges ${r.stats.dodges} · lures ${r.stats.lures} · deaths ${session.deaths}`
      : '–';
    const hits = gap === null ? null : gapInHits(gap, tuning);
    state.audio =
      `${mixer.state} · limiter −${Math.abs(mixer.reduction).toFixed(1)} dB` +
      (hits === null ? '' : ` · Đứng lại! level ${rawLevel(hits)}`);
    const h = input.peek();
    state.input = (Object.keys(h) as (keyof typeof h)[]).filter((k) => h[k]).join(' ') || '–';
    state.fps = game.loop.actualFps.toFixed(0);
    requestAnimationFrame(tick);
  };
  tick();
  return gui;
}
