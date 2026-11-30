// The music player: one loop at a time plus short stings, straight on Web Audio so the loops use
// the loop points the build wrote (public/assets/audio/manifest.json, see docs/music-slots.md).
// Phaser's sound objects can't loop a region inside a file, so they're not used here. The player
// plays into the mixer's music bus (src/audio/mixer.ts): the Music switch, M, the limiter and
// pause-on-blur cover it too.
//
// What plays when is the table in music-cues.ts: the scene calls cue('caught') and so on.
// Everything is a no-op without Web Audio or without the clips, so the game runs with no music.

import Phaser from 'phaser';
import { MUSIC_SLOTS, slotStartOffset } from './music.ts';
import { MUSIC_CUES, type LoopId, type MusicMoment, type StingId } from './music-cues.ts';
import { logPlay, musicKey } from './sound.ts';

export type { LoopId, StingId } from './music-cues.ts';

export interface MusicEntry {
  file: string;
  duration: number;
  loopStart?: number;
  loopEnd?: number;
}

/** How long fades take, s. */
const FADE = 0.15;
/** Under the death card: everything above this goes (Hz), and the music drops to this share. */
const MUFFLE_HZ = 550;
const MUFFLE_GAIN = 0.55;
const OPEN_HZ = 20000;

interface Playing {
  id: string;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class MusicPlayer {
  private readonly ctx: AudioContext | null = null;
  private readonly bus: GainNode | null = null;
  private readonly filter: BiquadFilterNode | null = null;
  private readonly cache: Phaser.Cache.BaseCache;
  private readonly entries: Record<string, MusicEntry>;
  private loop: Playing | null = null;
  private stings: Playing[] = [];
  private muffled = false;

  /** @param out where the music goes (the mixer's music bus); Phaser's master volume if not given */
  constructor(game: Phaser.Game, entries: Record<string, MusicEntry> | undefined, out?: AudioNode | null) {
    this.cache = game.cache.audio;
    this.entries = entries ?? {};
    const manager = game.sound;
    if (!(manager instanceof Phaser.Sound.WebAudioSoundManager)) return;
    this.ctx = manager.context;
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = OPEN_HZ;
    this.filter.Q.value = 0.5;
    this.bus = this.ctx.createGain();
    this.bus.connect(this.filter).connect(out ?? manager.destination);
  }

  /** Does what the cue table (music-cues.ts) says for this moment of the game. */
  cue(moment: MusicMoment) {
    let lastSting = { id: '', length: 0 };
    for (const c of MUSIC_CUES[moment]) {
      switch (c.do) {
        case 'loop':
          this.playLoop(c.id, { restart: c.restart, after: c.afterSting && c.afterSting === lastSting.id ? lastSting.length : 0, fadeIn: c.fadeIn, startAt: c.startAt });
          break;
        case 'sting':
          lastSting = { id: c.id, length: this.sting(c.id) };
          break;
        case 'stop-loop':
          this.stopLoop(c.fade);
          break;
        case 'stop':
          this.stop(c.fade);
          break;
        case 'muffle':
          this.muffle(c.on);
          break;
      }
    }
  }

  /** The loop that's playing (or about to), for the tests and the debug panel. */
  get current(): string | null {
    return this.loop?.id ?? null;
  }

  /** Whether a clip was loaded (the slot is filled and the browser has Web Audio). */
  has(id: string): boolean {
    return this.ctx !== null && this.buffer(id) !== null;
  }

  get isMuffled(): boolean {
    return this.muffled;
  }

  /**
   * Plays a loop. If it's already the one playing, it carries on where it is (a restart after a
   * death doesn't start the track over); `restart` starts it from the top anyway.
   * `after` (s) holds it silent that long first, then fades it in (over `fadeIn` s if given).
   * `startAt` (s into the source) is where a fresh start begins, instead of the slot's own.
   */
  private playLoop(id: LoopId, opts: { after?: number; restart?: boolean; fadeIn?: number; startAt?: number } = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const after = opts.after ?? 0;
    const volume = slotVolume(id);
    const rise = opts.fadeIn ?? FADE;
    if (this.loop?.id === id && !opts.restart) {
      const g = this.loop.gain.gain;
      if (after > 0) {
        fadeTo(g, now, 0, FADE); // out under the sting…
        g.setValueAtTime(0, now + after);
        g.linearRampToValueAtTime(volume, now + after + rise); // …and back once it's over
      } else {
        fadeTo(g, now, volume, FADE);
      }
      return;
    }
    this.stopLoop();
    const buffer = this.buffer(id);
    const entry = this.entries[id];
    if (!buffer || !entry) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.setValueAtTime(0, now + after);
    gain.gain.linearRampToValueAtTime(volume, now + after + (after ? rise : 0.02));
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = entry.loopStart ?? 0;
    source.loopEnd = entry.loopEnd ?? buffer.duration;
    source.connect(gain).connect(this.bus!);
    const offset = slotStartOffset(id, opts.startAt);
    source.start(now + after, source.loopStart + offset);
    this.loop = { id, source, gain };
    log(opts.startAt === undefined ? id : `${id}@${offset.toFixed(2)}`);
  }

  /** Plays a sting once, over whatever loop is playing. Returns how long it lasts (0 if missing). */
  private sting(id: StingId): number {
    const ctx = this.ctx;
    const buffer = this.buffer(id);
    if (!ctx || !buffer) return 0;
    const gain = ctx.createGain();
    gain.gain.value = slotVolume(id);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain).connect(this.bus!);
    source.start();
    const playing = { id, source, gain };
    this.stings.push(playing);
    source.onended = () => {
      this.stings = this.stings.filter((s) => s !== playing);
    };
    log(id);
    return buffer.duration;
  }

  /** Everything stops: dead (`fade` 0) or quickly faded. */
  private stop(fade = 0) {
    this.stopLoop(fade);
    if (this.ctx) for (const s of this.stings) stopSource(s, this.ctx, fade);
    this.stings = [];
    log('stop');
  }

  /** Under the death card the music goes muffled; it opens up again on the restart. */
  private muffle(on: boolean) {
    const ctx = this.ctx;
    if (!ctx || on === this.muffled) return;
    this.muffled = on;
    const now = ctx.currentTime;
    const f = this.filter!.frequency;
    f.cancelScheduledValues(now);
    f.setValueAtTime(f.value, now);
    f.exponentialRampToValueAtTime(on ? MUFFLE_HZ : OPEN_HZ, now + (on ? 0.25 : 0.4));
    fadeTo(this.bus!.gain, now, on ? MUFFLE_GAIN : 1, on ? 0.25 : 0.4);
  }

  private stopLoop(fade = FADE) {
    if (!this.loop || !this.ctx) return;
    stopSource(this.loop, this.ctx, fade);
    this.loop = null;
  }

  private buffer(id: string): AudioBuffer | null {
    const key = musicKey(id);
    if (!this.cache.exists(key)) return null;
    const b = this.cache.get(key) as unknown;
    return b instanceof AudioBuffer ? b : null;
  }
}

function slotVolume(id: string): number {
  return MUSIC_SLOTS.find((m) => m.id === id)?.volume ?? 0.7;
}

function fadeTo(param: AudioParam, at: number, value: number, seconds: number) {
  param.cancelScheduledValues(at);
  param.setValueAtTime(param.value, at);
  if (seconds <= 0) param.setValueAtTime(value, at);
  else param.linearRampToValueAtTime(value, at + seconds);
}

function stopSource(p: Playing, ctx: AudioContext, fade: number) {
  const now = ctx.currentTime;
  fadeTo(p.gain.gain, now, 0, fade);
  try {
    p.source.stop(now + fade + 0.01);
  } catch {
    // never started
  }
}

function log(what: string) {
  logPlay(`music/${what}`);
}
