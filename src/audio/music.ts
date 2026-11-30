// Music, cut from two tracks by `npm run audio` (scripts/build-audio.ts), which writes
// public/assets/audio/music/<id>.mp3 and the manifest. See docs/music-slots.md.
//
// - The menu theme and the two stings come from MUSIC_SOURCE. The user picked the regions
//   (2026-11-29); the cuts are snapped to its beat (145.05 BPM, a bar is 1.65464 s) and placed a
//   few ms before the drum hit at each end, so no hit is clipped or doubled.
// - The rounds' music is CHASE_SOURCE, looped (the user, 2026-11-30).
//
// Times are seconds into the source as ffmpeg decodes it.
//
// Keep this file free of imports: Node runs it directly from scripts/.

/** The track the menu theme and the stings are cut from. The tracks stay on this Mac (gitignored); only the clips are published. */
export const MUSIC_SOURCE = 'Music audio/audio [music].mp3';

/** One beat of MUSIC_SOURCE, in seconds (measured over its day and night sections). */
export const MUSIC_BEAT = 0.41366;

/** The rounds' music. Credit, as the user gave it (2026-11-30, on the offline page and in the README): Music: "Matsuri-bayashi" (祭り囃子) by SHW (https://shw.in/). */
export const CHASE_SOURCE = 'Music audio/uchinari_138.mp3';

/**
 * CHASE_SOURCE plays one passage three times over (each pass a little different), this many
 * seconds apart: measured by lining the passes up, to the sample, at their joins.
 */
export const CHASE_REPEAT = 142.9348;

/**
 * The bonk (end of round 5, the user 2026-11-30): instead of stopping, the chase jumps to the
 * pass's quiet breakdown (1:03–1:33 of the pass: sparse drums, a big hit every 3.5 s), on a hit
 * (1:23.16), so it lands with the slipper. The full band comes back at 1:33.6 of the pass, about
 * 10.5 s later: just after the cutscene (8.65 s from the bonk), as the husband gets going.
 */
export const CHASE_BREAKDOWN = CHASE_REPEAT + 83.14;

export interface MusicSlot {
  id: string;
  label: string;
  when: string;
  /** What the user asked for, as m:ss (kept so the cut can be checked against it). */
  asked: string;
  /** The track it's cut from (MUSIC_SOURCE if not given). */
  source?: string;
  /** The cut, in seconds into the source. For a loop, `to` is where it jumps back to `from`. */
  from: number;
  to: number;
  loop: boolean;
  /** Loops: crossfade at the seam, s (the end fades into the audio just before `from`). */
  seam?: number;
  /** Loops: where a fresh start begins, s into the source (between `from` and `to`; `from` if not given). Wraps round to `from` as usual. */
  startAt?: number;
  /** One-shots: fades, s. */
  fadeIn?: number;
  fadeOut?: number;
  /** One-shots: another region of the source mixed in on top, starting `at` s into the clip (the clip runs on until it ends), with its own fades. */
  overlay?: { from: number; to: number; at: number; fadeIn?: number; fadeOut?: number };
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
    asked: '0:39.50–0:42.50, plus a thud as she lands',
    from: 39.5,
    to: 42.5,
    loop: false,
    fadeIn: 0.01,
    fadeOut: 0.25, // the held tone ends at ~42.3 s
    // The thud as she lands (the user, 2026-11-30): the big drum that ends this opening in the
    // source (0:43.52, after a near-silent gap), rung out for about a second and laid over the
    // sting at 2.52 s, so it hits with the sting's cymbal as she lands (dropTime 2.4 s; the user
    // heard 3.0 s as 0.48 s late). Its tail rings on into the chase.
    overlay: { from: 43.515, to: 44.5, at: 2.52, fadeIn: 0.002, fadeOut: 0.4 },
    volume: 0.8,
  },
  {
    id: 'chase',
    label: 'The chase',
    when: 'All ten rounds: the auntie by day, the husband (and Cậu Vàng) by night.',
    asked: 'uchinari_138.mp3, looped',
    source: CHASE_SOURCE,
    // One pass of the passage, not the whole 7:08 file (decoded, that would be ~150 MB on a
    // phone). The second pass: its last moments fade into the end of the first pass, which runs
    // straight on into the loop's start. The join is in a quiet stretch.
    from: CHASE_REPEAT,
    to: 2 * CHASE_REPEAT,
    loop: true,
    seam: 0.3,
    // The user (2026-11-30): the pass opens at full tilt, too abrupt straight after the Drop.
    // Start from the quieter stretch at 0:28.1 instead (the same spot in this, the second pass).
    startAt: CHASE_REPEAT + 28.1,
    volume: 0.85, // as loud as the old day and night loops were (−18.4 LUFS built, theirs −17.4 and −16.1 at 0.7)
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

/** A loop's fresh start, s after its loopStart (`startAt`, s into the source, or else the slot's own; 0 if none). */
export function slotStartOffset(id: string, startAt?: number): number {
  const m = MUSIC_SLOTS.find((s) => s.id === id);
  const at = startAt ?? m?.startAt;
  if (!m?.loop || at === undefined) return 0;
  const offset = at - m.from;
  return offset > 0 && offset < m.to - m.from ? offset : 0;
}
