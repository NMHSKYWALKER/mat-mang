# Mất Mạng (working title) — Game Design & Build Plan

Nov 27, 2026 · @Johan

## Pitch

A Chrome-dino parody: you play a chicken you steer yourself, chased by an auntie who wants to boil you.

It opens on the "No internet" page everyone knows. Press Space and instead of a dinosaur you get a chicken. An auntie in hair rollers drops out of the sky with a slipper.

You steer through 10 rounds of obstacles. The auntie chases you by day. At night it's her shirtless, beer-bellied husband, and their dog Cậu Vàng ambushes you at the finish. Cross the glowing finish line and you get to cross the road to your eggs. Then a truck sends you back to the loading screen.

**Design pillars**

1. **Looks like the dino game, plays like a chase.** Same deadpan pixel look. The twist: you control your own speed, and something is always behind you.
2. **Obstacles don't kill you. The pursuer does.** A hit costs you a 1-second stumble, and whoever is chasing does the rest.
3. **Hard, but every death is fair and funny.** One or two mistakes and you're caught. Every threat gives a warning sign first, and every death ends in a joke.

**Target:** a web browser game, the game must be playable on a computer and a phone, without installing an app. Include suitable controls for both and test that the interface works on different screen sizes.. A clean full run takes about 6–8 minutes.

## Core loop and controls

You run, jump and duck to stay ahead of whoever is chasing you. Your lead (the Gap) is the number the whole game is balanced around.

| Action | Keyboard | Phone |
| --- | --- | --- |
| Run / speed up | → | Hold ▶ (left thumb) |
| Brake / step back | ← | Hold ◀ (left thumb) |
| Jump (hold for higher) | Space or ↑ | Tap the right side |
| Duck | ↓ | Swipe down on the right side |

**The loop:** see what's coming → jump, duck or brake → keep your lead → finish the round → the next round adds one new idea.

**The Gap**

- The Gap is how far behind you the pursuer is. Measure it in seconds (how long until she reaches you if you stopped), so it still means the same thing as speeds rise.
- Hitting an obstacle means a 1-second stumble at about 40% speed. That costs roughly one hit's worth of Gap.
- A normal start gives about 1 hit of Gap, and a perfect start about 2 (your spec).
- Rubber band: if the pursuer falls more than about 2 hits behind, she speeds up. Even good players never get away from the pressure.
- Show the Gap without a meter if you can. Use her position on screen, footsteps and yelling that get louder as she closes, and a red glow at the screen edges when one more hit means capture.
- Open question: does the Gap slowly grow back while you run clean? With no regrowth you get pure dino tension, and any mistake can kill you rounds later. With slow regrowth, only mistakes made close together kill you. Prototype both.

**Why steer? (the biggest design risk)**

If holding → is always the best move, steering is just decoration and this is the dino game with extra keys. Give speed control real jobs:

- Timed obstacles that punish running flat out: a motorbike backing out of a gate, a flower pot falling from a balcony, a shop shutter rolling down.
- Braking to dodge the husband's lunge so he overshoots.
- Luring the husband into obstacles.
- An optional move just for the chicken: a short flutter at the top of a jump.

**Camera:** follows the chicken, with more room ahead than behind. The pursuer stays visible at the left edge. If they ever drop off-screen, a slipper icon shows where they are.

## Game flow

&#91;embedded content: game flow · 7 beats, 1 loop\]

The colored beats are the ones you play. With the recommended checkpoints, getting caught only replays that round, but the truck always sends you back to the loading screen.

## Characters

Each pursuer teaches one skill. The auntie teaches running clean, the husband teaches reading a warning sign and dodging, and Cậu Vàng teaches you to look ahead.

**The chicken (you)**

- Moves: run, brake, jump, duck.
- Animations: idle, run, jump, duck, stumble (feathers fly), knocked down, getting up, grabbed, and the nervous road-crossing walk with head turns.

**The auntie (rounds 1–5, day)**

- Look: hair rollers, a floral đồ bộ, slipper in hand. Make her your own Saigon auntie rather than a copy of the Kung Fu Hustle landlady. The type is fair game but the film's character isn't, and a local auntie is funnier for Vietnamese players anyway.
- Run: a cartoon "wheel legs" sprint.
- Moves: **the Drop** at the start (her shadow grows over you for 3 seconds, then she lands on you), **chase and grab**, and **the slipper throw** (scripted, at the end of round 5).
- Warning sign: her yelling gets louder as she closes in.

**The husband (rounds 6–10, night)**

- Look: shirtless, beer belly, beer bottle. Give him a plain green bottle with no real brand label.
- Entrance: a slow, heavy walk-in while you're knocked down. A boss title card fits here.
- Moves: chase and grab, plus **the Lunge**:
  1. **Warning sign** (about 0.6 s, shorter in later rounds): he crouches.
  2. **Dash:** he closes the distance fast.
  3. **Dive:** belly first, at chicken height, aimed where you're about to be.
- Dodge A (reflex): jump, and he belly-slides under you.
- Dodge B (reading him): brake just before the dive, and he overshoots.
- Either way he skids, faceplants and lies dazed ahead of you. Hop over him and you gain a big chunk of Gap. Miss the dodge and he grabs you.
- From round 6 to round 10: a shorter warning, more frequent lunges, and lunges that land right next to obstacles.

**Cậu Vàng (finale, end of round 10)**

- Hides in a suspicious bush near the finish line, with a tail poking out and eyes glinting in the dark.
- Trigger: the husband yells "VÀNG ƠI!" at a fixed point near the end of round 10. The lunge always comes at the same moment after the yell.
- He's the first threat that comes from the front. After nine and a half rounds of watching your back, that's what makes him feel sudden.
- Fairness rule: same trigger, same timing, same correct dodge every time. Sudden on the first try, learnable by the third.
- Devious option: make the right dodge go against instinct. If he leaps high, you have to duck, and dino-game reflexes make players jump straight into his mouth.
- Optional: harmless decoy bushes in rounds 6–9, so the real one stays scary.

**The truck (ending)**

- A punchline, not a challenge: no warning sign and no input. It lands hardest just before the chicken reaches its eggs.

## Rounds (draft)

There are ten rounds of about 30–45 seconds each, and each one adds one new idea. The layout is hand-built and identical every time, so practice pays off.

| Round | Phase | New idea | Obstacle examples |
| --- | --- | --- | --- |
| 1 | Day · auntie | Jumping | Plastic stools, potted plants |
| 2 | Day · auntie | Ducking | Low tangles of electric wires, clotheslines |
| 3 | Day · auntie | Long jumps | Parked motorbikes, ổ gà (potholes, literally "chicken nests") |
| 4 | Day · auntie | Timing (punishes holding →) | A motorbike backing out of a gate, a rolling food cart |
| 5 | Day · auntie | Falling objects and combos | A flower pot from a balcony, its shadow warning you first. Ends with the slipper cutscene. |
| 6 | Night · husband | Learning the lunge | Easy obstacles, slow warning signs |
| 7 | Night · husband | Lunges plus obstacles | Round 1–4 obstacles mixed with lunges |
| 8 | Night · husband | Luring him | Lunges you can lure into obstacles |
| 9 | Night · husband | Pressure | Denser obstacles, shorter warning signs |
| 10 | Night · husband | Finale | Everything at once, then Cậu Vàng and the finish line |

Mark the end of each round with something in the world, such as a street sign, so players can see where the checkpoints are. Hand-built rounds, like Geometry Dash levels, also let the jokes land at exact moments. Randomly mixed obstacle sections can come later for replay value.

## Death, restarts and difficulty

Keep the dino game's rule that one or two mistakes and you're caught.&#32;

\- Normal mode: But add a checkpoint at every round, so players actually reach the husband, the dog and the truck.

The problem is that your best material is in the back half. If every death sends players back to round 1, most of them never see it. Practicing a one-second dodge against the dog would cost 6+ minutes per attempt.

**Recommendation**

- A checkpoint at the start of every round. On a restart, replay a short Drop or entrance so the perfect-start skill still matters.
- "Hell mode" unlocks after the first clear: no checkpoints, one full run, with a speedrun timer.
- Less than 1 second from death to playing again.

**Fair-death checklist**

- Every threat shows or sounds a warning before it can hit you.
- Hitboxes slightly smaller than the sprites.
- Jump buffering: a jump pressed a few frames early still counts.

**Death screens: the Menu**

Replace GAME OVER with the dish you got turned into, and let players collect them all.

| Caught by | Dish | Death screen |
| --- | --- | --- |
| Auntie | Gà luộc | A golden boiled chicken on a plate with a rose in its beak, offering-tray style |
| Husband | Gà nướng | Grilled, sitting next to his beer as mồi nhậu |
| Cậu Vàng | Đồ chơi của Cậu Vàng | A proud dog and a pile of feathers |

Each dish you collect goes on a "Thực đơn" (menu) page. Show a death count on the loading screen ("Gà luộc ×47") as a badge of honor. The truck gets no death screen: it's the ending.

## Look and sound

Keep Chrome's flat gray pixel style so the loading screen fools people, then fill that world with a Saigon hẻm (alley).

- **Night** is a full color inversion, which is exactly what Chrome's dino game does in night mode.
- **The finish line** is the only soft, glowing, blurry thing in a crisp pixel world, so it reads as safety. Let its glow show on the horizon early in round 10. Hope makes the truck hit harder.
- **Sound:** tiny chiptune effects like the original. Record voice lines with friends ("Đứng lại!", "Ông ơi!", "Vàng ơi!", the burp, the bark). Use total silence during the road crossing until the horn.

**First-pass asset list**

| Asset | What it needs |
| --- | --- |
| Chicken | Idle, run, jump, duck, stumble, knocked down, get up, grabbed, road walk, head turns |
| Auntie | Wheel-legs run, drop and land, grab, slipper throw, calling her husband, storming off |
| Husband | Walk-in, run, crouch warning sign, dash, dive, belly slide, dazed, grab, yell |
| Cậu Vàng | Bush rustle, glinting eyes, lunge, catch |
| Truck, eggs in a nest | One each |
| Obstacles | About 8 kinds (see Rounds) |
| Backgrounds | Alley (inverted for night), road scene, finish-line glow |
| UI | Fake offline page, round markers, 3 death screens, menu page |
| Audio | About 15 sound effects and 8 voice lines |

## Tech plan

Build it as a browser game in TypeScript with Phaser and host it as a static site, so it lives in the browser like the original.

- **Stack:** TypeScript + Phaser + Vite. Phaser handles sprites, animation, simple physics, tweens and timelines for cutscenes, audio and touch input. For something tiny and hand-rolled, plain HTML canvas also works; that's all the original uses.
- **Study the original:** Chrome's dino game is open source as part of Chromium. Read it for the jump arc, the speed curve and the switch to night mode. Then write your own code and art, and keep "Chrome" and "Google" out of the name.
- **Game states:** the game flow diagram above doubles as the top-level state machine. Use one scene per phase and one per cutscene.
- **Pursuer AI:** one small state machine: chase → warning sign → dash → dive → dazed → chase, plus grab on contact. The auntie uses only chase and grab, the husband uses all of it, and the dog only dives.
- **Rounds as data:** one JSON file per round (length, obstacle layout, lunge timings), so tuning never means editing code.
- **Debug panel:** sliders for every tuning knob (see Tuning) and a skip-to-round button. It will save you hours.
- **Hosting:** itch.io, GitHub Pages or Vercel. A game about having no internet shouldn't need any.

## Build roadmap

&#91;embedded content: build roadmap · 4 phases, 9 milestones, 3 gates\]

The full run is playable in gray boxes. After that it's all art, polish and testing, and none of that should start until the timing of the jokes works with rectangles.

## Tuning and playtesting

Put every number below on a slider, then tune by watching friends play with no explanation.

**Knobs**

- Chicken top speed and acceleration
- Stumble length (1 s) and stumble speed
- Gap after a normal start and after a perfect start
- Pursuer speed and rubber band
- Gap regrowth
- Lunge warning length and how often lunges come
- Dog timing and speed
- Round length

**Starting targets** (adjust after testing)

- New players survive the Drop by their second or third try.
- Half of testers see the husband within about 15 minutes.
- Beating Cậu Vàng takes about 3–8 attempts.
- Nobody says "that was unfair." "That was mean" is fine.

**What to watch**

- Where deaths cluster, and where people quit.
- Whether anyone figures out braking on their own.
- Every laugh, and what caused it.

Hand the game over, say nothing, take notes. Five testers per round of changes is plenty.

## Risks

The biggest risk is a game so hard that nobody sees the best jokes. Checkpoints and short rounds are the fix.

| Risk | Mitigation |
| --- | --- |
| Too hard, so players never see the best jokes | A checkpoint every round, short rounds, an assist mode |
| Steering feels pointless | Timed obstacles, dodging by braking, luring the husband |
| Cutscenes eat the schedule | Keep them short and in-engine, and let sound and timing sell them |
| The dog feels unfair | Fixed trigger and timing, plus a visible warning sign |
| Copyright or trademark trouble | Original characters and art, no Google sprites or name, no real beer brands |
| Clumsy phone controls | Test on a phone from the first prototype |

## Ideas parking lot

Good ideas that aren't in the core plan yet. Bring them in once the core chase is fun.

- **Names:** *Mất Mạng* (it means both "lost connection" and "lost your life"), *Gà Luộc*, *Why Did the Chicken Cross the Road?*, *Offline & Fowl*.
- **Round markers as Saigon addresses** that get deeper every round: 123 → 123/4 → 123/4/5 …
- **Boss title cards**, such as "CHÚ BẢY · Vua Nhậu".
- **A slipper that curves around obstacles** like a guided missile.
- **A fake offline page** that says "ERR\_CHICKEN\_DISCONNECTED".
- **A reward for finishing:** after the first clear, the chicken wears a motorbike helmet on the loading screen. Maybe the helmet lets it survive the truck for a secret true ending, or maybe the truck still wins. Your call.
- **The eggs hatch** after a few clears, and you play as a chick.
- **A shareable death card** for social media ("Đã thành gà luộc 47 lần").

## Open questions

Seven decisions to make before the prototype. The first two change the plan the most.

- [ ] **Rounds:** hand-built (recommended) or random obstacles? A: hand-built
- [ ] **Art:** drawn by you, by a friend, or placeholder packs first? A: place-holder
- [ ] **Language:** Vietnamese, English, or both? Voice lines stay Vietnamese either way. A:  English
- [ ] **Goal:** a fun portfolio project, or built to go viral? A: Fun.
