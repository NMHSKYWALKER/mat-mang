# Mất Mạng

A parody of the offline dino game: you're a chicken, an auntie with a slipper is chasing you, and there's no internet. A browser game for computers and phones (landscape). Design: [`Mất Mạng (working title) — Game Design & Build Plan.md`](./Mất%20Mạng%20(working%20title)%20—%20Game%20Design%20&%20Build%20Plan.md). Build phases: [`docs/build-plan.md`](docs/build-plan.md).

Built with Phaser 4, Vite and TypeScript. Needs Node 22.12 or newer.

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install everything (first time only) |
| `npm run dev` | Run the game at http://localhost:5173 with live reload. Add `?debug` for the tuning panel |
| `npm run dev:lan` | Same, reachable from other devices on your Wi-Fi |
| `npm test` | Unit tests (game logic, art and audio data) |
| `npm run test:e2e` | Browser tests on Chromium and WebKit at desktop, phone and tablet sizes. Screenshots go to `test-results/screens/` |
| `npm run check` | Type-check everything |
| `npm run build` | Production build into `dist/` (runs from any folder or host) |
| `npm run preview` | Serve the production build locally |
| `npm run art` | Rebuild the sprite atlas from `art/*.art` (the dev server does this on save) |
| `npm run art:preview` | Also write enlarged contact sheets to `art-preview/` |
| `npm run audio` | Cut the game's music out of its source tracks and convert it to MP3 (needs ffmpeg). Listen at `/music.html` |

Dev pages: `/` is the game, `/art.html` plays every animation for art review, `/music.html` plays the music clips and `/sounds.html` the sound effects.

## Where things live

| Path | What |
| --- | --- |
| `src/` | The game. `sim/` is plain-TypeScript game logic (fixed 60 Hz, unit-tested), `scenes/` and `view/` are Phaser rendering, `input/` merges keyboard and touch |
| `src/rounds/` | The 10 rounds as JSON (`round-01.json` … `round-10.json`; `test-round.json` is for the tests). Save one while `npm run dev` runs and the game restarts the current round with it |
| `src/sim/tuning.ts` | Every tuning number, with its default |
| `art/` | Pixel art as text grids, one character per pixel (`palette.art` holds the colours) |
| `Music audio/` | The two tracks the music is cut from (they stay on this Mac). See [`docs/music-slots.md`](docs/music-slots.md) |
| `public/assets/` | What the game loads (generated sprites, converted MP3s) |
| `scripts/` | The art and audio pipelines |
| `tests/` | `unit/` (Vitest) and `e2e/` (Playwright) |

## Playing and tuning (Phase 2: the full run, with placeholders)

The game starts on a fake "No internet" page. Space or a tap starts round 1. Rounds 1–5 are by day with the auntie. At the end of round 5 her slipper knocks the chicken out, night falls, and her husband chases you through rounds 6–10. Round 10 ends at a glowing finish line, then the road and the truck, then the offline page again. Get caught and you see the dish you became; any key replays that round from its street sign.

| Keyboard | Phone | Does |
| --- | --- | --- |
| → | hold ▶ | Sprint |
| (nothing) | (nothing) | Jog: slower than the pursuer, so easing off costs you |
| ← | hold ◀ | Brake hard, then step back |
| Space or ↑ (hold for higher) | tap the right side | Jump. Press again at the top of a jump to **flutter** |
| ↓ | swipe down on the right side | Duck (in the air: drop fast) |

What each threat wants:

- **The auntie's Drop** (start of the day, and every day restart): her shadow appears on you. Run.
- **A motorbike backing out of a gate, a food cart in the lane:** ease off or brake and let it clear.
- **Falling flower pots** (round 5 on): the shadow on the road grows first. Don't be under it.
- **The husband's Lunge** (night): he crouches and says "Hự!", then charges at where you'll be if you keep your speed. Jump as he leaps and he slides under you, or brake just before and he flies past. Then hop over him while he's dazed. If he slides into a stool or pot, he stays down longer.
- **Cậu Vàng with the husband** (rounds 7–9): the family dog runs a step ahead of him, at the auntie's speed. He never lunges or falls over, so he keeps coming while the husband lies in the road: braking under a lunge lets him catch you, so jump it.
- **Round 10:** at its sign the dog turns tail and runs off. The husband goes red in the face and lunges more often.
- **Cậu Vàng** (end of round 10): after "VÀNG ƠI!" a bush rustles. Duck: he leaps high.

Nobody speaks out loud: the characters' lines show in speech bubbles over their heads. The wording is in `src/view/speech-lines.ts`.

The husband, Cậu Vàng, the bushes, the new obstacles, the dishes and the ending are drawn in code as placeholders (`src/view/placeholders.ts`, `world.ts`, `ending.ts`) until their pixel art (Phase 3).

With `?debug` in the address, the panel has:

- **Test:** restart, **skip to** any round or the ending (or put `?round=7` in the address), skip a cutscene, the Gap regrowth variant (**B**, the game's: lost Gap slowly grows back while you run clean; **A**: it never comes back), god mode, hitboxes, the autopilot, slow motion, and the red Gap bar (one notch per hit you can still afford; switch it off to feel the chase the way a player will: the real game has no meter).
- A slider for every number, grouped (chicken, stumble, Gap and pursuer, the Drop, the husband's walk-in, the lunge, Cậu Vàng, camera). Your changes are saved in that browser and survive reloads. **reset all to defaults** clears them.
- **Touch (phone):** the tap wait and swipe for jump and duck, and the layout: how wide the steering side is, the size and place of ◀ ▶, and where ◀ ends and ▶ begins. Tune it with your thumbs on the phone; it's saved there too.
- **Sound:** play any effect, and show any speech bubble over its speaker.
- **send tuning to terminal** prints everything you changed (tuning and touch) in the `npm run dev` terminal, so the numbers can go into the code.
- The Gap in seconds and in "hits" (1 hit = the Gap one stumble costs), shown top left in the game too.

Every death, checkpoint and finish prints a line in the dev terminal. A death line says who caught you, how (Drop, grab, lunge or dog), where in the round, the hits, the smallest Gap, and your dodges and lures.

## Testing on a phone over Wi-Fi

1. Connect the phone to the same Wi-Fi as the Mac.
2. On the Mac, run `npm run dev:lan`. It prints a **Network** address such as `http://10.212.1.248:5173/`.
3. On the phone, open Chrome and type that address exactly, including `http://` and `:5173`. `localhost` won't work here because on the phone it means the phone itself.

The address can change when the Mac reconnects to Wi-Fi, so check the Network line each time. If the page won't load, the Wi-Fi may stop devices from seeing each other (common on guest, café and office networks). Use your phone's hotspot for the Mac instead, or USB below. On a shared network, anyone on it can open the game while `dev:lan` is running.

The phone's errors and a few key events print in the Mac's terminal, the same as over USB.

## Testing on an Android phone over USB

One-time setup on the phone:

1. **Settings → About phone →** tap **Build number** 7 times. This turns on Developer options.
2. **Settings → System → Developer options →** turn on **USB debugging**.

Each time:

1. Run `npm run dev` on the Mac.
2. Plug the phone into the Mac. On the phone, allow USB debugging (tick "Always allow from this computer").
3. On the Mac, open Chrome and go to `chrome://inspect/#devices`. Your phone should be listed.
4. Click **Port forwarding…**, add port `5173` → `localhost:5173`, tick **Enable port forwarding** and click **Done**.
5. On the phone, open Chrome and go to `http://localhost:5173` (or `http://localhost:5173/?debug`).

Live reload works on the phone too. The phone's errors and a few key events (start, fullscreen, sound, first use of each control) are printed in the terminal running `npm run dev`. To see the phone's full console, click **inspect** under its tab in `chrome://inspect`.

## Credits

Game by Hien Nguyen.

Music: “Matsuri-bayashi” (祭り囃子) by SHW (https://shw.in/).

The sound effects are made in code with [ZzFX](https://github.com/KilledByAPixel/ZzFX) (MIT).
