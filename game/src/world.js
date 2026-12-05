// Lumen Drift — the world: state, physics and rules. No DOM here, so the same
// module runs in the browser and under Node for logic tests.
// A run: launch from the home station, survey all six worlds, come home.
// Lose: hull 0 (asteroids, solar flares) or fuel 0 adrift away from the station.

import {
  ASTEROID_BELT_INNER, ASTEROID_BELT_OUTER, ASTEROID_COUNT,
  ASTEROID_HIT_COOLDOWN, ASTEROID_HIT_DAMAGE,
  FLARE_ACTIVE_TIME, FLARE_CYCLE, FLARE_DAMAGE, FLARE_FIRST_AT,
  FLARE_SHIELD_RANGE, FLARE_WARN_TIME,
  FUEL_BRAKE_DRAIN, FUEL_MAX, FUEL_THRUST_DRAIN,
  HULL_MAX, PLANETS, REFUEL_RATE, REPAIR_RATE,
  SCAN_FUEL_COST, SCAN_RANGE_PAD, SCAN_TIME,
  SHIP_DRAG, SHIP_MAX_SPEED, SHIP_RADIUS, SHIP_THRUST, SHIP_TURN,
  STATION_DOCK_RANGE, STATION_ORBIT, SUN_RADIUS,
  formatTime, formatYield,
} from './config.js';
import { mulberry32, range } from './random.js';

export const PHASES = ['title', 'playing', 'map', 'paused', 'won', 'lost'];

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
    resources: { metal: 0, crystal: 0, bio: 0 },
    surveyedCount: 0,
    log: [],
    scan: null, // { planet, progress }
    flare: { nextAt: FLARE_FIRST_AT, state: 'quiet', t: 0 },
    hitCooldown: 0,
    toast: null, // { text, until }
    fx: [], // particles {x,y,vx,vy,life,maxLife,color,size}
    shake: 0,
    stats: { scans: 0, hits: 0 },
    mouseTarget: null, // {x, y} world point the player clicked
  };

  // Starfield: three depths, fixed by the seed, spread wider than the system.
  for (let layer = 0; layer < 3; layer++) {
    const count = [90, 70, 40][layer];
    for (let i = 0; i < count; i++) {
      world.stars.push({
        x: range(rng, -2300, 2300),
        y: range(rng, -2300, 2300),
        r: range(rng, 0.6, 1.4 + layer * 0.5),
        depth: 0.25 + layer * 0.3,
        twinkle: range(rng, 0.6, 2.2),
        phase: range(rng, 0, Math.PI * 2),
      });
    }
  }
  // Nebula blobs: big soft colour fields, fixed by the seed.
  const nebulaColors = ['#2a1e5e', '#123a4d', '#4d1e33', '#1e3a2a', '#3a2a12'];
  for (let i = 0; i < 5; i++) {
    world.nebulae.push({
      x: range(rng, -1800, 1800),
      y: range(rng, -1800, 1800),
      r: range(rng, 320, 620),
      color: nebulaColors[i % nebulaColors.length],
    });
  }
  // Asteroid belt: rocks on near-circular drift between Nym-5 and Tal-6.
  for (let i = 0; i < ASTEROID_COUNT; i++) {
    const angle = range(rng, 0, Math.PI * 2);
    const radius = range(rng, ASTEROID_BELT_INNER, ASTEROID_BELT_OUTER);
    const speed = range(rng, 8, 16) * (rng() < 0.5 ? 1 : -1);
    const verts = [];
    const n = 7 + Math.floor(rng() * 3);
    for (let k = 0; k < n; k++) {
      verts.push(range(rng, 0.7, 1.15));
    }
    world.asteroids.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      angle,
      radius,
      speed,
      r: range(rng, 10, 26),
      rot: range(rng, 0, Math.PI * 2),
      vr: range(rng, -0.4, 0.4),
      verts,
    });
  }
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
  if (world.phase === 'won') return 'Survey complete — mission accomplished';
  if (world.phase === 'lost') return 'Mission lost';
  if (world.surveyedCount >= world.planets.length) {
    return 'All worlds surveyed — return to the home station';
  }
  const next = world.planets.find((p) => !p.surveyed);
  return `Survey ${next.name} — ${world.surveyedCount}/${world.planets.length} worlds done`;
}

export function startScan(world) {
  if (world.phase !== 'playing' || world.scan !== null) return false;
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

function finishScan(world) {
  const { planet } = world.scan;
  world.scan = null;
  planet.surveyed = true;
  world.surveyedCount += 1;
  world.stats.scans += 1;
  for (const key of Object.keys(planet.yield)) {
    world.resources[key] += planet.yield[key];
  }
  const gains = formatYield(planet.yield);
  addLog(world, `Found ${planet.flavor} on ${planet.name} — ${gains}`);
  showToast(world, `${planet.name} surveyed — ${gains}`, 3.5);
  burst(world, planet.x, planet.y, planet.accent, 26);
  if (world.surveyedCount >= world.planets.length) {
    addLog(world, 'All six worlds surveyed — return to the home station');
  }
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
      // Knock the ship away from the rock and push the rock aside.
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
  if (input.left) ship.angle -= SHIP_TURN * dt;
  if (input.right) ship.angle += SHIP_TURN * dt;
  if (input.thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP_THRUST * dt;
    ship.vy += Math.sin(ship.angle) * SHIP_THRUST * dt;
    ship.fuel = Math.max(0, ship.fuel - FUEL_THRUST_DRAIN * dt);
    // Thruster exhaust.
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
  // Gentle drag, then clamp speed.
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
  dt = Math.min(dt, 0.05);
  world.time += dt;

  // Planets drift along their orbits.
  for (const p of world.planets) {
    p.angle += (14 / p.orbit) * dt;
    const pos = planetPosition(p);
    p.x = pos.x;
    p.y = pos.y;
  }

  stepShip(world, input, dt);
  stepAsteroids(world, dt);
  stepFlare(world, dt);

  // Scan in progress.
  if (world.scan !== null) {
    const { planet } = world.scan;
    const d = distance(world.ship.x, world.ship.y, planet.x, planet.y) - planet.size;
    if (d > SCAN_RANGE_PAD + 60) {
      world.scan = null;
      showToast(world, 'Scan lost — drifted out of range', 2.5);
    } else {
      world.scan.progress += dt / SCAN_TIME;
      if (world.scan.progress >= 1) finishScan(world);
    }
  }

  // Docked at the station: refuel and patch the hull.
  if (nearStation(world)) {
    const ship = world.ship;
    if (ship.fuel < FUEL_MAX || ship.hull < HULL_MAX) {
      ship.fuel = Math.min(FUEL_MAX, ship.fuel + REFUEL_RATE * dt);
      ship.hull = Math.min(HULL_MAX, ship.hull + REPAIR_RATE * dt);
    }
    if (world.surveyedCount >= world.planets.length) {
      world.phase = 'won';
      addLog(world, `Docked — survey complete in ${formatTime(world.time)}`);
      return;
    }
  }

  // Particles.
  for (const p of world.fx) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  world.fx = world.fx.filter((p) => p.life < p.maxLife);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt);

  // Losing conditions.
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
  addLog(world, 'SS Lumen away — survey six worlds, then come home');
  addLog(world, 'First stop: Keth-2, the rust dunes');
}
