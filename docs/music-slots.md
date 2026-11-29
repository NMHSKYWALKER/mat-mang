# Music

All the music is cut from one track, `Music audio/audio [music].mp3` (it stays on this Mac; only the cut clips are published). The cuts are in `src/audio/music.ts`.

| Slot (file name) | Where it plays | You asked for | Cut (s into the track) | Loops? |
| --- | --- | --- | --- | --- |
| `menu` | The fake "No internet" page and the Thực đơn (menu) page. | 0:11.00–0:25.00 | 10.933–25.000 | yes, 1.2 s crossfade at the seam |
| `drop` | The Drop: the auntie falls from the sky at the start of each day round. | 0:39.50–0:42.50 | 39.500–42.500 | no |
| `day-chase` | Rounds 1–5, the auntie chasing you. | 1:40–2:29 | 99.786–149.426 (30 bars) | yes |
| `night-chase` | Rounds 6–10, the husband chasing you. | 3:51–4:20 | 230.521–260.305 (18 bars) | yes |
| `finish-line` | Crossing the glowing finish line. | 4:22–4:27 | 261.973–267.000 | no |

The road crossing after the finish line has **no music on purpose**: silence until the truck's horn. The husband's walk-in and title card have no sting of their own.

## How the cuts were made

- The track is 145.05 BPM (a bar is 1.655 s). Your loop times were already on bar lines, so the day and night loops are whole bars (30 and 18) and the beat carries on through the jump back.
- Each cut sits a few ms before the drum hit at that point, so no hit is clipped at the start or played twice at the seam.
- The menu loop ends mid-beat (0:25) and starts on a quiet held note (0:11), so it can't join invisibly. A 1.2 s crossfade turns the jump into a soft reset instead.
- The finish line starts 27 ms before 4:22, where its opening hit begins. It fades out over its last 0.6 s, because the last hit would otherwise ring on until 4:30.
- Every clip gets the same gain (the whole track brought to −18 LUFS), so the sections keep the levels they have in the track.
- Loop files carry 0.25 s of wrap-around audio on each side, and the manifest gives the loop points inside the file. That keeps the seam clean in every browser, whatever padding the MP3 decoder adds.

## Listening

`npm run dev`, then open <http://localhost:5173/music.html>. Each clip plays the way the game will play it, and "Hear the seam" jumps to 4 s before a loop's seam.

## Changing a cut

Edit `from`/`to` (and `seam` or the fades) in `src/audio/music.ts`, then run `npm run audio`. Only the changed clips are rebuilt. `npm run audio -- --force` rebuilds them all.

## Licences

The game will be on a public website, so the track has to be one you're allowed to publish there: your own or a friend's music, or a track licensed **CC0** or **CC BY** (CC BY needs a credit, which I'll add). Not songs from Spotify or YouTube, TikTok sounds, or anything "no copyright intended". Write down where the track came from and its licence for the credits.
