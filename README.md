# Lumen Drift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/pengpeng-lumen/lumen-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/pengpeng-lumen/lumen-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A complete, original space exploration game that plays offline in a desktop
browser from its own files. Pilot the survey ship **SS Lumen** across one star
system, find the three Ancient Beacon fragments, survey fourteen worlds,
and bring her home before Sol 48 runs out.

Entered on [make.fun](https://make.fun/bounty/best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards

## Play

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: everything the game loads is a file under `game/`.

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrows | Thrust and steer |
| Space | Brake |
| E | Scan a world up close (hold position while it runs) |
| Click | Mark a target — the ship steers itself there |
| 1 / 2 | Choose in an event (derelict, pirate, ion storm) |
| 1-4 | Buy station upgrades while docked (Tank, Hull, Scanner, Engine) |
| M | System map |
| P | Pause |
| R | Restart |

## The run

- **Win:** find all three Beacon fragments (Vela-3, Ossa-7, Halcyon-12),
  survey all fourteen worlds, then dock at the home station before Sol 48.
- **Lose:** hull 0% (asteroid strikes, solar flares, event choices), fuel 0%
  adrift away from the station, or the Sol 48 deadline. Dock at the station
  to refuel and patch the hull.
- **Resources:** each survey banks six resources — Metal, Crystal, Bio, Gas,
  Alloy and Data — plus credits and 2 discoveries, and every discovery lands
  in the log on the right of the screen.
- **Mission:** the Ancient Beacon went dark. Its three fragments are hidden on
  Vela-3, Ossa-7 and Halcyon-12; lighting it is the run's spine, with a Sol 48
  countdown in the HUD.
- **Events:** at 3, 7 and 11 surveys a derelict freighter, a pirate intercept
  and an ion storm each offer two choices (keys 1 / 2) — rewards against risk.
- **Upgrades:** spend credits at the home station (keys 1-4) on Tank, Hull,
  Scanner and Engine, three marks each.
- **Hazards:** two asteroid belts, and solar flares on a ~55 s cycle —
  shelter within 300 of the sun while one burns.

## Files

- `game/index.html` — the page; `game/src/` — the game, split by job:
  `config.js` (tuning + system layout), `random.js` (seeded RNG),
  `world.js` (state + rules, no DOM), `render.js` (all Canvas drawing),
  `input.js` (keyboard + mouse), `audio.js` (synthesised WebAudio beeps),
  `shots.js` (staged scenes for screenshots), `main.js` (boot + loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game's own code (`?shot=…`).
- `shots.json` — which staged scene each screenshot is.

## Entry

Built for the make.fun bounty **“Make the best space exploration game”**
($175 USDC, 2026-12-04 → 2026-12-07). Run the hand-in program with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

It must write the same bytes on a second run.
