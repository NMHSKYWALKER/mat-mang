// window.__mm: hooks for the Playwright tests (dev server, or ?test in a build).
import Phaser from 'phaser';
import { debug, input, session } from '../app.ts';
import { playLog } from '../audio/sound.ts';
import { gapInHits } from '../sim/gap.ts';
import { runGap } from '../sim/run.ts';
import { tuning } from '../sim/tuning.ts';

export interface TestHooks {
  game: Phaser.Game;
  ready: () => boolean;
  started: () => boolean;
  touch: () => boolean;
  chicken: () => { x: number; y: number; vx: number; grounded: boolean; ducking: boolean; stumbling: boolean } | null;
  run: () => {
    phase: string;
    pursuer: string;
    gap: number | null;
    gapHits: number | null;
    progress: number;
    hits: number;
    deaths: number;
    clears: number;
    cameraX: number;
    card: string | null;
  } | null;
  /** Test-only switches: god mode, autopilot, time scale. */
  setDebug: (flags: Partial<typeof debug>) => void;
  input: () => ReturnType<typeof input.peek>;
  sounds: () => string[];
  audioState: () => string;
  renderer: () => 'webgl' | 'canvas';
}

declare global {
  interface Window {
    __mm?: TestHooks;
  }
}

export function installTestHooks(game: Phaser.Game): void {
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
      if (!r) return null;
      const gap = runGap(r, tuning);
      const scene = game.scene.getScene('Chase') as (Phaser.Scene & { hud?: { cardShown: string | null } }) | null;
      return {
        phase: r.phase,
        pursuer: r.pursuer.state,
        gap,
        gapHits: gap === null ? null : gapInHits(gap, tuning),
        progress: r.chicken.x / r.round.length,
        hits: r.stats.hits,
        deaths: session.deaths,
        clears: session.clears,
        cameraX: scene?.cameras.main.scrollX ?? 0,
        card: scene?.hud?.cardShown ?? null,
      };
    },
    setDebug: (flags) => Object.assign(debug, flags),
    input: () => input.peek(),
    sounds: () => [...playLog],
    audioState: () => (game.sound instanceof Phaser.Sound.WebAudioSoundManager ? game.sound.context.state : 'html5'),
    renderer: () => (game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas'),
  };
}
