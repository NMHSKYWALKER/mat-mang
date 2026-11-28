# Voice lines: the recording sheet

Ten short lines. Each one has a placeholder made with macOS's Vietnamese voice ("Linh") already in the game, so record them in any order. Your file replaces the placeholder as soon as you convert it.

## How to record

- **App:** GarageBand, QuickTime Player (File → New Audio Recording) or your phone's voice recorder. Any format works: `.m4a`, `.wav`, `.aiff`, `.mp3`.
- **Room:** quiet, with soft things around (a wardrobe full of clothes is a great booth). Turn off fans and air-con.
- **Distance:** a hand's width from the mic, slightly off to the side so the "Đ" and "B" sounds don't pop.
- **Silence:** leave about ½ second of silence before and after each take. The script trims it.
- **Level:** loud lines should peak around −6 dB (in GarageBand, the meter stays out of the red). The script evens out the loudness, so don't worry about matching takes.
- **Takes:** do 2–3 takes of each line. Pick your favourite and give it the file name below. Keep the rest somewhere safe.
- **Acting:** go bigger than feels natural. Short and loud reads best in a game.

## Where the files go

1. Name each file exactly as in the **File name** column, with any extension: `auntie-dung-lai-1.m4a`.
2. Put it in `audio-src/voice/`.
3. Run `npm run audio` (or ask me to). It trims the silence, removes low rumble, evens out the loudness and writes an MP3 to `public/assets/audio/voice/`.

Your raw recordings stay on this Mac and are **not** uploaded to GitHub, so keep your own backup. The converted MP3s are part of the game and become public when it's published.

## The lines

Lines marked ✱ are my suggestions, not from the design doc. Change the words if you have something funnier.

| # | File name | Who | Line | Meaning | When it plays | Mood |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `auntie-dung-lai-1` | Auntie | Đứng lại! | Stop right there! | She's far behind you: you have a comfortable lead. | Calm and annoyed, like calling a kid in for dinner. |
| 2 | `auntie-dung-lai-2` | Auntie | Đứng lại! | Stop right there! | She's closing in: one more hit and she catches you. | Angry, louder, losing patience. |
| 3 | `auntie-dung-lai-3` | Auntie | ĐỨNG LẠI!!! | STOP!!! | She's right behind you. | Screaming, out of breath, slipper raised. |
| 4 | `auntie-battle-cry` ✱ | Auntie | Á à! Con gà này! | Aha! You chicken! | The Drop: she lands from the sky at the start of a round. | A triumphant war cry. Say it your own way. |
| 5 | `auntie-ong-oi` | Auntie | Ông ơi! | Honey! (calling her husband) | End of round 5, after the slipper throw. She calls him in for the night shift. | Yelling into the house, exasperated. |
| 6 | `husband-burp` | Husband | *(burp)* | A long beer burp. | His slow walk-in, before the boss card. | Satisfied and unhurried. The longer the better. |
| 7 | `husband-grunt` ✱ | Husband | Hự! | A short grunt. | He crouches before a lunge. This is the warning sign, so keep it short and clear. | Effort, like lifting a crate of beer. |
| 8 | `husband-groan` ✱ | Husband | Trời ơi… | Oh my god… | He faceplants after you dodge a lunge. | Dazed, in pain, a bit sorry for himself. |
| 9 | `husband-vang-oi` | Husband | VÀNG ƠI! | VÀNG! (calling the dog) | Near the end of round 10. Cậu Vàng attacks at a fixed time after this. | Booming, drunk, delighted with his plan. |
| 10 | `dog-bark` | Cậu Vàng | *(bark)* | One or two sharp barks. | Cậu Vàng leaps out of the bush. | Sudden and loud. A real dog is best; a friend doing a dog is funnier. |

The three "Đứng lại!" takes are one line at three intensities. The game switches between them as she gets closer, so make the difference obvious.

## For me (Claude)

The list lives in `src/audio/voice-lines.ts`. When a line changes there, update this table too (a unit test checks every file name appears here). `npm run audio:placeholders` makes placeholders for new lines.
