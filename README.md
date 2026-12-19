# Saltwind — island air courier

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/yipchiuwong/makefun-flight-game-1219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/yipchiuwong/makefun-flight-game-1219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

An original browser flight game: fly the Skimmer LK-3, a high-wing bush plane, round the Vellmar
Isles. Thread ring courses, drop mail on a lighthouse rock, race the dusk through a mountain
saddle and bring a damaged aircraft down through a squall on the last of its fuel. Every sortie
ends in a scored landing.

Plain static files, no build step and no network request: a hand-written WebGL2 renderer, a 2D
canvas HUD and procedural WebAudio sound. Entered in make.fun's *best flight game* bounty.

![Cover: chase view at golden hour, lined up on gate 7](screenshots/1-cover.jpg)

## Features

- **Chase and cockpit views.** The chase camera trails on a damped spring and never dips below
  the ground; the cockpit has five backlit round gauges (airspeed, attitude, altimeter, heading,
  vertical speed), fuel and RPM gauges, a digital SPD / ALT / HDG strip and annunciator lamps.
- **A flight model that rewards discipline.** Lift with a stall break and wing drop, induced and
  flap drag, thrust that fades with speed, control authority that grows with airspeed, weathervane
  and dihedral stability, and tricycle-gear ground handling with brakes and nosewheel steering.
- **Five missions with different goals.** Ring course (Harbor Gates), cargo drop with a parachute
  crate (Lighthouse Mail), timed gate run (Ridge Run), storm diversion on low fuel with a coughing
  engine (Squall Divert) and a free flight.
- **Fuel and damage that make decisions.** Fuel burns with throttle; the engine, both wings, the
  tail and the gear each take damage (overspeed, over-g, hard landings, tail strikes, lightning)
  and each changes how the aircraft flies: less thrust and an oil leak, a roll pull, more drag,
  weaker brakes.
- **Scored landings and readable crashes.** Each touchdown is judged on sink rate, centreline
  offset, touchdown point and rollout; a crash names what happened (hard impact, cartwheel,
  ditched in the sea, wingtip strike, structural failure). The debrief shows the grade, the
  numbers and the next mission; the hangar board keeps your best grade per mission.
- **One look.** A faceted low-poly archipelago (beaches, meadows, forest, rock, a volcano),
  runways with painted markings and approach lights, a lighthouse, hangars and a village, an
  animated sea, soft clouds and four atmospheres: golden afternoon, blue dusk, squall, clear noon.
- **Procedural sound.** Engine note following RPM, wind rush, rain, stall horn, chimes, tyre
  chirps, thunder and the crash, all synthesised.

## Controls

| Key / mouse | Action |
|---|---|
| W / S or ↑ / ↓ | Pitch down / up |
| A / D or ← / → | Roll left / right |
| Q / E | Rudder, nosewheel steering on the ground |
| R / F, mouse wheel | Throttle up / down |
| V | Flaps (up, 1, 2) |
| B | Brakes |
| Space | Drop cargo |
| C | Chase / cockpit view |
| Left-drag | Mouse yoke |
| Right-drag | Look around |
| P / Esc | Pause / menu · T restart · M mute |

In the hangar menu: ↑ / ↓ or 1–5 to choose a mission, Enter or click to fly.

## Run it

Node.js 22.18 or later, nothing to install:

```bash
node serve.ts
```

then open http://localhost:8080 in desktop Chrome. Any static server for `game/` works too.

Hand-in output (what the grader runs):

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are taken from the running game (`node serve.ts` running in another terminal):

```bash
node tools/shoot.ts
```

It opens each `?shot=` scene listed in `shots.json` in headless Chrome. Each scene starts a real
mission and plays it forward with the game's own simulation; the landing is flown down to the
runway by the same flight model.

## Source layout (`game/src/`)

| File | Job |
|---|---|
| `main.js` | Boot, fixed-step 120 Hz loop, mode switching, particles, warnings |
| `flightModel.js` | Aerodynamics, engine, rotation, ground roll |
| `missions.js` | Mission definitions, rings, cargo drop, debrief scoring |
| `landing.js` | Touchdown verdicts and the landing grade |
| `fuelDamage.js` | Fuel burn, damage per part and its effects |
| `weather.js` | Atmospheres, wind, turbulence, storm cells, clouds |
| `terrain.js` | Archipelago height field, runways, trees and buildings |
| `renderer.js` / `shaders.js` / `meshes.js` | WebGL2 passes, GLSL, geometry |
| `camera.js` | Chase and cockpit cameras |
| `hud.js` / `cockpit.js` / `screens.js` | HUD, instrument panel, menu and debrief |
| `input.js` / `audio.js` / `campaign.js` | Keyboard and mouse, WebAudio, saved career |
| `shots.js` | The `?shot=` screenshot scenes |
| `mathx.js` | Vectors, quaternions, matrices, noise |

## 中文说明

原创浏览器飞行游戏《Saltwind》：驾驶上单翼丛林飞机在群岛上空飞行，有追尾和座舱两种视角、
五种不同目标的任务（穿环、投递邮包、限时穿越、风暴备降、自由飞行）、油量与分部位损伤、
接地评分和坠毁原因、程序生成音效。运行 `node serve.ts` 后用桌面 Chrome 打开
http://localhost:8080 即可游玩，全程离线、无需构建。

## License

MIT, see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
