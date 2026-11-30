// window.__mm: hooks for the Playwright tests (dev server, or ?test in a build).
import Phaser from 'phaser';
import { SAVE_CHANGED_EVENT, SKIP_CUTSCENE_EVENT, SKIP_TO_EVENT, debug, input, session } from '../app.ts';
import { save, writeSave, type SaveData } from '../save.ts';
import { mixer } from '../audio/mixer.ts';
import { playLog } from '../audio/sound.ts';
import { gapInHits } from '../sim/gap.ts';
import { currentRound, isNight, roundNumber, roundProgress, runGap } from '../sim/run.ts';
import { tuning } from '../sim/tuning.ts';
import { saidLog } from '../view/bubbles.ts';

export interface TestHooks {
  game: Phaser.Game;
  ready: () => boolean;
  started: () => boolean;
  touch: () => boolean;
  chicken: () => { x: number; y: number; vx: number; grounded: boolean; ducking: boolean; stumbling: boolean } | null;
  run: () => {
    /** The scene's flow: offline (the page is up), play, dead, cutscene. */
    flow: string;
    cutscene: string | null;
    phase: string;
    round: number;
    night: boolean;
    /** How far night has fallen on screen (0–1; in between during the slipper's dissolve). */
    nightFall: number;
    pursuerKind: string;
    pursuer: string;
    dog: string | null;
    /** Cậu Vàng running with the husband (rounds 7–9). */
    hound: string | null;
    /** The auntie's slippers (rounds 4–5): winding up, and each one thrown (flying, falling, down). */
    windUp: boolean;
    slippers: string[];
    gap: number | null;
    gapHits: number | null;
    /** How far through the current round (0–1). */
    progress: number;
    hits: number;
    dodges: number;
    lures: number;
    deaths: number;
    clears: number;
    checkpoint: number;
    cameraX: number;
    card: string | null;
    edge: boolean;
    /** Hell mode is on, and its splits so far. */
    hell: boolean;
    splits: number[];
    /** The sim's clock (Hell mode's timer). */
    time: number;
    /** Assist is on for this attempt. */
    assisted: boolean;
    paused: boolean;
  } | null;
  /** The save file as it stands. */
  save: () => SaveData;
  /** Changes the save (and redraws the offline page's earned lines). */
  setSave: (patch: Partial<SaveData>) => void;
  /** The offline page: showing, and its error code. */
  offline: () => { shown: boolean; code: string };
  /** Test-only switches: god mode, autopilot, time scale. */
  setDebug: (flags: Partial<typeof debug>) => void;
  /** Start from round n (1–10), or 11 for the ending. */
  skipTo: (n: number) => void;
  skipCutscene: () => void;
  input: () => ReturnType<typeof input.peek>;
  sounds: () => string[];
  /** The music loop playing (or held back under a sting), and whether it's muffled. */
  music: () => { loop: string | null; muffled: boolean };
  /** The switches, the audio context's state, and why it was last resumed (newest last). */
  audio: () => { sound: boolean; music: boolean; state: string; resumes: string[] };
  /** Speech bubble lines shown, newest last. */
  said: () => string[];
  audioState: () => string;
  renderer: () => 'webgl' | 'canvas';
}

declare global {
  interface Window {
    __mm?: TestHooks;
  }
}

/** What the hooks read from the chase scene (kept structural, so the tests' type check doesn't pull in the whole game). */
interface ChaseLike extends Phaser.Scene {
  flow: string;
  checkpoint: number;
  cutscene: { name: string } | null;
  hellMode?: boolean;
  hellRun?: { splits: number[] } | null;
  assisted?: boolean;
  hud?: { cardShown: string | null; edgeOn: boolean };
  music?: { current: string | null; isMuffled: boolean };
  stage?: { night: number };
}

export function installTestHooks(game: Phaser.Game): void {
  const scene = () => game.scene.getScene('Chase') as ChaseLike | null;
  window.__mm = {
    game,
    ready: () => session.ready,
    started: () => session.started,
    touch: () => session.touch,
    chicken: () => {
      const c = session.run?.chicken;
      return c ? { x: c.x, y: c.y, vx: c.vx, grounded: c.grounded, ducking: c.ducking, stumbling: c.stumbleT > 0 } : null;
    },
    run: () => {
      const r = session.run;
      const s = scene();
      if (!r || !s) return null;
      const gap = runGap(r, tuning);
      return {
        flow: s.flow,
        cutscene: s.cutscene?.name ?? null,
        phase: r.phase,
        round: roundNumber(r),
        night: isNight(r),
        nightFall: s.stage?.night ?? 0,
        pursuerKind: currentRound(r).pursuer,
        pursuer: r.pursuer.state,
        dog: r.dog?.state ?? null,
        hound: r.hound?.state ?? null,
        windUp: r.windUp !== null,
        slippers: r.slippers.map((sl) => sl.state),
        gap,
        gapHits: gap === null ? null : gapInHits(gap, tuning),
        progress: roundProgress(r),
        hits: r.stats.hits,
        dodges: r.stats.dodges,
        lures: r.stats.lures,
        deaths: session.deaths,
        clears: session.clears,
        checkpoint: s.checkpoint + 1,
        cameraX: s.cameras.main.scrollX,
        card: s.hud?.cardShown ?? null,
        edge: s.hud?.edgeOn ?? false,
        hell: s.hellMode ?? false,
        splits: [...(s.hellRun?.splits ?? [])],
        time: r.stats.time,
        assisted: s.assisted ?? false,
        paused: session.paused,
      };
    },
    save: () => structuredClone(save),
    setSave: (patch) => {
      Object.assign(save, patch);
      if (patch.clears !== undefined) session.clears = save.clears;
      writeSave();
      game.events.emit(SAVE_CHANGED_EVENT);
    },
    offline: () => ({ shown: !document.getElementById('start')!.hidden, code: document.getElementById('start-code')!.textContent ?? '' }),
    setDebug: (flags) => Object.assign(debug, flags),
    skipTo: (n) => game.events.emit(SKIP_TO_EVENT, n),
    skipCutscene: () => game.events.emit(SKIP_CUTSCENE_EVENT),
    input: () => input.peek(),
    sounds: () => [...playLog],
    music: () => ({ loop: scene()?.music?.current ?? null, muffled: scene()?.music?.isMuffled ?? false }),
    audio: () => ({ ...mixer.switches, state: mixer.state, resumes: [...mixer.resumes] }),
    said: () => [...saidLog],
    audioState: () => (game.sound instanceof Phaser.Sound.WebAudioSoundManager ? game.sound.context.state : 'html5'),
    renderer: () => (game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas'),
  };
}
