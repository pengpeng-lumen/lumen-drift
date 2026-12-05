// Lumen Drift v2 — staged scenes for the entry's screenshots. Each shot builds
// a real world through the game's own state (planets, log, resources, credits,
// fragments, events) and the normal render path draws it, frozen in time so the
// pixels are reproducible. ?shot=cover | map | survey | win — with &seed=1.

import { EVENTS, yieldTotal } from './config.js';
import { addLog, distance, planetPosition } from './world.js';

function findPlanet(world, id) {
  return world.planets.find((p) => p.id === id);
}

function surveyPlanet(world, id, atTime) {
  const p = findPlanet(world, id);
  p.surveyed = true;
  world.surveyedCount += 1;
  world.stats.scans += 1;
  world.discoveries = Math.min(28, world.discoveries + 2);
  for (const key of Object.keys(p.yield)) {
    world.resources[key] += p.yield[key];
  }
  world.credits += 20 + yieldTotal(p.yield) * 2;
  const gains = Object.entries(p.yield)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `+${v} ${k.toUpperCase()}`)
    .join(' · ');
  if (p.fragment) {
    world.fragments += 1;
    world.log.push({ t: atTime, text: `BEACON FRAGMENT ${world.fragments}/3 found on ${p.name} — ${gains}` });
  } else {
    world.log.push({ t: atTime, text: `Found ${p.flavor} on ${p.name} — ${gains}` });
  }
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
    // Ship closing on Ossa-7 (big amber world, Beacon fragment), five worlds
    // already in the log, a derelict event open — HUD, log and choice panel
    // all read at a glance.
    surveyPlanet(world, 'keth', 96);
    surveyPlanet(world, 'vela', 150);
    surveyPlanet(world, 'iro', 214);
    surveyPlanet(world, 'nym', 260);
    addLog(world, 'SS Lumen away — find 3 Beacon fragments, survey 14 worlds, home by Sol 48');
    world.log.sort((a, b) => a.t - b.t);
    const ossa = findPlanet(world, 'ossa');
    placeShipNear(world, ossa, -210, 130);
    world.mouseTarget = { x: ossa.x, y: ossa.y };
    world.event = { def: EVENTS[0] };
    world.eventsDone = ['derelict'];
    return true;
  }

  if (name === 'map') {
    surveyPlanet(world, 'keth', 96);
    surveyPlanet(world, 'vela', 150);
    surveyPlanet(world, 'iro', 214);
    surveyPlanet(world, 'nym', 260);
    surveyPlanet(world, 'tal', 310);
    addLog(world, 'SS Lumen away — find 3 Beacon fragments, survey 14 worlds, home by Sol 48');
    world.log.sort((a, b) => a.t - b.t);
    const halcyon = findPlanet(world, 'halcyon');
    placeShipNear(world, halcyon, -320, 180);
    world.phase = 'map';
    return true;
  }

  if (name === 'survey') {
    // Mid-scan on Halcyon-12: sapphire oceans, Beacon fragment, progress arc.
    surveyPlanet(world, 'keth', 96);
    surveyPlanet(world, 'vela', 150);
    surveyPlanet(world, 'iro', 214);
    surveyPlanet(world, 'nym', 260);
    surveyPlanet(world, 'tal', 310);
    surveyPlanet(world, 'ossa', 360);
    surveyPlanet(world, 'pyra', 410);
    addLog(world, 'SS Lumen away — find 3 Beacon fragments, survey 14 worlds, home by Sol 48');
    world.log.sort((a, b) => a.t - b.t);
    const halcyon = findPlanet(world, 'halcyon');
    placeShipNear(world, halcyon, -(halcyon.size + 70), 40);
    world.scan = { planet: halcyon, progress: 0.62 };
    world.ship.fuel = 74;
    return true;
  }

  if (name === 'win') {
    // Every world surveyed, all three fragments found, docked home.
    world.time = 1122; // 18:42
    for (const p of world.planets) {
      if (!p.surveyed) surveyPlanet(world, p.id, 100 + world.surveyedCount * 70);
    }
    world.stats.scans = 14;
    world.stats.hits = 1;
    world.stats.events = 3;
    world.log.push({ t: 1122, text: 'Docked — Beacon lit in 18:42' });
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
