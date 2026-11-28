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
| `src/` | The game. `sim/` is plain-TypeScript game logic (fixed 60 Hz, unit-tested), `scenes/` is Phaser rendering, `input/` merges keyboard and touch |
| `art/` | Pixel art as text grids, one character per pixel (`palette.art` holds the colours) |
| `audio-src/voice/` | Your voice recordings go here. See [`docs/voice-lines.md`](docs/voice-lines.md) |
| `audio-src/music/` | Music tracks go here. See [`docs/music-slots.md`](docs/music-slots.md) |
| `public/assets/` | What the game loads (generated sprites, converted MP3s) |
| `scripts/` | The art and audio pipelines |
| `tests/` | `unit/` (Vitest) and `e2e/` (Playwright) |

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
