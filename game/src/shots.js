// Lumen Drift — staged scenes for the entry's screenshots. Each shot builds a
// real world through the game's own state (planets, log, resources) and the
// normal render path draws it, frozen in time so the pixels are reproducible.
// ?shot=cover | map | survey | win — with &seed=1 for the deterministic sky.

import { addLog, distance, planetPosition } from './world.js';

function findPlanet(world, id) {
  return world.planets.find((p) => p.id === id);
}

function surveyPlanet(world, id, atTime) {
  const p = findPlanet(world, id);
  p.surveyed = true;
  world.surveyedCount += 1;
  for (const key of Object.keys(p.yield)) {
    world.resources[key] += p.yield[key];
  }
  const gains = Object.entries(p.yield)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `+${v} ${k.toUpperCase()}`)
    .join(' · ');
  world.log.push({ t: atTime, text: `Found ${p.flavor} on ${p.name} — ${gains}` });
}

function placeShipNear(world, planet, offsetX, offsetY) {
  const pos = planetPosition(planet);
  world.ship.x = pos.x + offsetX;
  world.ship.y = pos.y + offsetY;
  world.ship.vx = 0;
  world.ship.vy = 0;
  world.ship.angle = Math.atan2(pos.y - world.ship.y, pos.x - world.ship.x);
}

export const SHOT_NAMES = ['cover', 'map', 'survey', 'win'];

export function stageShot(world, name) {
  // All shots run in the playing phase (except win) with the clock frozen by
  // the main loop, so asteroids, twinkle and particles hold still.
  world.phase = 'playing';
  world.time = 277; // 04:37 on the mission clock
  world.ship.fuel = 82;
  world.ship.hull = 96;

  if (name === 'cover') {
    // Ship closing on Vela-3, two worlds already in the log, HUD full.
    surveyPlanet(world, 'keth', 96);
    surveyPlanet(world, 'iro', 214);
    addLog(world, 'SS Lumen away — survey six worlds, then come home');
    world.log.sort((a, b) => a.t - b.t);
    const vela = findPlanet(world, 'vela');
    placeShipNear(world, vela, -190, 120);
    world.mouseTarget = { x: vela.x, y: vela.y };
    return true;
  }

  if (name === 'map') {
    surveyPlanet(world, 'keth', 96);
    surveyPlanet(world, 'vela', 188);
    addLog(world, 'SS Lumen away — survey six worlds, then come home');
    world.log.sort((a, b) => a.t - b.t);
    const nym = findPlanet(world, 'nym');
    placeShipNear(world, nym, -320, 180);
    world.phase = 'map';
    return true;
  }

  if (name === 'survey') {
    // Mid-scan on Nym-5: the ring, the progress arc and the log update.
    surveyPlanet(world, 'keth', 96);
    surveyPlanet(world, 'vela', 188);
    surveyPlanet(world, 'iro', 241);
    addLog(world, 'SS Lumen away — survey six worlds, then come home');
    world.log.sort((a, b) => a.t - b.t);
    const nym = findPlanet(world, 'nym');
    placeShipNear(world, nym, -(nym.size + 70), 40);
    world.scan = { planet: nym, progress: 0.62 };
    world.ship.fuel = 74;
    return true;
  }

  if (name === 'win') {
    // Every world surveyed, docked home: the complete screen.
    world.time = 1122; // 18:42
    for (const p of world.planets) {
      p.surveyed = true;
      for (const key of Object.keys(p.yield)) {
        world.resources[key] += p.yield[key];
      }
    }
    world.surveyedCount = world.planets.length;
    world.stats.scans = 6;
    world.stats.hits = 1;
    world.log.push({ t: 96, text: 'Found Ferric dunes on Keth-2 — +14 METAL' });
    world.log.push({ t: 188, text: 'Found Crystal vents on Vela-3 — +12 CRYSTAL' });
    world.log.push({ t: 241, text: 'Found Spore meadows on Iro-4 — +10 BIO' });
    world.log.push({ t: 402, text: 'Found Glass reefs on Nym-5 — +10 METAL · +8 CRYSTAL' });
    world.log.push({ t: 655, text: 'Found Frozen tide-pools on Tal-6 — +6 METAL · +12 BIO' });
    world.log.push({ t: 901, text: 'Found Amber caverns on Ossa-7 — +10 CRYSTAL · +8 BIO' });
    world.log.push({ t: 1122, text: 'Docked — survey complete in 18:42' });
    world.ship.x = world.station.x + 62;
    world.ship.y = world.station.y + 8;
    world.ship.vx = 0;
    world.ship.vy = 0;
    world.ship.angle = Math.PI;
    world.ship.fuel = 91;
    world.ship.hull = 88;
    world.phase = 'won';
    return true;
  }

  return false;
}

// Distance helper kept for the staging math above (planets move on their orbit,
// so a staged ship must be placed from the planet's live position).
export function shipDistanceTo(world, planet) {
  return distance(world.ship.x, world.ship.y, planet.x, planet.y);
}
