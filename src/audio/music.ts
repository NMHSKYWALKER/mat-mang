// Music slots. Each slot is filled by dropping a track in audio-src/music/<id>.<any format>
// and running `npm run audio`. Empty slots play nothing. See docs/music-slots.md.
//
// Keep this file free of imports: Node runs it directly from scripts/.

export interface MusicSlot {
  id: string;
  label: string;
  when: string;
  /** Loop the track? */
  loop: boolean;
  /** Optional loop region in seconds, for tracks with an intro. */
  loopStart?: number;
  loopEnd?: number;
  /** 0–1, applied on top of the loudness normalisation. */
  volume: number;
}

export const MUSIC_SLOTS: readonly MusicSlot[] = [
  { id: 'menu', label: 'Menu / offline page', when: 'The fake "No internet" page and the Thực đơn page.', loop: true, volume: 0.6 },
  { id: 'day-chase', label: 'Day chase', when: 'Rounds 1–5, the auntie chasing you.', loop: true, volume: 0.7 },
  { id: 'boss-card', label: 'Boss card', when: "The husband's walk-in and title card (a short sting).", loop: false, volume: 0.8 },
  { id: 'night-chase', label: 'Night chase', when: 'Rounds 6–9, the husband chasing you.', loop: true, volume: 0.7 },
  { id: 'finale', label: 'Finale', when: 'Round 10, until Cậu Vàng.', loop: true, volume: 0.75 },
  { id: 'finish-line', label: 'Finish line', when: 'Crossing the glowing finish line (a short sting). The road crossing after it is silent on purpose.', loop: false, volume: 0.8 },
];
