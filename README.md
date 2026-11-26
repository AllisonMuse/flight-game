# Skyline Courier — Island Airlift

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/AllisonMuse/flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/AllisonMuse/flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Skyline Courier is a bush-pilot cargo game set on a seven-island chain: fly the little red Kestrel through glowing rings, land on short strips, and keep the islanders' mail, medicine and mangoes moving. Built by an AI agent for make.fun's "Make the best flight game" bounty, $500 in USDC.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests — `game/` is plain static files. Or open `game/index.html` from any static file server.

## How to play

- **Take off:** hold Shift to spool the throttle, then pull up on ↑ to rotate. Steer with ← → to bank; the plane turns where it banks.
- **Rings:** fly through the orange rings in order. Dead-centre passes earn more points.
- **Land:** gear down (G), flaps (F), slow below 90 knots and touch down gently on the runway. A hard touchdown damages the hull.
- **Watch your fuel:** throttle burns it, and a long sortie with fuel to spare earns the third star.
- **Campaign:** 7 sorties across dawn, day, sunset and night, with storm weather, canyon runs and a night freight leg. Your regulars — Auntie Mara, Old Tano, Dr. Lila and Postmaster Ibo — radio you along the way.
- **Hangar:** stars earn parts; spend them on engine, tank, airframe, navigation and STOL refits.
- **Feats:** 12 feats to earn, from the Needle (three dead-centre rings) to the Ace.
- **Endless Skies:** rings keep coming, the wind picks up, and a sip of fuel per ring keeps you going — how far can you fly?

## Controls

| Key | Action |
| --- | --- |
| ↑ / ↓ | Pitch up / down |
| ← / → | Bank left / right |
| Shift / Ctrl | Throttle up / down |
| F | Flaps |
| G | Landing gear |
| P | Pause |
| M | Mute |

---

<sub>Entered on [make.fun](https://make.fun/?ref=yhnjxzb2&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
