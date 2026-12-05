// Lumen Drift v3 — the world: state, physics and rules. No DOM here, so the
// same module runs in the browser and under Node for logic tests.
// A run: launch from the home station, recover the nine Echoes of the First
// Crew, survey all twenty worlds, and bring the First Chart home before
// Sol 48. Lose: hull 0 (asteroids, mines, solar flares, events), fuel 0
// adrift, or the deadline.

import {
  ASTEROID_BELT_INNER, ASTEROID_BELT_OUTER, ASTEROID_COUNT,
  ASTEROID_BELT2_INNER, ASTEROID_BELT2_OUTER, ASTEROID2_COUNT,
  ASTEROID_HIT_COOLDOWN, ASTEROID_HIT_DAMAGE,
  COMET_ORBIT, COMET_SIZE, COMET_YIELD, CREW_MAX_LEVEL, CREW_XP_PER_LEVEL,
  DISCOVERIES_MAX, DRAFT_CARDS, ECHO_SHARDS_NEEDED, JOBS,
  EVENTS, FLARE_ACTIVE_TIME, FLARE_CYCLE, FLARE_DAMAGE, FLARE_FIRST_AT,
  FLARE_SHIELD_RANGE, FLARE_WARN_TIME, MARKET_BASE, MINE_COUNT,
  MINE_DAMAGE, MINE_TRIGGER_RANGE, RESOURCES,
  FUEL_BRAKE_DRAIN, FUEL_MAX, FUEL_THRUST_DRAIN,
  HULL_MAX, MISSION_DEADLINE, PLANETS, REFUEL_RATE, REPAIR_RATE,
  SCAN_FUEL_COST, SCAN_RANGE_PAD, SCAN_TIME, SOL_SECONDS,
  SHIP_DRAG, SHIP_MAX_SPEED, SHIP_RADIUS, SHIP_THRUST, SHIP_TURN,
  STATION_DOCK_RANGE, STATION_ORBIT, SUN_RADIUS, UPGRADES, UPGRADE_MAX_LEVEL,
  formatTime, formatYield, yieldTotal,
} from './config.js';
import { mulberry32, range } from './random.js';

export const PHASES = ['title', 'playing', 'map', 'paused', 'won', 'lost'];

export function fuelMax(world) {
  return FUEL_MAX + 25 * (world.upgrades.tank || 0) + 15 * (world.mods?.fuel || 0);
}
export function hullMax(world) {
  return HULL_MAX + 25 * (world.upgrades.hull || 0) + 15 * (world.mods?.hull || 0);
}
export function scanTime(world) {
  let t = SCAN_TIME * Math.pow(0.8, world.upgrades.scanner || 0)
    * Math.pow(0.9, crewLevel(world, 'ilya') * moodMult(world, 'ilya'))
    * Math.pow(0.85, world.mods?.scan || 0);
  if (roomDoubled(world, 'lab', 'ilya')) t *= 0.9;
  return t;
}
export function thrustPower(world) {
  let p = SHIP_THRUST * (1 + 0.15 * (world.upgrades.engine || 0))
    * (1 + 0.1 * (world.mods?.thrust || 0));
  if (roomDoubled(world, 'workshop', 'bex')) p *= 1.15;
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
// Market price for one unit of a resource this sol: drifts +/-30% by sol.
export function marketPrice(world, key) {
  const sol = solOf(world);
  const drift = 1 + 0.3 * Math.sin(sol * 1.7 + key.length * 2.3);
  const cargoBonus = 1 + 0.15 * (world.upgrades.cargo || 0);
  return Math.max(1, Math.round(MARKET_BASE[key] * drift * cargoBonus));
}
export function upgradeCost(world, def, level) {
  const bexOff = 1 - 0.1 * crewLevel(world, 'bex');
  return Math.max(10, Math.round(def.costs[level] * bexOff));
}
export function scanRange(world) {
  return SCAN_RANGE_PAD * (1 + 0.2 * (world.upgrades.lens || 0))
    * (1 + 0.2 * (world.mods?.range || 0));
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
  return m === 0 ? 0.5 : m === 2 ? 1.5 : 1;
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
    + (world.phase === 'won' ? 1000 : 0);
}

export function createWorld(seed = 1) {
  const rng = mulberry32(seed);
  const stationAngle = 5.6;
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
    outpost: null, // set by planting a relay on a fully surveyed world (see below)
    bestRun: null,
    comet: { id: 'comet', name: 'Comet Moth', kind: 'Comet tail', size: COMET_SIZE, angle: 0.8, orbit: COMET_ORBIT, x: 0, y: 0, surveyed: false, yield: { ...COMET_YIELD }, flavor: 'Comet tail', lore: '"Moth carries the mail we never sent." — First Crew, log 70' },
    surveyedCount: 0,
    log: [],
    scan: null, // { planet, progress }
    flare: { nextAt: FLARE_FIRST_AT, state: 'quiet', t: 0 },
    hitCooldown: 0,
    toast: null, // { text, until }
    fx: [], // particles {x,y,vx,vy,life,maxLife,color,size}
    shake: 0,
    stats: { scans: 0, hits: 0, events: 0 },
    mouseTarget: null, // {x, y} world point the player clicked
    upgrades: { tank: 0, hull: 0, scanner: 0, engine: 0, cargo: 0, lens: 0, medbay: 0 },
    event: null, // { def, } while a choice panel is open
    eventsDone: [],
    mines: [],
  };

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
  if (world.phase !== 'playing' || world.scan !== null || world.event !== null) return false;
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
      return true;
    }
  }
  const near = nearestPlanet(world, scanRange(world));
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
  world.stats.events += 1;
  addLog(world, `${world.event.def.title}: chose "${choice.label}" — ${choice.desc}`);
  showToast(world, `${choice.label} — ${choice.desc}`, 3.5);
  world.event = null;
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
  addLog(world, `Sold ${amount} ${key.toUpperCase()} at ${price} cr — +${earned} cr`);
  showToast(world, `Sold ${amount} ${key.toUpperCase()} — +${earned} cr`, 3);
  return true;
}

function finishScan(world) {
  const { planet } = world.scan;
  const isComet = planet.id === 'comet';
  world.scan = null;
  if (!isComet) {
    planet.surveyed = true;
    world.surveyedCount += 1;
  }
  world.stats.scans += 1;
  const earBonus = world.mods.ear || 0;
  world.discoveries = Math.min(DISCOVERIES_MAX, world.discoveries + 2 + earBonus);
  // Mara's botany: bio yields grow with her level and mood.
  const yield_ = { ...planet.yield };
  if ((yield_.bio ?? 0) > 0) {
    yield_.bio = Math.round(yield_.bio * (1 + 0.25 * crewLevel(world, 'mara') * moodMult(world, 'mara')));
  }
  for (const key of Object.keys(yield_)) {
    world.resources[key] += yield_[key];
  }
  const luckBonus = 1 + 0.25 * (world.mods.luck || 0);
  const earned = Math.round((20 + yieldTotal(yield_) * 2) * luckBonus);
  world.credits += earned;
  const gains = formatYield(yield_);
  if (isComet) {
    world.comet.surveyed = true;
    addLog(world, `Comet Moth surveyed — ${gains} · +${earned} cr`);
    showToast(world, `COMET MOTH surveyed — ${gains}`, 3.5);
    burst(world, planet.x, planet.y, '#a8e8f0', 30);
    return;
  }
  // Crew XP: the specialist for this world earns 1 (2 if Medbay is doubled).
  const spec = planet.crew;
  if (spec) {
    const gain = roomDoubled(world, 'medbay', 'mara') ? 2 : 1;
    const before = crewLevel(world, spec);
    world.crew[spec].xp += gain;
    if (crewLevel(world, spec) > before) {
      addLog(world, `${spec.toUpperCase()} reached level ${crewLevel(world, spec)} — ${spec === 'ilya' ? 'scans faster' : spec === 'bex' ? 'hull mends itself' : 'bio yields grow'}`);
    }
  }
  // Clue web: an Echo world yields its clue — a line of the First Crew.
  if (planet.echo) {
    world.echoShards += 1;
    const clue = world.clues.find((c) => c.id === planet.id);
    if (clue) clue.solved = true;
    addLog(world, `♪ ECHO ${world.echoShards}/9 recovered on ${planet.name} — ${gains} · +${earned} cr`);
    addLog(world, `CLUE — ${planet.lore}`);
    showToast(world, `♪ ECHO ${world.echoShards}/9 — ${planet.name}`, 4);
    burst(world, planet.x, planet.y, '#f0d47a', 40);
  } else {
    addLog(world, `Found ${planet.flavor} on ${planet.name} — ${gains} · +${earned} cr`);
    addLog(world, planet.lore);
    showToast(world, `${planet.name} surveyed — ${gains}`, 3.5);
  }
  burst(world, planet.x, planet.y, planet.accent, 26);
  if (world.surveyedCount >= world.planets.length) {
    addLog(world, 'All twenty worlds surveyed — bring the Chart home');
  }
  checkJobs(world);
  maybeTriggerEvent(world);
  maybeTriggerDraft(world);
}

export function checkJobs(world) {
  for (const job of world.jobs) {
    if (job.done) continue;
    let done = false;
    if (job.id === 'ferry') {
      const h = world.planets.find((p) => p.id === 'halcyon');
      done = h?.surveyed === true;
    } else if (job.id === 'salvage') {
      done = world.resources.metal >= 40;
    } else if (job.id === 'outer') {
      done = ['brine', 'fable', 'hush'].every((id) => world.planets.find((p) => p.id === id)?.surveyed);
    }
    if (done) {
      job.done = true;
      world.credits += job.reward;
      addLog(world, `JOB DONE — ${job.title} · +${job.reward} cr`);
      showToast(world, `JOB DONE — ${job.title} · +${job.reward} cr`, 4);
    }
  }
}

function maybeTriggerDraft(world) {
  if (world.draft !== null || world.event !== null) return;
  if (world.surveyedCount === 0 || world.surveyedCount % 2 !== 0) return;
  if (world.draftsDone >= Math.floor(world.surveyedCount / 2)) return;
  // Deterministic 3-card draft from the 9-card pool, by draft number.
  const start = (world.draftsDone * 3) % DRAFT_CARDS.length;
  const cards = [0, 1, 2].map((i) => DRAFT_CARDS[(start + i) % DRAFT_CARDS.length]);
  world.draft = { cards, forSurveys: world.surveyedCount };
  addLog(world, `LEVEL UP — choose 1 of 3 upgrades (after ${world.surveyedCount} surveys)`);
}

export function chooseDraft(world, choiceIndex) {
  if (world.draft === null) return false;
  const card = world.draft.cards[choiceIndex];
  if (!card) return false;
  const mod = card.mod;
  if (mod === 'bees') {
    world.drones = Math.min(3, world.drones + 1);
  } else {
    world.mods[mod] = Math.min(3, (world.mods[mod] || 0) + 1);
  }
  if (mod === 'hull') world.ship.hull = Math.min(hullMax(world), world.ship.hull + 15);
  if (mod === 'fuel') world.ship.fuel = Math.min(fuelMax(world), world.ship.fuel + 15);
  world.draftsDone += 1;
  addLog(world, `Draft picked: ${card.name} — ${card.desc}`);
  showToast(world, `${card.name} — ${card.desc}`, 3.5);
  world.draft = null;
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
}

function stepFlare(world, dt) {
  const flare = world.flare;
  if (flare.state === 'quiet') {
    if (world.time >= flare.nextAt) {
      flare.state = 'warning';
      flare.t = 0;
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
      world.ship.hull -= FLARE_DAMAGE * (world.mods.shield ? 0.5 : 1) * dt;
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
  for (const a of world.asteroids) {
    const d = distance(ship.x, ship.y, a.x, a.y);
    if (d < a.r + SHIP_RADIUS && world.hitCooldown <= 0) {
      world.ship.hull -= ASTEROID_HIT_DAMAGE;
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
      world.ship.hull -= MINE_DAMAGE;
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

function stepShip(world, input, dt) {
  const ship = world.ship;
  const thrust = thrustPower(world);
  if (input.left) ship.angle -= SHIP_TURN * dt;
  if (input.right) ship.angle += SHIP_TURN * dt;
  if (input.thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * thrust * dt;
    ship.vy += Math.sin(ship.angle) * thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - FUEL_THRUST_DRAIN * dt);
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
  if (world.draft !== null) return; // level-up draft: the world waits
  dt = Math.min(dt, 0.05);
  world.time += dt;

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

  stepShip(world, input, dt);
  stepAsteroids(world, dt);
  stepFlare(world, dt);
  stepMines(world, dt);
  stepDrones(world, dt);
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
    const ship = world.ship;
    if (ship.fuel < fuelMax(world) || ship.hull < hullMax(world)) {
      ship.fuel = Math.min(fuelMax(world), ship.fuel + REFUEL_RATE * dt);
      ship.hull = Math.min(hullMax(world), ship.hull + REPAIR_RATE * dt);
    }
    if (world.surveyedCount >= world.planets.length && world.echoShards >= ECHO_SHARDS_NEEDED) {
      world.phase = 'won';
      addLog(world, `Docked — the First Chart replayed in ${formatTime(world.time)} · score ${scoreOf(world)}`);
      return;
    }
  }

  for (const p of world.fx) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  world.fx = world.fx.filter((p) => p.life < p.maxLife);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt);

  if (world.time >= MISSION_DEADLINE) {
    world.phase = 'lost';
    world.loseReason = 'Sol 48 came and went — the Chart went dark.';
    addLog(world, 'Deadline passed — mission lost');
    return;
  }
  if (world.ship.hull <= 0) {
    world.ship.hull = 0;
    world.phase = 'lost';
    world.loseReason = 'Hull breached — the SS Lumen broke apart.';
    addLog(world, 'Hull breached — mission lost');
    return;
  }
  if (world.ship.fuel <= 0 && !nearStation(world)) {
    world.ship.fuel = 0;
    world.phase = 'lost';
    world.loseReason = 'Out of fuel, adrift between the worlds.';
    addLog(world, 'Fuel exhausted — adrift, mission lost');
  }
}

export function launchWorld(world) {
  if (world.phase !== 'title') return;
  world.phase = 'playing';
  addLog(world, 'SS Lumen away — recover 9 Echoes, survey 20 worlds, home by Sol 48');
  addLog(world, 'First stop: Keth-2, the rust dunes · Echo worlds: Vela-3, Iro-4, Tal-6, Ossa-7, Pyra-8, Halcyon-12, Fable-17, Kite-19, Hush-21');
  addLog(world, 'Jobs on the board: ferry the chart-scribe · salvage 40 metal · chart the outer ring');
}
