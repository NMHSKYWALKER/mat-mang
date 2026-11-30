# Mất Mạng: the toolbox (Phase 0) and the build roadmap

## Context

You want the game in `Mất Mạng (working title) — Game Design & Build Plan.md` built in phases. I write the code and make the pixel art. You pick the music later. (The characters have no voices: since 2026-11-29 their lines are speech bubbles.) This first step picks the tools, installs them, and proves that every asset pipeline works before any gameplay code is written.

**Already decided.** From the design doc: hand-built rounds, English UI with Vietnamese lines (speech bubbles since 2026-11-29, not voices), a fun project, TypeScript + Phaser + Vite, a checkpoint every round. From this session: phones play **landscape only** (portrait shows a "rotate your phone" card), hosting on **GitHub Pages**, and your test device is an **Android phone**. With no iPhone, Safari and iOS are covered by Safari-engine (WebKit) emulation, so borrow an iPhone for the final playtests.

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
| ~~GarageBand / QuickTime~~ | ~~**You** record voice lines~~ (dropped 2026-11-29: speech bubbles instead) | ✅ installed |
| ~~macOS `say -v Linh`~~ | ~~Placeholder Vietnamese voice lines~~ (dropped) | ✅ built in |
| **ffmpeg 9.1** (brew) | Evens the loudness of music and converts it to MP3 | ⬇ install |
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

**Speech bubbles (no voices, your call on 2026-11-29):** every character line is text in a speech bubble over the speaker's head: the auntie's battle cry and "Đứng lại!", "Ông ơi!", the husband's burp, "Hự!" (the lunge warning, up exactly as long as his crouch), "Trời ơi…" and "VÀNG ƠI!", and Cậu Vàng's "GÂU! GÂU!". The wording lives in `src/view/speech-lines.ts`; `src/view/bubbles.ts` draws them. The recording sheet, the voice placeholders and the voice half of `npm run audio` are gone.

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
| 3 | Pixel art | The husband and Cậu Vàng, the 9 obstacles, the alley by day and night, the road, truck and nest, the 3 dishes and the cards, our own pixel font, a pixel-dissolve night switch | Each asset reviewed in the art session, then the whole run in art |
| 4 | Sound | The effects pass, a warning sound for every threat, footsteps that follow the Gap (and "Đứng lại!" bubbles that grow as she closes in), the music player, sound and music switches, silence until the horn | Audio review |
| 5 | Meta and polish | Saving, dish collection and death counts, the Thực đơn page, pause, Hell mode with a speedrun timer, the helmet reward, assist mode, juice (feathers, dust, screen shake) | Feature review |
| 6 | Test and ship | The name and credits, an offline and installable PWA, speed, every browser and device, GitHub Pages deploy via Actions, playtests with a death log, tuning | Public link, and no tester says "unfair" |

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

**Phase 2: the full run in grey boxes. Built 2026-11-29 while you were away. Approved and committed 2026-11-29.**
- Built: everything in the plan below.
  - The 10 rounds, one street per half, with address signs and checkpoints.
  - The husband: the walk-in, the Lunge (a crouch with a red "!", the charge, the dive, the belly slide, dazed), and luring.
  - Cậu Vàng in round 10, with decoy bushes in rounds 6–9.
  - The slipper cutscene: night falls, the husband walks in, and the "CHÚ BẢY · Vua Nhậu" boss card.
  - The ending: the glow, the road at dawn in silence, the horn, the truck, then the offline page again with `ERR_CHICKEN_RESET`.
  - The fake offline page, the three dish death cards, night inversion and the red edge glow.
  - Every new character and prop is a placeholder drawn in code (`src/view/placeholders.ts`, `world.ts`, `ending.ts`). Phase 3 swaps in pixel art.
- My calls beyond the plan (overrule any of them at the gate):
  - **A "ROUND N" banner with the address** shows for 2 s as each round starts, as well as the street sign. It confirms the checkpoint.
  - **Round 6's warning is 0.8 s, not 0.6.** From round 6 to 10 the crouch lasts 0.8, 0.6, 0.55, 0.42 and 0.38 s. Round 6 teaches the lunge, so it got extra time.
  - **The husband bounces off obstacles in his slide; they never move.** (Changed 2026-11-30: he used to smash them.) A stool or pot in his path stays put and he bounces back off it, lying 80 px short of it. He never lies just in front of or just past one, where hopping him or jumping it would land you on the other: if his spot is too close, he lies at the nearest spot that leaves 80 px each side.
  - **The motorbike blocks for 0.65 s instead of 0.7.** Its answer is now "ease off" rather than a hard brake, which matters now that the Gap carries from round to round.
  - **"VÀNG ƠI!" comes at 6310 px in round 10.** The rustling bush scrolls on screen about 0.2 s after the yell, and he leaps about 1 s after it.
  - **The camera keeps the heap** (the husband out cold under the dog) whole on screen about 0.7 s longer, by letting the chicken run further right. Nothing is left to dodge by then.
  - Rounds are 5,200–7,200 px long, 31–42 s at a sprint. The whole game takes the autopilot 6.0–6.4 minutes with no deaths.
- Checked:
  - 115 unit tests. The autopilot clears every round with no hits in both dodge styles (jumping the lunge, or braking so he overshoots) and with both Gap regrowth variants. Holding → alone gets caught in every round. The whole game plays through in both styles.
  - Browser tests on Chromium and WebKit at desktop, phone and tablet sizes: the offline page, night, the slipper cutscene, all three death cards, and round 10 to the truck and back to the offline page. Screenshots go to `test-results/screens/`.
  - Without WebGL (the canvas renderer), night uses a difference blend instead of the inversion filter. Checked from the slipper through the ending.
  - The production build plays.
- Known, not done:
  - Checkpoints and "already seen" cutscenes reset when the page reloads. Phase 5 saves them. (Saved since c02008b.)
  - Halfway through the night fade the street is briefly mid-grey, because the inversion crossfades. Have a look. (Fixed 2026-11-30 by Phase 3's pixel dissolve.)
  - VT323's hook above (Ả, Ủ) is small. It reads at card sizes, but check "CHÚ BẢY" and "CỦA" on the phone. (Gone from the canvas: the pixel font replaced it, 327a186.)
- Still open from Phase 1: Gap regrowth A or B, and the touch layout. (Both settled on 2026-11-29: see below.)
- Gate: the five checks under "Gate: what to check" below.

**After Phase 2: your calls on 2026-11-29. Committed with the speech bubbles (ca48bdc).**
- **Gap regrowth B** is now the default: after 2 s without a hit, the Gap grows back at 0.05 s per second, up to 1.5 hits. A stays switchable in `?debug` → Test.
- **The touch layout** (you asked me to pick, as no one has tuned it with thumbs yet; numbers in `src/input/touch-layout.ts`):
  - ◀ ▶ are bigger, 18% of the screen height (about 74 px on a Pixel 7, was 62).
  - The gap between them is 20 px (was 14), so a thumb resting on ▶ doesn't brake.
  - They sit a little further from the bottom and left edges (7% and 4%), away from Android's edge gestures.
  - The tap-or-swipe wait stays at 80 ms. Shorter would make jumps quicker, but swipes might turn into hops, and that wants real thumbs.
  - At night, the page around the canvas (the strips beside it on wide phones) and the buttons invert with the street. Before, the buttons were dark outlines on a black street.
- **No voices: speech bubbles instead.** Every character line shows as text in a bubble over the speaker's head (`src/view/bubbles.ts`; the wording is in `src/view/speech-lines.ts`). The crouch's red "!" is gone: "Hự!" is the warning now, up exactly as long as the crouch. The round banner moved down a little to leave the top edge to the auntie's bubble as she drops. The voice MP3s and their placeholders, the recording sheet and `npm run audio:placeholders` are gone. `npm run audio` now does music only.

**Phase 3: pixel art. In progress (log updated 2026-11-30).**
- Committed, each after its review in the art session:
  - Cậu Vàng (12d3ff9) and the husband (4d04a85), with every animation the game plays.
  - The grey world, drawn as one set (1535d1c): drafts only at that point.
  - The pixel font "Bảng hiệu" and the "Game over" death cards (327a186). All text in the canvas uses the font. VT323 stays in the HTML page only.
- The grey world is in the game, approved and committed 2026-11-30. Details under the art queue’s item 4 below.
- Still to do:
  - the dishes' own 3-draft review (the cards use a first pass)
  - the pixel ◀ ▶ buttons
  - the pixel-dissolve night switch
  - the canvas-renderer night bug: without WebGL the street is plain white at night
  - the last placeholders: `src/view/placeholders.ts` still holds the unused husband, dog and dish drawings, and `dogHead`, `PC` and the `Dish` type are still imported from it
  - screenshots of every round by day and by night, at every screen size, reviewed
  - your call on the nest (in colour for now)
- Gate: not held yet.

**Published 2026-11-29, ahead of Phases 4–6.**
- The repo is public with its whole history: github.com/NMHSKYWALKER/mat-mang. The game is live at https://nmhskywalker.github.io/mat-mang/.
- The site is the `gh-pages` branch: a built `dist/`, pushed by hand. The Actions workflow (`.github/workflows/pages.yml`) stays local and uncommitted, because the gh token lacks the `workflow` scope. So the live game only changes when a new build is pushed.
- A lean slice of Phase 5 went with it (c02008b): the save file (`src/save.ts`, versioned: your checkpoint, the cutscenes you've seen, the dish counts and clears). The offline page's HTML gained a death-count line, "Last seen at … · Start over", a version line, and a pause button and card, but no code shows them yet: they're hidden, and nothing pauses the game. The rest of Phases 5 and 6 waits.
- You confirmed the music is licensed. Its credit still has to be written (Phase 6).

**Phase 4: sound. Built 2026-11-30, then cut back the same day at your call. Approved and committed 2026-11-30.**
- **Your calls (2026-11-30, after the first build):** "The only sound effect should be coming from the chicken. The music is enough." A sound for the husband's entrance, in three drafts. The menu theme, the Drop's sting and the finish line's sting stay; the ten rounds play `uchinari_138.mp3`, looped. The credit: Music: “Matsuri-bayashi” (祭り囃子) by SHW (https://shw.in/).
- What the game plays now:
  - **The chicken's six effects** (`src/audio/sfx-data.ts`): jump, flutter, hit, caught, checkpoint, and the finish chime for when there's no music. Square-wave blips like the dino's.
  - **The husband's entrance**, as his boss card comes up in the silence after the bonk: a drunk fanfare for the King of Drinking. Brassy notes climb as his name types out, the top note lands on his title and sags off key, then a hiccup. You picked it (draft B) from three. Listen on `/sounds.html` (alone, or over a copy of the card), or in the game: `?debug` → Test → skip to "the slipper (his entrance)".
  - **The music** (`src/audio/music-cues.ts`): the menu theme on the offline page; by day the Drop's sting, then the chase loop; the music stops dead on the bonk; the chase loop starts again from the top when night falls; the finish line's sting; silence to the truck. The chase loop is one 2:23 pass of `uchinari_138.mp3`, which plays the same passage three times over (the whole 7:08 file would take about 150 MB of a phone's memory). Details in `docs/music-slots.md`.
  - **The credit** is on the offline page, under the switches ("SHW" links to shw.in; tapping it doesn't start the game), and in the README.
- Gone: her footsteps, the obstacles' warnings (engine, creak, squeak), his crouch, whoosh, slam and smash, the bush's rustle, the auntie's landing, the slipper's whoosh and bonk, and the truck's horn (ZzFX and recorded). The truck now comes in silence. The recorded horn's download is still in `audio-src/sfx/` if you want it back. The "Đứng lại!" levels and his chase lines stay: they're bubbles, not sound.
- Kept from the first build: the limiter, the Sound and Music switches (saved; Sound now means the chicken), M to mute, sound coming back after a call, a lock or an app switch (and on the next tap on an iPhone), and the "Đứng lại!" sliders in `?debug` → Gap cues.
- Checked: 167 unit tests (new: only the chicken's effects and his entrance exist and are played; the entrance is over before the card and its top note lands on his title; the chase loop is exactly one pass; the credit is on the page, in the docs and in the README) and 62 browser tests on every screen setup (new: only the chicken's effects through round 5 and round 10, his entrance after the bonk and before the chase starts, nothing at all from the white-out to the truck, the skip to the slipper). The chase loop's seam was measured: no dip, bump or click.
- Still to do on a phone: listen to the mix on its speaker (`npm run dev:lan`, then open the Network URL).

**Phase 5: meta and polish. Built 2026-11-30, waiting for your gate. Not committed.**
- **Your calls (2026-11-30):** the truck always wins, so the helmet is only a badge (no secret ending). The share card is in.
- Built (the plan below, with the changes listed after it):
  - **The save file, version 2** (`src/save.ts`): it adds your Hell mode best and splits, Hell mode finishes, the assist and screen-shake switches, and how many times in a row you've died on one round. A version 1 save carries over. A broken one starts fresh.
  - **The offline page grows** (`src/ui/shell.ts`):
    - the death counts under the error code
    - "Last seen at 123/4/5/6 · Start over"
    - a Details button (after your first death)
    - after the first clear, the helmet on the chicken and "Hell mode" under "Try:" (or press H)
    - your last Hell mode time against your best
    - the build it's from
    - On phones held sideways the earned lines share rows, so the page still fits when it's full.
  - **The Thực đơn page** (`src/ui/menu.ts`):
    - a menu with dotted leaders, the counts where the prices go, each dish's art (Cậu Vàng sitting beside his feathers) and a deadpan line under it
    - "???" with a hint for dishes you haven't been yet
    - finishes, deaths and your Hell mode best
    - the Assist and Screen shake switches, and the music credit
    - "Delete save", which asks first, in the page. It deletes progress, not the settings.
    - Keyboard (Tab, Enter, Esc) and touch both work.
  - **The share card** (`src/ui/share.ts`): "ĐÃ THÀNH GÀ LUỘC 47 LẦN" in the pixel font under the dish, 1200×630, with the site's address in the corner. The phone's share sheet on touch screens; a PNG download on a computer, or where sharing files isn't allowed (an http page, like the Wi-Fi dev server). It's made on the device.
  - **Pause** (`src/ui/pause.ts`):
    - Esc or P, or the ❚❚ at the top on touch screens
    - it pauses itself when the tab or app is hidden, or Android's back gesture leaves fullscreen
    - Continue counts in 3, 2, 1 (0.35 s each); Quit (Q) goes to the offline page and keeps your sign
    - The music goes muffled. The whole scene stops, so Hell mode's clock stands still too.
  - **Hell mode** (`src/meta/hell.ts`):
    - the timer top right, with "HI" and your best in grey, like the dino's score
    - each street sign shows your split against your best ("-1.23", "+0.45"), or the time itself on your first run
    - a catch sends you back to round 1's Drop
    - the slipper is skipped by itself, and the ending after 1.2 s of running into the glow while the timer blinks
    - Your normal game's sign isn't touched.
  - **Assist** (`src/sim/assist.ts`):
    - the chase at 85% speed, animations and bubbles included (not the cutscenes)
    - the husband's crouch 1.5 times as long
    - lost Gap grows back sooner, faster and further
    - The death card offers it once, after 10 deaths in a row on one round (Enter, or tap the button). Dishes still count; Hell mode ignores it.
  - **The helmet** (`src/view/helmet.ts`): a placeholder drawn in code, in the street, on the dawn road and on the offline page. `CHICKEN_HEAD` gives the head's place in all 31 chicken frames, ready for the art session's real helmet.
  - **Juice** (`src/view/juice.ts`):
    - feathers in the rooster's colours on a stumble, more on a catch
    - dust on landing, hard braking, the auntie's landing and his belly-flop
    - dust and pieces when the fallen pot smashes
    - a 60 ms freeze on a catch, then the shake
    - the death card drops in and bounces
    - None of it makes a sound or touches the simulation. Shake follows "reduce motion" unless you set the switch; with "reduce motion", the card doesn't drop either.
  - `?debug` → "Save (Phase 5)": pretend a clear (unlocks the helmet and Hell mode), the assist switch, and "9 deaths here" (the next death offers assist).
- My calls beyond the plan (overrule any of them):
  - **Assist's longer crouch starts earlier**, by what a sprint covers in the extra time, so it ends at the same spot. Started at the usual point, it moved where he landed. In round 8 he then lay just where you come down after jumping the obstacle he'd smashed: 5 hits for the bot. Now you get more warning on the same street. With assist off, nothing changes.
  - **Assist strengthens regrowth instead of switching it on**, because B is everyone's default now: 0.1 s per s from 1.5 s after a hit, up to 2 hits (the default is 0.05 from 2 s, up to 1.5).
  - **The font has a "+"** for splits behind your best. It's the only change to `art/font.font`.
  - **No clatter sound** for the card, given your "only the chicken" rule. It just drops in.
  - **A Hell mode run started with `?debug` past round 1 is practice:** its time shows on the page but isn't saved as a best.
- Checked:
  - 184 unit tests. New:
    - saving, loading, upgrading a version 1 save, and surviving broken ones
    - the timer, splits and bests, and that no time passes outside play (the slipper, the finish)
    - every round and the whole game beaten by the bot with assist on, in both dodge styles
    - holding → alone still gets caught with assist on
    - his crouch is really 1.5 times as long
    - the helmet covers the comb and leaves the eye showing in every frame
    - the font has every new letter
  - 62 browser tests from before still pass. The new `tests/e2e/phase5.spec.ts` passes on every screen setup:
    - the page growing after a death
    - the Thực đơn page with every dish, the switches, and Delete save
    - the share card downloading
    - a reload carrying on from the sign, and Start over
    - pause, the count-in, Quit and a hidden tab
    - Hell mode from the unlock through a catch to a finish time on the page
    - the assist offer
    - the full page fitting every screen
- Not done: the art session's real helmet. The credits, and anything else Phase 6 adds to the Thực đơn page.
- Gate: the six checks under "Gate: what to check" in the Phase 5 plan below (minus "its ending": there isn't one).

**The auntie's slippers (rounds 4–5) and the bonk's music. Built 2026-11-30 at your request. Approved and committed 2026-11-30.**
- In rounds 4 and 5 she throws flip-flops at points set in the round files (`throws`, like the husband's lunges). **The warning (your call, the same day), like his crouch and "Hự!":** her wind-up in her throw pose while she runs on, with "Đứng lại!" in a bubble (your wording; it was "Ăn dép nè!" at first) that stays up exactly as long as the wind-up. **Round 4 is the easier (your call):** 2 throws with a 0.75 s warning (`throwWarn` in the round file); round 5 has 4 with the default 0.6 s (the husband's crouch is 0.6 s too). Assist makes every warning 1.5× as long. Then a flip-flop comes down from her hand to head height and flies level along the street at 430 px/s, catching the chicken up from behind. **Duck under it** (or be high in a jump). A hit is a stumble, exactly like an obstacle: the chicken's hit sound, slowed down, one hit of Gap. Hit or missed, it ends up lying in the road. Code: `src/sim/throws.ts`; knobs in ?debug → "Auntie: slippers".
- My calls, yours to overrule: ducking as the answer (it flies at the wires' height); the throw points (placed where the slipper arrives on open road or just before wires or washing, never just before something to jump); she throws without stopping (stopping would hand back the Gap the hit costs).
- The end-of-round-5 cutscene: the chicken's hit sound on the bonk. The music no longer stops: the chase jumps to its quiet breakdown (1:23.14 of the pass, on a drum hit) and plays on into the night, where the full band comes back about 10.5 s after the bonk, just after the cutscene ends. It no longer restarts when night falls.
- Tests: `tests/unit/throws.test.ts` (8), the course and assist tests (the bot ducks every slipper), the music cue tests, and two e2e tests (a slipper hits in round 4; the bonk's sound and music).

**Phase 6, first part: the name, the credits, a bigger death count. Built and committed 2026-11-30 at your request.**
- **Your calls (2026-11-30).** The rest of the Phase 6 plan below (the offline PWA, speed work, Firefox, the Actions deploy, playtests with a death log) isn't built yet.
  - **The name stays "Mất Mạng"**, the working title made official. The README heading drops "(working title)". The design doc keeps its file name.
  - **The developer is credited as "Hien Nguyen"**: "Game by Hien Nguyen" on the offline page (on the music credit's line, so the page doesn't grow on short phones), on the Thực đơn page under Credits, in the README, and as the page's `author` meta tag.
  - **itch.io:** you'll publish there yourself later. The same build works there.
  - **The death count is bigger:** the death card's "ROUND n DEATHS 00012" in the top right is now drawn at 2× (it was 1×). To make room, the dish's name moved down 6 px and the gaps under it shrank (dish 9 → 5 px, arrow 5 → 3 px), so the dish, the restart arrow and "PRESS ANY KEY TO GO AGAIN" stay where they were, clear of the auntie's raised slipper.
- My call: the round banner now hides when the death card shows. The card's numbers already say the round, and at 2× they'd overlap the banner if you died within 2 s of passing a sign.
- Tests: `tests/unit/credits.test.ts` (the credit in every place, the name).

**Cậu Vàng's tag team (rounds 7–9) and the red husband (round 10). Built 2026-11-30 at your request ("rounds 7-9 too boring"). Approved as built and committed 2026-11-30.**
- **Rounds 7–9** (`"dogChase": true` in the round files): Cậu Vàng chases the chicken with the husband. **His speed is the auntie's (your call):** her Gap rules by day (`src/sim/gap.ts`: base speed, slow regrowth, rubber band, leash), and he grabs on contact. He never lunges and never goes down, so a stumble still costs Gap while the husband lies in the road. Code: `src/sim/dog-chase.ts`; knobs in ?debug → "Cậu Vàng".
  - He leads, with the husband a step (30 px) behind him. The husband never overtakes his dog: when he's in front (after getting up), he drops back. An attempt from a round 7–9 sign: the dog walks in where the husband used to start, the husband a step behind, so a perfect start still gives about 2 hits of Gap. Crossing round 7's sign mid-chase, the dog runs in from off the left edge and takes the lead.
  - He bounds over the husband lying in the road and over stools, pots, parked bikes and holes. That's drawing only: like the auntie, nothing trips him.
  - His catch is up on the chicken from behind, and the death card is his dish (Đồ chơi của Cậu Vàng). The red edge glow and the husband's "Ê, con gà!" lines follow whichever of the two is closer.
- **Round 10's sign:** Cậu Vàng skids, turns round and runs off the way he came (0.3 s, then off the left edge). He's still in the bush at the end. **The husband's skin turns slightly red**, about a third of the way to red, flickering for 0.6 s as it happens. Only the skin changes: a `recolour red` line in `art/husband.art` builds `husband-red/*`, a new art-format feature in `scripts/art/parse.ts`. A restart from round 10's sign starts red.
- **He lunges 30% more often in round 10:** 7 lunges, every 770 px (it was 5, every 1000). Round 10 was built so each lunge lures him into the next group of obstacles, and there was no clear road for 2 more. So **I re-spaced its 23 obstacles (same kinds, same count) into 7 groups**, one after each lunge. All 7 lunges still lure him, both bots finish it with no hits (normal, assist, regrowth A), and each lunge still works moved 30 px either way.
- **Braking now loses to the dog (kept: you approved it as built).** Braking under a lunge (Dodge B) gets you caught in rounds 7–9: the husband flies over, but the dog keeps coming. One brake costs about 1.7 hits, and two in a row get you caught. Jumping it (Dodge A) costs nothing. If braking should ever be safe again, the dog could hold back while the husband lunges (a small change). The braking bot jumps in those rounds.
- My calls, yours to overrule: the dog leads (overlapping, they were hard to read); he runs in from off screen at round 7's sign; the 0.3 s turn; the shade of red and the flicker; the round 10 re-spacing.
- Tests: `tests/unit/dog-chase.test.ts` (8: his speed matches hers, the walk-in, the lead, braking vs jumping, joining, running off), additions to the rounds and art tests (the flags, 7 lunges 770 apart, the recolour, `husband-red`), the course tests (both bots, every round, the whole game), and `tests/e2e/tag-team.spec.ts` (a catch by the dog and his dish; turning tail at round 10's sign) in Chromium, WebKit and on a Pixel 7.

## Phase 2 plan: the full run in grey boxes (drafted 2026-11-29)

You asked me to plan Phase 2 and build it while you're away, without stopping to ask, and with placeholders instead of new pixel art. So every call below that would normally be yours is marked **(my call)**. Each one is a tuning knob or a small change, and the gate is where you overrule me. Nothing is committed until you approve it at the gate.

**Goal:** the whole game plays from the fake offline page through 10 rounds to the truck and back, with rectangles for everything that has no art yet. The jokes have to land with timing alone.

### The flow

Offline page → Space or tap → **day: rounds 1–5** with the auntie (the Drop at the start) → slipper cutscene at the end of round 5 → night falls, the husband walks in, boss card → **night: rounds 6–10** with the husband → round 10's finale: "VÀNG ƠI!" and Cậu Vàng → the glowing finish line → the road crossing in silence → horn and truck → back to the offline page.

- **One continuous street per half (my call).** Rounds follow each other without a break. The pursuer keeps chasing and your Gap carries over, so a mistake in round 2 can still catch up with you in round 3 (pure dino tension, like regrowth A). A street sign with the round's address marks each round's start: 123, 123/4, 123/4/5… (from the ideas parking lot).
- **Checkpoints:** reaching a sign saves that round. Getting caught replays it from its sign, with a fresh Drop by day or a short walk-in by night, so a good start still matters. The truck always sends you back to the offline page (round 1). Checkpoints aren't saved across page reloads yet. That's Phase 5 with the rest of the save data.
- **Cutscenes run in the game scene, not separate scenes (my call).** The street, the chicken and the pursuer stay where they are, so night falls on the same spot where the slipper hit. Each cutscene is a timed script, so it plays the same every time. The first time through, a cutscene can't be skipped. After that, any key skips it.

### The husband (placeholder: a drawn box figure with a belly and a green bottle)

- **Walk-in start** (round 6 after the cutscene, and on every night restart): he lumbers in from the left, slowly at first, then breaks into a run. The chicken stands still until your first input, just like the Drop. A perfect start gives about 2 hits of Gap, a second late about 1.
- **The Lunge**, fired at fixed points written in each round's file:
  1. **Warning:** he crouches and grunts ("Hự!"). 0.6 s in round 6, down to about 0.35 s by round 10.
  2. **He commits:** he picks the spot where you'll be if you **keep your current speed**, then charges along the ground.
  3. **Dive:** he leaps for the last 0.4 s and belly-flops onto that spot, then slides on.
  - **Dodge A (reflex):** jump as he leaps. He lands under you and belly-slides past.
  - **Dodge B (reading him):** brake or ease off just before he leaps. He flies over you and lands short of nothing.
  - Brake too early and he runs into you on the ground. Keep sprinting without jumping and he lands on you. Either way that's **Gà nướng**. The rule players learn is "he aims at where you'd be, so don't be there".
  - After either dodge he skids, faceplants ("Trời ơi…") and lies dazed ahead of you. Hop over him and the Gap is yours (up to the leash). Trip over him and you stumble. He only gets up once you're past him, so you can't die by being stuck behind him.
- **Luring:** if his belly slide hits an obstacle, he bounces off it and stays down longer. The obstacle doesn't react. Round 8 is built around this: each lure obstacle sits 360 px after its lunge point, past where a chicken that jumped his belly-flop comes down.
- **More obstacles each night round:** about 30% more per round: 8, 10, 14, 18 and 23 (round 10 has nearly 3× round 6's).

### Cậu Vàng (placeholder: a yellow box dog, a tail sticking out of the bush, two glinting eyes)

- Round 10 has one suspicious bush near the finish. Rounds 6–9 have harmless decoy bushes, so the real one stays scary.
- **Trigger:** the husband yells "VÀNG ƠI!" at a fixed spot, and the bush starts rustling. When you get within a fixed distance, Cậu Vàng leaps out of it at you. He's the first threat that comes from the front.
- **The devious dodge (my call, from the design doc):** he leaps high, at head height. **Duck** and he flies over you. **Jump** and you land in his mouth. The trigger, timing and dodge are the same every time.
- If you dodge him, he crashes into the husband behind you and they go down in a heap, so you reach the finish in peace.

### The ending

- The finish line glows (a soft light, the only blurry thing in the game). The glow shows on the horizon from the start of round 10 and gets brighter as you get closer.
- **Road crossing (my call on staging):** the screen whites out and comes back on a road seen from the kerb at dawn (day colours: hope). The chicken walks across the lanes by itself, with no input. It stops and turns its head (the approved `walk` and `look` animations), with **total silence**. Just before it reaches the nest of eggs on the far kerb, the horn sounds and a truck (a grey box) comes from the left. Cut to black, a beat of silence, then the offline page.
- Because the crossing is placeholder staging, Phase 3's art may change it. The timing is what needs your check.

### Everything else in this phase

- **The 10 rounds** (`src/rounds/round-01.json` … `round-10.json`) follow the design doc's table, adding one new idea per round:

  | Round | New idea | What's in it |
  | --- | --- | --- |
  | 1 | Jumping | Stools and pots |
  | 2 | Ducking | Electric wires and clotheslines |
  | 3 | Long jumps | Parked motorbikes and potholes |
  | 4 | Timing | The motorbike backing out of a gate, and a food cart that's in the way until its owner pushes it off |
  | 5 | Falling objects | Flower pots from balconies (their shadow warns first), in combos. Ends with the slipper |
  | 6 | The lunge | Easy obstacles, slow warning |
  | 7 | Lunges plus obstacles | Rounds 1–4 obstacles mixed with lunges |
  | 8 | Luring | Lunges next to stools and pots |
  | 9 | Pressure | Denser obstacles, shorter warning |
  | 10 | Finale | Everything, then Cậu Vàng and the finish |

  Each round runs 30–45 s at a sprint. The first 600 px and the last 300 px are clear, so the Drop, the walk-in and checkpoint restarts start safely.
- **New obstacles (grey boxes):** clothesline (duck), parked motorbike (long jump), food cart (wait for it to leave), falling flower pot (shadow first, then it drops), and bushes (harmless props). That makes 9 kinds, against the design doc's "about 8".
- **Death screens (placeholders):** the dish you became replaces GAME OVER. **Gà luộc** (auntie), **Gà nướng** (husband), **Đồ chơi của Cậu Vàng** (the dog), each with a simple drawn plate, grill or dog. Under a second from death to playing again, as now.
- **Night:** rounds 6–10 invert the grey world and its UI, and the characters keep their colours. It fades in during the slipper cutscene. It uses a colour-inversion filter on the world camera, with the characters drawn by a second camera.
- **Red edge glow:** when one more hit means capture, the screen edges glow red. The real game still has no meter.
- **Offline page:** the start screen becomes a fake "No internet" page with the approved chicken sprite, "Try: checking the network cables…" and `ERR_CHICKEN_DISCONNECTED`. It doesn't use Chrome or Google's name, logo or icons. After the truck, it comes back with a different error code.
- **Sounds:** the placeholder voice lines and ZzFX effects already in the project, triggered at their moments: grunt, groan, burp, "Ông ơi!", "VÀNG ƠI!", bark, plus a new horn and smash. The proximity yelling stays in Phase 4, as planned.
- **Debug (`?debug`):** skip to any round (also `?round=7` in the address), skip the cutscene, jump to the ending, and sliders for every new number (walk-in, lunge, dog).
- **Tests:**
  - Unit: every round file is valid. The autopilot clears every round from its checkpoint with no hits, and plays the whole game from round 1 through both halves, dodging lunges both ways and ducking the dog. Holding → alone gets caught in every round. The lunge, the lure, the dog and the new obstacles each have their own tests.
  - Browser: the offline page, the night switch, death screens, and the autopilot running from round 10 to the truck and back to the offline page.

### Not in Phase 2

New pixel art (Phase 3; you said placeholders for now, and the characters are made in the art session), the yelling and footsteps that grow louder as she closes in (Phase 4), dish collection and death counts (Phase 5), Hell mode and the helmet (Phase 5).

### Gate: what to check

1. Play the whole run on the computer and on the phone: offline page to truck and back.
2. Lunges: can you read both dodges? Is the warning long enough in round 6 and fair in round 10?
3. Cậu Vàng: sudden on the first try, learnable by the third?
4. Do the jokes land with rectangles: the slipper, the walk-in and boss card, the dog crashing into the husband, and the silence before the truck?
5. Night: does the inverted alley read well, with the characters in colour?

## Plans for Phases 3–6 (drafted 2026-11-29)

You asked for a plan for every phase after Phase 2. They follow the Phase 2 plan's rules: **(my call)** marks a decision I've made that you can overrule at the gate, and **Your call** marks one I need from you before that part gets built. Each phase ends at its gate, and nothing is committed until you approve it.

**Before Phase 3 starts**

- Your Phase 2 gate, then I commit Phase 2. The art session should start from a committed base, so two sessions never edit uncommitted work at the same time. (Done: 9541ea7.)
- Phase 1's two leftovers are settled (2026-11-29): Gap regrowth B, and a touch layout I picked. The Phase 6 playtests can still move the layout.
- **Your call:** Phase 3 is mostly waiting for art reviews. Meanwhile I could build Phase 4's sound code, which lives mostly in `src/audio/`, away from the art session's files. Otherwise it's one phase at a time, as before. (In the end the music player was built on 2026-11-30, while the art reviews went on.)

## Phase 3 plan: pixel art

**Goal:** every placeholder becomes pixel art, and the run plays exactly as it does now. The art fits the hitboxes and timings the autopilot has already proven, not the other way round. If a drawing needs a different hitbox, the box changes in the simulation and the beatability tests run again.

### Who does what

- **The art session** draws everything, one asset at a time, your way: 3 drafts, you pick one, it gets refined, you approve it. Then it wires the approved sheet into the game, as it did for the auntie. Only the four characters are in colour. Everything else is Chrome grey and inverts at night.
- **I** check each asset in the game and change the simulation where the art needs it (a hitbox, a timing). I also build what isn't drawing: the font builder, the night switch, the tests, and the removal of the code-drawn placeholders.
- **Your call: review the grey assets in sets.** Three drafts of every obstacle would mean dozens of reviews. Instead, each set gets 3 style directions shown on a few samples. You pick one, and the rest of the set follows in that style for a single review. The husband and Cậu Vàng still get the full process.

### The art queue, in order

1. **The husband** (colour)
   - Animations: idle, the walk-in lumber, run, burp, crouch (the warning), dash, dive, belly slide, down (dazed, with stars), get up, grab and hold, and yelling "VÀNG ƠI!" while he runs. A plain green bottle with no label.
   - For the game: about the auntie's height (her frames are 46×64), and wider. Lying flat, his belly reads as its 34×12 hitbox. A fist point to hold the chicken from, like hers. The crouch must read on its first frame, because the shortest warning is 0.38 s. The dive lasts 0.42 s, the slide 0.32 s and getting up 0.45 s.
2. **Cậu Vàng** (colour) **and the bush** (grey)
   - Animations: his tail wagging out of the bush, the rustle with glinting eyes, the leap, run, the heap on top of the husband, sitting proudly (for his death card), and the catch.
   - For the game: in the leap his underside is 18 px up and his body is 24×30. He has to look high, because ducking is the dodge: a ducking chicken (13 px) passes under him and a standing one (22) doesn't. The decoy bushes look exactly like the real one.
3. **The obstacles** (a grey set)
   - The 9 kinds, at their hitbox sizes:
     - stool 14×11
     - pot 14×24
     - wires and clothesline: 34 and 52 wide, hanging down to 18 px
     - pothole 44×3
     - parked motorbike 40×18
     - the motorbike backing out of its gate: 34×50
     - the food cart, 30×46, and its owner
     - the falling flower pot: it wobbles, falls, casts its shadow and breaks
   - Plus a "been hit" look for each, and wreckage for when the husband slides through one.
   - For the game: each sprite is 1–2 px bigger than its hitbox, never smaller (the design's fair-death rule). The timed ones show their warning on the first frame: the gate opening, the pot wobbling.
4. **The alley** (a grey set)
   - House fronts at half parallax (tube houses, balconies, shutters, air-con units, power poles with tangled wires, shop signs with no real brands), the ground, the street-sign plate for the addresses, the gate and the balcony the timed obstacles use, and the round-end line.
   - (my call) The dino's moon and stars at night.
   - (my call) The finish line becomes the mouth of the alley, glowing, where it opens onto the big road: the road the chicken crosses next.
   - For the game: checked inverted as well. The review page already shows grey art inverted for night.
   - **Installed 2026-11-30 (items 3–5), as one set:** style B "Hẻm" with A's ground, from `art/drafts/world-b-v2-*.art`, by `npm run art:world:install` (the drafts stay the source). The bush is the Cậu Vàng session's (style B frames). `src/view/world.ts` and `ending.ts` draw it all from the atlas now; the code-drawn street, bushes, truck and nest are gone.
     - Rounds that widen an obstacle (potholes up to 84 px, wires 60, one clothesline 70) get their own drawing at that width, made by the same drawing code (`set.ts` reads the widths from the round files): the pothole stretches, wide wires get a third drop, the long line carries two more pieces of washing. Approved with the rest.
     - The street sign's plate is drawn in code in the approved sign's style (dark plate, light rim, 2 px outline), sized to the address, because the pixel font is taller than the drawn plate.
     - The moon sits in the top-left sky, drifting slowly over a night's run: top right is the round banner and the death count.
     - The atlas grew to 1024×1168 (the build now picks the narrowest of 512/1024/2048 that fits under 2048 px high).
     - `tests/unit/world-art.test.ts` holds the sheets to the hitboxes. Two small gaps in the approved art, judged fair: the washing's bottom edge starts up to 4 px inside its box (the shirt narrows under its sleeves; the chicken's beak reaches past its own hitbox), and the falling pot is 13 px wide on a 14 px box (its full-grown shadow, the warning, covers the box).
5. **The ending**
   - The road at dawn seen from the kerb, the truck, the nest with its eggs. The chicken's walk and head turns are already approved.
   - (my call) The road and the truck are grey, as your colour rule says. The rising sun glows as softly as the finish line did: hope, just before the truck.
   - **Your call:** under the rule the nest and eggs are grey too. I'd make them the one exception and draw them in colour, because they're the chicken's family.
     - Installed in colour for now (`NEST_FRAME` in `src/view/ending.ts`; `'nest/grey'` switches it). Still your call.
6. **The pixel font**
   - Letters, digits and punctuation, plus the Vietnamese marks drawn once. A builder composes all 134 accented letters from them (the Phase 0 plan), stacked marks like Ấ and Ậ included.
   - For the game: it replaces VT323 inside the game: the street signs, the round banner, the boss card and the death cards. In the Phase 2 screenshots VT323 has soft grey edges next to the crisp sprites, and its hook above (Ả, Ủ) is small. The offline page keeps the system font, like the real page.
   - **Installed 2026-11-29:** font B "Bảng hiệu" (bold and condensed, two-pixel stems, capitals 9 px, with lowercase so the speech bubbles keep their case), picked from three drafts. `art/font.font` is built into `public/assets/fonts/` by the art build. All text in the canvas uses it, the speech bubbles too (shouts at 2×). The HTML shell keeps VT323.
7. **The cards**
   - The three dishes: gà luộc on an offering plate with a rose in its beak, gà nướng next to his beer, and a proud Cậu Vàng with a pile of feathers. The death-card frame, the "CHÚ BẢY · Vua Nhậu" boss card with his portrait, the round banner, and pixel ◀ ▶ buttons for phones.
   - For the game: the dishes come back on the Thực đơn page in Phase 5, so they're drawn once, here.
   - **Installed 2026-11-29, the "Game over" style:** no frame, bare text over the frozen scene like the dino's GAME OVER. Round and deaths top right, the dish's name at 2×, the dish, a drawn restart arrow, the hint. The boss card has no portrait: his name types out a letter at a time, then "VUA NHẬU". The round banner sits top right, blinks three times, holds, then fades. Still to do: the dishes are a first pass (their own three-draft review is next; Cậu Vàng's card uses his `sit` animation), and the pixel ◀ ▶ buttons.

### Built alongside the art (me)

- **(my call) The night switch becomes a pixel dissolve.** Now the inversion crossfades, which turns the street mid-grey halfway (the Phase 2 log). Instead, pixels flip from day to night in a fixed dither pattern over about a second. WebGL does it with a small shader, and the canvas fallback steps through the same pattern.
  - **Built 2026-11-30.** Each pixel flips on its own in an 8×8 ordered-dither (Bayer) pattern, over the slipper's 1.2 s fade (64 steps). It's a mask over the world, white where a pixel has turned: WebGL inverts under it with a custom blend (no shader needed), the canvas renderer with the "difference" blend, so both draw the same frames (`src/view/stage.ts`).
  - **Canvas bug fixed (reported 2026-11-29):** night drew the world plain white without WebGL. Phaser tests for the newer canvas blend modes asynchronously and builds the renderer's table before the test finishes, so "difference" fell back to plain drawing. The stage now sets it directly. `?canvas` forces the canvas renderer, and a browser test holds the fade halfway on both renderers (no mid-grey pixels) and checks the finished night is dark.
- **The font builder** turns the drawn letters into a Phaser bitmap font.
- **The husband's warning is the "Hự!" bubble,** up exactly as long as the crouch (your no-voices call, 2026-11-29). The red "!" is gone. A 0.38 s crouch at night on a phone is easy to miss, so if it doesn't read at the gate, the "!" can come back, drawn in his sheet.
- **The cutscenes keep their timing.** If a real animation runs longer than its slot (the burp, say), the script moves with it.
- **The placeholders go** as their art lands. The grey boxes stay as the `?debug` hitbox view.

### Tests

- Unit:
  - every obstacle and character pose covers its hitbox, so nothing kills you while looking clear
  - the font has every letter of every text the game shows
  - the beatability tests still pass unchanged (the art doesn't touch the simulation)
- Browser: screenshots of every round by day and by night, both cutscenes and the three death cards, at every screen size. I review them before each gate.

### Not in Phase 3

Sound (Phase 4). The Thực đơn page itself and the helmet (Phase 5; the art session draws the helmet then). App icons and the link-preview picture (Phase 6, made from this art).

### Gate: what to check

Each asset gets its own review in the art session. The phase gate is the whole run in art:

1. Play the whole run on the computer and the phone. Does every threat read at a glance, by day and by night?
2. Night: does the dissolve look right, and do the characters stand out on the dark street?
3. Do the jokes land better than they did with rectangles: the slipper, the boss card, the dog and the heap, the truck?
4. Text: are the street signs, the boss card and the dish names easy to read on the phone, Vietnamese marks included?

## Phase 4 plan: sound

**As built (2026-11-30), this plan was cut back at your call: only the chicken makes sounds, plus the husband's entrance fanfare; no footsteps or warning sounds; the rounds loop `uchinari_138.mp3`. The Phase log has what the game does now.**

**Goal:** you can hear how close the pursuer is, every threat warns you by sound as well as by sight, and the music (if you've picked any) cuts at the right moments. The characters stay silent: their lines are speech bubbles (your call, 2026-11-29). Then the road goes silent until the horn.

### The Gap, by ear

These are the design's meter-less cues, next to the red edge glow from Phase 2.

- **Footsteps that follow the pursuer:** her flip-flop slapping by day, his heavy thuds by night. They get louder and quicker as the Gap shrinks, and they come from the left, where the pursuer is. **Your call:** footsteps are a character's sound but not a voice, so I've kept them. Say if they should go too.
- **"Đứng lại!" bubbles in three levels** (the lines are already in `src/view/speech-lines.ts`): calm while you have a comfortable lead, bigger and angry once one more hit would catch you, "ĐỨNG LẠI!!!" when she's right behind you. A bubble shows when she moves up a level, never on repeat, with a few seconds between lines.
- **Your call: the husband's lines.** There are none for his chase. I suggest two or three in the same levels, such as "Ê, con gà!" (Hey, chicken!) and "Mồi nhậu của tao!" (That's my drinking snack!). Change the words to anything funnier.
- The levels, the volumes and the time between lines are sliders in `?debug`.

### A warning sound for every threat

The design's fair-death rule says every threat shows **or sounds** a warning. Each of these starts on the first frame of its warning:

- the motorbike's engine as it starts backing out
- the flower pot creaking on its balcony
- the cart's squeaky wheels as its owner starts pushing it away
- a creak as the husband crouches (his "Hự!" is a bubble, not a voice)
- the bush rustling after "VÀNG ƠI!"

### The effects pass

- I redo the 15 placeholder effects as one chiptune set, in the spirit of the dino's three bleeps, and add the new sounds above.
- A limiter on the master volume keeps the whole mix from clipping.
- The truck's horn is the biggest punchline. (my call) You get a ZzFX horn and a recorded real one (a free CC0 sample) to compare in `?debug`.

### Speech bubbles

- The bubbles already show at their moments (since 2026-11-29). Phase 4 adds the "Đứng lại!" levels above, and checks each bubble is readable at a glance on the phone and never covers a threat.

### Music

- **A small music player** for the five slots in `docs/music-slots.md`: menu, drop, day-chase, night-chase and finish-line, all cut from your one track (the `finale` and `boss-card` slots are gone). Empty slots stay silent. **Built 2026-11-30, not committed yet.**
- **The cuts, as built:**
  - The offline page plays the menu theme (from the first tap, as browsers hold sound back until then).
  - Every day attempt opens with the Drop's sting, then the day chase fades in.
  - On a death, the music goes muffled under the card and comes back on the restart, without starting the track over.
  - The music stops dead on the slipper's bonk. The night chase starts with the night; the husband's walk-in and boss card have no sting.
  - The finish line stops the loop, and its sting plays out over the white-out instead of the chime. Then nothing until the horn.
  - After the truck, the offline page plays the menu theme again.
- The loops use the loop points the audio build writes. The track's credit goes in the credits (Phase 6).
- Settled: you picked a track, so no ZzFXM loops.

### Switches and phones

- **Sound** and **Music** switches on the offline page, and M to mute. They're saved in this browser: the start of Phase 5's save file.
- Sound comes back after a call, a lock or an app switch. iPhones stop audio until the next tap, so the next tap restarts it. Checked on your Android, in Safari on the Mac, and in WebKit emulation.
- The mix is checked on a phone speaker, which loses the bass: the slam and the horn need some middle to them.

### Tests

- Unit: which "Đứng lại!" bubble shows for each Gap, and the time between lines; which music slot plays in each part of the game; every effect the game names exists.
- Browser: the sound log in order through the slipper cutscene (the bonk, then the sting), no voice ever, and **nothing at all** between the white-out and the horn.

### Not in Phase 4

The pause menu and the rest of the save file (Phase 5).

### Gate: what to check

1. Play with your eyes half closed. Can you tell from the sound alone how close she is? And him?
2. Do you hear every warning in time?
3. The bubbles: readable at a glance, up long enough, never in the way of a threat?
4. The cuts: the bonk, the boss card, the finish, the silence, the horn.
5. All of it again on the phone's speaker and on headphones.

## Phase 5 plan: meta and polish

**Goal:** dying becomes a collection, the game remembers you between visits, finishing it unlocks something, and anyone who's stuck has a way through.

### Saving

- Everything is saved in this browser only. Nothing leaves the device.
- What's saved: your checkpoint, the cutscenes you've seen (so they stay skippable after a reload), the dishes and death counts, clears, Hell mode times, the switches and the unlocks.
- The save file is versioned. Old or broken data starts fresh instead of crashing.
- After a reload mid-run, the offline page offers to carry on from your sign ("Last seen at 123/4/5/6"), or to start over. The truck still sends you back to round 1.
- "Delete save" on the Thực đơn page asks "are you sure?" in the game's own style, not with a browser pop-up.

### The offline page grows as you play

A first-time visitor still sees the plain page. New lines appear only once you've earned them, in the page's own style:

- The death counts in small grey text under the error code ("Gà luộc ×47 · Gà nướng ×12"): the design's badge of honour.
- (my call) A "Details" button that opens the Thực đơn page.
- After the first clear: the helmet on the chicken, and "Hell mode" as a new line under "Try:".

### The Thực đơn page

A restaurant menu in the offline page's style:

- The three dishes, with their Phase 3 art, names and counts. A dish you haven't been turned into yet shows as "???", with a hint about who serves it.
- Clears, your Hell mode best, the assist switch, and the credits (filled in Phase 6).
- It works with the keyboard and with touch.

### Pause

- Esc or P on a keyboard. On phones, a small ❚❚ in a corner, out of the thumb zones.
- The game also pauses itself when the tab or app is hidden, or when Android's back gesture leaves fullscreen.
- A press continues after a short count-in, so you're not dropped straight into a lunge. Or quit to the offline page.

### Hell mode

- Unlocks after the first clear. No checkpoints: a catch sends you back to round 1's Drop, still in under a second.
- **A speedrun timer** where the dino keeps its score: top right, in the same kind of digits, with your best after "HI".
- (my call) The timer runs only while you play. Cutscenes are skipped automatically and don't count. It stops at the finish line.
- Your best is saved with a split for each round, and each street sign flashes your split against your best.

### The helmet (your call: does it beat the truck?)

After the first clear, the chicken wears a motorbike helmet, on the offline page and in the game. The art session draws it as an overlay, with a head point for every chicken frame.

The design doc leaves the truck to you. **My suggestion:** in normal mode the truck still wins, because that's the punchline. A Hell mode clear earns a secret true ending: the truck bonks off the helmet, the chicken gets up dazed, reaches its nest, and the eggs hatch (from the ideas parking lot).

### Assist mode (my call: one switch)

- "Assist" on the Thực đơn page turns on three things at once:
  - the whole game runs at 85% speed
  - the husband's crouch lasts 1.5 times as long
  - lost Gap grows back (regrowth B)
- Dishes still count. Hell mode turns assist off.
- The death card offers assist once, after 10 deaths in a row on the same round. The design's biggest risk is players who never see the husband, the dog and the truck.
- The autopilot proves every round with assist on too.

### Juice, kept deadpan

- Feathers in the chicken's colours when it stumbles. Dust when it lands or brakes hard. A 60 ms freeze on a catch. The dish card dropping in with a clatter. Dust and pieces when the husband belly-flops through a pot.
- Small, quick and pixel-sized, the way the dino would do it.
- Screen shake follows the system's "reduce motion" setting, and has its own switch.
- None of it changes what happens in the simulation, so the autopilot tests still hold.

### Your call: a shareable death card

From the ideas parking lot: a "share" button on the Thực đơn page makes a picture of your dish ("Đã thành gà luộc 47 lần") for the phone's share sheet, or downloads it on a computer. Your goal is fun, not viral, so I'll leave it out unless you want it.

### Tests

- Unit: saving, loading, upgrading an old save and surviving a broken one; nothing moves while paused; the Hell mode timer and splits, with cutscenes left out; the unlocks; every round beatable with assist on.
- Browser: a reload mid-run carries on from the sign; the counts and the Thực đơn page after a death to each catcher; Hell mode from the unlock to the finish time; the pause on a hidden tab.

### Not in Phase 5

Playing as a chick, random obstacle sections, and leaderboards (a leaderboard needs a server, and this is a static site). They stay in the parking lot.

### Gate: what to check

1. Die a lot. Do the counts and the Thực đơn page feel like a reward?
2. Reload mid-game. Does carrying on do what you expect?
3. Hell mode: is the timer fair, and are the splits fun?
4. The helmet, and its ending if you chose one.
5. Assist: can a weak player reach the husband and the truck without it getting boring?
6. Does the juice make it feel better without spoiling the deadpan look?

## Phase 6 plan: test and ship

**Goal:** a public link that plays on any computer or phone, keeps working with no internet once it has loaded, and has been through playtests until nobody calls it unfair.

### Before anything goes public (your calls)

**It went public on 2026-11-29** (see the Phase log): the repo with its whole history, and the live link. **Settled 2026-11-30 (your calls):** the name stays "Mất Mạng", the developer is credited as "Hien Nguyen", and you'll put it on itch.io yourself later. Done with a bigger death count (see the Phase log). The rest of this plan isn't built yet.

- **The name.** Settled: "Mất Mạng". (It was the working title.) The design doc's other ideas are *Gà Luộc*, *Why Did the Chicken Cross the Road?* and *Offline & Fowl*. The name goes on the page title, the home-screen icon, the repo and the link preview.
- **What goes public.** The whole git history becomes public with the repo: the design doc (with its byline), this build plan, the art drafts, and the placeholder voice files Phases 0–2 committed (macOS speech, removed since). The reference photos already stay on this Mac. Tell me if anything else should stay private. Before the first push is the easy time to take it out of the history.
- **The repo.** I create it and push only when you say so. GitHub Pages needs a public repo on a free account.
- **The credits.** Settled: "Game by Hien Nguyen", and the music credit for SHW.

### Works offline, installs like an app

- A service worker saves the whole game on the first visit, so after that it plays in airplane mode. As the design doc says, a game about having no internet shouldn't need any.
- A web app manifest lets you add it to the home screen. It opens fullscreen and landscape, with icons made from the chicken's art.
- (my call) `vite-plugin-pwa` does this if it supports Vite 8 by then (Phase 0 found an open issue about it). If not, I write the small service worker myself.
- A new version is picked up on the next launch, so nobody gets stuck on an old copy.
- (my call) A small joke: when the device really is offline, the offline page notices.

### Speed

- Targets:
  - 60 fps on your Android through the busiest night round.
  - The first load in a few seconds on 4G. Phaser is most of the download, about 360 KB compressed.
  - No stutters.
- Tools: a frame-time readout in `?debug`, and Chrome's CPU slowdown (4× and 6×) standing in for a cheap phone.
- (my call) The frame rate is capped at 60 on 120 Hz phones, to save battery. Pixel art gains nothing above 60.

### Every browser and device

- Firefox joins the browser tests (Chromium and WebKit are already in).
- Real devices: your Android in Chrome (plus Samsung Internet or Firefox if you have them), real Safari on the Mac, and one borrowed iPhone for a final check (the Phase 0 plan).
- Interruptions to try:
  - a notification, a call, switching apps, locking the screen
  - turning the phone upright mid-run
  - Android's back gesture leaving fullscreen
  - iPhone's Low Power Mode, which halves the frame rate
  - Bluetooth headphones, which delay sound, so every warning has to work by sight alone
- On 720p phones the 480×270 picture scales 2.67×, so some pixels come out wider than others. I'll check it at the small Android size. If it looks bad, the fix is a whole-number scale with a border, decided at the gate.

### Comfort and access

- Nothing flashes more than three times a second: the night dissolve, the white-out, the edge glow.
- Every warning works without colour: the "Hự!" bubble and the glow's pulse, not just red.
- Every page works with the keyboard alone.

### Deploy

**For now:** a build is pushed to the `gh-pages` branch by hand. The workflow below is written (`.github/workflows/pages.yml`) but kept local until the gh token has the `workflow` scope.

- A GitHub Actions workflow runs on every push to main: type-check, unit tests, the Chromium browser tests, the build, then the deploy to GitHub Pages. A failing test stops the deploy.
- The link looks like `https://<your-name>.github.io/<repo>/`. The build already runs from a subfolder.
- A favicon, and a link-preview picture (the offline page, the chicken and her shadow), so the link looks good when you send it.
- A small version and date on the offline page, for bug reports.
- (my call) `?debug` stays in the public build. It only loads when someone types it, and it helps me read testers' problems.
- **itch.io as a second home** (the design doc mentions it): you'll publish there yourself later (your call, 2026-11-30). The same build works there.

### Playtests and tuning

- **The design's method:** hand the game over, say nothing, take notes. Five testers per round of changes.
- **Targets** (from the design doc):
  - new players survive the Drop by their second or third try
  - half the testers see the husband within about 15 minutes
  - Cậu Vàng takes 3–8 attempts
  - nobody says "that was unfair" ("that was mean" is fine)
- **A `?playtest` mode** logs every death (round, place, who, how, Gap, time) and where the player stopped. The log stays in the tester's browser until they press "copy log" and send it to you. There's no server and no tracking.
- I turn the logs into a death map for each round, showing where deaths cluster, then adjust the rounds and the tuning. The autopilot tests keep every round beatable after each change.
- **Two rounds of playtests:** friends in person, on computers and phones, then the public link to a few more people.
- The testers' data settles whatever is still open: Gap regrowth, the touch layout defaults, the lunge warnings, the dog's timing, the round lengths.

### Not in Phase 6

Analytics and leaderboards (both need a server, and the playtest log covers what we need), a custom domain (easy to add later), and anything new from the parking lot.

### Gate: what to check

1. The public link plays on your phone, installs to the home screen and works in airplane mode.
2. The playtest targets above, and nobody says "unfair".
3. You're happy for all of it to be public: the name, the credits, everything in the repo.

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

- **Phase 0:** a USB cable and two minutes to turn on USB debugging on the Android phone. Optionally `! gh auth login`. (Done another way: no spare cable, so the phone tests run over Wi-Fi with `npm run dev:lan`.)
- **Phase 3:** the art reviews in the art session, and two calls: reviewing the grey assets in sets, and the nest and eggs in colour.
- **Phase 4:** done 2026-11-30. Your music picks (the menu theme and the stings from one track, the rounds from `uchinari_138.mp3`), the husband's chase lines (my suggestions), footsteps (no: only the chicken makes sounds) and the entrance fanfare (draft B).
- **Phase 5:** the helmet's ending, and whether you want the share card.
- **Phase 6:** settled 2026-11-30: the name (Mất Mạng), the credits (Hien Nguyen), itch.io (you, later). The repo and push were done 2026-11-29. Still open: testers for the playtests, about five per round of changes, two rounds.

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
