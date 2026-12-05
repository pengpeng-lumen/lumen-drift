# Lumen Drift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/pengpeng-lumen/lumen-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/pengpeng-lumen/lumen-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A complete, original space exploration game that plays offline in a desktop
browser from its own files. Pilot the survey ship **SS Lumen** across one star
system, recover the nine **Echoes** of the First Crew, survey twenty worlds,
and bring the First Chart home before Sol 48 runs out.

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
| F | Fire the pulse (once per run — clears nearby hazards) |
| T | Station market & rooms while docked |
| 1-7 | Sell a resource in the market, or buy a station upgrade |
| 1-3 | Choose in an event, or pick a level-up card |
| M | System map (with return circle, Echoes, comet, mines, prices) |
| P | Pause |
| R | Restart |

## The run

- **Win:** recover all nine Echoes (Vela-3, Iro-4, Tal-6, Ossa-7, Pyra-8,
  Halcyon-12, Fable-17, Kite-19, Hush-21), survey all twenty worlds, then
  dock at the home station before Sol 48 — the First Chart is replayed.
- **Lose:** hull 0% (asteroid strikes, drift mines, solar flares, event
  choices), fuel 0% adrift away from the station, or the Sol 48 deadline.
  Dock at the station to refuel and patch the hull.
- **The First Chart:** forty years ago the First Crew charted this system
  and never came home. Their voice-logs — the Echoes — are scattered on nine
  worlds; each one is a clue, a line of their story, and a step toward home.
  The log's clue web tracks which Echoes are still open.
- **Resources:** each survey banks seven resources — Metal, Crystal, Bio,
  Gas, Alloy, Data and Ice — plus credits and discoveries, and every
  discovery lands in the log. Prices drift every Sol; sell where it pays.
- **Crew:** Ilya (navigator), Bex (engineer) and Mara (botanist) fly with
  you. Each survey earns the specialist XP; levels make scans faster, the
  hull mend itself, and bio yields grow. Their mood faces show how the run
  is going — low hull or fuel drags them down.
- **Station rooms:** the home station is four rooms — Dock, Lab, Workshop
  and Medbay, two levels each. The crew assigned to a room doubles its
  effect once they reach level 1.
- **Level-up drafts:** every 2 surveys, pick 1 of 3 cards — Twin Surveyor,
  Lantern Bees (escort drones), Shield Coil, Lucky Scoop and five more.
- **Job board:** three jobs with rewards — ferry the chart-scribe to
  Halcyon-12, salvage 40 metal, chart the outer ring (Brine-16, Fable-17,
  Hush-21).
- **Events:** at 3, 6, 9, 12 and 15 surveys — the Silent Choir, a stowaway
  with a hand-drawn chart, a ghost signal in your own call-sign, Comet Moth
  and a warm seed vault — each offers two choices (keys 1 / 2).
- **Comet Moth:** a fast comet on a wide orbit, surveyable once for ice and
  data. Drift mines and two asteroid belts guard the lanes, and solar
  flares burn on a ~55 s cycle — shelter within 300 of the sun.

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
