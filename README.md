# The Rust Tide

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/pengpeng-lumen/lumen-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/pengpeng-lumen/lumen-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

A complete, original space exploration game that plays offline in a desktop
browser from its own files, drawn entirely in code in a **realistic** style:
radial-lit planets with terminators and cloud wisps, a detailed survey ship
(panel seams, glass canopy, sensor dishes, radiators, engine nozzles),
realistic crew portraits, soft layered nebulae, and dark glass/metal UI.
Pilot the survey ship **SS Rust Tide** across one busy star system,
recover the nine **Echoes** of the First Crew, survey twenty worlds,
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
| G | Plant the Chart Relay on a fully surveyed world (50 credits) — it grows into a colony |
| J | Drop a named beacon at the ship (up to 3: WAYPOINT / ECHO MARK / SAFE HARBOUR) |
| Y | Route power: ENGINE (+12% thrust) / SHIELD (damage halved) / SCANNER (15% faster scans) |
| O | Cycle drone formation: WEDGE / RING / LINE |
| Q | Refine at the station (raw resources into better ones) |
| Z | Salvage a wreck for a blueprint module |
| I | Tech tree (6 researchable nodes) |
| L | Captain's logbook: priced log entries and 8 medals |
| H | How to Play (from the title screen; any key or click closes it) |
| T | Station market & rooms while docked |
| 1-7 | Sell a resource in the market, or buy a station upgrade |
| 1-3 | Choose in an event, or pick a card in a draft |
| 1-2 | Choose in an anomaly card |
| 1-6 | Research a tech node (when the tech tree is open) |
| 1-5 | Play a card from your hand (in flight or in a card encounter) |
| X | End your turn in a card encounter |
| 0 | Flee a card encounter (-6 hull, -10 fuel, Guild standing -3) |
| C | Card collection view (all 30 cards, owned / not yet found) |
| B | Remove a card at the station card smith (30 credits) |
| N | Upgrade a card at the station card smith (40 credits) |
| U | Mute / unmute music and sound |
| V | Cycle volume (30% / 60% / 100%) |
| M | System map (with return circle, Echoes, comet, mines, wrecks, prices) |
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
- **The deck (roguelike):** every run starts with a fresh 10-card deck
  (Ion Kick, Long Lens, Harpoon, Aegis Weave, Patchwork, Barter Chip,
  Chart Sense, Spore Bloom and more). You draw 5 cards a turn with 3 energy;
  played cards go to discard, the deck reshuffles when it runs out. After
  every 2 surveys — and after winning a card encounter — draft 1 of 3 new
  cards (30 cards in all: 12 common, 12 uncommon, 6 rare), each with its
  own code-drawn icon. At the station card smith, remove a card for 30
  credits or upgrade one for 40 (upgraded cards hit 50% harder). Crew each
  deal a signature card: Ilya's Chart Sense, Bex's Patchwork, Mara's
  Spore Bloom. Synergies: a Scan card makes the next Strike +6; a Shield
  makes the next Repair +6.
- **Card encounters:** pirates, storms and the Void Marauder are fought
  card by card, not by pressing 1/2 — Rust Corsair (4 surveys), Storm
  Herald (10 surveys) and the elite Void Marauder (16 surveys), each with
  HP, attack / brace intents and a victory draft. Fleeing costs hull and
  fuel. Losing a run ends it with a run summary; the best run (score,
  worlds, Echoes, deck size) is kept on the title screen, and three
  starter cards unlock as you play: Lantern Bee (10 worlds in one run),
  Echo Ear (5 Echoes) and Void Lance (score 8000).
- **Level-up drafts:** every 2 surveys, pick 1 of 3 cards from the 30-card
  pool — Twin Surveyor, Lantern Bees (escort drones), Shield Coil, Lucky
  Scoop and twenty-six more.
- **Job board:** five jobs with rewards — ferry the chart-scribe to
  Halcyon-12, salvage 40 metal, chart the outer ring (Brine-16, Fable-17,
  Hush-21), and two timed passenger ferries: the ore inspector to Keth-2
  by Sol 25 and the seed keeper to Mire-11 by Sol 35.
- **Events:** at 3, 6, 9, 12 and 15 surveys — the Silent Choir, a stowaway
  with a hand-drawn chart, a ghost signal in your own call-sign, Comet Moth
  and a warm seed vault — each offers two choices (keys 1 / 2).
- **Anomalies:** six worlds hide a strange signal (Vela-3, Nym-5, Sable-9,
  Onyx-14, Lumen-15, Ember-20). Surveying one opens a 2-choice anomaly
  card — study it for +2 discoveries, or bypass it safely for +1.
- **Chart Relay colony:** plant one lit relay (G, 50 credits) on any fully
  surveyed world. It grows into a colony — one level every 2 sols, up to
  Lv 3 — and pays +15 credits per level every Sol, with lit domes on the
  planet's rim, a map marker and 200 score.
- **Scan fragments:** every survey banks a chart fragment; three fragments
  fit together and open a free card draft — even if an event or draft panel
  was in the way, the draft waits and opens when the panel closes.
  The SALVAGE RIG blueprint banks one extra fragment per survey.
- **Tech tree:** six researchable nodes at the station (I, keys 1-6) —
  Deep Scanner (scans 15% faster), Ion Drive (+12% thrust), Shield Mesh
  (hull damage -25%), Cargo Racks (sell prices +15%), Echo Array (+1
  discovery per survey) and Field Medbay (crew +1 XP per survey). Each
  costs credits plus one resource.
- **Refinery:** three 2-step recipes at the station (Q) — metal into
  alloy, crystal into data, bio into fuel — cycling in turn.
- **The Charters' Guild:** one neutral guild, one standing number. Jobs,
  ferries and sales raise it; fleeing a fight lowers it. Higher standing
  pays better sell prices (up to +20%).
- **Wreck salvage:** three dead ships adrift (Kestrel, Meridian, Halcyon
  Dawn), each holding one blueprint module — fly close and press Z. The
  modules are real passives: +1 fragment per survey, hull max +20, scan
  range +15%.
- **Named discoveries and per-world prices:** the first survey of a world
  names it ("Keth-2 'Ember Dunes'") and its best resource becomes the
  best price in the system, paying ×1.8.
- **Drone formations:** the Lantern Bee escort drones fly in formation —
  WEDGE, RING or LINE (O) — and still clear asteroids that come too close.
- **Crew needs:** Rest and Rations drain 2 per Sol; a need under 30 halves
  that crew member's bonus. Docking at the station restores them.
- **Captain's logbook and medals:** L opens the logbook — every log entry
  with its price, plus 8 medals to earn (First Light, Cartographer, Echo
  Hunter, Comet Chaser, Card Shark, Bounty Hunter, Colonist, Master
  Surveyor).
- **Title screen:** a real logo scene — a giant ringed planet, the detailed
  ship crossing it, a gold LUMEN DRIFT title treatment, and two buttons.
  The tutorial lives on its own screen (H / HOW TO PLAY) and never covers
  the title again.
- **Named beacons:** drop up to three named beacons (J) at the ship's
  position — WAYPOINT, ECHO MARK, SAFE HARBOUR — marked on the system map
  and in flight so you can find your way back to a good spot.
- **Power routing:** one key (Y) cycles the ship's power between ENGINE
  (+12% thrust), SHIELD (damage halved outside combat) and SCANNER (15%
  faster scans). The HUD strip shows the current route.
- **Survey streak:** consecutive surveys without docking pay +5 credits
  each on top — the streak resets when you dock, so long runs out pay best.
- **Near miss:** an asteroid grazing the hull without hitting pays +25
  credits, once per pass.
- **MOTH RUN:** when the Comet Moth event opens, a timed chase starts —
  catch the comet before the window closes for a +150 credit bonus, shown
  as a big gold banner with a live countdown.
- **CHART CLOCK:** the Sol 48 deadline is a big gold clock across the top
  of the screen, not small print. Every discovery in the log leads with its
  credit price, and Ilya — the navigator — has a large realistic portrait
  panel in the flight view: shaded face, uniform, rank stripe, mood and
  her Rest need.
- **Comet Moth:** a fast comet on a wide orbit, surveyable once for ice and
  data. Drift mines and two asteroid belts guard the lanes, and solar
  flares burn on a ~55 s cycle — shelter within 300 of the sun.
- **A living system:** the sky is busy — civilian liners, freighters,
  warships and patrol craft cross on their own routes, meteors streak past,
  and the map is full of labelled bodies: SOL with its halo and granulation,
  the binary companion TWIN SUN, the gas giant Ossa-7 with its amber bands
  and Great Spot, ringed worlds, a moon (TIDE), a dwarf planet (PEBBLE-1) and
  a derelict hulk (THE LONG NIGHT) — the last three are bonus surveys, not
  part of the 20-world Chart. Two hazards wait out there: the black hole
  VOID MAW, whose pull drags the ship and whose edge burns the hull, and the
  pulsar LANTERN STAR, whose sweeping beams burn anything standing in the
  light. Traffic is scenery only and never collides; your ship is the
  detailed survey vessel with the gold YOU ring.

## Files

- `game/index.html` — the page; `game/src/` — the game, split by job:
  `config.js` (tuning + system layout), `random.js` (seeded RNG),
  `world.js` (state + rules, no DOM), `render.js` (all Canvas drawing),
  `input.js` (keyboard + mouse), `audio.js` (synthesised WebAudio beeps),
  `shots.js` (staged scenes for screenshots), `main.js` (boot + loop),
  and the v6 system modules: `colony.js` (relay colony), `refinery.js`,
  `tech.js` (tech tree), `guild.js` (Guild standing), `salvage.js`
  (wreck blueprints), `logbook.js` (medals).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game's own code (`?shot=…`).
- `shots.json` — which staged scene each screenshot is.

## Music and sound

Music loops (title, flight, combat) are by Kevin MacLeod (incompetech.com),
licensed CC-BY 4.0, bundled as local files under `game/audio/` — the game
still plays fully offline. Full credits: `game/src/AUDIO-CREDITS.md`.
Sound effects are synthesised at runtime with WebAudio. Music starts only
after a user gesture; U mutes, V cycles the volume.

## Visual effects

Every event, mechanism and trigger has a code-drawn Canvas 2D effect:
thrust flame and particles, scan rings, survey bursts with floating gains,
card-play glow and fly-out, draft flip and glow, combat flashes, screen
shake and damage numbers, shield rings, hull-damage red flashes, solar
flare washes, asteroid debris, event panel flashes, job-completion gold
bursts, crew level-up star bursts, station upgrade sparkles, market coin
sparkles, Echo light bursts, win confetti, lose fade, and a pulsing
low-fuel / low-hull warning border. Effects are capped (400 particles,
12 rings, 24 floating texts) and frozen in staged screenshot renders.

## Entry

Built for the make.fun bounty **“Make the best space exploration game”**
($175 USDC, 2026-12-04 → 2026-12-07). Run the hand-in program with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

It must write the same bytes on a second run.
