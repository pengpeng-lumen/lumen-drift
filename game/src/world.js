// Lumen Drift v2 — the world: state, physics and rules. No DOM here, so the
// same module runs in the browser and under Node for logic tests.
// A run: launch from the home station, survey all fourteen worlds, find the
// three Ancient Beacon fragments, and bring the SS Lumen home before Sol 48.
// Lose: hull 0 (asteroids, solar flares, events), fuel 0 adrift, or the deadline.

import {
  ASTEROID_BELT_INNER, ASTEROID_BELT_OUTER, ASTEROID_COUNT,
  ASTEROID_BELT2_INNER, ASTEROID_BELT2_OUTER, ASTEROID2_COUNT,
  ASTEROID_HIT_COOLDOWN, ASTEROID_HIT_DAMAGE,
  BEACON_FRAGMENTS_NEEDED, DISCOVERIES_MAX,
  EVENTS, FLARE_ACTIVE_TIME, FLARE_CYCLE, FLARE_DAMAGE, FLARE_FIRST_AT,
  FLARE_SHIELD_RANGE, FLARE_WARN_TIME,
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
  return FUEL_MAX + 25 * (world.upgrades.tank || 0);
}
export function hullMax(world) {
  return HULL_MAX + 25 * (world.upgrades.hull || 0);
}
export function scanTime(world) {
  return SCAN_TIME * Math.pow(0.8, world.upgrades.scanner || 0);
}
export function thrustPower(world) {
  return SHIP_THRUST * (1 + 0.15 * (world.upgrades.engine || 0));
}
export function solOf(world) {
  return Math.floor(world.time / SOL_SECONDS) + 1;
}
export function scoreOf(world) {
  return world.surveyedCount * 100 + world.discoveries * 25
    + world.credits + world.fragments * 500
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
    resources: { metal: 0, crystal: 0, bio: 0, gas: 0, alloy: 0, data: 0 },
    credits: 0,
    fragments: 0,
    discoveries: 0,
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
    upgrades: { tank: 0, hull: 0, scanner: 0, engine: 0 },
    event: null, // { def, } while a choice panel is open
    eventsDone: [],
  };

  // Starfield: three depths, fixed by the seed, spread wider than the system.
  for (let layer = 0; layer < 3; layer++) {
    const count = [140, 110, 70][layer];
    for (let i = 0; i < count; i++) {
      world.stars.push({
        x: range(rng, -2900, 2900),
        y: range(rng, -2900, 2900),
        r: range(rng, 0.6, 1.4 + layer * 0.5),
        depth: 0.25 + layer * 0.3,
        twinkle: range(rng, 0.6, 2.2),
        phase: range(rng, 0, Math.PI * 2),
      });
    }
  }
  // Nebula blobs: big soft colour fields, fixed by the seed.
  const nebulaColors = ['#2a1e5e', '#123a4d', '#4d1e33', '#1e3a2a', '#3a2a12', '#1e2a5e', '#4d1e5e', '#123a2a'];
  for (let i = 0; i < 8; i++) {
    world.nebulae.push({
      x: range(rng, -2400, 2400),
      y: range(rng, -2400, 2400),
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
  if (world.phase === 'won') return 'Beacon lit — mission accomplished';
  if (world.phase === 'lost') return 'Mission lost';
  if (world.surveyedCount >= world.planets.length && world.fragments >= BEACON_FRAGMENTS_NEEDED) {
    return 'All worlds surveyed — return to the home station';
  }
  if (world.fragments < BEACON_FRAGMENTS_NEEDED) {
    return `Find the Ancient Beacon — ${world.fragments}/${BEACON_FRAGMENTS_NEEDED} fragments · ${world.surveyedCount}/14 worlds`;
  }
  const next = world.planets.find((p) => !p.surveyed);
  return `Survey ${next.name} — ${world.surveyedCount}/14 worlds done`;
}

export function startScan(world) {
  if (world.phase !== 'playing' || world.scan !== null || world.event !== null) return false;
  const near = nearestPlanet(world, SCAN_RANGE_PAD);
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
  if (eff === 'board') { world.credits += 30; world.discoveries += 2; world.ship.hull = Math.max(1, world.ship.hull - 6); }
  if (eff === 'leave') { /* nothing */ }
  if (eff === 'pay') { world.credits = Math.floor(world.credits * 0.75); }
  if (eff === 'run') { world.ship.fuel = Math.max(0, world.ship.fuel - 15); }
  if (eff === 'ride') { world.credits += 40; world.discoveries += 2; world.ship.hull = Math.max(1, world.ship.hull - 8); }
  if (eff === 'hide') { world.time += SOL_SECONDS; }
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
  const cost = def.costs[level];
  if (world.credits < cost) {
    showToast(world, `Need ${cost} cr for ${def.label} Mk${level + 1} — you have ${world.credits}`);
    return false;
  }
  world.credits -= cost;
  world.upgrades[def.key] = level + 1;
  if (def.key === 'tank') world.ship.fuel = Math.min(fuelMax(world), world.ship.fuel + 25);
  if (def.key === 'hull') world.ship.hull = Math.min(hullMax(world), world.ship.hull + 25);
  addLog(world, `Upgrade bought: ${def.label} Mk${level + 1} — ${cost} cr`);
  showToast(world, `${def.label} Mk${level + 1} installed — ${def.desc}`, 3.5);
  return true;
}

function finishScan(world) {
  const { planet } = world.scan;
  world.scan = null;
  planet.surveyed = true;
  world.surveyedCount += 1;
  world.stats.scans += 1;
  world.discoveries = Math.min(DISCOVERIES_MAX, world.discoveries + 2);
  for (const key of Object.keys(planet.yield)) {
    world.resources[key] += planet.yield[key];
  }
  const earned = 20 + yieldTotal(planet.yield) * 2;
  world.credits += earned;
  const gains = formatYield(planet.yield);
  if (planet.fragment) {
    world.fragments += 1;
    addLog(world, `BEACON FRAGMENT ${world.fragments}/3 found on ${planet.name} — ${gains} · +${earned} cr`);
    showToast(world, `◆ BEACON FRAGMENT ${world.fragments}/3 — ${planet.name}`, 4);
    burst(world, planet.x, planet.y, '#f0d47a', 40);
  } else {
    addLog(world, `Found ${planet.flavor} on ${planet.name} — ${gains} · +${earned} cr`);
    showToast(world, `${planet.name} surveyed — ${gains}`, 3.5);
  }
  burst(world, planet.x, planet.y, planet.accent, 26);
  if (world.surveyedCount >= world.planets.length) {
    addLog(world, 'All fourteen worlds surveyed — bring the Beacon home');
  }
  maybeTriggerEvent(world);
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
      world.ship.hull -= FLARE_DAMAGE * dt;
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
  dt = Math.min(dt, 0.05);
  world.time += dt;

  for (const p of world.planets) {
    p.angle += (14 / p.orbit) * dt;
    const pos = planetPosition(p);
    p.x = pos.x;
    p.y = pos.y;
  }

  stepShip(world, input, dt);
  stepAsteroids(world, dt);
  stepFlare(world, dt);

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
    if (world.surveyedCount >= world.planets.length && world.fragments >= BEACON_FRAGMENTS_NEEDED) {
      world.phase = 'won';
      addLog(world, `Docked — Beacon lit in ${formatTime(world.time)} · score ${scoreOf(world)}`);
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
    world.loseReason = 'Sol 48 came and went — the Beacon went dark.';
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
  addLog(world, 'SS Lumen away — find 3 Beacon fragments, survey 14 worlds, home by Sol 48');
  addLog(world, 'First stop: Keth-2, the rust dunes · fragment worlds: Vela-3, Ossa-7, Halcyon-12');
}
