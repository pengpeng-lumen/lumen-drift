// Lumen Drift v3 — the world: state, physics and rules. No DOM here, so the
// same module runs in the browser and under Node for logic tests.
// A run: launch from the home station, recover the nine Echoes of the First
// Crew, survey all twenty worlds, and bring the First Chart home before
// Sol 48. Lose: hull 0 (asteroids, mines, solar flares, events), fuel 0
// adrift, or the deadline.

import {
  ASTEROID_BELT_INNER, ASTEROID_BELT_OUTER, ASTEROID_COUNT,
  ASTEROID_BELT2_INNER, ASTEROID_BELT2_OUTER, ASTEROID2_COUNT,
  ASTEROID_HIT_COOLDOWN, ASTEROID_HIT_DAMAGE, BLACKHOLE, METEORS, PULSAR,
  SCANNABLES, TRAFFIC, TWIN_ORBIT,
  BEACON_MAX, BEACON_NAMES, FRAGMENTS_PER_DRAFT, MOTH_RUN_REWARD,
  MOTH_RUN_WINDOW, NEAR_MISS_RANGE, NEAR_MISS_REWARD, POWER_ROUTES,
  RELAY_COST, RELAY_TRICKLE, STREAK_BONUS,
  CARD_SMITH_REMOVE_COST, CARD_SMITH_UPGRADE_COST,
  COMET_ORBIT, COMET_SIZE, COMET_YIELD, CREW_MAX_LEVEL, CREW_XP_PER_LEVEL,
  DISCOVERIES_MAX, ENCOUNTERS, ENCOUNTER_ENERGY, ENCOUNTER_HAND_SIZE,
  ECHO_SHARDS_NEEDED, JOBS,
  EVENTS, FLARE_ACTIVE_TIME, FLARE_CYCLE, FLARE_DAMAGE, FLARE_FIRST_AT,
  FLARE_SHIELD_RANGE, FLARE_WARN_TIME, MARKET_BASE, MINE_COUNT,
  MINE_DAMAGE, MINE_TRIGGER_RANGE, RESOURCES,
  FUEL_BRAKE_DRAIN, FUEL_MAX, FUEL_THRUST_DRAIN,
  ANOMALIES, BLUEPRINTS, DISCOVERY_EPITHETS, DRONE_FORMATIONS, WRECKS,
  HULL_MAX, LIVERIES, PLANETS, REFUEL_RATE, REPAIR_RATE,
  SCAN_FUEL_COST, SCAN_RANGE_PAD, SCAN_TIME, SOL_SECONDS,
  SHIP_DRAG, SHIP_MAX_SPEED, SHIP_RADIUS, SHIP_THRUST, SHIP_TURN,
  STATION_DOCK_RANGE, STATION_ORBIT, SUN_RADIUS, UPGRADES, UPGRADE_MAX_LEVEL,
  formatTime, formatYield, yieldTotal,
  // v8: eat-to-grow, shipyard, warp gates, rescue pods, pet, black market.
  SIZE_TIERS, PREY_TYPES, PREY_MAX, PREY_SPAWN_EVERY,
  EAT_FUEL_COST, EAT_HULL_GAIN, TIER_UP_BONUS, PATROL_FIGHTBACK_DAMAGE,
  SHIP_PARTS, SHIP_PART_SLOTS, ESCAPE_POD_COST,
  WARP_GATES, WARP_RADIUS, WARP_FUEL_COST, WARP_COOLDOWN,
  RESCUE_REWARD, RESCUE_FIRST_AT, RESCUE_RESPAWN, RESCUE_POD_LIFE,
  PET_NAME, PET_SCOOP_EVERY, TRADER, TRADER_RANGE,
  BLACK_MARKET_CARD_COST, BLACK_MARKET_ALLOY_COST,
  // v9: ship combat — guns, pirates, shield, kill streaks, bounty board.
  WEAPONS, BOUNTY_BOARD, SHIELD_MAX, SHIELD_RECHARGE,
  SHIELD_RECHARGE_SHIELD_ROUTE, SHIELD_RECHARGE_DELAY,
  PIRATE_SHOT_SPEED, PIRATE_SHOT_DAMAGE, PIRATE_SHOT_RANGE,
  PIRATE_FIRE_EVERY, PIRATE_FLEE_HP, PIRATE_CHASE_RANGE,
  KILL_STREAK_WINDOW, STREAK_BONUS_3, STREAK_BONUS_5,
} from './config.js';
import { weaponDef, weaponName, nearestCombatTarget, aimAngle, bountyProgress, bountiesDone, preyHitRadius } from './combat.js';
import { shipScale, shipSizeValue, shipRadius, sizeTierName, weatherOf, weatherScanMult, preyDef, preyRadius, canEat, preyTooBig } from './prey.js';
import { customHullBonus, customThrustMult, customFuelMult, customTurnMult, partsOwnedCount, partById, partOptions } from './custom.js';
import { mulberry32, range } from './random.js';
import {
  CARDS, STARTING_DECK, UNLOCKS, cardById, collectionCounts,
  synergyBonus, upgradedPower,
} from './cards.js';
import { colonyIncome, tickColony } from './colony.js';
import { refineAtStation as refineModule } from './refinery.js';
import {
  buyTech as buyTechModule, techDamageMult, techDiscoveryBonus,
  techScanMult, techSellMult, techThrustMult, techXpBonus,
} from './tech.js';
import { addGuildRep, guildSellMult } from './guild.js';
import { salvageWreck as salvageModule } from './salvage.js';
import { computeMedals, medalCount } from './logbook.js';
import { diffDamageMult, diffDeadlineSols, diffFuelMult, difficultyDef } from './difficulty.js';
import { checkDaily, dailyContractFor } from './daily.js';

export const PHASES = ['title', 'playing', 'map', 'paused', 'won', 'lost'];

export function fuelMax(world) {
  return FUEL_MAX + 25 * (world.upgrades.tank || 0) + 15 * (world.mods?.fuel || 0);
}
export function hullMax(world) {
  return HULL_MAX + 25 * (world.upgrades.hull || 0) + 15 * (world.mods?.hull || 0)
    + ((world.blueprints || []).includes('reinforced-hull') ? 20 : 0)
    + customHullBonus(world) + 10 * (world.sizeTier ?? 0); // v8: armored plate + growth
}
export function scanTime(world) {
  let t = SCAN_TIME * Math.pow(0.8, world.upgrades.scanner || 0)
    * Math.pow(0.9, crewLevel(world, 'ilya') * moodMult(world, 'ilya'))
    * Math.pow(0.85, world.mods?.scan || 0)
    * techScanMult(world);
  if (roomDoubled(world, 'lab', 'ilya')) t *= 0.9;
  if (world.powerRoute === 'SCANNER') t *= 0.85; // power routed to the scanner
  if (world.scan?.planet) t *= weatherScanMult(world.scan.planet); // v8: storm/dust skies scan slower
  return t;
}
export function thrustPower(world) {
  let p = SHIP_THRUST * (1 + 0.15 * (world.upgrades.engine || 0))
    * (1 + 0.1 * (world.mods?.thrust || 0))
    * techThrustMult(world)
    * customThrustMult(world); // v8: sleek frame / swept wings / plasma drive
  if (roomDoubled(world, 'workshop', 'bex')) p *= 1.15;
  if (world.powerRoute === 'ENGINE') p *= 1.12; // power routed to the engines
  return p;
}
export function solOf(world) {
  return Math.floor(world.time / SOL_SECONDS) + 1;
}
export function crewLevel(world, key) {
  return Math.min(CREW_MAX_LEVEL, Math.floor((world.crew[key]?.xp || 0) / CREW_XP_PER_LEVEL));
}
export function crewLevelTotal(world) {
  return crewLevel(world, 'ilya') + crewLevel(world, 'bex') + crewLevel(world, 'mara');
}
// Market price for one unit of a resource this sol: drifts +/-30% by sol,
// plus the Guild standing bonus, the Cargo Racks tech, and the best-price
// boost from the last surveyed world's economy (per-world prices).
export function marketPrice(world, key) {
  const sol = solOf(world);
  const drift = 1 + 0.3 * Math.sin(sol * 1.7 + key.length * 2.3);
  const cargoBonus = 1 + 0.15 * (world.upgrades.cargo || 0);
  const boost = world.priceBoost?.key === key ? world.priceBoost.mult : 1;
  return Math.max(1, Math.round(MARKET_BASE[key] * drift * cargoBonus * techSellMult(world) * guildSellMult(world) * boost));
}
export function upgradeCost(world, def, level) {
  const bexOff = 1 - 0.1 * crewLevel(world, 'bex');
  return Math.max(10, Math.round(def.costs[level] * bexOff));
}
export function scanRange(world) {
  return SCAN_RANGE_PAD * (1 + 0.2 * (world.upgrades.lens || 0))
    * (1 + 0.2 * (world.mods?.range || 0))
    * ((world.blueprints || []).includes('survey-array') ? 1.15 : 1);
}
// Crew mood: 0 low, 1 steady, 2 bright. Driven by hull, fuel and rest.
export function crewMood(world, key) {
  if (world.ship.hull < 30 || world.ship.fuel < 20) return 0;
  if (crewLevel(world, key) >= 2 && world.ship.hull >= 60) return 2;
  return 1;
}
export function moodCause(world) {
  if (world.ship.hull < 30) return 'hull low';
  if (world.ship.fuel < 20) return 'fuel low';
  if (nearStation(world)) return 'rested';
  return 'all well';
}
export function moodMult(world, key) {
  const m = crewMood(world, key);
  let mult = m === 0 ? 0.5 : m === 2 ? 1.5 : 1;
  // Crew needs (Space Haven-style): a need under 30 halves the bonus.
  if ((world.needs?.[key]?.value ?? 100) < 30) mult *= 0.5;
  return mult;
}
// Station rooms: Dock (tank+hull), Lab (scanner+lens), Workshop (engine+cargo),
// Medbay (crew rest). Room level = highest upgrade level inside it.
// A room's assigned crew (Ilya->Lab, Bex->Workshop, Mara->Medbay) doubles its
// effect once that crew member has reached level 1.
export function roomLevel(world, room) {
  const u = world.upgrades;
  if (room === 'dock') return Math.max(u.tank || 0, u.hull || 0);
  if (room === 'lab') return Math.max(u.scanner || 0, u.lens || 0);
  if (room === 'workshop') return Math.max(u.engine || 0, u.cargo || 0);
  if (room === 'medbay') return u.medbay || 0;
  return 0;
}
export function roomDoubled(world, room, crewKey) {
  return roomLevel(world, room) >= 1 && crewLevel(world, crewKey) >= 1;
}
export function scoreOf(world) {
  return world.surveyedCount * 100 + world.discoveries * 25
    + world.credits + world.echoShards * 500 + crewLevelTotal(world) * 100
    + (world.comet.surveyed ? 300 : 0)
    + (world.scannables?.filter((b) => b.surveyed).length ?? 0) * 100
    + (world.cards?.played ?? 0) * 10 + (world.cards?.encountersWon ?? 0) * 200
    + (world.cards?.deck.length ?? 0) * 5
    + (world.relay ? 200 : 0) + (world.colony?.level ?? 0) * 100
    + (world.blueprints?.length ?? 0) * 100 + (world.techOwned?.length ?? 0) * 75
    + (world.guildRep ?? 0) + medalCount(world) * 50
    + (world.beacons?.length ?? 0) * 50
    + (world.mothCaught ? 150 : 0) + (world.streak ?? 0) * 5
    + (world.eaten ?? 0) * 50 + (world.sizeTier ?? 0) * 150 // v8: growth pays
    + (world.bounties ?? 0) * 75 + (world.rescues ?? 0) * 40
    + (world.gatesUsed ?? 0) * 15 + (world.mined ?? 0) * 10
    + ((world.pet?.level ?? 1) - 1) * 25 + partsOwnedCount(world) * 40
    + (world.blackMarketDeals ?? 0) * 25
    + (world.kills ?? 0) * 50 + (world.pirateKills ?? 0) * 75 // v9: combat pays
    + (world.killStreakBest ?? 0) * 20 + bountiesDone(world) * 100
    + (world.phase === 'won' ? 1000 : 0);
}

// --- roguelike deckbuilder helpers (pure, testable) ---
export function unlocksFor(best) {
  if (!best) return [];
  const out = [];
  if ((best.worlds ?? 0) >= 10) out.push('lantern-bee');
  if ((best.echoes ?? 0) >= 5) out.push('echo-ear');
  if ((best.score ?? 0) >= 8000) out.push('void-lance');
  return out;
}

export function buildStartingDeck(best) {
  const ids = [...STARTING_DECK, ...unlocksFor(best)];
  return ids.map((cardId, i) => ({ uid: i, cardId, up: false }));
}

export function shuffleInto(deck, rng) {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function drawCards(world, n) {
  const c = world.cards;
  for (let i = 0; i < n; i++) {
    if (c.deck.length === 0) {
      if (c.discard.length === 0) return;
      c.deck = shuffleInto(c.discard, world.cardRng);
      c.discard = [];
    }
    if (c.hand.length >= 7) return;
    c.hand.push(c.deck.pop());
  }
}

// Hull damage goes through block first, then — for bullet hits only —
// the shield (v9: a rechargeable energy shield that absorbs pirate fire
// before the hull), then the hull bleeds. Rams, hazards (asteroids,
// mines, flares, black holes, the pulsar, oxygen) and card duels hit the
// hull directly: the shield stops projectiles, not collisions, and the
// v4–v8 hazard and fightback tests pin those hull drops exactly.
// Power routed to SHIELD halves damage outside card combat. Difficulty
// scales all hull damage (EASY -25%, HARD +25%).
export function damageHull(world, amount, fromCombat = false) {
  if (world.powerRoute === 'SHIELD' && world.encounter === null) amount *= 0.5;
  amount *= techDamageMult(world); // SHIELD MESH tech: hull damage -25%
  amount *= diffDamageMult(world); // v7 difficulty: EASY 0.75, HARD 1.25
  let left = amount;
  if (world.block > 0) {
    const absorbed = Math.min(world.block, left);
    world.block -= absorbed;
    left -= absorbed;
  }
  if (fromCombat && left > 0 && (world.shield ?? 0) > 0) {
    const absorbed = Math.min(world.shield, left);
    world.shield -= absorbed;
    left -= absorbed;
    world.shieldTimer = 0; // the quiet-before-recharge clock restarts
    if (absorbed > 0 && left <= 0) return 0; // the shield held: no hull, no flash
  }
  if (left > 0) {
    world.ship.hull = Math.max(0, world.ship.hull - left);
    world.shieldTimer = 0;
    spawnFlash(world, 'rgba(255,60,50,0.35)', 0.35);
    world.shake = Math.max(world.shake, 0.35);
  }
  return left;
}

// --- v7 endings: the win screen ranks the run by score, with an
// epilogue line for the record.
export function endingRank(world) {
  const s = scoreOf(world);
  if (s >= 12000) return { rank: 'LEGEND OF THE FIRST CHART', line: 'The colony will sing your name beside the First Crew.' };
  if (s >= 9000) return { rank: 'MASTER CARTOGRAPHER', line: 'Every chart after yours is measured against this one.' };
  if (s >= 6000) return { rank: 'SEASONED SURVEYOR', line: 'A fine chart, flown on thin margins and a steady hand.' };
  if (s >= 3000) return { rank: 'CHART KEEPER', line: 'The voices are home. The route is open. That is enough.' };
  return { rank: 'ROOKIE OF THE DRIFT', line: 'You brought the Chart home — the next run will be bolder.' };
}

// --- v7 liveries: repaint the SS Rust Tide (K in flight). The stripe,
// canopy and engine trail all follow the livery.
export function liveryOf(world) {
  return LIVERIES.find((l) => l.id === (world?.livery || 'teal')) || LIVERIES[0];
}

export function cycleLivery(world) {
  if (!world || world.phase !== 'playing') return false;
  const i = LIVERIES.findIndex((l) => l.id === (world.livery || 'teal'));
  world.livery = LIVERIES[(i + 1) % LIVERIES.length].id;
  addLog(world, `SS Rust Tide repainted — ${liveryOf(world).name} livery`);
  showToast(world, `Livery: ${liveryOf(world).name}`, 2.5);
  return true;
}

export function runSummary(world) {
  return {
    score: scoreOf(world),
    worlds: world.surveyedCount,
    echoes: world.echoShards,
    discoveries: world.discoveries,
    credits: world.credits,
    cardsPlayed: world.cards?.played ?? 0,
    encountersWon: world.cards?.encountersWon ?? 0,
    deckSize: world.cards?.deck.length + world.cards?.hand.length + world.cards?.discard.length + world.cards?.exhaust.length || 0,
    eaten: world.eaten ?? 0, // v8: ships absorbed
    sizeTier: world.sizeTier ?? 0, // v8: growth tier reached
    bounties: world.bounties ?? 0,
    rescues: world.rescues ?? 0,
    kills: world.kills ?? 0, // v9: ships destroyed by gunfire
    pirateKills: world.pirateKills ?? 0,
    killStreakBest: world.killStreakBest ?? 0,
    weapon: weaponName(world),
    won: world.phase === 'won',
  };
}

export function createWorld(seed = 1, best = null, dateStr = null) {
  const rng = mulberry32(seed);
  const stationAngle = 5.6;
  const daily = dailyContractFor(dateStr ?? '2026-12-04'); // opening day when no date is given: deterministic for tests; the browser passes today
  const world = {
    seed,
    time: 0,
    phase: 'title',
    loseReason: '',
    ship: {
      x: Math.cos(stationAngle) * STATION_ORBIT + 70,
      y: Math.sin(stationAngle) * STATION_ORBIT,
      vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: FUEL_MAX, hull: HULL_MAX,
    },
    station: {
      x: Math.cos(stationAngle) * STATION_ORBIT,
      y: Math.sin(stationAngle) * STATION_ORBIT,
      angle: stationAngle,
    },
    planets: PLANETS.map((def) => ({
      ...def,
      yield: { ...def.yield },
      angle: def.angle,
      x: Math.cos(def.angle) * def.orbit,
      y: Math.sin(def.angle) * def.orbit,
      surveyed: false,
    })),
    asteroids: [],
    stars: [],
    nebulae: [],
    dust: [], // v7: drifting dust clouds, soft brown-grey puffs
    galaxies: [], // v7: distant galaxies beyond the nebulae
    resources: { metal: 0, crystal: 0, bio: 0, gas: 0, alloy: 0, data: 0, ice: 0 },
    credits: 0,
    echoShards: 0,
    discoveries: 0,
    crew: { ilya: { xp: 0 }, bex: { xp: 0 }, mara: { xp: 0 } },
    marketOpen: false,
    clues: PLANETS.filter((p) => p.echo).map((p) => ({
      id: p.id, world: p.name, text: p.lore, solved: false,
    })),
    jobs: JOBS.map((j) => ({ ...j, done: false, paid: false })),
    draft: null, // { cards: [3 defs], forSurveys } while a choice is open
    draftsDone: 0,
    mods: { scan: 0, hull: 0, fuel: 0, range: 0, luck: 0, shield: 0, thrust: 0, ear: 0, bees: 0 },
    drones: 0,
    pulseLeft: 1,
    // v5 breadth systems (all real, all visible in HUD/map/log):
    relay: null, // { planetId, name } — one lit Chart Relay, planted with G
    relayLastSol: 0, // last sol the relay trickle was paid on
    fragments: 0, // scan fragments banked; 3 fit together into a free draft
    beacons: [], // { x, y, name } — up to 3 named beacons, dropped with J
    powerRoute: 'ENGINE', // Y cycles ENGINE -> SHIELD -> SCANNER
    streak: 0, // consecutive surveys since the last docking
    dockedFlag: false, // true while the ship sits docked (streak resets once)
    mothRun: null, // { until } — timed chase of the Comet Moth
    mothCaught: false, // the Moth was caught inside its window this run
    // v6 systems (all real, all visible in HUD/map/log):
    helpOpen: false, // H opens the How-to-Play screen from the title
    techOpen: false, // I opens the tech tree panel at the station
    logbookOpen: false, // L opens the captain's logbook + medals
    anomaly: null, // { def } while an anomaly card is open
    anomaliesDone: [], // anomaly ids already resolved this run
    colony: null, // { planetId, name, level, plantedSol, lastPaidSol }
    refineIndex: 0, // refinery rotation (Q cycles recipes)
    techOwned: [], // tech node ids bought this run
    guildRep: 10, // Charters' Guild standing (0-100)
    priceBoost: null, // { key, planet, mult } — best per-world price
    droneFormation: 'WEDGE', // O cycles WEDGE -> RING -> LINE
    needs: { // crew needs: drain 2/Sol, docking restores them
      ilya: { label: 'Rest', value: 100 },
      bex: { label: 'Rations', value: 100 },
      mara: { label: 'Rest', value: 100 },
    },
    lastSol: 1,
    wrecks: WRECKS.map((w) => ({ ...w, salvaged: false })),
    blueprints: [], // blueprint module ids salvaged from wrecks
    zoomOverride: 1, // staged screenshots frame a huge planet up close
    viewMode: 'cockpit', // v10: first-person cockpit is the default flight view; the VIEW button / a tap on the radar scope flips to the top-down chase view
    outpost: null, // legacy alias: kept for the relay (see plantRelay)
    // v7 systems (all real, all visible in HUD/logbook/map):
    difficulty: 'standard', // title keys 1/2/3: EASY / STANDARD / HARD
    livery: 'teal', // K repaints the ship: TEAL / GOLD / CRIMSON
    oxygen: 100, // life support: drains in flight, refills docked
    heat: 0, // solar heat: rises near the sun, vents at the station
    maxHeat: 0, // hottest the ship has flown (SUN DIVER medal)
    daily, // { date, targetId, targetName, reward, done } — one per day
    triangulated: false, // three beacons placed: the route is triangulated
    bestRun: best,
    // v8 systems (all real, all visible in HUD/map/log):
    sizeTier: 0, // growth tier: 0 DART .. 4 LEVIATHAN
    eatsInTier: 0, // ships eaten toward the next tier
    eaten: 0, // ships absorbed in total
    bounties: 0, // patrol bounties claimed
    rescues: 0, // stranded pilots pulled out
    prey: [], // { kind, x, y, vx, vy, angle, life } — ships to eat
    preyTimer: 6, // first prey drifts in 6 s after launch
    gatesUsed: 0, // warp jumps taken
    gateCooldown: 0, // seconds until the next jump is allowed
    mined: 0, // asteroids drilled (X)
    rescuePod: null, // { x, y, vx, vy, life } — a stranded pilot, or null
    rescueTimer: RESCUE_FIRST_AT, // seconds until the first pod appears
    pet: { name: PET_NAME, level: 1, scoops: 0, x: 0, y: 0, timer: PET_SCOOP_EVERY }, // Pip, the ship's pet drone
    trader: { angle: TRADER.angle, orbit: TRADER.orbit, x: Math.cos(TRADER.angle) * TRADER.orbit, y: Math.sin(TRADER.angle) * TRADER.orbit }, // the black-market trader
    traderNear: false, // set while the trader is in hailing range
    blackMarket: null, // { } while the black-market panel is open
    blackMarketDeals: 0, // black-market purchases made
    custom: { hull: 'standard', wings: 'delta', engine: 'ion', decal: 'star', weapon: 'pulse' }, // fitted shipyard parts (v9: weapon is the fifth slot)
    customOwned: { hull: ['standard'], wings: ['delta'], engine: ['ion'], decal: ['star'], weapon: ['pulse'] },
    customSlot: 0, // shipyard slot being browsed (0-4)
    customOpen: false, // S opens the shipyard panel
    escapePod: false, // bought in the shipyard: one hull save
    escapePodUsed: false,
    // v9 systems (all real, all visible in HUD/map/log):
    bullets: [], // { x, y, vx, vy, dmg, pierce, life, range, from, hit } — live gunfire
    fireCooldown: 0, // seconds until the gun can fire again
    kills: 0, // ships destroyed by gunfire
    pirateKills: 0, // pirates sunk (bounty board + medals)
    killStreak: 0, // kills inside the current streak window
    killStreakTimer: 0, // seconds left in the streak window
    killStreakBest: 0, // best streak this run
    shield: SHIELD_MAX, // energy shield: absorbs hull damage, recharges
    shieldTimer: 99, // seconds since the shield last took a hit
    bountyBoard: BOUNTY_BOARD.map((b) => ({ ...b, done: false, paid: false })), // standing contracts
    spawnCount: 0, // prey spawns this run (every 3rd is a convoy)
    // Roguelike deck: 10 starter cards (+ unlocks from the best run so far),
    // shuffled by a seeded rng so a run is reproducible from its seed.
    cardRng: mulberry32((seed ^ 0x9e3779b9) >>> 0),
    nextUid: 100,
    block: 0,
    cardsOpen: false,
    cards: {
      deck: [], hand: [], discard: [], exhaust: [],
      energy: ENCOUNTER_ENERGY, energyMax: ENCOUNTER_ENERGY,
      played: 0, encountersWon: 0, playedTypes: [],
    },
    encounter: null, // { def, hp, max, intent, turn } while a card fight is open
    encountersDone: [],
    comet: { id: 'comet', name: 'Comet Moth', kind: 'Comet tail', size: COMET_SIZE, angle: 0.8, orbit: COMET_ORBIT, x: 0, y: 0, surveyed: false, yield: { ...COMET_YIELD }, flavor: 'Comet tail', lore: '"Moth carries the mail we never sent." — First Crew, log 70' },
    surveyedCount: 0,
    // New celestial bodies (fixed by design; positions in world coords):
    // VOID MAW (black hole, hazard), Lantern Star (pulsar, timing hazard),
    // Twin Sun (binary companion), plus three optional surveyables.
    blackhole: { x: Math.cos(BLACKHOLE.angle) * BLACKHOLE.orbit, y: Math.sin(BLACKHOLE.angle) * BLACKHOLE.orbit, size: BLACKHOLE.size, name: 'VOID MAW' },
    pulsar: { x: Math.cos(PULSAR.angle) * PULSAR.orbit, y: Math.sin(PULSAR.angle) * PULSAR.orbit, size: PULSAR.size, name: 'LANTERN STAR', beamAngle: 0 },
    twin: { angle: 1.2, orbit: TWIN_ORBIT, size: 34, x: Math.cos(1.2) * TWIN_ORBIT, y: Math.sin(1.2) * TWIN_ORBIT, name: 'TWIN SUN' },
    scannables: SCANNABLES.map((def) => ({
      ...def, yield: { ...def.yield }, surveyed: false,
      x: def.parent ? 0 : Math.cos(def.angle) * def.orbit,
      y: def.parent ? 0 : Math.sin(def.angle) * def.orbit,
    })),
    traffic: TRAFFIC.map((t) => ({ ...t })),
    meteors: METEORS.map((m) => ({ ...m })),
    hazardCooldown: 0,
    bhWarned: false,
    pulsarWarned: false,
    log: [],
    scan: null, // { planet, progress }
    flare: { nextAt: FLARE_FIRST_AT, state: 'quiet', t: 0 },
    hitCooldown: 0,
    toast: null, // { text, until }
    fx: [], // particles {x,y,vx,vy,life,maxLife,color,size}
    fxText: [], // floating texts {x,y,text,color,life,maxLife}
    rings: [], // expanding rings {x,y,r,maxR,life,maxLife,color}
    flash: null, // { color, until } full-screen flash
    shake: 0,
    stats: { scans: 0, hits: 0, events: 0 },
    mouseTarget: null, // {x, y} world point the player clicked
    upgrades: { tank: 0, hull: 0, scanner: 0, engine: 0, cargo: 0, lens: 0, medbay: 0 },
    event: null, // { def, } while a choice panel is open
    eventsDone: [],
    mines: [],
  };

  // Starting deck, shuffled by the seeded card rng.
  world.cards.deck = shuffleInto(buildStartingDeck(best), world.cardRng);

  // Starfield: three depths, fixed by the seed, spread wider than the system.
  for (let layer = 0; layer < 3; layer++) {
    const count = [150, 120, 80][layer];
    for (let i = 0; i < count; i++) {
      world.stars.push({
        x: range(rng, -3600, 3600),
        y: range(rng, -3600, 3600),
        r: range(rng, 0.6, 1.4 + layer * 0.5),
        depth: 0.25 + layer * 0.3,
        twinkle: range(rng, 0.6, 2.2),
        phase: range(rng, 0, Math.PI * 2),
      });
    }
  }
  // Nebula blobs: big soft colour fields, fixed by the seed.
  const nebulaColors = ['#2a1e5e', '#123a4d', '#4d1e33', '#1e3a2a', '#3a2a12', '#1e2a5e', '#4d1e5e', '#123a2a'];
  for (let i = 0; i < 10; i++) {
    world.nebulae.push({
      x: range(rng, -3000, 3000),
      y: range(rng, -3000, 3000),
      r: range(rng, 380, 720),
      color: nebulaColors[i % nebulaColors.length],
    });
  }
  // v7 dust clouds: soft brown-grey puffs drifting between the nebulae.
  const dustColors = ['#4d3a28', '#3a3444', '#2a3a3a', '#54402a'];
  for (let i = 0; i < 24; i++) {
    world.dust.push({
      x: range(rng, -3400, 3400),
      y: range(rng, -3400, 3400),
      r: range(rng, 120, 320),
      color: dustColors[i % dustColors.length],
      alpha: range(rng, 0.08, 0.18),
    });
  }
  // v7 distant galaxies: five more far spirals, tilted, beyond the nebulae.
  for (let i = 0; i < 5; i++) {
    world.galaxies.push({
      x: range(rng, -3200, 3200),
      y: range(rng, -3200, 3200),
      r: range(rng, 60, 130),
      tilt: range(rng, -0.6, 0.6),
      hue: ['#ffe9c4', '#c4d8ff', '#ffc4d8', '#c4ffe9', '#e8c4ff'][i],
    });
  }
  // Asteroid belts: rocks on near-circular drift, two belts now.
  const makeBelt = (inner, outer, count) => {
    for (let i = 0; i < count; i++) {
      const angle = range(rng, 0, Math.PI * 2);
      const radius = range(rng, inner, outer);
      const speed = range(rng, 8, 16) * (rng() < 0.5 ? 1 : -1);
      const verts = [];
      const n = 7 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) verts.push(range(rng, 0.7, 1.15));
      world.asteroids.push({
        x: Math.cos(angle) * radius, y: Math.sin(angle) * radius,
        angle, radius, speed, r: range(rng, 10, 26),
        rot: range(rng, 0, Math.PI * 2), vr: range(rng, -0.4, 0.4), verts,
        nearMissed: false, // v5: a graze pays +25 cr once per pass
      });
    }
  };
  makeBelt(ASTEROID_BELT_INNER, ASTEROID_BELT_OUTER, ASTEROID_COUNT);
  makeBelt(ASTEROID_BELT2_INNER, ASTEROID_BELT2_OUTER, ASTEROID2_COUNT);
  // Drift mines: old ordnance, seeded, in two quiet bands between the belts.
  for (let i = 0; i < MINE_COUNT; i++) {
    const angle = range(rng, 0, Math.PI * 2);
    const radius = i % 2 === 0 ? range(rng, 1350, 1480) : range(rng, 2350, 2480);
    world.mines.push({
      x: Math.cos(angle) * radius, y: Math.sin(angle) * radius,
      r: 12, armed: true, blink: range(rng, 0, Math.PI * 2),
    });
  }
  // Comet Moth starts on its wide orbit.
  world.comet.x = Math.cos(world.comet.angle) * COMET_ORBIT;
  world.comet.y = Math.sin(world.comet.angle) * COMET_ORBIT;
  // TIDE, the moon of Halcyon-12, starts on its little orbit.
  const moon = world.scannables.find((b) => b.id === 'moon');
  const halcyon = world.planets.find((p) => p.id === 'halcyon');
  moon.x = halcyon.x + Math.cos(moon.angle) * moon.orbit;
  moon.y = halcyon.y + Math.sin(moon.angle) * moon.orbit;
  return world;
}

export function addLog(world, text) {
  world.log.push({ t: world.time, text });
  if (world.log.length > 40) world.log.splice(0, world.log.length - 40);
}

export function showToast(world, text, seconds = 3) {
  world.toast = { text, until: world.time + seconds };
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function planetPosition(planet) {
  return { x: Math.cos(planet.angle) * planet.orbit, y: Math.sin(planet.angle) * planet.orbit };
}

export function nearestPlanet(world, maxRange = Infinity) {
  let best = null;
  let bestD = maxRange;
  for (const p of world.planets) {
    const d = distance(world.ship.x, world.ship.y, p.x, p.y) - p.size;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best === null ? null : { planet: best, edgeDistance: bestD };
}

export function nearStation(world) {
  return distance(world.ship.x, world.ship.y, world.station.x, world.station.y) < STATION_DOCK_RANGE;
}

export function objectiveLine(world) {
  if (world.phase === 'won') return 'The First Chart replayed — mission accomplished';
  if (world.phase === 'lost') return 'Mission lost';
  if (world.surveyedCount >= world.planets.length && world.echoShards >= ECHO_SHARDS_NEEDED) {
    return 'Chart complete — return to the home station';
  }
  if (world.echoShards < ECHO_SHARDS_NEEDED) {
    return `Recover the Echoes — ${world.echoShards}/${ECHO_SHARDS_NEEDED} Echoes · ${world.surveyedCount}/20 worlds`;
  }
  const next = world.planets.find((p) => !p.surveyed);
  return `Survey ${next.name} — ${world.surveyedCount}/20 worlds done`;
}

export function startScan(world) {
  if (world.phase !== 'playing' || world.scan !== null || world.event !== null || world.encounter !== null || world.cardsOpen) return false;
  // Comet Moth is a moving target: if it is in range and unsurveyed, scan it.
  if (!world.comet.surveyed) {
    const cd = distance(world.ship.x, world.ship.y, world.comet.x, world.comet.y) - world.comet.size;
    if (cd < scanRange(world)) {
      if (world.ship.fuel < SCAN_FUEL_COST) {
        showToast(world, 'Not enough fuel to scan — dock at the station');
        return false;
      }
      world.ship.fuel -= SCAN_FUEL_COST;
      world.scan = { planet: world.comet, progress: 0 };
      spawnRing(world, world.comet.x, world.comet.y, '#8fe8dd', 140);
      return true;
    }
  }
  // Bonus bodies (moon, dwarf, hulk) scan only when they are nearer than
  // any planet in range — a moon parked next to its world must not steal
  // the world's own survey.
  let nearBonus = null;
  let nearBonusD = Infinity;
  for (const b of world.scannables) {
    if (b.surveyed) continue;
    const bd = distance(world.ship.x, world.ship.y, b.x, b.y) - b.size;
    if (bd < scanRange(world) && bd < nearBonusD) { nearBonus = b; nearBonusD = bd; }
  }
  const near = nearestPlanet(world, scanRange(world));
  if (nearBonus !== null && (near === null || nearBonusD < near.edgeDistance)) {
    if (world.ship.fuel < SCAN_FUEL_COST) {
      showToast(world, 'Not enough fuel to scan — dock at the station');
      return false;
    }
    world.ship.fuel -= SCAN_FUEL_COST;
    world.scan = { planet: nearBonus, progress: 0 };
    spawnRing(world, nearBonus.x, nearBonus.y, '#8fe8dd', 140);
    return true;
  }
  if (near === null) return false;
  if (near.planet.surveyed) {
    showToast(world, `${near.planet.name} already surveyed`);
    return false;
  }
  if (world.ship.fuel < SCAN_FUEL_COST) {
    showToast(world, 'Not enough fuel to scan — dock at the station');
    return false;
  }
  world.ship.fuel -= SCAN_FUEL_COST;
  world.scan = { planet: near.planet, progress: 0 };
  spawnRing(world, near.planet.x, near.planet.y, '#8fe8dd', 140);
  return true;
}

function maybeTriggerEvent(world) {
  if (world.event !== null) return;
  const def = EVENTS.find(
    (e) => e.atSurveys === world.surveyedCount && !world.eventsDone.includes(e.id),
  );
  if (!def) return;
  world.eventsDone.push(def.id);
  world.event = { def };
  addLog(world, `EVENT — ${def.title}`);
  showToast(world, `EVENT — ${def.title}`, 4);
  // MOTH RUN: the comet event starts a timed chase — catch the Comet Moth
  // before the window closes for a +150 cr bonus.
  if (def.id === 'comet' && !world.comet.surveyed && world.mothRun === null) {
    world.mothRun = { until: world.time + MOTH_RUN_WINDOW };
    addLog(world, `☄ MOTH RUN — catch the Comet Moth before it leaves! +${MOTH_RUN_REWARD} cr if you scan it in time`);
    showToast(world, `☄ MOTH RUN — catch the Comet Moth! +${MOTH_RUN_REWARD} cr`, 4);
    spawnRing(world, world.comet.x, world.comet.y, '#f0d47a', 200);
  }
}

export function chooseEvent(world, choiceIndex) {
  if (world.event === null) return false;
  const choice = world.event.def.choices[choiceIndex];
  if (!choice) return false;
  const eff = choice.effect;
  if (eff === 'record') { world.credits += 40; world.discoveries += 2; world.ship.hull = Math.max(1, world.ship.hull - 4); }
  if (eff === 'salvage') { world.credits += 20; world.resources.metal += 6; world.ship.hull = Math.max(1, world.ship.hull - 8); }
  if (eff === 'aboard') { for (const k of ['ilya', 'bex', 'mara']) world.crew[k].xp += 1; world.discoveries += 2; }
  if (eff === 'trade') { world.credits += 50; }
  if (eff === 'answer') { world.discoveries += 3; world.credits += 30; }
  if (eff === 'jam') { world.time += SOL_SECONDS; }
  if (eff === 'harvest') { world.resources.ice += 14; world.credits += 20; world.ship.fuel = Math.max(0, world.ship.fuel - 10); }
  if (eff === 'mail') { world.discoveries += 4; world.credits += 10; }
  if (eff === 'plant') { world.resources.bio += 20; world.discoveries += 2; }
  if (eff === 'sell') { world.credits += 80; world.ship.hull = Math.max(1, world.ship.hull - 4); }
  // v7 events: ride the solar wind, crack or tow the cargo pod, answer
  // the lighthouse that waited forty years.
  if (eff === 'ride') { world.credits += 40; world.ship.fuel = Math.min(fuelMax(world), world.ship.fuel + 15); }
  if (eff === 'shield') { world.discoveries += 2; }
  if (eff === 'crack') { world.resources.alloy += 10; world.ship.hull = Math.max(1, world.ship.hull - 4); }
  if (eff === 'tow') { world.credits += 70; world.ship.fuel = Math.max(0, world.ship.fuel - 5); }
  if (eff === 'answer-beam') { world.discoveries += 4; world.credits += 50; }
  if (eff === 'lamp') { world.credits += 60; world.resources.data += 2; }
  world.stats.events += 1;
  spawnRing(world, world.ship.x, world.ship.y, '#f0d47a', 130);
  spawnFloatText(world, world.ship.x, world.ship.y - 40, choice.label, '#f0d47a');
  addLog(world, `${world.event.def.title}: chose "${choice.label}" — ${choice.desc}`);
  showToast(world, `${choice.label} — ${choice.desc}`, 3.5);
  world.event = null;
  maybeOpenFragmentDraft(world); // fragments waited out the event panel
  return true;
}

// Resolve an open anomaly card: study pays discoveries, bypass is safe.
export function chooseAnomaly(world, choiceIndex) {
  if (world.anomaly === null) return false;
  const choice = world.anomaly.def.choices[choiceIndex];
  if (!choice) return false;
  if (choice.effect === 'study') {
    world.discoveries = Math.min(DISCOVERIES_MAX, world.discoveries + 2);
    spawnRing(world, world.ship.x, world.ship.y, '#8fe8dd', 130);
  } else {
    world.discoveries = Math.min(DISCOVERIES_MAX, world.discoveries + 1);
  }
  world.stats.events += 1;
  addLog(world, `${world.anomaly.def.title}: chose "${choice.label}" — ${choice.desc}`);
  showToast(world, `${choice.label} — ${choice.desc}`, 3.5);
  world.anomaly = null;
  maybeOpenFragmentDraft(world); // fragments waited out the anomaly panel
  return true;
}

export function buyUpgrade(world, index) {
  if (world.phase !== 'playing' || world.event !== null) return false;
  if (!nearStation(world)) {
    showToast(world, 'Dock at the home station to buy upgrades');
    return false;
  }
  const def = UPGRADES[index];
  if (!def) return false;
  const level = world.upgrades[def.key] || 0;
  if (level >= UPGRADE_MAX_LEVEL) {
    showToast(world, `${def.label} already maxed`);
    return false;
  }
  const cost = upgradeCost(world, def, level);
  if (world.credits < cost) {
    showToast(world, `Need ${cost} cr for ${def.label} Mk${level + 1} — you have ${world.credits}`);
    return false;
  }
  world.credits -= cost;
  world.upgrades[def.key] = level + 1;
  burst(world, world.station.x, world.station.y, '#8fe8dd', 24);
  spawnRing(world, world.station.x, world.station.y, '#8fe8dd', 150);
  spawnFloatText(world, world.station.x, world.station.y - 60, `${def.label} Mk${level + 1}`, '#8fe8dd');
  if (def.key === 'medbay') { for (const k of ['ilya', 'bex', 'mara']) world.crew[k].xp += 1; }
  if (def.key === 'tank') world.ship.fuel = Math.min(fuelMax(world), world.ship.fuel + 25);
  if (def.key === 'hull') world.ship.hull = Math.min(hullMax(world), world.ship.hull + 25);
  addLog(world, `Upgrade bought: ${def.label} Mk${level + 1} — ${cost} cr`);
  showToast(world, `${def.label} Mk${level + 1} installed — ${def.desc}`, 3.5);
  return true;
}

export function toggleMarket(world) {
  if (world.phase !== 'playing' || world.event !== null) return false;
  if (!nearStation(world)) {
    showToast(world, 'Dock at the home station to open the market');
    return false;
  }
  world.marketOpen = !world.marketOpen;
  return true;
}

export function sellResource(world, index) {
  if (world.phase !== 'playing' || !world.marketOpen) return false;
  if (!nearStation(world)) return false;
  return sellResourceByKey(world, RESOURCES[index]?.key);
}

export function sellResourceByKey(world, key) {
  if (!key || (world.resources[key] ?? 0) <= 0) {
    showToast(world, 'Nothing to sell');
    return false;
  }
  const amount = world.resources[key];
  const price = marketPrice(world, key);
  const earned = amount * price;
  world.resources[key] = 0;
  world.credits += earned;
  addGuildRep(world, 1); // selling to the Guild builds standing
  burst(world, world.station.x, world.station.y, '#f0d47a', 18);
  spawnFloatText(world, world.station.x, world.station.y - 60, `+${earned} cr`, '#f0d47a');
  addLog(world, `Sold ${amount} ${key.toUpperCase()} at ${price} cr — +${earned} cr`);
  showToast(world, `Sold ${amount} ${key.toUpperCase()} — +${earned} cr`, 3);
  return true;
}

function finishScan(world) {
  const { planet } = world.scan;
  const isComet = planet.id === 'comet';
  world.scan = null;
  const isBonus = planet.kind !== undefined && planet.kind.includes('bonus');
  const isWorld = !isComet && !isBonus;
  if (!isComet && !isBonus) {
    planet.surveyed = true;
    world.surveyedCount += 1;
  }
  world.stats.scans += 1;
  // Survey streak: consecutive world surveys without docking pay extra.
  if (isWorld) world.streak += 1;
  const earBonus = world.mods.ear || 0;
  world.discoveries = Math.min(DISCOVERIES_MAX, world.discoveries + 2 + earBonus + techDiscoveryBonus(world));
  // Mara's botany: bio yields grow with her level and mood.
  const yield_ = { ...planet.yield };
  if ((yield_.bio ?? 0) > 0) {
    yield_.bio = Math.round(yield_.bio * (1 + 0.25 * crewLevel(world, 'mara') * moodMult(world, 'mara')));
  }
  for (const key of Object.keys(yield_)) {
    world.resources[key] += yield_[key];
  }
  const luckBonus = 1 + 0.25 * (world.mods.luck || 0);
  const earned = Math.round((20 + yieldTotal(yield_) * 2) * luckBonus)
    + (isWorld ? world.streak * STREAK_BONUS : 0);
  world.credits += earned;
  // Scan fragments: every world survey banks one; three fit together into
  // a free card draft (opened at the end of this scan).
  let fragmentDraft = false;
  if (isWorld) {
    // SALVAGE RIG blueprint: surveys bank one extra fragment.
    world.fragments += 1 + ((world.blueprints || []).includes('salvage-rig') ? 1 : 0);
    if (world.fragments >= FRAGMENTS_PER_DRAFT) fragmentDraft = true;
  }
  const gains = formatYield(yield_);
  const streakTag = isWorld && world.streak > 1 ? ` · STREAK ×${world.streak}` : '';
  if (isComet) {
    world.comet.surveyed = true;
    // MOTH RUN: catching the comet inside its timed window pays +150 cr.
    let mothBonus = 0;
    if (world.mothRun !== null && world.time <= world.mothRun.until) {
      mothBonus = MOTH_RUN_REWARD;
      world.credits += mothBonus;
      world.mothCaught = true;
      world.mothRun = null;
      burst(world, planet.x, planet.y, '#f0d47a', 50);
      spawnFlash(world, 'rgba(240,212,122,0.35)', 0.6);
      addLog(world, `☄ MOTH RUN CAUGHT — Comet Moth surveyed in time · +${earned + mothBonus} cr · ${gains}`);
      showToast(world, `☄ MOTH RUN CAUGHT — +${mothBonus} cr bonus!`, 4);
    } else {
      addLog(world, `Comet Moth surveyed — +${earned} cr · ${gains}`);
      showToast(world, `COMET MOTH surveyed — ${gains}`, 3.5);
    }
    burst(world, planet.x, planet.y, '#a8e8f0', 30);
    return;
  }
  // Optional surveyables (moon, dwarf planet, derelict hulk): bonus finds,
  // not part of the 20-world Chart — no count, no event/draft/encounter.
  if (isBonus) {
    planet.surveyed = true;
    addLog(world, `${planet.name} surveyed (bonus) — +${earned} cr · ${gains}`);
    addLog(world, planet.lore);
    showToast(world, `${planet.name} surveyed — bonus find · ${gains}`, 3.5);
    burst(world, planet.x, planet.y, planet.accent, 30);
    spawnRing(world, planet.x, planet.y, planet.accent, 160);
    spawnFloatText(world, planet.x, planet.y - planet.size - 30, gains, '#8fe8dd');
    checkJobs(world); // bonus bodies can complete the v7 BONUS BODIES job
    return;
  }
  // Discovery naming (No Man's Sky-style): the first survey of a world
  // names it, and its best resource becomes the best per-world price.
  if (isWorld && !planet.discoveryName) {
    planet.discoveryName = `${planet.name} \u201c${DISCOVERY_EPITHETS[(world.surveyedCount - 1) % DISCOVERY_EPITHETS.length]}\u201d`;
    const topEntry = Object.entries(planet.yield).sort((a, b) => b[1] - a[1])[0];
    if (topEntry && topEntry[1] > 0) {
      world.priceBoost = { key: topEntry[0], planet: planet.name, mult: 1.8 };
      addLog(world, `Best price: ${topEntry[0].toUpperCase()} pays \u00d71.8 at ${planet.name} — charted as ${planet.discoveryName}`);
    }
  }
  // Crew XP: the specialist for this world earns 1 (2 if Medbay is doubled).
  const spec = planet.crew;
  if (spec) {
    const gain = (roomDoubled(world, 'medbay', 'mara') ? 2 : 1) + techXpBonus(world);
    const before = crewLevel(world, spec);
    world.crew[spec].xp += gain;
    if (crewLevel(world, spec) > before) {
      addLog(world, `${spec.toUpperCase()} reached level ${crewLevel(world, spec)} — ${spec === 'ilya' ? 'scans faster' : spec === 'bex' ? 'hull mends itself' : 'bio yields grow'}`);
      burst(world, world.ship.x, world.ship.y, '#f0d47a', 24);
      spawnFloatText(world, world.ship.x, world.ship.y - 40, `${spec.toUpperCase()} LEVEL ${crewLevel(world, spec)} ★`, '#f0d47a');
    }
  }
  // Clue web: an Echo world yields its clue — a line of the First Crew.
  if (planet.echo) {
    world.echoShards += 1;
    const clue = world.clues.find((c) => c.id === planet.id);
    if (clue) clue.solved = true;
    addLog(world, `♪ ECHO ${world.echoShards}/9 recovered on ${planet.discoveryName || planet.name} — +${earned} cr · ${gains}${streakTag}`);
    addLog(world, `CLUE — ${planet.lore}`);
    showToast(world, `♪ ECHO ${world.echoShards}/9 — ${planet.name}`, 4);
    burst(world, planet.x, planet.y, '#f0d47a', 40);
    spawnFlash(world, 'rgba(240,212,122,0.30)', 0.5);
    spawnFloatText(world, planet.x, planet.y - planet.size - 50, '♪ ECHO FOUND', '#f0d47a');
  } else {
    addLog(world, `Found ${planet.flavor} on ${planet.discoveryName || planet.name} — +${earned} cr · ${gains}${streakTag}`);
    addLog(world, planet.lore);
    showToast(world, `${planet.name} surveyed — ${gains}`, 3.5);
  }
  burst(world, planet.x, planet.y, planet.accent, 26);
  spawnRing(world, planet.x, planet.y, planet.accent, 160);
  spawnFloatText(world, planet.x, planet.y - planet.size - 30, gains, '#8fe8dd');
  if (world.surveyedCount >= world.planets.length) {
    addLog(world, 'All twenty worlds surveyed — bring the Chart home');
  }
  // v7 daily contract: surveying the contract world pays the reward and
  // the Guild notices; the DAILY HERO medal follows.
  if (isWorld && checkDaily(world, planet)) {
    addGuildRep(world, 2);
    addLog(world, `DAILY CONTRACT DONE — ${planet.name} surveyed · +${world.daily.reward} cr`);
    showToast(world, `DAILY CONTRACT DONE — +${world.daily.reward} cr`, 4);
    burst(world, world.ship.x, world.ship.y, '#f0d47a', 30);
  }
  checkJobs(world);
  // A survey recharges the deck: energy back to full, one fresh card.
  world.cards.energy = world.cards.energyMax;
  drawCards(world, 1);
  // Anomaly cards (Stellaris-style): six worlds hide a strange signal.
  // Opens alongside any draft/event that scan triggers; the choice routing
  // in main.js answers the anomaly first, then the draft or event under it.
  const anomalyDef = isWorld ? ANOMALIES.find((a) => a.planetId === planet.id) : null;
  if (anomalyDef && !world.anomaliesDone.includes(anomalyDef.id) && world.surveyedCount >= 2) {
    world.anomaliesDone.push(anomalyDef.id);
    world.anomaly = { def: anomalyDef };
    addLog(world, `ANOMALY — ${anomalyDef.title} on ${planet.name}`);
    showToast(world, `ANOMALY — ${anomalyDef.title} · press 1 or 2`, 4);
  }
  maybeTriggerEvent(world);
  maybeTriggerEncounter(world);
  if (world.encounter === null) maybeTriggerDraft(world);
  // Scan fragments: three fit together into a free draft (deferred past
  // any open event/draft/encounter panel).
  if (fragmentDraft) maybeOpenFragmentDraft(world);
}

export function checkJobs(world) {
  for (const job of world.jobs) {
    if (job.done) continue;
    let done = false;
    if (job.dest) {
      // Ferry jobs (Endless Sky-style): passenger delivered when the
      // destination world is surveyed before the deadline.
      const dest = world.planets.find((p) => p.id === job.dest);
      done = dest?.surveyed === true && solOf(world) <= (job.deadline ?? 48);
    } else if (job.id === 'ferry') {
      const h = world.planets.find((p) => p.id === 'halcyon');
      done = h?.surveyed === true;
    } else if (job.id === 'salvage') {
      done = world.resources.metal >= 40;
    } else if (job.id === 'outer') {
      done = ['brine', 'fable', 'hush'].every((id) => world.planets.find((p) => p.id === id)?.surveyed);
    } else if (job.id === 'echoes') {
      // v7: five Echoes recovered before Sol 35 runs out.
      done = world.echoShards >= 5 && solOf(world) <= 35;
    } else if (job.id === 'bonus') {
      // v7: all three bonus bodies surveyed before Sol 40.
      done = (world.scannables || []).every((b) => b.surveyed) && solOf(world) <= 40;
    }
    if (done) {
      job.done = true;
      world.credits += job.reward;
      addGuildRep(world, job.dest ? 6 : 4); // the Guild notices good work
      burst(world, world.ship.x, world.ship.y, '#f0d47a', 30);
      spawnFloatText(world, world.ship.x, world.ship.y - 40, `JOB DONE +${job.reward} cr`, '#f0d47a');
      addLog(world, `JOB DONE — ${job.title} · +${job.reward} cr`);
      showToast(world, `JOB DONE — ${job.title} · +${job.reward} cr`, 4);
    }
  }
}

// Open a 1-of-3 card draft: rarity-weighted, seeded rng, never offering a
// card already at 3 copies. Used by the 2-survey draft and by scan fragments.
export function openDraft(world, forSurveys, fromEncounter = false) {
  if (world.draft !== null) return false;
  const pool = CARDS.filter((c) => collectionCounts([...world.cards.deck, ...world.cards.hand, ...world.cards.discard, ...world.cards.exhaust])[c.id] < 3);
  const cards = [];
  const seen = new Set();
  let guard = 0;
  while (cards.length < 3 && guard++ < 60) {
    const r = world.cardRng();
    const rarity = r < 0.6 ? 'common' : r < 0.9 ? 'uncommon' : 'rare';
    const ofRarity = pool.filter((c) => c.rarity === rarity);
    const pickFrom = ofRarity.length > 0 ? ofRarity : pool;
    const card = pickFrom[Math.floor(world.cardRng() * pickFrom.length)];
    if (card && !seen.has(card.id)) { seen.add(card.id); cards.push(card); }
  }
  if (cards.length === 0) return false;
  world.draft = { cards, forSurveys, fromEncounter };
  return true;
}

// Scan fragments, deferred: three fit together into a free draft. If a
// panel (event/draft/encounter) is open, the draft waits until it closes.
function maybeOpenFragmentDraft(world) {
  if (world.fragments < FRAGMENTS_PER_DRAFT) return false;
  if (world.encounter !== null || world.event !== null || world.draft !== null) return false;
  if (!openDraft(world, world.surveyedCount)) return false;
  world.fragments -= FRAGMENTS_PER_DRAFT; // banked extras carry over
  addLog(world, `CHART FRAGMENTS 3/3 — the fragments fit together · draft a card!`);
  showToast(world, 'CHART FRAGMENTS 3/3 — draft a card!', 3.5);
  return true;
}

function maybeTriggerDraft(world) {
  if (world.draft !== null || world.event !== null || world.encounter !== null) return;
  if (world.surveyedCount === 0 || world.surveyedCount % 2 !== 0) return;
  if (world.draftsDone >= Math.floor(world.surveyedCount / 2)) return;
  if (openDraft(world, world.surveyedCount)) {
    addLog(world, `CARD DRAFT — choose 1 of 3 cards for your deck (after ${world.surveyedCount} surveys)`);
  }
}

// --- v5 breadth systems ---

// Plant the Chart Relay (G): one lit relay on a fully surveyed world near
// the ship. Costs 50 cr; it trickles +15 cr every Sol and lights up the map.
export function plantRelay(world) {
  if (world.phase !== 'playing' || world.event !== null || world.encounter !== null) return false;
  if (world.relay !== null) {
    showToast(world, `Chart Relay already planted on ${world.relay.name}`);
    return false;
  }
  const near = nearestPlanet(world, 400);
  if (!near || !near.planet.surveyed) {
    showToast(world, 'Plant the relay on a fully surveyed world — fly close to one');
    return false;
  }
  if (world.credits < RELAY_COST) {
    showToast(world, `Need ${RELAY_COST} cr for the Chart Relay — you have ${world.credits}`);
    return false;
  }
  world.credits -= RELAY_COST;
  world.relay = { planetId: near.planet.id, name: near.planet.name };
  world.outpost = world.relay;
  world.relayLastSol = solOf(world);
  burst(world, near.planet.x, near.planet.y, '#f0d47a', 30);
  spawnRing(world, near.planet.x, near.planet.y, '#f0d47a', 180);
  spawnFloatText(world, near.planet.x, near.planet.y - near.planet.size - 30, 'CHART RELAY LIT ★', '#f0d47a');
  addLog(world, `CHART RELAY planted on ${near.planet.name} — +${RELAY_TRICKLE} cr every Sol · -${RELAY_COST} cr`);
  showToast(world, `CHART RELAY lit on ${near.planet.name} — +${RELAY_TRICKLE} cr/Sol`, 4);
  return true;
}

// Drop a named beacon (J) at the ship's position: up to 3, shown on the
// map and in flight, named in turn WAYPOINT / ECHO MARK / SAFE HARBOUR.
export function dropBeacon(world) {
  if (world.phase !== 'playing' || world.event !== null || world.encounter !== null) return false;
  if (world.beacons.length >= BEACON_MAX) {
    showToast(world, `Beacon limit reached (${BEACON_MAX}) — the map is full`);
    return false;
  }
  const name = BEACON_NAMES[world.beacons.length];
  world.beacons.push({ x: world.ship.x, y: world.ship.y, name });
  spawnRing(world, world.ship.x, world.ship.y, '#f0d47a', 120);
  addLog(world, `Beacon dropped: ${name} — marked on the map`);
  showToast(world, `Beacon ${name} dropped — find it on the map (M)`, 3);
  // v7 signal triangulation: three beacons fix the route home — one
  // discovery, +50 cr, and the TRIANGULATOR medal, once per run.
  if (world.beacons.length >= BEACON_MAX && !world.triangulated) {
    world.triangulated = true;
    world.discoveries = Math.min(DISCOVERIES_MAX, world.discoveries + 1);
    world.credits += 50;
    addLog(world, 'TRIANGULATION COMPLETE — three beacons fix the route home · +1 discovery · +50 cr');
    showToast(world, 'TRIANGULATION COMPLETE — +50 cr · +1 discovery', 4);
    burst(world, world.ship.x, world.ship.y, '#8fe8dd', 30);
  }
  return true;
}

// Cycle the ship's power routing (Y): ENGINE -> SHIELD -> SCANNER -> ENGINE.
export function cyclePowerRoute(world) {
  if (world.phase !== 'playing') return false;
  const i = POWER_ROUTES.indexOf(world.powerRoute);
  world.powerRoute = POWER_ROUTES[(i + 1) % POWER_ROUTES.length];
  const what = world.powerRoute === 'ENGINE' ? 'thrust +12%'
    : world.powerRoute === 'SHIELD' ? 'damage halved outside combat'
    : 'scan 15% faster';
  addLog(world, `POWER routed to ${world.powerRoute} — ${what}`);
  showToast(world, `POWER → ${world.powerRoute} — ${what}`, 3);
  return true;
}

export function chooseDraft(world, choiceIndex) {
  if (world.draft === null) return false;
  const card = world.draft.cards[choiceIndex];
  if (!card) return false;
  world.cards.deck.push({ uid: world.nextUid++, cardId: card.id, up: false });
  world.cards.deck = shuffleInto(world.cards.deck, world.cardRng);
  world.draftsDone += 1;
  spawnRing(world, world.ship.x, world.ship.y, '#f0d47a', 150);
  spawnFloatText(world, world.ship.x, world.ship.y - 40, `${card.name} → DECK`, '#f0d47a');
  addLog(world, `Draft picked: ${card.name} — ${card.desc} (deck now ${world.cards.deck.length + world.cards.hand.length + world.cards.discard.length + world.cards.exhaust.length} cards)`);
  showToast(world, `${card.name} added to your deck`, 3.5);
  world.draft = null;
  maybeOpenFragmentDraft(world); // fragments waited out the draft panel
  return true;
}

// --- card encounters: turn-based fights, driven by the hand ---
export function startEncounter(world, def) {
  if (world.encounter !== null) return false;
  world.encounter = { def, hp: def.hp, max: def.hp, intent: 'attack', turn: 1 };
  world.cards.playedTypes = [];
  world.block = 0;
  world.cards.energy = world.cards.energyMax;
  // Fresh hand for the fight.
  world.cards.discard.push(...world.cards.hand);
  world.cards.hand = [];
  drawCards(world, ENCOUNTER_HAND_SIZE);
  addLog(world, `⚔ ${def.title} — ${def.name} (HP ${def.hp}) blocks your path!`);
  showToast(world, `⚔ ${def.title} — ${def.name}`, 4);
  spawnFlash(world, 'rgba(255,80,50,0.30)', 0.4);
  spawnRing(world, world.ship.x, world.ship.y, '#ff6b5e', 160);
  return true;
}

export function maybeTriggerEncounter(world) {
  if (world.encounter !== null || world.event !== null) return;
  const def = ENCOUNTERS.find(
    (e) => e.atSurveys === world.surveyedCount && !world.encountersDone.includes(e.id),
  );
  if (!def) return;
  world.encountersDone.push(def.id);
  startEncounter(world, def);
}

export function playCard(world, handIndex) {
  if (world.phase !== 'playing') return false;
  if (world.event !== null || world.draft !== null || world.cardsOpen) return false;
  const entry = world.cards.hand[handIndex];
  if (!entry) return false;
  const card = cardById(entry.cardId);
  if (!card) return false;
  if (world.cards.energy < card.cost) {
    showToast(world, `Need ${card.cost} energy for ${card.name} — you have ${world.cards.energy}`, 2.5);
    return false;
  }
  const power = upgradedPower(card, entry.up);
  const bonus = synergyBonus(world.cards.playedTypes, card.effect);
  world.cards.energy -= card.cost;
  world.cards.hand.splice(handIndex, 1);
  world.cards.discard.push(entry);
  world.cards.played += 1;
  world.cards.playedTypes.push(card.type);
  const eff = card.effect;
  if (eff === 'thrust' || eff === 'scoop') {
    world.ship.vx += Math.cos(world.ship.angle) * power;
    world.ship.vy += Math.sin(world.ship.angle) * power;
    if (eff === 'scoop') world.ship.fuel = Math.min(fuelMax(world), world.ship.fuel + power / 10 + (entry.up ? 3 : 0));
    else world.ship.fuel = Math.max(0, world.ship.fuel - 2);
  } else if (eff === 'scan' || eff === 'chart') {
    if (world.scan) world.scan.progress = Math.min(1, world.scan.progress + power / 100);
    world.discoveries = Math.min(DISCOVERIES_MAX, world.discoveries + (eff === 'chart' ? 4 : 0) + (card.id === 'signal-boost' || card.id === 'deep-scan' ? 1 : 0));
    if (eff === 'chart') { for (const c of world.clues) c.solved = c.solved; }
  } else if (eff === 'clue') {
    world.discoveries = Math.min(DISCOVERIES_MAX, world.discoveries + power);
    const next = world.clues.find((c) => !c.solved);
    if (next) addLog(world, `CLUE — ${next.world}: ${next.text}`);
  } else if (eff === 'strike') {
    const dmg = power + bonus;
    if (world.encounter) {
      world.encounter.hp -= dmg;
      addLog(world, `${card.name} hits ${world.encounter.def.name} for ${dmg}${bonus ? ` (scan synergy +${bonus})` : ''}`);
      if (world.encounter.hp <= 0) winEncounter(world);
    } else {
      // In flight: clear the nearest asteroid or mine in range.
      let cleared = 0;
      for (const a of world.asteroids) {
        if (distance(world.ship.x, world.ship.y, a.x, a.y) < 300) { a.x = 99999; a.y = 99999; cleared += 1; break; }
      }
      if (cleared === 0) {
        for (const m of world.mines) {
          if (m.armed && distance(world.ship.x, world.ship.y, m.x, m.y) < 300) { m.armed = false; cleared += 1; break; }
        }
      }
      world.credits += cleared * 5;
      addLog(world, `${card.name} — cleared ${cleared} hazard${cleared === 1 ? '' : 's'}${bonus ? ` (scan synergy +${bonus})` : ''}`);
    }
  } else if (eff === 'shield') {
    world.block += power;
  } else if (eff === 'oxygen') {
    // v7: O2 RECYCLER — refill the life support and patch the hull.
    world.oxygen = Math.min(100, (world.oxygen ?? 100) + power);
    world.ship.hull = Math.min(hullMax(world), world.ship.hull + 4);
  } else if (eff === 'cool') {
    // v7: HEAT SINK — vent solar heat and raise a small block.
    world.heat = Math.max(0, (world.heat ?? 0) - power);
    world.block += 4;
  } else if (eff === 'tri') {
    // v7: TRIANGULATOR — chart two discoveries, three if the beacons
    // already triangulated the route home.
    world.discoveries = Math.min(DISCOVERIES_MAX, world.discoveries + power + (world.triangulated ? 1 : 0));
    if (world.triangulated) world.credits += 10;
    if (world.scan) world.scan.progress = Math.min(1, world.scan.progress + 0.25);
  } else if (eff === 'repair' || eff === 'phoenix' || eff === 'medic') {
    const heal = power + bonus;
    world.ship.hull = Math.min(hullMax(world), world.ship.hull + heal);
    if (eff === 'phoenix') world.ship.fuel = Math.min(fuelMax(world), world.ship.fuel + 10);
    if (eff === 'medic') { for (const k of ['ilya', 'bex', 'mara']) world.crew[k].xp += 1; }
    if (bonus) addLog(world, `Shield synergy: repair +${bonus}`);
  } else if (eff === 'trade' || eff === 'tip') {
    world.credits += power;
    if (eff === 'tip') world.mods.luck = Math.min(3, (world.mods.luck || 0) + 1);
  } else if (eff === 'bio') {
    world.resources.bio += power;
    world.ship.hull = Math.min(hullMax(world), world.ship.hull + (card.id === 'spore-bloom' ? 2 : 0));
    if (card.id === 'seed-pod') world.discoveries = Math.min(DISCOVERIES_MAX, world.discoveries + 1);
  } else if (eff === 'salvage') {
    world.resources.metal += power;
    world.credits += 5;
  } else if (eff === 'boost') {
    world.discoveries = Math.min(DISCOVERIES_MAX, world.discoveries + 1);
    if (world.scan) world.scan.progress = Math.min(1, world.scan.progress + power / 100);
  } else if (eff === 'drone') {
    world.drones = Math.min(3, world.drones + power);
  } else if (eff === 'comet') {
    world.resources.ice += power;
    world.resources.data += 4;
  } else if (eff === 'sweep') {
    let cleared = 0;
    for (const m of world.mines) {
      if (m.armed && distance(world.ship.x, world.ship.y, m.x, m.y) < 300) { m.armed = false; cleared += 1; }
    }
    world.credits += cleared * power;
  } else if (eff === 'forge') {
    const up = world.cards.hand.find((e) => !e.up);
    if (up) { up.up = true; addLog(world, `STARFORGE upgraded ${cardById(up.cardId).name} to +`); }
  }
  spawnRing(world, world.ship.x, world.ship.y, card.rarity === 'rare' ? '#f0d47a' : '#8fe8dd', 110);
  spawnFloatText(world, world.ship.x, world.ship.y - 40, card.name, card.rarity === 'rare' ? '#f0d47a' : '#8fe8dd');
  if (eff === 'shield') spawnRing(world, world.ship.x, world.ship.y, '#7fd4ff', 90);
  if (eff === 'strike' && world.encounter) {
    spawnFlash(world, 'rgba(255,120,60,0.25)', 0.25);
    world.shake = Math.max(world.shake, 0.3);
    spawnFloatText(world, world.ship.x + 120, world.ship.y - 60, `-${power + bonus}`, '#ff9a70');
  }
  if (world.encounter === null || world.encounter.hp > 0) {
    showToast(world, `${card.name} — ${card.desc}`, 2.5);
  }
  return true;
}

function winEncounter(world) {
  const enc = world.encounter;
  if (!enc) return;
  world.cards.encountersWon += 1;
  world.credits += enc.def.reward;
  addLog(world, `⚔ ${enc.def.name} defeated — +${enc.def.reward} cr · draft a new card!`);
  showToast(world, `${enc.def.name} defeated — +${enc.def.reward} cr`, 4);
  burst(world, world.ship.x, world.ship.y, '#f0d47a', 40);
  world.encounter = null;
  world.block = 0;
  world.cards.energy = world.cards.energyMax;
  // Victory draft: 1 of 3 cards, straight into the deck.
  const pool = CARDS.filter((c) => c.rarity !== 'rare' || world.cardRng() < 0.5);
  const cards = [];
  const seen = new Set();
  let guard = 0;
  while (cards.length < 3 && guard++ < 60) {
    const card = pool[Math.floor(world.cardRng() * pool.length)];
    if (card && !seen.has(card.id)) { seen.add(card.id); cards.push(card); }
  }
  if (cards.length > 0) {
    world.draft = { cards, forSurveys: world.surveyedCount, fromEncounter: true };
  }
  maybeTriggerDraft(world);
}

export function endEncounterTurn(world) {
  if (world.encounter === null) return false;
  const enc = world.encounter;
  // Enemy acts: attack, then brace (its intent alternates).
  if (enc.intent === 'attack') {
    const taken = damageHull(world, enc.def.atk);
    addLog(world, `${enc.def.name} attacks — hull -${taken}${world.block > 0 ? ' (blocked)' : ''}`);
    enc.intent = 'brace';
  } else {
    enc.hp = Math.min(enc.max, enc.hp + 6);
    addLog(world, `${enc.def.name} braces — +6 HP`);
    enc.intent = 'attack';
  }
  enc.turn += 1;
  world.block = 0;
  world.cards.energy = world.cards.energyMax;
  world.cards.playedTypes = [];
  world.cards.discard.push(...world.cards.hand);
  world.cards.hand = [];
  drawCards(world, ENCOUNTER_HAND_SIZE);
  if (world.ship.hull <= 0) {
    world.ship.hull = 0;
    world.phase = 'lost';
    world.loseReason = `${enc.def.name} broke the SS Rust Tide apart.`;
    world.runSummary = runSummary(world);
    world.encounter = null;
  }
  return true;
}

export function fleeEncounter(world) {
  if (world.encounter === null) return false;
  const name = world.encounter.def.name;
  world.ship.hull = Math.max(1, world.ship.hull - 6);
  world.ship.fuel = Math.max(0, world.ship.fuel - 10);
  addGuildRep(world, -3); // fleeing costs standing with the Guild
  addLog(world, `Fled from ${name} — hull -6 · fuel -10 · Guild rep -3`);
  showToast(world, `Fled from ${name}`, 3);
  world.encounter = null;
  world.block = 0;
  world.cards.energy = world.cards.energyMax;
  return true;
}

// --- card smith: trim and upgrade the deck at the station ---
export function removeCardAtStation(world) {
  if (world.phase !== 'playing' || !nearStation(world)) {
    showToast(world, 'Dock at the home station to use the card smith');
    return false;
  }
  const sig = new Set(['patchwork', 'chart-sense', 'spore-bloom']);
  const idx = [...world.cards.deck, ...world.cards.hand, ...world.cards.discard]
    .findIndex((e) => e && !sig.has(e.cardId) && cardById(e.cardId)?.rarity === 'common');
  const all = [...world.cards.deck, ...world.cards.hand, ...world.cards.discard];
  if (idx < 0 || all[idx] === undefined) {
    showToast(world, 'No removable common card in the deck');
    return false;
  }
  if (world.credits < CARD_SMITH_REMOVE_COST) {
    showToast(world, `Need ${CARD_SMITH_REMOVE_COST} cr to remove a card — you have ${world.credits}`);
    return false;
  }
  const entry = all[idx];
  const removeFrom = (arr) => {
    const i = arr.findIndex((e) => e.uid === entry.uid);
    if (i >= 0) arr.splice(i, 1);
  };
  removeFrom(world.cards.deck);
  removeFrom(world.cards.hand);
  removeFrom(world.cards.discard);
  world.credits -= CARD_SMITH_REMOVE_COST;
  addLog(world, `Card smith removed ${cardById(entry.cardId).name} — -${CARD_SMITH_REMOVE_COST} cr`);
  showToast(world, `Removed ${cardById(entry.cardId).name} from your deck`, 3);
  return true;
}

export function upgradeCardAtStation(world) {
  if (world.phase !== 'playing' || !nearStation(world)) {
    showToast(world, 'Dock at the home station to use the card smith');
    return false;
  }
  const all = [...world.cards.deck, ...world.cards.hand, ...world.cards.discard];
  const entry = all.find((e) => e && !e.up);
  if (!entry) {
    showToast(world, 'Every card in the deck is already upgraded');
    return false;
  }
  if (world.credits < CARD_SMITH_UPGRADE_COST) {
    showToast(world, `Need ${CARD_SMITH_UPGRADE_COST} cr to upgrade a card — you have ${world.credits}`);
    return false;
  }
  entry.up = true;
  world.credits -= CARD_SMITH_UPGRADE_COST;
  addLog(world, `Card smith upgraded ${cardById(entry.cardId).name} to + — -${CARD_SMITH_UPGRADE_COST} cr`);
  showToast(world, `Upgraded ${cardById(entry.cardId).name} to +`, 3);
  return true;
}

// --- v6 screens & actions (toggles and wrappers with logging) ---
export function toggleHelp(world) {
  world.helpOpen = !world.helpOpen;
  return true;
}
export function toggleTech(world) {
  if (world.phase !== 'playing') return false;
  world.techOpen = !world.techOpen;
  if (world.techOpen) { world.logbookOpen = false; world.marketOpen = false; }
  return true;
}
export function toggleLogbook(world) {
  if (world.phase !== 'playing' && world.phase !== 'title') return false;
  world.logbookOpen = !world.logbookOpen;
  if (world.logbookOpen) world.techOpen = false;
  return true;
}
export function cycleFormation(world) {
  if (world.phase !== 'playing') return false;
  const i = DRONE_FORMATIONS.indexOf(world.droneFormation);
  world.droneFormation = DRONE_FORMATIONS[(i + 1) % DRONE_FORMATIONS.length];
  addLog(world, `Drones re-formed: ${world.droneFormation} formation`);
  showToast(world, `Drones — ${world.droneFormation} formation`, 2.5);
  return true;
}
export function refine(world) {
  if (world.phase !== 'playing' || !nearStation(world)) {
    showToast(world, 'Dock at the home station to use the refinery');
    return false;
  }
  const recipe = refineModule(world);
  if (!recipe) {
    showToast(world, 'Refinery: nothing to refine — hold the inputs for a recipe');
    return false;
  }
  const made = recipe.out ? Object.entries(recipe.out).map(([k, v]) => `+${v} ${k.toUpperCase()}`).join(' · ') : `+${recipe.outFuel} fuel`;
  addLog(world, `Refinery: ${recipe.name} → ${made}`);
  showToast(world, `Refined: ${recipe.name} → ${made}`, 3);
  addGuildRep(world, 1);
  return true;
}
export function salvage(world) {
  const bp = salvageModule(world);
  if (!bp) {
    showToast(world, 'No wreck in range — fly close to a wreck site (see the map)');
    return false;
  }
  addLog(world, `Salvaged a wreck — blueprint recovered: ${bp.name} (${bp.desc})`);
  showToast(world, `Blueprint recovered: ${bp.name} — ${bp.desc}`, 4);
  burst(world, world.ship.x, world.ship.y, '#f0d47a', 24);
  return true;
}
export function buyTechNode(world, index) {
  const node = buyTechModule(world, index);
  if (!node) {
    showToast(world, 'Tech: cannot buy that node — check credits and resources');
    return false;
  }
  addLog(world, `Tech researched: ${node.name} — ${node.desc}`);
  showToast(world, `Tech: ${node.name} installed — ${node.desc}`, 3.5);
  burst(world, world.station.x, world.station.y, '#8fe8dd', 20);
  return true;
}

export function toggleCardsView(world) {
  if (world.phase !== 'playing' && world.phase !== 'map') return false;
  world.cardsOpen = !world.cardsOpen;
  return true;
}

export function firePulse(world) {
  if (world.phase !== 'playing' || world.pulseLeft <= 0 || world.event !== null || world.draft !== null) return false;
  world.pulseLeft -= 1;
  let cleared = 0;
  for (const a of world.asteroids) {
    if (distance(world.ship.x, world.ship.y, a.x, a.y) < 260) {
      a.x = 99999; a.y = 99999; cleared += 1;
    }
  }
  for (const m of world.mines) {
    if (m.armed && distance(world.ship.x, world.ship.y, m.x, m.y) < 260) {
      m.armed = false; cleared += 1;
    }
  }
  world.credits += cleared * 5;
  burst(world, world.ship.x, world.ship.y, '#8fe8dd', 30);
  spawnRing(world, world.ship.x, world.ship.y, '#8fe8dd', 260);
  addLog(world, `PULSE fired — cleared ${cleared} hazards · +${cleared * 5} cr`);
  showToast(world, `PULSE — ${cleared} hazards cleared`, 3);
  return true;
}

export function burst(world, x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 30 + Math.random() * 140;
    world.fx.push({
      x, y,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0, maxLife: 0.5 + Math.random() * 0.7,
      color, size: 1.5 + Math.random() * 2.5,
    });
  }
  if (world.fx.length > 400) world.fx.splice(0, world.fx.length - 400);
}

// --- visual effects layer: one small, code-drawn effect per trigger.
// Every effect below is spawned by the code that causes it — no orphan
// effects, no effect without a cause. Particles are capped (see burst).
export function spawnFloatText(world, x, y, text, color = '#e8eeff') {
  world.fxText.push({ x, y, text, color, life: 0, maxLife: 1.6 });
  if (world.fxText.length > 24) world.fxText.shift();
}
export function spawnRing(world, x, y, color = '#8fe8dd', maxR = 120) {
  world.rings.push({ x, y, r: 8, maxR, life: 0, maxLife: 0.7, color });
  if (world.rings.length > 12) world.rings.shift();
}
export function spawnFlash(world, color, seconds = 0.4) {
  world.flash = { color, until: world.time + seconds };
}
export function stepFx(world, dt) {
  for (const r of world.rings) {
    r.life += dt;
    r.r = 8 + (r.maxR - 8) * Math.min(1, r.life / r.maxLife);
  }
  world.rings = world.rings.filter((r) => r.life < r.maxLife);
  for (const t of world.fxText) {
    t.life += dt;
    t.y -= 22 * dt;
  }
  world.fxText = world.fxText.filter((t) => t.life < t.maxLife);
}

function stepFlare(world, dt) {
  const flare = world.flare;
  if (flare.state === 'quiet') {
    if (world.time >= flare.nextAt) {
      flare.state = 'warning';
      flare.t = 0;
      spawnFlash(world, 'rgba(255,170,40,0.30)', 0.5);
      addLog(world, 'Solar flare warning — get inside 300 of the sun or ride it out');
      showToast(world, 'SOLAR FLARE INCOMING', 4);
    }
    return;
  }
  flare.t += dt;
  if (flare.state === 'warning' && flare.t >= FLARE_WARN_TIME) {
    flare.state = 'active';
    flare.t = 0;
    addLog(world, 'Solar flare active — hull taking damage outside the shield');
  } else if (flare.state === 'active') {
    const sunD = distance(world.ship.x, world.ship.y, 0, 0);
    if (sunD > FLARE_SHIELD_RANGE) {
      damageHull(world, FLARE_DAMAGE * (world.mods.shield ? 0.5 : 1) * dt);
    }
    if (flare.t >= FLARE_ACTIVE_TIME) {
      flare.state = 'quiet';
      flare.t = 0;
      flare.nextAt = world.time + FLARE_CYCLE;
      addLog(world, 'Flare passed — skies clear');
    }
  }
}

function stepAsteroids(world, dt) {
  for (const a of world.asteroids) {
    a.angle += (a.speed / a.radius) * dt;
    a.rot += a.vr * dt;
    a.x = Math.cos(a.angle) * a.radius;
    a.y = Math.sin(a.angle) * a.radius;
  }
  if (world.hitCooldown > 0) world.hitCooldown -= dt;
  const ship = world.ship;
  const shipR = shipRadius(world); // v8: the ship's collision radius grows with it
  for (const a of world.asteroids) {
    const d = distance(ship.x, ship.y, a.x, a.y);
    // Near miss: an asteroid grazing the hull pays +25 cr, once per pass.
    if (d < a.r + shipR + NEAR_MISS_RANGE && d >= a.r + shipR && !a.nearMissed) {
      a.nearMissed = true;
      world.credits += NEAR_MISS_REWARD;
      spawnFloatText(world, ship.x, ship.y - 40, `NEAR MISS +${NEAR_MISS_REWARD} cr`, '#f0d47a');
      addLog(world, `NEAR MISS — an asteroid grazed the hull · +${NEAR_MISS_REWARD} cr`);
    } else if (d > a.r + shipR + NEAR_MISS_RANGE + 80) {
      a.nearMissed = false;
    }
    if (d < a.r + shipR && world.hitCooldown <= 0) {
      damageHull(world, ASTEROID_HIT_DAMAGE);
      world.stats.hits += 1;
      world.hitCooldown = ASTEROID_HIT_COOLDOWN;
      world.shake = 0.45;
      const nx = (ship.x - a.x) / (d || 1);
      const ny = (ship.y - a.y) / (d || 1);
      ship.vx += nx * 170;
      ship.vy += ny * 170;
      a.angle += 0.01;
      burst(world, ship.x, ship.y, '#e8a860', 14);
      addLog(world, `Asteroid strike — hull ${Math.max(0, Math.round(ship.hull))}%`);
      showToast(world, 'ASTEROID STRIKE — hull damaged', 2.5);
      break;
    }
  }
}

function stepMines(world, dt) {
  if (world.hitCooldown > 0) return;
  for (const m of world.mines) {
    if (!m.armed) continue;
    const d = distance(world.ship.x, world.ship.y, m.x, m.y);
    if (d < MINE_TRIGGER_RANGE) {
      m.armed = false;
      damageHull(world, MINE_DAMAGE);
      world.stats.hits += 1;
      world.hitCooldown = ASTEROID_HIT_COOLDOWN;
      world.shake = 0.45;
      burst(world, m.x, m.y, '#ff6b5e', 16);
      addLog(world, `Drift mine! — hull ${Math.max(0, Math.round(world.ship.hull))}%`);
      showToast(world, 'DRIFT MINE — hull damaged', 2.5);
      break;
    }
  }
}

function stepHazards(world, dt) {
  if (world.hazardCooldown > 0) world.hazardCooldown -= dt;
  const ship = world.ship;
  // VOID MAW (black hole): pull inside its range, burn inside the edge,
  // heavy damage past the horizon.
  const bh = world.blackhole;
  const bd = distance(ship.x, ship.y, bh.x, bh.y);
  if (bd < BLACKHOLE.pullRange) {
    const pull = 90 * (1 - bd / BLACKHOLE.pullRange) * dt;
    const nx = (bh.x - ship.x) / (bd || 1);
    const ny = (bh.y - ship.y) / (bd || 1);
    ship.vx += nx * pull;
    ship.vy += ny * pull;
    if (!world.bhWarned) {
      world.bhWarned = true;
      addLog(world, 'VOID MAW — black hole ahead! Its pull is dragging the ship');
      showToast(world, '⚠ VOID MAW — BLACK HOLE — KEEP CLEAR ⚠', 4);
    }
    if (bd < BLACKHOLE.burnRange && world.hazardCooldown <= 0) {
      const dmg = bd < BLACKHOLE.horizonRange ? 20 : 6;
      damageHull(world, dmg * dt * 3);
      world.shake = 0.3;
      if (world.hazardCooldown <= 0) world.hazardCooldown = 0.5;
    }
  } else if (bd > BLACKHOLE.pullRange + 150) {
    world.bhWarned = false;
  }
  // LANTERN STAR (pulsar): twin beams sweep around; standing in a beam burns.
  const ps = world.pulsar;
  ps.beamAngle = world.time * PULSAR.beamSpeed;
  const pd = distance(ship.x, ship.y, ps.x, ps.y);
  if (pd < PULSAR.beamLen) {
    const toShip = Math.atan2(ship.y - ps.y, ship.x - ps.x);
    let diff = Math.abs(toShip - ps.beamAngle) % Math.PI;
    if (diff > Math.PI / 2) diff = Math.PI - diff;
    const inBeam = diff < PULSAR.beamHalfAngle;
    if (inBeam) {
      if (!world.pulsarWarned) {
        world.pulsarWarned = true;
        addLog(world, 'LANTERN STAR beam sweeping over the ship — hull burning');
        showToast(world, '⚠ PULSAR BEAM — MOVE OUT OF THE LIGHT ⚠', 3);
      }
      damageHull(world, 5 * dt);
      world.shake = Math.max(world.shake, 0.15);
    } else {
      world.pulsarWarned = false;
    }
  }
}

function stepDrones(world, dt) {
  if (world.drones <= 0) return;
  // Lantern Bees fly in formation and pick off asteroids that get too close.
  for (const a of world.asteroids) {
    const d = distance(world.ship.x, world.ship.y, a.x, a.y);
    if (d < 150) {
      a.x = 99999; a.y = 99999;
      world.credits += 5;
      burst(world, a.x, a.y, '#f0d47a', 10);
      addLog(world, 'Lantern Bee cleared an asteroid — +5 cr');
      break;
    }
  }
}

// v8: Pip, the ship's pet drone — rides 55 px off the nose and scoops
// metal from any asteroid it passes within reach, but only while the ship
// is actually flying, so parked scans never change the totals.
function stepPet(world, dt) {
  const pet = world.pet;
  const speed = Math.hypot(world.ship.vx, world.ship.vy);
  const pa = Math.atan2(world.ship.vy, world.ship.vx) + 2.4;
  const px = world.ship.x + Math.cos(pa) * 55;
  const py = world.ship.y + Math.sin(pa) * 55;
  pet.x += (px - pet.x) * Math.min(1, dt * 6);
  pet.y += (py - pet.y) * Math.min(1, dt * 6);
  pet.timer -= dt;
  if (pet.timer <= 0) {
    pet.timer = PET_SCOOP_EVERY;
    if (speed > 50) {
      const reach = 180 + 60 * (pet.level - 1);
      for (const a of world.asteroids) {
        if (distance(pet.x, pet.y, a.x, a.y) < reach) {
          a.x = 99999; a.y = 99999;
          world.resources.metal = (world.resources.metal ?? 0) + 2;
          pet.scoops += 1;
          spawnFloatText(world, pet.x, pet.y - 18, 'PIP +2 metal', '#9be8ff');
          if (pet.scoops >= 5 && pet.level === 1) { pet.level = 2; addLog(world, 'PIP grew up — scoop range up'); }
          else if (pet.scoops >= 12 && pet.level === 2) { pet.level = 3; addLog(world, 'PIP is a veteran now — scoop range up'); }
          break;
        }
      }
    }
  }
}

// --- v8: eat-to-grow ---
// Spawn a prey ship near the player (nearShip: right beside the nose, for
// staging/tests). Prey drift on their own velocity and despawn after a
// minute or far from the sun.
export function spawnPrey(world, kind, nearShip = false) {
  const def = preyDef(kind);
  let x, y, vx, vy;
  if (nearShip) {
    x = world.ship.x + 20;
    y = world.ship.y;
    vx = 0; vy = 0;
  } else {
    const a = Math.random() * Math.PI * 2;
    const d = 500 + Math.random() * 200;
    x = world.ship.x + Math.cos(a) * d;
    y = world.ship.y + Math.sin(a) * d;
    const va = Math.random() * Math.PI * 2;
    vx = Math.cos(va) * def.speed;
    vy = Math.sin(va) * def.speed;
  }
  const prey = { kind, name: def.name, size: def.size, x, y, vx, vy, angle: Math.atan2(vy, vx), life: 0, hp: def.hp ?? 30, maxHp: def.hp ?? 30, fireTimer: 0, fleeing: false };
  world.prey.push(prey);
  return prey;
}

function eatPrey(world, prey) {
  const def = preyDef(prey.kind);
  world.prey = world.prey.filter((p) => p !== prey);
  world.eaten += 1;
  world.eatsInTier += 1;
  world.ship.fuel = Math.max(0, world.ship.fuel - EAT_FUEL_COST);
  world.ship.hull = Math.min(hullMax(world), world.ship.hull + EAT_HULL_GAIN);
  world.credits += def.rewardCr;
  for (const [k, v] of Object.entries(def.reward)) world.resources[k] = (world.resources[k] ?? 0) + v;
  burst(world, prey.x, prey.y, '#f0d47a', 18);
  spawnRing(world, prey.x, prey.y, '#f0d47a', 140);
  spawnFloatText(world, world.ship.x, world.ship.y - 46, `EATEN ${def.name} +${def.rewardCr}cr`, '#f0d47a');
  addLog(world, `Absorbed a ${def.name} — +${def.rewardCr} cr · the ship grows`);
  if (def.hostile) {
    world.bounties += 1;
    world.credits += def.bounty;
    addGuildRep(world, 2);
    addLog(world, `BOUNTY CLAIMED — a pirate patrol, +${def.bounty} cr · Guild +2`);
    spawnFloatText(world, world.ship.x, world.ship.y - 66, `BOUNTY +${def.bounty}cr`, '#ff9a70');
  }
  const tier = SIZE_TIERS[world.sizeTier];
  if (tier.eatsToNext > 0 && world.eatsInTier >= tier.eatsToNext) {
    world.sizeTier += 1;
    world.eatsInTier = 0;
    world.credits += TIER_UP_BONUS;
    spawnFlash(world, 'rgba(240, 212, 122, 0.35)', 0.6);
    burst(world, world.ship.x, world.ship.y, '#ffd94d', 30);
    spawnFloatText(world, world.ship.x, world.ship.y - 70, `GROWTH — ${sizeTierName(world)}!`, '#ffd94d');
    addLog(world, `The SS Rust Tide grows — now a ${sizeTierName(world)}-class ship · +${TIER_UP_BONUS} cr`);
    showToast(world, `THE SHIP GROWS — ${sizeTierName(world)} CLASS`, 3);
  }
}

function stepPrey(world, dt, input) {
  // Prey only drifts in while the ship is flying — a parked ship never
  // gets a surprise visitor, and parked scans stay deterministic.
  const speed = Math.hypot(world.ship.vx, world.ship.vy);
  world.preyTimer -= dt;
  if (world.preyTimer <= 0) {
    world.preyTimer = PREY_SPAWN_EVERY;
    if ((input?.thrust || speed > 50) && world.prey.length < PREY_MAX) {
      // v9: busier skies — pirates join the traffic, and every third
      // spawn is a three-shuttle convoy instead of a single ship.
      const roll = Math.random();
      const kind = roll < 0.38 ? 'shuttle' : roll < 0.6 ? 'freighter' : roll < 0.8 ? 'patrol' : 'pirate';
      world.spawnCount = (world.spawnCount ?? 0) + 1;
      if (world.spawnCount % 3 === 0) {
        for (let i = 0; i < 3 && world.prey.length < PREY_MAX; i += 1) spawnPrey(world, 'shuttle');
      } else {
        spawnPrey(world, kind);
      }
    }
  }
  const shipR = shipRadius(world);
  for (const prey of [...world.prey]) {
    prey.life += dt;
    prey.x += prey.vx * dt;
    prey.y += prey.vy * dt;
    prey.angle = Math.atan2(prey.vy, prey.vx);
    if (prey.life > 60 || Math.hypot(prey.x, prey.y) > 4200) {
      world.prey = world.prey.filter((p) => p !== prey);
      continue;
    }
    // v9: pirate AI — chases the player inside range, shoots back every
    // couple of seconds, and turns tail when its hull is nearly gone.
    if (prey.kind === 'pirate') {
      const dShip = Math.hypot(world.ship.x - prey.x, world.ship.y - prey.y);
      if (prey.hp <= PIRATE_FLEE_HP) {
        prey.fleeing = true;
        const away = Math.atan2(prey.y - world.ship.y, prey.x - world.ship.x);
        prey.vx = Math.cos(away) * preyDef('pirate').speed * 1.4;
        prey.vy = Math.sin(away) * preyDef('pirate').speed * 1.4;
      } else if (dShip < PIRATE_CHASE_RANGE) {
        const toward = Math.atan2(world.ship.y - prey.y, world.ship.x - prey.x);
        prey.vx = Math.cos(toward) * preyDef('pirate').speed;
        prey.vy = Math.sin(toward) * preyDef('pirate').speed;
        prey.fireTimer = (prey.fireTimer ?? 0) - dt;
        if (prey.fireTimer <= 0 && dShip < PIRATE_SHOT_RANGE) {
          prey.fireTimer = PIRATE_FIRE_EVERY;
          const a = Math.atan2(world.ship.y - prey.y, world.ship.x - prey.x);
          world.bullets.push({
            x: prey.x, y: prey.y,
            vx: Math.cos(a) * PIRATE_SHOT_SPEED, vy: Math.sin(a) * PIRATE_SHOT_SPEED,
            dmg: PIRATE_SHOT_DAMAGE, pierce: false, life: 0, range: PIRATE_SHOT_RANGE,
            from: 'pirate', hit: false,
          });
          spawnFloatText(world, prey.x, prey.y - 24, 'PIRATE FIRE', '#ff6b5e');
        }
      }
    }
    const d = distance(world.ship.x, world.ship.y, prey.x, prey.y);
    if (d >= shipR + preyRadius(prey)) continue;
    const def = preyDef(prey.kind);
    if (def.hostile && !canEat(world, prey)) {
      // Rammed a patrol too early: it fights back and flees.
      world.prey = world.prey.filter((p) => p !== prey);
      damageHull(world, PATROL_FIGHTBACK_DAMAGE); // a ram, not a bullet: the shield does not stop it
      world.hitCooldown = 1.0;
      burst(world, prey.x, prey.y, '#ff6b5e', 16);
      addLog(world, 'A patrol fought back — the SS Rust Tide is too small to eat it yet');
      showToast(world, 'PATROL FOUGHT BACK — grow bigger first', 3);
    } else if (canEat(world, prey)) {
      if (world.ship.fuel <= EAT_FUEL_COST) {
        // Too low on fuel to absorb: the prey slips away.
        prey.vx = ((prey.x - world.ship.x) / (d || 1)) * 120;
        prey.vy = ((prey.y - world.ship.y) / (d || 1)) * 120;
        if (!prey.warned) {
          prey.warned = true;
          showToast(world, 'Too low on fuel to absorb that ship', 2);
        }
      } else {
        eatPrey(world, prey);
      }
    } else if (preyTooBig(world, prey)) {
      // Too big to eat: shove it aside so it never sits on the ship.
      prey.vx = ((prey.x - world.ship.x) / (d || 1)) * 120;
      prey.vy = ((prey.y - world.ship.y) / (d || 1)) * 120;
    }
  }
}

// --- v9: ship combat — fire the gun, fly the bullets, pay the kills ---
export function canFire(world) {
  return world.phase === 'playing' && world.fireCooldown <= 0
    && world.encounter === null && world.draft === null && world.event === null
    && world.anomaly === null && !world.customOpen && !world.logbookOpen
    && !world.techOpen && !world.helpOpen && !world.cardsOpen
    && world.blackMarket === null;
}

// Hold Shift (or tap the ATTACK button) to fire the fitted gun at the
// nearest ship in range — or straight out the nose when nothing is near.
// The gun costs no fuel, only its cooldown, so combat stays usable on a
// long run. Enemy bullets (from pirates) are red; ours are gold.
export function fireWeapon(world) {
  if (!canFire(world)) return false;
  const weapon = weaponDef(world.custom?.weapon || 'pulse');
  world.fireCooldown = weapon.cooldown;
  const angle = aimAngle(world);
  const noseX = world.ship.x + Math.cos(world.ship.angle) * shipRadius(world);
  const noseY = world.ship.y + Math.sin(world.ship.angle) * shipRadius(world);
  for (let i = 0; i < weapon.pellets; i += 1) {
    const spread = weapon.pellets > 1
      ? (i - (weapon.pellets - 1) / 2) * weapon.spread
      : 0;
    const a = angle + spread;
    world.bullets.push({
      x: noseX, y: noseY,
      vx: Math.cos(a) * weapon.speed, vy: Math.sin(a) * weapon.speed,
      dmg: weapon.dmg, pierce: weapon.pierce, life: 0, range: weapon.range,
      from: 'player', hit: false,
    });
  }
  // Muzzle flash at the nose, a short ring, and a tick of the sound.
  burst(world, noseX, noseY, '#ffd34d', 5);
  return true;
}

function stepBullets(world, dt) {
  const shipR = shipRadius(world);
  for (const b of [...world.bullets]) {
    b.life += dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const flown = Math.hypot(b.vx, b.vy) * b.life;
    if (b.life > 4 || flown > (b.range ?? 720) || Math.hypot(b.x, b.y) > 4500) {
      world.bullets = world.bullets.filter((x) => x !== b);
      continue;
    }
    if (b.from === 'player') {
      for (const prey of [...world.prey]) {
        if (b.hitPrey?.has(prey)) continue; // a piercing bullet never hits the same ship twice
        if (Math.hypot(prey.x - b.x, prey.y - b.y) > preyHitRadius(prey)) continue;
        (b.hitPrey ??= new Set()).add(prey);
        damagePrey(world, prey, b.dmg);
        if (!b.pierce) {
          b.hit = true;
          world.bullets = world.bullets.filter((x) => x !== b);
        }
        break;
      }
    } else {
      // A pirate's shot: hits the player (or Pip, who is too small to hit).
      if (Math.hypot(world.ship.x - b.x, world.ship.y - b.y) <= shipR + 4) {
        world.bullets = world.bullets.filter((x) => x !== b);
        damageHull(world, b.dmg, true); // v9: pirate fire is combat damage — the shield takes it first
        burst(world, b.x, b.y, '#ff6b5e', 8);
        spawnFloatText(world, world.ship.x, world.ship.y - 30, `-${b.dmg} HULL`, '#ff6b5e');
      }
    }
  }
  world.bullets = world.bullets.filter((b) => !b.hit && b.life <= 4);
}

// A bullet hit a prey ship: damage number, hit flash, a small shake, and
// a kill — with loot, a streak step, and a bounty check — at 0 hp.
export function damagePrey(world, prey, dmg) {
  prey.hp = (prey.hp ?? preyDef(prey.kind).hp ?? 30) - dmg;
  spawnFloatText(world, prey.x, prey.y - 18, `-${dmg}`, '#ffd34d');
  burst(world, prey.x, prey.y, '#ffd34d', 6);
  world.shake = Math.max(world.shake, 0.12);
  if (prey.hp > 0) return false;
  killPrey(world, prey);
  return true;
}

function killPrey(world, prey) {
  world.prey = world.prey.filter((p) => p !== prey);
  const def = preyDef(prey.kind);
  world.kills = (world.kills ?? 0) + 1;
  if (prey.kind === 'pirate') world.pirateKills = (world.pirateKills ?? 0) + 1;
  // Kill streak: each kill inside the window chains; ×3 and ×5 pay out.
  world.killStreak = (world.killStreak ?? 0) + 1;
  world.killStreakTimer = KILL_STREAK_WINDOW;
  world.killStreakBest = Math.max(world.killStreakBest ?? 0, world.killStreak);
  if (world.killStreak === 3) {
    world.credits += STREAK_BONUS_3;
    spawnFloatText(world, prey.x, prey.y - 36, `STREAK ×3 +${STREAK_BONUS_3} cr`, '#ffd34d');
  }
  if (world.killStreak === 5) {
    world.credits += STREAK_BONUS_5;
    spawnFloatText(world, prey.x, prey.y - 36, `STREAK ×5 +${STREAK_BONUS_5} cr`, '#ffd34d');
  }
  // Loot: the def's credits and resources, plus a 1-in-4 chance of an
  // extra Echo fragment when the kill was a hostile ship.
  world.credits += def.rewardCr;
  for (const [res, n] of Object.entries(def.reward || {})) {
    world.resources[res] = (world.resources[res] || 0) + n;
  }
  if (def.hostile && Math.random() < 0.25) {
    world.fragments = Math.min(3, world.fragments + 1);
    addLog(world, `Destroyed ${def.name} — salvaged an Echo fragment (${world.fragments}/3)`);
  }
  burst(world, prey.x, prey.y, '#ff9a3d', 22);
  spawnRing(world, prey.x, prey.y, '#ff9a3d', 90);
  spawnFloatText(world, prey.x, prey.y - 28, `+${def.rewardCr} cr`, '#f0d47a');
  world.shake = Math.max(world.shake, 0.25);
  addLog(world, `Destroyed ${def.name} (+${def.rewardCr} cr${prey.kind === 'pirate' ? ' · bounty +80 cr' : ''})`);
  if (prey.kind === 'pirate') {
    world.credits += def.bounty ?? 80;
    world.bounties = (world.bounties ?? 0) + 1;
    addGuildRep(world, 2); // the Guild likes dead pirates
  }
  checkBounties(world);
}

// The bounty board pays the moment a contract's target is met — no trip
// back to the station needed, the log and a toast tell you it landed.
export function checkBounties(world) {
  for (const b of world.bountyBoard || []) {
    if (b.paid) continue;
    if (bountyProgress(world, b) < b.need) continue;
    b.done = true;
    b.paid = true;
    world.credits += b.reward;
    addGuildRep(world, 2);
    addLog(world, `BOUNTY PAID — ${b.text}: +${b.reward} cr`);
    showToast(world, `BOUNTY PAID: ${b.text} +${b.reward} cr`, 4);
  }
}

// --- v8: warp gates, rescue pods, black market ---
function stepGates(world, dt) {
  if (world.gateCooldown > 0) world.gateCooldown -= dt;
  if (world.gateCooldown > 0) return;
  // Warping only counts while flying through a gate — a parked ship at a
  // planet that happens to sit near a gate never jumps by accident.
  const speed = Math.hypot(world.ship.vx, world.ship.vy);
  if (speed <= 50) return;
  for (const gate of WARP_GATES) {
    if (distance(world.ship.x, world.ship.y, gate.x, gate.y) >= WARP_RADIUS) continue;
    if (world.ship.fuel < WARP_FUEL_COST) {
      if (!world.gateWarned) {
        world.gateWarned = true;
        showToast(world, 'Warp gate needs 3 fuel — refuel at the station', 3);
      }
      return;
    }
    const other = WARP_GATES.find((g) => g.id !== gate.id);
    world.ship.fuel -= WARP_FUEL_COST;
    world.ship.x = other.x + 100;
    world.ship.y = other.y;
    world.ship.vx = 0; world.ship.vy = 0;
    world.gatesUsed += 1;
    world.gateCooldown = WARP_COOLDOWN;
    world.gateWarned = false;
    burst(world, other.x, other.y, '#9be8ff', 24);
    spawnRing(world, other.x, other.y, '#9be8ff', 200);
    spawnFlash(world, 'rgba(155, 232, 255, 0.3)', 0.5);
    addLog(world, `Warp gate — jumped across the system · −${WARP_FUEL_COST} fuel`);
    showToast(world, 'WARP JUMP', 2);
    return;
  }
}

function stepRescuePod(world, dt, input) {
  const speed = Math.hypot(world.ship.vx, world.ship.vy);
  if (world.rescuePod === null) {
    // Pods only call while the ship is out flying.
    if (!input?.thrust && speed <= 50) return;
    world.rescueTimer -= dt;
    if (world.rescueTimer > 0) return;
    const a = Math.random() * Math.PI * 2;
    const d = 400 + Math.random() * 400;
    world.rescuePod = {
      x: world.ship.x + Math.cos(a) * d, y: world.ship.y + Math.sin(a) * d,
      vx: 15, vy: -8, life: RESCUE_POD_LIFE,
    };
    addLog(world, 'Distress beacon — a rescue pod is drifting out there');
    showToast(world, 'DISTRESS BEACON — rescue pod nearby', 3);
    return;
  }
  const pod = world.rescuePod;
  pod.life -= dt;
  pod.x += pod.vx * dt;
  pod.y += pod.vy * dt;
  if (pod.life <= 0) {
    world.rescuePod = null;
    world.rescueTimer = RESCUE_RESPAWN;
    addLog(world, 'The rescue pod drifted on — too late');
    return;
  }
  if (distance(world.ship.x, world.ship.y, pod.x, pod.y) < shipRadius(world) + 26) {
    world.rescuePod = null;
    world.rescueTimer = RESCUE_RESPAWN;
    world.rescues += 1;
    world.credits += RESCUE_REWARD;
    world.crew.mara.xp += 1;
    addGuildRep(world, 1);
    burst(world, pod.x, pod.y, '#8fe8dd', 14);
    addLog(world, `Rescued a stranded pilot — +${RESCUE_REWARD} cr · Mara +1 XP · Guild +1`);
    showToast(world, `RESCUED A PILOT +${RESCUE_REWARD}cr`, 3);
  }
}

// The black-market trader sails a slow circle at radius 1500. Hail it with
// T when it is close — the panel only opens in range.
function stepTrader(world, dt) {
  const t = world.trader;
  t.angle += TRADER.speed * dt;
  t.x = Math.cos(t.angle) * t.orbit;
  t.y = Math.sin(t.angle) * t.orbit;
  const near = distance(world.ship.x, world.ship.y, t.x, t.y) < TRADER_RANGE;
  if (near && !world.traderNear) showToast(world, 'THE GILDED MOTH — press T to trade', 3);
  world.traderNear = near;
}

export function nearTrader(world) {
  return distance(world.ship.x, world.ship.y, world.trader.x, world.trader.y) < TRADER_RANGE;
}

export function openBlackMarket(world) {
  if (world.encounter !== null || world.anomaly !== null || world.draft !== null || world.event !== null) return false;
  if (!nearTrader(world)) return false;
  world.blackMarket = { };
  return true;
}

export function chooseBlackMarket(world, index) {
  if (world.blackMarket === null) return false;
  if (index === 2) { world.blackMarket = null; return true; }
  if (index === 1) {
    if (world.credits < BLACK_MARKET_ALLOY_COST) { showToast(world, 'Not enough credits', 2); return false; }
    world.credits -= BLACK_MARKET_ALLOY_COST;
    world.resources.alloy = (world.resources.alloy ?? 0) + 10;
    world.blackMarketDeals += 1;
    addLog(world, `Black market — bought 10 alloy for ${BLACK_MARKET_ALLOY_COST} cr`);
  } else {
    if (world.credits < BLACK_MARKET_CARD_COST) { showToast(world, 'Not enough credits', 2); return false; }
    world.credits -= BLACK_MARKET_CARD_COST;
    const card = CARDS[Math.floor(Math.random() * CARDS.length)];
    world.cards.deck.push({ uid: world.nextUid++, cardId: card.id, up: false });
    world.blackMarketDeals += 1;
    addLog(world, `Black market — bought a rare card, ${card.name}, for ${BLACK_MARKET_CARD_COST} cr`);
  }
  world.blackMarket = null;
  return true;
}

// --- v8: asteroid mining (X drills the nearest asteroid) ---
export function mineAsteroid(world) {
  if (world.phase !== 'playing') return false;
  let best = null;
  let bestD = 120;
  for (const a of world.asteroids) {
    const d = distance(world.ship.x, world.ship.y, a.x, a.y);
    if (d < bestD) { best = a; bestD = d; }
  }
  if (best === null) return false;
  if (world.ship.fuel < 1) { showToast(world, 'No fuel to run the drill', 2); return false; }
  best.x = 99999; best.y = 99999;
  world.ship.fuel -= 1;
  world.mined += 1;
  const crystal = Math.random() < 0.3;
  if (crystal) world.resources.crystal = (world.resources.crystal ?? 0) + 2;
  else world.resources.metal = (world.resources.metal ?? 0) + 3;
  burst(world, world.ship.x + Math.cos(world.ship.angle) * 30, world.ship.y + Math.sin(world.ship.angle) * 30, '#c8d4ff', 10);
  addLog(world, crystal ? 'Drilled an asteroid — +2 crystal' : 'Drilled an asteroid — +3 metal');
  return true;
}

// --- v8: the shipyard (S opens it at the station) ---
export function toggleCustom(world) {
  if (world.phase !== 'playing') return false;
  if (world.customOpen) { world.customOpen = false; return true; }
  if (world.encounter !== null || world.anomaly !== null || world.draft !== null || world.event !== null) return false;
  if (!nearStation(world)) { showToast(world, 'Dock at the station to open the shipyard (S)', 3); return false; }
  world.customOpen = true;
  world.customSlot = 0;
  return true;
}

export function chooseCustomSlot(world, index) {
  if (!world.customOpen) return false;
  if (index < 0 || index >= SHIP_PART_SLOTS.length) return false;
  world.customSlot = index;
  return true;
}

export function chooseCustomOption(world, index) {
  if (!world.customOpen) return false;
  const slot = SHIP_PART_SLOTS[world.customSlot];
  const options = partOptions(slot);
  if (index < 0 || index >= options.length) return false;
  const part = options[index];
  if ((world.customOwned[slot] || []).includes(part.id)) {
    world.custom[slot] = part.id;
    addLog(world, `Fitted ${part.name}`);
    return true;
  }
  if (world.credits < part.cost) { showToast(world, `Need ${part.cost} cr for ${part.name}`, 2); return false; }
  world.credits -= part.cost;
  world.customOwned[slot].push(part.id);
  world.custom[slot] = part.id;
  addLog(world, `Bought ${part.name} for ${part.cost} cr — fitted`);
  return true;
}

export function buyEscapePod(world) {
  if (!world.customOpen) return false;
  if (world.escapePod) { showToast(world, 'Escape pod already fitted', 2); return false; }
  if (world.credits < ESCAPE_POD_COST) { showToast(world, `Escape pod costs ${ESCAPE_POD_COST} cr`, 2); return false; }
  world.credits -= ESCAPE_POD_COST;
  world.escapePod = true;
  addLog(world, `Bought an escape pod for ${ESCAPE_POD_COST} cr — one hull save`);
  return true;
}

function stepShip(world, input, dt) {
  const ship = world.ship;
  const thrust = thrustPower(world);
  const turn = SHIP_TURN * customTurnMult(world); // v8: swept/twin wings turn faster
  if (input.left) ship.angle -= turn * dt;
  if (input.right) ship.angle += turn * dt;
  if (input.thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * thrust * dt;
    ship.vy += Math.sin(ship.angle) * thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - FUEL_THRUST_DRAIN * customFuelMult(world) * diffFuelMult(world) * dt); // v8: fusion drive sips fuel
    const bx = ship.x - Math.cos(ship.angle) * 16;
    const by = ship.y - Math.sin(ship.angle) * 16;
    world.fx.push({
      x: bx, y: by,
      vx: -Math.cos(ship.angle) * 90 + (Math.random() - 0.5) * 40,
      vy: -Math.sin(ship.angle) * 90 + (Math.random() - 0.5) * 40,
      life: 0, maxLife: 0.3 + Math.random() * 0.2,
      color: Math.random() < 0.5 ? '#ffb347' : '#ff7847',
      size: 2 + Math.random() * 2,
    });
  }
  if (input.brake) {
    ship.vx *= Math.max(0, 1 - 2.4 * dt);
    ship.vy *= Math.max(0, 1 - 2.4 * dt);
    ship.fuel = Math.max(0, ship.fuel - FUEL_BRAKE_DRAIN * dt);
  }
  ship.vx *= Math.max(0, 1 - SHIP_DRAG * dt);
  ship.vy *= Math.max(0, 1 - SHIP_DRAG * dt);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
}

// One simulation step. `input` holds held keys; edge actions (scan, map, pause)
// are consumed by the caller and arrive here as one-frame flags.
export function stepWorld(world, input, dt) {
  if (world.phase !== 'playing') return;
  if (world.event !== null) return; // event choice panel: the world waits
  if (world.draft !== null) return; // card draft: the world waits
  if (world.encounter !== null) return; // card combat: the world waits
  if (world.anomaly !== null) return; // anomaly card: the world waits
  if (world.cardsOpen) return; // card collection view: the world waits
  if (world.techOpen || world.logbookOpen || world.helpOpen) return; // panels pause the world
  if (world.customOpen) return; // v8 shipyard: the world waits
  if (world.blackMarket !== null) return; // v8 black market: the world waits
  dt = Math.min(dt, 0.05);
  world.time += dt;
  // v7 life support + solar heat. Oxygen drains slowly in flight (0.05/s,
  // a full tank lasts the mission) and refills fast docked; at 0 the hull
  // bleeds 1/s. Heat rises only close to the sun (inside 600px, faster the
  // closer you fly) and vents at the station; past 92 the hull cooks 2/s.
  // Both are slow enough that no existing timed test or play-test step
  // can reach a penalty by accident.
  const sunD = Math.hypot(world.ship.x, world.ship.y);
  if (nearStation(world)) {
    world.oxygen = Math.min(100, world.oxygen + 12 * dt);
    world.heat = Math.max(0, world.heat - 15 * dt);
  } else {
    world.oxygen = Math.max(0, world.oxygen - 0.05 * dt);
    if (sunD < 600) world.heat = Math.min(100, world.heat + 5 * (1 - sunD / 600) * dt);
    else world.heat = Math.max(0, world.heat - 5 * dt);
  }
  world.maxHeat = Math.max(world.maxHeat || 0, world.heat);
  if (world.oxygen <= 0 && world.ship.hull > 0) {
    world.ship.hull = Math.max(0, world.ship.hull - 1 * dt);
    if (Math.floor(world.time * 2) !== Math.floor((world.time - dt) * 2)) {
      showToast(world, '⚠ OXYGEN EMPTY — hull bleeding, dock to refill', 1);
    }
  }
  if (world.heat > 92 && world.ship.hull > 0) {
    world.ship.hull = Math.max(0, world.ship.hull - 2 * dt);
  }
  // Sol change: crew needs drain 2 per Sol (docking restores them below).
  const solNow = solOf(world);
  if (solNow !== world.lastSol) {
    const elapsed = Math.max(0, solNow - world.lastSol);
    world.lastSol = solNow;
    for (const k of Object.keys(world.needs)) {
      world.needs[k].value = Math.max(0, world.needs[k].value - 2 * elapsed);
    }
  }

  for (const p of world.planets) {
    p.angle += (14 / p.orbit) * dt;
    const pos = planetPosition(p);
    p.x = pos.x;
    p.y = pos.y;
  }
  // Comet Moth sweeps its wide orbit, faster than any planet.
  world.comet.angle += (38 / COMET_ORBIT) * dt;
  world.comet.x = Math.cos(world.comet.angle) * COMET_ORBIT;
  world.comet.y = Math.sin(world.comet.angle) * COMET_ORBIT;
  // TIDE circles Halcyon-12; Twin Sun circles SOL.
  const moon = world.scannables.find((b) => b.id === 'moon');
  const halcyon = world.planets.find((p) => p.id === 'halcyon');
  moon.angle += (26 / moon.orbit) * dt;
  moon.x = halcyon.x + Math.cos(moon.angle) * moon.orbit;
  moon.y = halcyon.y + Math.sin(moon.angle) * moon.orbit;
  world.twin.angle += (18 / TWIN_ORBIT) * dt;
  world.twin.x = Math.cos(world.twin.angle) * TWIN_ORBIT;
  world.twin.y = Math.sin(world.twin.angle) * TWIN_ORBIT;
  stepHazards(world, dt);

  stepShip(world, input, dt);
  stepAsteroids(world, dt);
  stepFlare(world, dt);
  stepMines(world, dt);
  stepDrones(world, dt);
  // v8 living system: prey ships to eat, warp gates, rescue pods, Pip, trader.
  stepPrey(world, dt, input);
  stepBullets(world, dt); // v9: bullets fly, hit, and kill
  // v9: the shield recharges after a few quiet seconds — faster when
  // power is routed to SHIELD — and the kill-streak window ticks down.
  world.fireCooldown = Math.max(0, world.fireCooldown - dt);
  world.shieldTimer += dt;
  if (world.shieldTimer > SHIELD_RECHARGE_DELAY && (world.shield ?? 0) < SHIELD_MAX) {
    const rate = world.powerRoute === 'SHIELD' ? SHIELD_RECHARGE_SHIELD_ROUTE : SHIELD_RECHARGE;
    world.shield = Math.min(SHIELD_MAX, (world.shield ?? 0) + rate * dt);
  }
  if (world.killStreakTimer > 0) {
    world.killStreakTimer -= dt;
    if (world.killStreakTimer <= 0) world.killStreak = 0;
  }
  stepGates(world, dt);
  stepRescuePod(world, dt, input);
  stepPet(world, dt);
  stepTrader(world, dt);
  // Chart Relay colony: grows a level every 2 sols (max 3) and pays
  // 15 cr per level every new Sol while the relay stands.
  const colonyTick = tickColony(world, solOf(world));
  if (colonyTick) {
    world.relayLastSol = solOf(world);
    spawnFloatText(world, world.ship.x, world.ship.y - 40, `COLONY +${colonyTick.paid} cr`, '#f0d47a');
    addLog(world, `COLONY on ${colonyTick.name} paid out — +${colonyTick.paid} cr${colonyTick.leveled ? ' · grew to Lv' + colonyTick.level : ''}`);
  }
  // MOTH RUN expiry: the comet slips away when the window closes.
  if (world.mothRun !== null && world.time > world.mothRun.until) {
    world.mothRun = null;
    addLog(world, 'The Comet Moth slipped away — the MOTH RUN is over');
    showToast(world, 'The Comet Moth slipped away…', 3);
  }
  // Bex mends the hull in flight, faster when she is bright.
  if (crewLevel(world, 'bex') >= 1 && world.ship.hull < hullMax(world) && world.ship.hull > 0) {
    world.ship.hull = Math.min(hullMax(world), world.ship.hull + 0.5 * crewLevel(world, 'bex') * moodMult(world, 'bex') * dt);
  }

  if (world.scan !== null) {
    const { planet } = world.scan;
    const d = distance(world.ship.x, world.ship.y, planet.x, planet.y) - planet.size;
    if (d > SCAN_RANGE_PAD + 60) {
      world.scan = null;
      showToast(world, 'Scan lost — drifted out of range', 2.5);
    } else {
      world.scan.progress += dt / scanTime(world);
      if (world.scan.progress >= 1) finishScan(world);
    }
  }

  if (nearStation(world)) {
    // Docking restores crew needs (Space Haven-style): rest and rations.
    for (const k of Object.keys(world.needs)) {
      world.needs[k].value = Math.min(100, world.needs[k].value + 5 * dt);
    }
    // Docking resets the survey streak (once per arrival).
    if (!world.dockedFlag) {
      world.dockedFlag = true;
      if (world.streak > 0) {
        addLog(world, `Docked — survey streak ×${world.streak} banked`);
        world.streak = 0;
      }
    }
    const ship = world.ship;
    if (ship.fuel < fuelMax(world) || ship.hull < hullMax(world)) {
      ship.fuel = Math.min(fuelMax(world), ship.fuel + REFUEL_RATE * dt);
      ship.hull = Math.min(hullMax(world), ship.hull + REPAIR_RATE * dt);
    }
    if (world.surveyedCount >= world.planets.length && world.echoShards >= ECHO_SHARDS_NEEDED) {
      world.phase = 'won';
      world.runSummary = runSummary(world);
      spawnFlash(world, 'rgba(240,212,122,0.35)', 0.8);
      for (let i = 0; i < 5; i++) burst(world, world.ship.x + (i - 2) * 60, world.ship.y - i * 20, ['#f0d47a', '#8fe8dd', '#ff9a70', '#b5e89a', '#7fd4ff'][i], 24);
      addLog(world, `Docked — the First Chart replayed in ${formatTime(world.time)} · score ${scoreOf(world)}`);
      return;
    }
  } else {
    world.dockedFlag = false; // away from the station: a new streak can start
  }

  for (const p of world.fx) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  world.fx = world.fx.filter((p) => p.life < p.maxLife);
  stepFx(world, dt);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt);

  if (world.time >= diffDeadlineSols(world) * SOL_SECONDS) {
    world.phase = 'lost';
    spawnFlash(world, 'rgba(255,40,30,0.40)', 0.8);
    world.loseReason = `Sol ${diffDeadlineSols(world)} came and went — the Chart went dark.`;
    world.runSummary = runSummary(world);
    addLog(world, 'Deadline passed — mission lost');
    return;
  }
  if (world.ship.hull <= 0) {
    // v8 escape pod: one save per run — the pod fires, the ship limps home.
    if (world.escapePod && !world.escapePodUsed) {
      world.escapePodUsed = true;
      world.escapePod = false;
      world.ship.hull = 25;
      world.ship.fuel = Math.max(20, world.ship.fuel);
      world.ship.x = world.station.x + 62;
      world.ship.y = world.station.y;
      world.ship.vx = 0; world.ship.vy = 0;
      world.hitCooldown = 1.0;
      spawnFlash(world, 'rgba(240, 212, 122, 0.5)', 0.8);
      burst(world, world.ship.x, world.ship.y, '#f0d47a', 24);
      addLog(world, 'ESCAPE POD FIRED — the SS Rust Tide limps home on 25 hull');
      showToast(world, 'ESCAPE POD — hull 25 · back at the station', 4);
      return;
    }
    world.ship.hull = 0;
    world.phase = 'lost';
    spawnFlash(world, 'rgba(255,40,30,0.40)', 0.8);
    world.loseReason = 'Hull breached — the SS Rust Tide broke apart.';
    world.runSummary = runSummary(world);
    addLog(world, 'Hull breached — mission lost');
    return;
  }
  if (world.ship.fuel <= 0 && !nearStation(world)) {
    world.ship.fuel = 0;
    world.phase = 'lost';
    spawnFlash(world, 'rgba(255,40,30,0.40)', 0.8);
    world.loseReason = 'Out of fuel, adrift between the worlds.';
    world.runSummary = runSummary(world);
    addLog(world, 'Fuel exhausted — adrift, mission lost');
  }
}

export function launchWorld(world) {
  if (world.phase !== 'title') return;
  world.phase = 'playing';
  drawCards(world, ENCOUNTER_HAND_SIZE);
  world.cards.energy = world.cards.energyMax;
  addLog(world, `SS Rust Tide away — recover 9 Echoes, survey 20 worlds, home by Sol ${diffDeadlineSols(world)}`);
  addLog(world, 'First stop: Keth-2, the rust dunes · Echo worlds: Vela-3, Iro-4, Tal-6, Ossa-7, Pyra-8, Halcyon-12, Fable-17, Kite-19, Hush-21');
  addLog(world, 'Jobs on the board: ferry the chart-scribe · salvage 40 metal · chart the outer ring');
  addLog(world, `Deck: ${world.cards.deck.length + world.cards.hand.length} cards — Ilya, Bex and Mara each dealt a signature card`);
  addLog(world, `Daily contract: survey ${world.daily.targetName} · +${world.daily.reward} cr · ${difficultyDef(world).name} · ${diffDeadlineSols(world)} sols`);
  if (world.bestRun) {
    addLog(world, `Best run so far: score ${world.bestRun.score} · ${world.bestRun.worlds}/20 worlds · ${world.bestRun.echoes}/9 Echoes`);
  }
}
