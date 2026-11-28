# Mất Mạng (working title)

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
| `npm run audio` | Convert voice lines and music in `audio-src/` to MP3 (needs ffmpeg) |
| `npm run audio:placeholders` | Make placeholder voice lines with macOS's Vietnamese voice |

Dev pages: `/` is the game, `/art.html` plays every animation for art review.

## Where things live

| Path | What |
| --- | --- |
| `src/` | The game. `sim/` is plain-TypeScript game logic (fixed 60 Hz, unit-tested), `scenes/` and `view/` are Phaser rendering, `input/` merges keyboard and touch |
| `src/rounds/` | Round layouts as JSON. Save one while `npm run dev` runs and the game restarts the round with it |
| `src/sim/tuning.ts` | Every tuning number, with its default |
| `art/` | Pixel art as text grids, one character per pixel (`palette.art` holds the colours) |
| `audio-src/voice/` | Your voice recordings go here. See [`docs/voice-lines.md`](docs/voice-lines.md) |
| `audio-src/music/` | Music tracks go here. See [`docs/music-slots.md`](docs/music-slots.md) |
| `public/assets/` | What the game loads (generated sprites, converted MP3s) |
| `scripts/` | The art and audio pipelines |
| `tests/` | `unit/` (Vitest) and `e2e/` (Playwright) |

## Playing and tuning the chase (Phase 1)

| Keyboard | Phone | Does |
| --- | --- | --- |
| → | hold ▶ | Sprint |
| (nothing) | (nothing) | Jog: slower than the auntie, so easing off costs you |
| ← | hold ◀ | Brake hard, then step back |
| Space or ↑ (hold for higher) | tap the right side | Jump. Press again at the top of a jump to **flutter** |
| ↓ | swipe down on the right side | Duck (in the air: drop fast) |

At the start of the round her shadow appears on you: run. A hit costs you a stumble, and she does the rest. Motorbikes back out of gates: ease off or brake to let them pass.

With `?debug` in the address, the panel has:

- **Test:** restart, the Gap regrowth variant (**A**: lost Gap never comes back; **B**: it slowly grows back while you run clean), god mode, hitboxes, the autopilot, slow motion, and the red Gap bar (one notch per hit you can still afford; switch it off to feel the chase the way a player will: the real game has no meter).
- A slider for every number, grouped (chicken, stumble, Gap and pursuer, the Drop, camera). Your changes are saved in that browser and survive reloads. **reset all to defaults** clears them.
- **Touch (phone):** the tap wait and swipe for jump and duck, and the layout: how wide the steering side is, the size and place of ◀ ▶, and where ◀ ends and ▶ begins. Tune it with your thumbs on the phone; it's saved there too.
- **send tuning to terminal** prints everything you changed (tuning and touch) in the `npm run dev` terminal, so the numbers can go into the code.
- The Gap in seconds and in "hits" (1 hit = the Gap one stumble costs), shown top left in the game too.

Every death and clear prints a line in the dev terminal: where, hits, start and minimum Gap, and the variant.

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
