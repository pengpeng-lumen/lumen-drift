# Lumen Drift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/pengpeng-lumen/lumen-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/pengpeng-lumen/lumen-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A complete, original space exploration game that plays offline in a desktop
browser from its own files. Pilot the survey ship **SS Lumen** across one star
system, survey six worlds, and bring her home before the fuel — or the hull —
runs out.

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
| M | System map |
| P | Pause |
| R | Restart |

## The run

- **Win:** survey all six worlds — Keth-2, Vela-3, Iro-4, Nym-5, Tal-6,
  Ossa-7 — then dock at the home station.
- **Lose:** hull 0% (asteroid strikes, solar flares) or fuel 0% adrift away
  from the station. Dock at the station to refuel and patch the hull.
- **Resources:** each survey banks Metal, Crystal and Bio-samples, and every
  discovery lands in the log on the right of the screen.
- **Hazards:** an asteroid belt between Nym-5 and Tal-6, and solar flares on
  a ~55 s cycle — shelter within 300 of the sun while one burns.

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
