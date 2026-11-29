// Music. Every clip is cut from one track, MUSIC_SOURCE, by `npm run audio` (scripts/build-audio.ts),
// which writes public/assets/audio/music/<id>.mp3 and the manifest. See docs/music-slots.md.
//
// Times are seconds into the source as ffmpeg decodes it. The user picked the regions
// (2026-11-29); the cuts are snapped to the beat (the track is 145.05 BPM, a bar is 1.65464 s)
// and placed a few ms before the drum hit at each end, so no hit is clipped or doubled.
//
// Keep this file free of imports: Node runs it directly from scripts/.

/** The track every clip is cut from. It stays on this Mac (gitignored); only the clips are published. */
export const MUSIC_SOURCE = 'Music audio/audio [music].mp3';

/** One beat of the source, in seconds (measured over the day and night sections). */
export const MUSIC_BEAT = 0.41366;

export interface MusicSlot {
  id: string;
  label: string;
  when: string;
  /** What the user asked for, as m:ss (kept so the cut can be checked against it). */
  asked: string;
  /** The cut, in seconds into MUSIC_SOURCE. For a loop, `to` is where it jumps back to `from`. */
  from: number;
  to: number;
  loop: boolean;
  /** Loops: crossfade at the seam, s (the end fades into the audio just before `from`). */
  seam?: number;
  /** One-shots: fades, s. */
  fadeIn?: number;
  fadeOut?: number;
  /** 0–1 for the player (Phase 4), on top of the build's loudness level. */
  volume: number;
}

export const MUSIC_SLOTS: readonly MusicSlot[] = [
  {
    id: 'menu',
    label: 'Menu theme',
    when: 'The fake "No internet" page and the Thực đơn page.',
    asked: '0:11.00–0:25.00',
    // Starts just before the melody's first note. The end is mid-phrase, so a long crossfade
    // lets it settle into the tail of the hit before the melody each time round.
    from: 10.9329,
    to: 25.0,
    loop: true,
    seam: 1.2,
    volume: 0.6,
  },
  {
    id: 'drop',
    label: 'The Drop',
    when: 'The auntie falls from the sky at the start of a day round (rounds 1–5).',
    asked: '0:39.50–0:42.50',
    from: 39.5,
    to: 42.5,
    loop: false,
    fadeIn: 0.01,
    fadeOut: 0.25, // the held tone ends at ~42.3 s
    volume: 0.8,
  },
  {
    id: 'day-chase',
    label: 'Day chase',
    when: 'Rounds 1–5, the auntie chasing you.',
    asked: '1:40–2:29',
    // 30 bars, downbeat to downbeat. `to` sits just before the hit that opens the break at 2:29.
    from: 99.7864,
    to: 99.7864 + 120 * MUSIC_BEAT,
    loop: true,
    seam: 0.02,
    volume: 0.7,
  },
  {
    id: 'night-chase',
    label: 'Night chase',
    when: 'Rounds 6–10, the husband chasing you (and Cậu Vàng in round 10).',
    asked: '3:51–4:20',
    // 18 bars from the section's opening hit. Starts 45 ms early so the end stops before the
    // next downbeat's hit: that hit is ~20 ms ahead of the opening one, relative to the beat.
    from: 230.521,
    to: 230.521 + 72 * MUSIC_BEAT,
    loop: true,
    seam: 0.02,
    volume: 0.7,
  },
  {
    id: 'finish-line',
    label: 'Finish line',
    when: 'Crossing the glowing finish line. The road crossing after it is silent on purpose.',
    asked: '4:22–4:27',
    from: 261.9734, // 27 ms early: the hit that opens it starts at 261.975
    to: 267.0,
    loop: false,
    fadeIn: 0.002,
    fadeOut: 0.6, // the last hit (266.35) would ring on to ~270 s
    volume: 0.8,
  },
];
