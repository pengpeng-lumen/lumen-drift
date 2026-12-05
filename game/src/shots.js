// Lumen Drift v3 — staged scenes for the entry's screenshots. Each shot builds
// a real world through the game's own state (planets, log, resources, credits,
// Echoes, clues, jobs, crew, drones, events, drafts) and the normal render
// path draws it, frozen in time so the pixels are reproducible.
// ?shot=cover | map | cards | win — with &seed=1.

import { DRAFT_CARDS, ENCOUNTERS, EVENTS, yieldTotal } from './config.js';
import { addLog, buildStartingDeck, distance, drawCards, launchWorld, planetPosition, startEncounter } from './world.js';

function findPlanet(world, id) {
  return world.planets.find((p) => p.id === id);
}

function surveyPlanet(world, id, atTime) {
  const p = findPlanet(world, id);
  p.surveyed = true;
  world.surveyedCount += 1;
  world.stats.scans += 1;
  world.discoveries = Math.min(40, world.discoveries + 2);
  for (const key of Object.keys(p.yield)) {
    world.resources[key] += p.yield[key];
  }
  world.credits += 20 + yieldTotal(p.yield) * 2;
  const gains = Object.entries(p.yield)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `+${v} ${k.toUpperCase()}`)
    .join(' · ');
  if (p.echo) {
    world.echoShards += 1;
    const clue = world.clues.find((c) => c.id === p.id);
    if (clue) clue.solved = true;
    world.log.push({ t: atTime, text: `♪ ECHO ${world.echoShards}/9 recovered on ${p.name} — ${gains}` });
    world.log.push({ t: atTime, text: `CLUE — ${p.lore}` });
  } else {
    world.log.push({ t: atTime, text: `Found ${p.flavor} on ${p.name} — ${gains}` });
    world.log.push({ t: atTime, text: p.lore });
  }
  // Crew XP for the world's specialist.
  if (p.crew) world.crew[p.crew].xp += 1;
}

function placeShipNear(world, planet, offsetX, offsetY) {
  const pos = planetPosition(planet);
  world.ship.x = pos.x + offsetX;
  world.ship.y = pos.y + offsetY;
  world.ship.vx = 0;
  world.ship.vy = 0;
  world.ship.angle = Math.atan2(pos.y - world.ship.y, pos.x - world.ship.x);
}

export const SHOT_NAMES = ['cover', 'map', 'cards', 'win'];

export function stageShot(world, name) {
  // All shots run in the playing phase (except win) with the clock frozen by
  // the main loop, so asteroids, twinkle and particles hold still.
  world.phase = 'playing';
  world.time = 277; // 04:37 on the mission clock
  world.ship.fuel = 82;
  world.ship.hull = 96;
  // Comet Moth drifts near the action in every shot.
  world.comet.angle = 2.7;
  world.comet.x = Math.cos(2.7) * 2920;
  world.comet.y = Math.sin(2.7) * 2920;

  if (name === 'cover') {
    // Ship closing on Hush-21 (big silent-sea world, an Echo), six worlds
    // already in the log, the Silent Choir event open, one Lantern Bee in
    // formation — HUD, log, clue web, job board and choice panel all read
    // at a glance.
    surveyPlanet(world, 'keth', 96);
    surveyPlanet(world, 'vela', 150);
    surveyPlanet(world, 'iro', 214);
    surveyPlanet(world, 'nym', 260);
    surveyPlanet(world, 'tal', 310);
    surveyPlanet(world, 'ossa', 360);
    world.drones = 1;
    world.mods.scan = 1;
    world.draftsDone = 1;
    drawCards(world, 5);
    addLog(world, 'SS Lumen away — recover 9 Echoes, survey 20 worlds, home by Sol 48');
    world.log.sort((a, b) => a.t - b.t);
    const hush = findPlanet(world, 'hush');
    placeShipNear(world, hush, -230, 140);
    world.mouseTarget = { x: hush.x, y: hush.y };
    world.event = { def: EVENTS[0] };
    world.eventsDone = ['choir'];
    return true;
  }

  if (name === 'map') {
    surveyPlanet(world, 'keth', 96);
    surveyPlanet(world, 'vela', 150);
    surveyPlanet(world, 'iro', 214);
    surveyPlanet(world, 'nym', 260);
    surveyPlanet(world, 'tal', 310);
    surveyPlanet(world, 'ossa', 360);
    surveyPlanet(world, 'pyra', 410);
    surveyPlanet(world, 'halcyon', 460);
    world.drones = 2;
    world.draftsDone = 2;
    world.mods.scan = 1;
    world.mods.ear = 1;
    drawCards(world, 5);
    addLog(world, 'SS Lumen away — recover 9 Echoes, survey 20 worlds, home by Sol 48');
    world.log.sort((a, b) => a.t - b.t);
    const fable = findPlanet(world, 'fable');
    placeShipNear(world, fable, -320, 180);
    world.phase = 'map';
    return true;
  }

  if (name === 'cards') {
    // Card combat: Rust Corsair encounter, 5-card hand, 3 energy, block and
    // enemy HP on screen — the roguelike deckbuilder at a glance.
    surveyPlanet(world, 'keth', 96);
    surveyPlanet(world, 'vela', 150);
    surveyPlanet(world, 'iro', 214);
    surveyPlanet(world, 'nym', 260);
    surveyPlanet(world, 'tal', 310);
    surveyPlanet(world, 'ossa', 360);
    surveyPlanet(world, 'pyra', 410);
    surveyPlanet(world, 'halcyon', 460);
    world.drones = 1;
    world.draftsDone = 2;
    addLog(world, 'SS Lumen away — recover 9 Echoes, survey 20 worlds, home by Sol 48');
    world.log.sort((a, b) => a.t - b.t);
    const fable = findPlanet(world, 'fable');
    placeShipNear(world, fable, -(fable.size + 70), 40);
    world.ship.fuel = 74;
    world.phase = 'title';
    launchWorld(world);
    startEncounter(world, ENCOUNTERS[0]);
    // The encounter redraw empties the deck; top it back up so the HUD
    // reads a believable mid-fight deck instead of DECK 0.
    for (const e of buildStartingDeck(null).slice(0, 5)) {
      world.cards.deck.push({ uid: world.nextUid++, cardId: e.cardId, up: false });
    }
    // The encounter flash is frozen ON in a staged render (time never
    // advances) — clear it so the shot is not washed red.
    world.flash = null;
    return true;
  }

  if (name === 'win') {
    // Every world surveyed, all nine Echoes recovered, Comet Moth surveyed,
    // jobs done, docked home — the First Chart replayed.
    world.time = 1122; // 18:42
    for (const p of world.planets) {
      if (!p.surveyed) surveyPlanet(world, p.id, 100 + world.surveyedCount * 70);
    }
    world.comet.surveyed = true;
    world.resources.ice += 14;
    world.resources.data += 8;
    world.credits += 150;
    world.drones = 2;
    world.draftsDone = 5;
    world.mods.scan = 1;
    world.mods.ear = 1;
    world.mods.luck = 1;
    for (const job of world.jobs) job.done = true;
    world.stats.scans = 21;
    world.stats.hits = 1;
    world.stats.events = 5;
    world.log.push({ t: 1122, text: 'Docked — the First Chart replayed in 18:42' });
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
