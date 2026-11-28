# Mất Mạng: the toolbox (Phase 0) and the build roadmap

## Context

You want the game in `Mất Mạng (working title) — Game Design & Build Plan.md` built in phases. I write the code and make the pixel art. You record the voice lines and pick the music later. This first step picks the tools, installs them, and proves that every asset pipeline works before any gameplay code is written.

**Already decided.** From the design doc: hand-built rounds, English UI with Vietnamese voice lines, a fun project, TypeScript + Phaser + Vite, a checkpoint every round. From this session: phones play **landscape only** (portrait shows a "rotate your phone" card), hosting on **GitHub Pages**, and your test device is an **Android phone**. With no iPhone, Safari and iOS are covered by Safari-engine (WebKit) emulation, so borrow an iPhone for the final playtests.

The doc's two embedded diagrams (game flow and build roadmap) didn't come through in the .md export. The phases below are rebuilt from the doc's text: the full run works in gray boxes before any art. If you can send those diagrams, I'll line the phases up with them.

## What the research found

- **Phaser 4.2.1** (July 2026) is the current stable release. Phaser 4 changed a lot of the API compared with Phaser 3: filters replace FX and masks, `roundPixels` is now off by default, and pixel-art config changed. Its npm package includes 28 reference guides (`node_modules/phaser/skills/*/SKILL.md`) and a Pixel Art Guide. I'll read the relevant guide before writing each system, so the code is real Phaser 4 and not Phaser 3 habits.
- **Vite 8.4** needs Node ≥ 22.12. You have Node 22.22.3. That version also runs `.ts` build scripts directly, so no extra tools are needed.
- **Audio format:** Safari still can't reliably decode Ogg in Web Audio, so all audio ships as **MP3**, which plays everywhere.
- **Font:** I found no free pixel font with confirmed full Vietnamese coverage. I'll draw our own bitmap font and build the accented letters from base letters plus marks. VT323 (free OFL license, includes Vietnamese) is the fallback for any HTML text.
- **Placeholder voices:** macOS has a built-in Vietnamese text-to-speech voice ("Linh"). It gives us placeholder voice lines until your recordings arrive.
- **The original game:** Chromium's dino source is `components/neterror/resources/dino_game/offline.ts` (BSD license). I'll read it for the jump arc, speed curve and night switch, then write our own code and art, with no Google sprites or name.

## The toolbox

| Tool | Job | Status |
| --- | --- | --- |
| Node 22.22 + npm, git 2.50, Homebrew | Runtime, packages, version control | ✅ installed |
| Chrome, Safari, VS Code | Desktop testing, editing | ✅ installed |
| GarageBand / QuickTime | **You** record voice lines | ✅ installed |
| macOS `say -v Linh` | Placeholder Vietnamese voice lines | ✅ built in |
| **ffmpeg 9.1** (brew) | Trims, cleans, evens the loudness of and converts voice and music to MP3 | ⬇ install |
| **gh** (brew) | GitHub repo + Pages deploy | ⬇ install |
| **Playwright browsers** (Chromium + WebKit, about 1 GB) | Automated tests at many screen sizes | ⬇ install |
| `phaser` 4.2.1 | Engine: sprites, animation, tweens, cutscenes, audio, input | npm |
| `vite` 8.4, `typescript` 7.0 | Dev server with live reload, build, type-checking | npm |
| `vitest` 5.1 | Unit tests for game logic and round data | npm |
| `@playwright/test` 1.65 | Device-size and layout tests with screenshots | npm |
| `zzfx` 1.4 | Chiptune sound effects generated in code, no files | npm |
| `lil-gui` 0.21 | Debug panel: a slider for every tuning knob, skip-to-round | npm |
| `pngjs` 7 | My pixel-art pipeline writes PNG files | npm (dev) |
| `vite-plugin-pwa` 2.0 | Offline play + install to home screen (Phase 6) | npm, later |

**Not needed:** Aseprite, ImageMagick and Pillow (the art pipeline is pure Node), Xcode (a huge download, and WebKit emulation covers Safari), ESLint (strict TypeScript plus tests is enough for now). If TypeScript 7 trips on Phaser's type definitions, I'll pin 6.x.

## How each kind of asset gets made

**Pixel art (me)**
- Sprites are text grids in `art/`, one character per pixel, with a palette key. Animations (frame lists and fps) sit next to them.
- A Node script turns them into sprite-sheet PNGs and a JSON file of frames and animations in `public/assets/sprites/`. The dev server rebuilds the sprites when I save, and the game reloads.
- `npm run art:preview` writes enlarged contact sheets that I look at to check my own art. A `/art.html` dev page plays every animation at game scale for you to review.
- Style: Chrome's flat gray look (dark gray `#535353` on near-white, plus one or two mid grays) for the world: backgrounds, obstacles, UI. Night is a full color inversion done at render time, so there's no second art set. The finish-line glow is drawn on its own layer so it stays soft.
- **Update (Nov 28): the four characters are in colour.** The chicken (a rooster), the auntie, the husband and Cậu Vàng use real colours. Everything else stays grey. At night the grey world inverts, but the characters keep their colours, because they're drawn outside the inversion.
- Art process: one asset at a time. I make 3 different drafts, you pick one or ask for 3 new ones, then we refine the pick. `npm run art:drafts -- <name>` builds a review page with GIF animations from `art/drafts/`.
- The bitmap font comes from the same pipeline, with all 134 Vietnamese accented letters built from base letters plus marks.
- Phases 1–2 use gray boxes. The real art is Phase 3.

**Sound effects (me):** about 15 ZzFX sounds, each a line of numbers in code. They're generated into Phaser's sound system when the game starts, and I can tweak them from the debug panel.

**Voice lines (you)**
- The recording sheet will be `docs/voice-lines.md`: filename, line, meaning, when it plays and the mood. Draft list (* = my suggestion):
  - Auntie "Đứng lại!", in 3 levels (calm → angry → screaming) as she closes in
  - *Auntie battle cry during the Drop
  - Auntie "Ông ơi!"
  - Husband burp
  - *Husband grunt on the lunge crouch (an audible warning sign)
  - *Husband groan after a faceplant
  - Husband "VÀNG ƠI!"
  - Cậu Vàng bark
- How to record: GarageBand, QuickTime or your phone's recorder. A quiet room, ½ second of silence before and after, 2–3 takes of each line, peaks around −6 dB. Any format is fine.
- Put the files in `audio-src/voice/` and run `npm run audio` (ffmpeg). It trims the silence, removes rumble, evens the loudness and writes MP3s.
- Until then, placeholders made with `say -v Linh` use the same filenames, so your recordings just replace them.

**Music (you, later):** `src/audio/music.ts` has named slots: day chase, boss card, night chase, finale, finish line and menu. The road crossing stays silent by design. Empty slots play nothing. When you pick tracks, the same ffmpeg script converts them, and the loop points go in the slot list. Only use music you're allowed to put on a public website.

## Testing screens and devices

- **Vitest:** the Gap math, rubber band, lunge state machine, round JSON checks, and later replay tests that prove every round can be beaten.
- **Playwright** on Chromium and WebKit:
  - Screens: desktop 1920×1080 and 1366×768, Pixel 7 landscape, a small Android in landscape, iPhone landscape (WebKit), iPad landscape, and portrait (checks the rotate card).
  - Checks: no console errors, the game fits with no scrollbars, the touch zones respond.
  - I review the screenshots myself.
- **Your Android phone over USB:** Chrome's `chrome://inspect` port forwarding opens my dev server at `localhost:5173` on the phone. You get live reload, and I get the phone's console, with no Wi-Fi setup. One-time setup: Developer options → USB debugging.
- **GitHub Pages build:** for testing away from the Mac.

## Architecture choices that make the tools pay off

- The simulation core (chicken, Gap, pursuers, obstacles) is plain TypeScript with a fixed 60 Hz timestep, kept separate from Phaser rendering. That makes it unit-testable and replays exact, and the debug panel can tune it live.
- Each round is a JSON file (`src/rounds/round-01.json` …). The dev server reloads it on save, so tuning never means editing code.
- Input: keyboard plus touch zones built from multi-touch HTML elements feed one shared input state.
- The game draws at 480×270 and scales up with crisp square pixels, letterboxed. That's an exact 4× on a 1080p Android phone in fullscreen, with side margins for the thumb zones. I'll tune the zone layout on your phone in Phase 1.
- Landscape only on touch devices. On Android, the start tap also goes fullscreen and locks landscape. On iPhone, portrait shows the rotate card.
- Built with relative paths (`base: './'`), so the game runs from any folder or host.

## Phases

| # | Phase | What gets built | Gate (you check) |
| --- | --- | --- | --- |
| 0 | **Toolbox and skeleton** (this plan) | Installs, project setup, every pipeline proven with one test sprite, sound and voice line, the test harness, phone over USB, git | A test chicken on your phone, the controls move it, a sound plays |
| 1 | Chase prototype (gray boxes) | Run, brake, hold-to-jump, duck and flutter; Gap, stumble and rubber band (both regrowth variants to compare); the auntie's Drop, chase and grab; camera; one test round; debug sliders | "Is steering fun? Is the Gap tense but fair?" on desktop and phone |
| 2 | Full run in gray boxes | 10 rounds, timed obstacles, the husband and his lunge, luring, Cậu Vàng, checkpoints, the whole flow from offline page to truck and back, placeholder death screens, night inversion, red edge glow | Full run playable; the jokes land with rectangles |
| 3 | Pixel art | All characters and animations, about 8 obstacle types, day/night alley, road scene, finish glow, fake offline page, round markers, death screens, Thực đơn page, boss card, font | Art review |
| 4 | Sound | ZzFX effects, footsteps and yelling that get louder as she closes in, your voice lines, music slots, silence until the horn | Audio review with your recordings |
| 5 | Meta and polish | Dish collection and death counts, Hell mode with speedrun timer, helmet reward, assist mode, juice (feathers, screen shake) | Feature review |
| 6 | Test and ship | Offline/installable PWA, performance, device testing, GitHub Pages deploy via Actions, playtests and tuning | Public link, and no tester says "unfair" |

## Phase log

**Phase 1: chase prototype. Approved and committed 2026-11-29.**
- Built: the chase simulation (`src/sim/`: the chicken, the Gap, the auntie's Drop and chase, obstacles, a deterministic 60 Hz run), `ChaseScene` and its views (`src/view/`), the test round (`src/rounds/test-round.json`), an autopilot that proves the round can be beaten, and a debug-panel slider for every number.
- Changed from the table above:
  - The timed motorbike blocker came forward from Phase 2, so holding → isn't always the answer.
  - The chicken and the auntie already have their real art (from the separate art session), not gray boxes.
  - The auntie never leaves the screen (your call: "the auntie must be visible to add to the adrenaline"). She can't fall more than `leashHits` (2.3 hits) behind. The camera holds her at the left edge and lets the chicken move right, always keeping at least 200 px of road ahead of it. The slipper marker stays as a fallback.
  - The debug Gap meter is a red bar with a notch per hit. The real game still has no meter.
- Numbers at commit (`src/sim/tuning.ts`):
  - Speeds: sprint 170 px/s, jog 110.
  - One hit = 0.6 s of Gap.
  - The Drop lasts 2.4 s. A perfect start gives about 2.1 hits, a second late about 1.
  - The rubber band starts at 2 hits, and the leash is at 2.3.
- Still open:
  - Gap regrowth A or B. A (no regrowth) is the default, and both stay switchable in `?debug` → Test until you pick.
  - The phone touch layout is still at its defaults. Tune it on the phone in `?debug` → Touch (phone), then "send tuning to terminal" prints the values to bake in.

## Phase 0 steps, after approval

1. `git init -b main` and a `.gitignore`. After you've checked each phase, I commit it with a short summary.
2. `brew install ffmpeg gh`.
3. Set up the project by hand rather than with the interactive template:
   - `package.json` scripts: `dev`, `dev:lan` (opt-in Wi-Fi testing), `build`, `preview`, `check`, `test`, `test:e2e`, `art`, `art:preview`, `audio`.
   - `vite.config.ts` with `base: './'` and the plugin that rebuilds sprites.
   - A strict `tsconfig.json` and `index.html`.
   - `src/main.ts` with the Phaser 4 config (480×270, `pixelArt: true`, fit and center), plus Boot, Preload and Test scenes.
4. `npm install` the packages above (not the PWA plugin yet), then `npx playwright install chromium webkit`.
5. Prove each pipeline:
   - Art: a test chicken (idle plus a 2-frame run) through the art build and the preview.
   - Sound: one ZzFX effect through Phaser audio.
   - Voice: a `say -v Linh` placeholder for "Đứng lại!" → ffmpeg → MP3, playing in game after the first tap.
6. Input stub: ← → Space ↓ on the keyboard, and the landscape touch zones (hold ◀ ▶, tap, swipe down) moving the test sprite. The rotate card on touch screens in portrait. Fullscreen and landscape lock on Android.
7. Debug panel stub (lil-gui) behind `?debug` in the URL.
8. Tests: one Vitest unit test, and the Playwright smoke and layout test across the screen list, with screenshots.
9. Write `docs/voice-lines.md` (the recording sheet) and `docs/music-slots.md`.
10. Walk you through USB debugging and port forwarding. You run `! gh auth login` whenever you like. **Before I create the GitHub repo or push, I'll ask you first:**
    - GitHub Pages on a free account needs a **public** repo.
    - The email in your git settings becomes public in the commit history. GitHub's private noreply address avoids that.

## Verification: Phase 0 is done when

- `npm run check` (types) and `npm test` pass.
- `npm run test:e2e` passes on Chromium and WebKit at every screen size, and I've reviewed the screenshots.
- `npm run art` regenerates identical PNGs from the sources, and the preview image looks right.
- `npm run audio` turns the placeholder into an MP3 that plays in game after the first tap.
- On your Android phone over USB, the game loads in landscape and shows the rotate card in portrait. ◀ ▶ moves the sprite, a tap jumps, a swipe down ducks, and the sound plays.
- `npm run build && npm run preview` works when served from a subfolder.

## What I need from you

- **Phase 0:** a USB cable and two minutes to turn on USB debugging on the Android phone. Optionally `! gh auth login`.
- **Any time after Phase 0:** the voice recordings, using the sheet.
- **Phase 4 onward:** your music picks.

## Sources

- [Phaser stable download / release history](https://phaser.io/download/stable)
- [Phaser 4.2.1 package files (skills, Pixel Art Guide)](https://app.unpkg.com/phaser@4.2.1/files/skills/v3-to-v4-migration/SKILL.md)
- [Migrating from Phaser 3 to Phaser 4](https://phaser.io/news/2026/04/migrating-from-phaser-3-to-phaser-4-what-you-need-to-know)
- [Phaser 4 filter system](https://phaser.io/news/2026/05/phaser-4-filter-system)
- [Announcing Vite 8](https://vite.dev/blog/announcing-vite8) · [Vite releases](https://vite.dev/releases)
- [Chromium dino game source (offline.ts)](https://chromium.googlesource.com/chromium/src.git/+/main/components/neterror/resources/dino_game/offline.ts)
- [ZzFX on npm](https://npmjs.com/package/zzfx)
- [vite-plugin-pwa](https://npmjs.com/package/vite-plugin-pwa) · [Vite 8 support issue](https://github.com/vite-pwa/vite-plugin-pwa/issues/923)
- [VT323 (Vietnamese subset)](https://fontsource.org/fonts/vt323/about) · [Tonemark Pixel listing (on Vietnamese pixel-font gaps)](https://www.getly.store/product/tonemark-pixel-pixel-font-with-full-vietnamese-support-ttf-woff2-bmfont-regular-)
- [MDN web audio codec guide](https://developer.mozilla.org/docs/Web/Media/Formats/Audio_codecs) · [WebKit Ogg/Opus bug](https://bugs.webkit.org/show_bug.cgi?id=238546)
