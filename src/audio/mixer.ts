// The audio graph, the Sound and Music switches, M to mute, and getting sound back after a call,
// a lock or an app switch.
//
//   Phaser's effects ─► effects bus ─┐
//                                    ├─► Phaser's master mute ─► master volume ─► limiter ─► speakers
//   the music player ─► music bus  ──┘
//
// - The limiter (a hard compressor) keeps a pile-up (slam + smash + music) from clipping.
// - The switches and the two volume sliders are saved in the save file (src/save.ts). A bus plays
//   at its slider's level when its switch is on. M turns everything off, and on again to how it was.
// - The sound follows the game: the page going to the background (another tab, another app, the
//   lock screen) stops the frames, so it suspends the audio too (no music behind other apps);
//   coming back resumes it. Phaser's own pause-on-blur is off: a visible game that's still
//   running keeps its sound when you click another window.
// - iPhones refuse to resume until the next tap, so every tap and key press tries again, and
//   plays a silent sound inside the gesture, which is what wakes iOS up.

import Phaser from 'phaser';
import { rlog } from '../debug/remote-log.ts';
import { save, writeSave } from '../save.ts';
import { LIMITER } from './sfx-data.ts';
/** s the switches take to fade (no clicks). */
const SWITCH_FADE = 0.04;

export interface AudioSwitches {
  sound: boolean;
  music: boolean;
}

/** A slider's 0–100 to a gain: squared, so the slider's middle sounds like the middle. */
export const volumeGain = (level: number): number => (Math.min(100, Math.max(0, level)) / 100) ** 2;

export class Mixer {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  /** What M brings back. */
  private beforeMute: AudioSwitches | null = null;
  private readonly listeners = new Set<(s: AudioSwitches) => void>();
  /** Why the audio was resumed, newest last (the tests read it). */
  readonly resumes: string[] = [];

  /** Wires the graph into Phaser's sound manager. Call once, before any sound plays. */
  attach(game: Phaser.Game): void {
    const m = game.sound;
    if (this.ctx || !(m instanceof Phaser.Sound.WebAudioSoundManager)) return;
    const ctx = (this.ctx = m.context);
    this.limiter = ctx.createDynamicsCompressor();
    this.setLimiter(true);
    m.masterVolumeNode.disconnect();
    m.masterVolumeNode.connect(this.limiter).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(m.masterMuteNode);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(m.masterMuteNode);
    // Every Phaser sound connects to the manager's destination when it's made: the effects bus.
    m.destination = this.sfxBus;
    m.pauseOnBlur = false; // the page's visibility decides instead (watch(), below)
    this.apply(true);
    this.watch(game, ctx);
  }

  /** Where the music player plays into (null without Web Audio). */
  get musicOut(): AudioNode | null {
    return this.musicBus;
  }

  get switches(): AudioSwitches {
    return { sound: save.sound, music: save.music };
  }

  /** Both switches off. */
  get muted(): boolean {
    return !save.sound && !save.music;
  }

  get state(): string {
    return this.ctx?.state ?? 'none';
  }

  /** dB the limiter is taking off right now (0 when it isn't working). */
  get reduction(): number {
    return this.limiter?.reduction ?? 0;
  }

  /** The sliders' levels, 0–100. */
  get volumes(): Record<keyof AudioSwitches, number> {
    return { sound: save.soundVolume, music: save.musicVolume };
  }

  /** A slider moved. Turning one up also turns its switch on (or you'd hear nothing). */
  setVolume(which: keyof AudioSwitches, level: number): void {
    const v = Math.round(Math.min(100, Math.max(0, level)));
    const key = which === 'sound' ? 'soundVolume' : 'musicVolume';
    if (save[key] === v && (v === 0 || save[which])) return;
    save[key] = v;
    if (v > 0) save[which] = true;
    this.changed();
  }

  set(which: keyof AudioSwitches, on: boolean): void {
    if (save[which] === on) return;
    save[which] = on;
    this.changed();
  }

  /** M: everything off, or back on to how it was. Returns whether it's now muted. */
  toggleMute(): boolean {
    if (this.muted) {
      const back = this.beforeMute ?? { sound: true, music: true };
      save.sound = back.sound;
      save.music = back.music;
      this.beforeMute = null;
    } else {
      this.beforeMute = this.switches;
      save.sound = false;
      save.music = false;
    }
    this.changed(true);
    return this.muted;
  }

  onChange(fn: (s: AudioSwitches) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** ?debug: the limiter in or out (out: a compressor that does nothing). */
  setLimiter(on: boolean): void {
    const l = this.limiter;
    if (!l) return;
    l.threshold.value = on ? LIMITER.threshold : 0;
    l.knee.value = on ? LIMITER.knee : 0;
    l.ratio.value = on ? LIMITER.ratio : 1;
    l.attack.value = LIMITER.attack;
    l.release.value = LIMITER.release;
  }

  private changed(keepMute = false) {
    if (!keepMute) this.beforeMute = null;
    writeSave();
    this.apply();
    const s = this.switches;
    for (const fn of this.listeners) fn(s);
  }

  private apply(now = false) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const [bus, on, level] of [
      [this.sfxBus, save.sound, save.soundVolume],
      [this.musicBus, save.music, save.musicVolume],
    ] as const) {
      if (!bus) continue;
      const g = bus.gain;
      const to = on ? volumeGain(level) : 0;
      g.cancelScheduledValues(t);
      if (now) g.setValueAtTime(to, t);
      else {
        g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(to, t + SWITCH_FADE);
      }
    }
  }

  private watch(game: Phaser.Game, ctx: AudioContext) {
    const resume = (why: string, gesture: boolean) => {
      if (ctx.state === 'running' || ctx.state === 'closed' || document.visibilityState === 'hidden') return;
      // (Not Phaser's `locked`: it only clears when Phaser's own unlock wins the race, so it can
      // stay true long after the audio started. Asking too early is harmless: the browser says no.)
      if (gesture) wake(ctx);
      ctx
        .resume()
        .then(() => {
          if ((ctx.state as string) !== 'running') return;
          this.resumes.push(why);
          if (this.resumes.length > 20) this.resumes.shift();
          rlog(`audio back on (${why})`);
        })
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        // Phaser resumes a suspended context every frame unless it thinks the game lost focus.
        game.sound.gameLostFocus = true;
        if (ctx.state === 'running') ctx.suspend().catch(() => {});
      } else {
        // Back in view. (Phones don't always send a focus event on the way back, so don't wait for one.)
        game.sound.gameLostFocus = false;
        resume('visible', false);
      }
    });
    window.addEventListener('pageshow', () => resume('pageshow', false));
    window.addEventListener('focus', () => resume('focus', false));
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'keydown']) {
      window.addEventListener(type, () => resume('tap', true), { capture: true, passive: true });
    }
    ctx.addEventListener('statechange', () => rlog(`audio ${ctx.state}`));
  }
}

/** A one-sample silent sound: started inside a tap, it gets iOS playing again. */
function wake(ctx: AudioContext) {
  try {
    const source = ctx.createBufferSource();
    source.buffer = ctx.createBuffer(1, 1, 22050);
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // a closed context
  }
}

export const mixer = new Mixer();
