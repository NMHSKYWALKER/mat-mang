# Music slots

The game has six named places where music can play. Empty slots play nothing, so the game works with any number of them filled. Pick tracks whenever you like; Phase 4 is when they get mixed in properly.

| Slot (file name) | Where it plays | Loops? |
| --- | --- | --- |
| `menu` | The fake "No internet" page and the Thực đơn (menu) page. | yes |
| `day-chase` | Rounds 1–5, the auntie chasing you. | yes |
| `boss-card` | The husband's walk-in and title card. A short sting. | no |
| `night-chase` | Rounds 6–9, the husband chasing you. | yes |
| `finale` | Round 10, until Cậu Vàng. | yes |
| `finish-line` | Crossing the glowing finish line. A short sting. | no |

The road crossing after the finish line has **no music on purpose**: silence until the truck's horn.

## Adding a track

1. Name the file after its slot, with any extension: `day-chase.mp3`, `menu.wav`.
2. Put it in `audio-src/music/`.
3. Run `npm run audio`. It evens out the loudness and writes an MP3 to `public/assets/audio/music/`.

If a track has an intro before the part that should loop, tell me the loop start and end times (in seconds) and I'll put them in `src/audio/music.ts`.

## Licences

The game will be on a public website, so only use music you're allowed to publish there:

- Music you or a friend made.
- Tracks licensed **CC0** or **CC BY** (CC BY means crediting the artist; I'll add a credits line). Good places to look: OpenGameArt.org, freemusicarchive.org, incompetech.com (Kevin MacLeod, CC BY).
- Not: songs from Spotify or YouTube, TikTok sounds, or anything "no copyright intended".

Write down where each track came from and its licence. I'll keep a credits list in the game.
