[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/AllisonMuse/flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/AllisonMuse/flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

# Skyline Courier 3D — Island Airlift

A true-3D bush-pilot game, hand-written WebGL (no libraries, no network).
Fly the little red Kestrel across a seven-island chain — through glowing
ring gates, over volcanoes and karst cliffs, down onto lit runways and a
carrier deck — while the mail, the medicine and the mangoes wait on the
ground.

## Play

Serve `game/` with any static server and open `game/index.html` in a desktop
browser (or `node serve.ts` and open http://localhost:8080). Everything runs
offline: no network request, no build step.

- **Arrows** fly the plane (up/down pitch, left/right bank and turn)
- **Shift / Ctrl** throttle up / down · **Space** boost
- **F** flaps · **G** landing gear · **C** chase / cockpit camera
- **P** pause · **M** mute · drag the mouse to steer

## The campaign

Seven sorties, one for each island and one for each mood of the sky:

1. **First Mail** (dawn) — five harbour rings, land on Lenta Field
2. **Medicine Run** (day) — ridge rings, then drop the cold-box over the clinic
3. **Mango Express** (day) — six rings against a 3:30 par time
4. **Storm Crossing** (storm) — low rings through gusts to Wai
5. **Canyon Run** (sunset) — six low rings through the Sero canyon
6. **Night Freight** (night) — four rings in the dark, a lit landing
7. **The Long Haul** (sunset) — rings over every island, a drop on Wai, and a carrier landing

Four regulars radio you along the way — Postmaster Ibo, Dr. Lila, Auntie
Mara and Old Tano — and **Endless Skies** keeps the rings coming after the
campaign, with the wind rising every ten rings.

## Depth

- **Fuel and damage are decisions**: rings top up a little fuel, boosting
  burns it fast, hard landings cost hull, ditching in the sea costs more.
- **Hangar refits** (5 tracks, 3 levels each, bought with stars): engine,
  long-range tank, toughened airframe, nav suite (wider ring magnet, longer
  radar), STOL kit.
- **12 feats**: dead-centre rings, three-star sorties, a carrier landing, a
  feather-soft touchdown, 220 kt, 20 endless rings, and more.
- **The HUD is the real thing**: heading tape, speed and altitude tapes,
  attitude indicator, THR/FUEL/HULL/EGT bars, a TAC radar, a next-ring
  marker with distance, stall and low-fuel warnings, and radio chatter.

## How it is built

`game/src/` is one clear job per file, all original code:

- `webgl.js` — the renderer: shaders, matrices, a vertex-colour geometry builder
- `world.js` — the island chain: terrain, ocean, runways, town, volcano, carrier, clouds
- `aircraft.js` — the Kestrel, built from boxes and wedges
- `flight.js` — the arcade flight model (pure math, no DOM — the same code flies the game, the autopilot and the test harness)
- `missions.js` — sortie state machine, scoring, stars, endless mode
- `hud.js` — heading/speed/altitude tapes, attitude, radar, warnings
- `autopilot.js` — flies rings and lands on runways (used by the screenshots and the sim test)
- `input.js`, `audio.js` (synthesised engine and wind, no audio files), `upgrades.js` (save, refits, feats), `config.js`, `shots.js`, `random.js`

Screenshots are deterministic scenes (`?shot=start|play|hangar|end`), and a
Node harness (`sim-test.mjs`, repo root) proves all seven sorties are
completable by the autopilot.

## Bounty

Built for the make.fun bounty [best-flight-game-20261126-0057](https://make.fun/bounty/best-flight-game-20261126-0057) ($500, top 50 paid).
