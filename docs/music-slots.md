# Music

The music is cut from two tracks in `Music audio/` (they stay on this Mac; only the cut clips are published): `audio [music].mp3` for the menu theme and the two stings, and `uchinari_138.mp3` for the rounds (your call, 2026-11-30). The cuts are in `src/audio/music.ts`.

| Slot (file name) | Where it plays | You asked for | Cut (s into its track) | Loops? |
| --- | --- | --- | --- | --- |
| `menu` | The fake "No internet" page and the Thực đơn (menu) page. | 0:11.00–0:25.00 | 10.933–25.000 | yes, 1.2 s crossfade at the seam |
| `drop` | The Drop: the auntie falls from the sky at the start of each day round. | 0:39.50–0:42.50, plus the thud as she lands | 39.500–42.500, with the big drum at 43.515–44.500 laid on top at 2.52 s (the thud as she lands) | no |
| `chase` | All ten rounds: the auntie by day, the husband (and Cậu Vàng) by night. | `uchinari_138.mp3`, looped | 142.935–285.870 of `uchinari_138.mp3` (one 2:23 pass) | yes, 0.3 s crossfade at the seam; starts at 0:28.1 of the pass (quieter), not its loud opening |
| `finish-line` | Crossing the glowing finish line. | 4:22–4:27 | 261.973–267.000 | no |

The road crossing after the finish line has **no music on purpose**: silence until the truck. The husband's walk-in has no sting of its own; his boss card has a sound effect instead, a drunk fanfare (hear it on `/sounds.html`).

## How it plays in the game

The player is `src/audio/music-player.ts`. What plays when is one table, `src/audio/music-cues.ts`: the chase scene names the moment (the Drop, a death, the bonk…) and the player does what the table says.

- **Offline page:** the menu theme. Browsers hold sound back until the first tap or click, so on a first visit it starts with that tap. Pressing play straight away goes right on into the Drop. After the truck, the offline page plays it again.
- **Each day attempt (rounds 1–5):** the Drop's sting as she falls, a big drum as she lands (2.52 s in, the drum that ends this opening in the track), then the chase loop fades in over 5 s when the sting ends, from the quieter stretch at 0:28.1 (`startAt` in `src/audio/music.ts`). Every fresh start of the loop (night falling too) begins there; it wraps round to the pass's start as usual.
- **A death:** the music goes muffled and quieter under the card, and opens up again on the restart. The loop carries on where it was instead of starting over.
- **The slipper (end of round 5):** on the bonk the chicken's hit plays and the chase jumps to the pass's quiet breakdown (1:23.14 of the pass, on a drum hit; `CHASE_BREAKDOWN` in `src/audio/music.ts`). It plays on through the cutscene (the husband's entrance over his boss card) and into the night, where the full band comes back at 1:33.6 of the pass, about 10.5 s after the bonk and just after the cutscene ends. It doesn't restart when night falls, and carries on through night retries (the husband's walk-in has no sting). Skipping the cutscene before the bonk skips the jump: the chase just carries on.
- **The finish line:** the loop stops, and the sting plays out in full over the white-out (it replaces the old chime). Then nothing: the truck comes in silence.
- The offline page's **Music** switch turns it off (and **Sound** the chicken's effects); **M** turns both off and on. They're saved in this browser. The music plays through the same limiter as the effects (`src/audio/mixer.ts`).
- The page going to the background (another app, the lock screen) stops the music with the game; it comes back with the page, or on the next tap on an iPhone.

## How the cuts were made

- **The chase:** `uchinari_138.mp3` plays one 2:23 passage three times over (7:08 in all), each pass a little different. The loop is one pass, the second (2:22.935–4:45.870). Looping the whole file would take about 150 MB of a phone's memory once decoded, and the other two passes only repeat it. The passes were lined up to the sample at their joins: they're 142.935 s apart.
- The chase loop's join is in a quiet stretch at the end of the pass. Its last 0.3 s fades into the end of the first pass, which runs straight on into the loop's start, the way the track joins its own passes. It loops cleanly: no dip, bump or click at the join.
- The first track is 145.05 BPM (a bar is 1.655 s). The old day and night loops were whole bars of it.
- Each cut sits a few ms before the drum hit at that point, so no hit is clipped at the start or played twice at the seam.
- The menu loop ends mid-beat (0:25) and starts on a quiet held note (0:11), so it can't join invisibly. A 1.2 s crossfade turns the jump into a soft reset instead.
- The finish line starts 27 ms before 4:22, where its opening hit begins. It fades out over its last 0.6 s, because the last hit would otherwise ring on until 4:30.
- Every clip from a track gets the same gain (the whole track brought to −18 LUFS), so the sections keep the levels they have in the track. The chase loop plays at 0.85, as loud as the old day and night loops were.
- Loop files carry 0.25 s of wrap-around audio on each side, and the manifest gives the loop points inside the file. That keeps the seam clean in every browser, whatever padding the MP3 decoder adds.

## Listening

`npm run dev`, then open <http://localhost:5173/music.html>. Each clip plays the way the game will play it, and "Hear the seam" jumps to 4 s before a loop's seam.

## Changing a cut

Edit `from`/`to` (and `seam` or the fades) in `src/audio/music.ts`, then run `npm run audio`. Only the changed clips are rebuilt. `npm run audio -- --force` rebuilds them all.

## Credits and licences

The music's credit, as you gave it (2026-11-30). It's on the offline page (under the Sound and Music switches) and in the README:

> Music: “Matsuri-bayashi” (祭り囃子) by SHW (https://shw.in/)

If `audio [music].mp3` (the menu theme and the two stings) is a different piece, it needs its own line.

The game is on a public website, so every track has to be one you're allowed to publish there.
