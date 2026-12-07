// The Rust Tide v10 — staged scenes for the entry's screenshots. Each shot builds
// a real world through the game's own state (planets, log, resources, credits,
// Echoes, clues, jobs, crew, drones, events, drafts) and the normal render
// path draws it, frozen in time so the pixels are reproducible.
// ?shot=cover | map | cards | win — with &seed=1.

import { DRAFT_CARDS, ENCOUNTERS, EVENTS, yieldTotal } from './config.js';
import { addLog, buildStartingDeck, distance, drawCards, launchWorld, planetPosition, spawnFloatText, startEncounter } from './world.js';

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
  const price = 20 + yieldTotal(p.yield) * 2;
  if (p.echo) {
    world.echoShards += 1;
    const clue = world.clues.find((c) => c.id === p.id);
    if (clue) clue.solved = true;
    world.log.push({ t: atTime, text: `♪ ECHO ${world.echoShards}/9 recovered on ${p.name} — +${price} cr · ${gains}` });
    world.log.push({ t: atTime, text: `CLUE — ${p.lore}` });
  } else {
    world.log.push({ t: atTime, text: `Found ${p.flavor} on ${p.name} — +${price} cr · ${gains}` });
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

export const SHOT_NAMES = ['cover', 'map', 'cards', 'win', 'title'];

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
  // v7 staging, every shot: gold livery, oxygen and heat mid-flight.
  world.livery = 'gold';
  world.oxygen = 96;
  world.heat = 18;
  world.maxHeat = 18;

  if (name === 'title') {
    // Verification-only shot (not in shots.json): the title screen must
    // show the logo scene with the tutorial tucked behind H / HOW TO PLAY.
    world.phase = 'title';
    return true;
  }

  if (name === 'cover') {
    // v5 cover: the camera zooms in on Ossa-7, our amber gas giant — it fills
    // 40%+ of the frame, the big bright manga ship crossing its lower edge,
    // nebula + traffic + meteors behind, Ilya's portrait left, the MOTH RUN
    // banner live, the Chart Relay lit on Ossa, two beacons dropped, the
    // Silent Choir event open on the left (never touching the job board).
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
    world.cards.hand = []; // v10 cover: no hand over the glass — the prey
    // labels and the "HAND" header fought over the same pixels, and the
    // deck system is the whole of shot 3 anyway.
    addLog(world, 'SS Rust Tide away — recover 9 Echoes, survey 20 worlds, home by Sol 48');
    world.log.sort((a, b) => a.t - b.t);
    // v5 systems, staged: relay lit on Ossa, two beacons, fragments 2/3,
    // streak x6, power on SHIELD, and the MOTH RUN chase live (60s left).
    world.relay = { planetId: 'ossa', name: 'Ossa-7' };
    world.outpost = world.relay;
    // v6 systems, staged: the relay grew into a Lv2 colony, two tech nodes
    // researched, one blueprint salvaged, Guild standing 42, RING formation.
    world.colony = { planetId: 'ossa', name: 'Ossa-7', level: 2, plantedSol: 5, lastPaidSol: 6 };
    world.techOwned = ['deep-scan', 'ion-drive'];
    world.guildRep = 42;
    world.blueprints = ['salvage-rig'];
    world.droneFormation = 'RING';
    world.priceBoost = { key: 'crystal', planet: 'Vela-3', mult: 1.8 };
    world.wrecks[0].salvaged = true;
    world.fragments = 2;
    world.streak = 6;
    world.powerRoute = 'SHIELD';
    world.mothRun = { until: world.time + 60 };
    // v10 cockpit: Ossa-7 straight ahead — the ship sits 220px off its
    // centre, heading straight at it, so the gas giant fills the glass
    // (projected disc radius ~250px) with the nose + dashboard below it.
    // v11: the ship sits INSIDE Ossa's orbit, heading outward at it — so
    // the Comet Moth (fixed 2920 orbit) can sit ahead of the ship instead
    // of behind it, which is where it was when the ship sat outside.
    world.zoomOverride = 1;
    const ossa = findPlanet(world, 'ossa');
    const ossaPos = planetPosition(ossa);
    const ossaR = Math.hypot(ossaPos.x, ossaPos.y);
    world.ship.x = ossaPos.x - (ossaPos.x / ossaR) * 220;
    world.ship.y = ossaPos.y - (ossaPos.y / ossaR) * 220;
    world.ship.vx = 0;
    world.ship.vy = 0;
    world.ship.angle = Math.atan2(ossaPos.y, ossaPos.x);
    // Heading-relative frame for everything staged below: the ship no
    // longer points east, so absolute +x offsets would land behind it.
    const fwdX = Math.cos(world.ship.angle);
    const fwdY = Math.sin(world.ship.angle);
    const rgtX = -fwdY;
    const rgtY = fwdX;
    // v10: the beacons sit BEHIND the ship in the cover staging — in the
    // cockpit they would project onto Ossa-7's face and tangle its labels.
    // The route is still triangulated (the flag below), the glass stays clean.
    world.beacons = [
      { x: world.ship.x - fwdX * 400 - rgtX * 150, y: world.ship.y - fwdY * 400 - rgtY * 150, name: 'WAYPOINT' },
      { x: world.ship.x - fwdX * 500 + rgtX * 120, y: world.ship.y - fwdY * 500 + rgtY * 120, name: 'ECHO MARK' },
      { x: world.ship.x - fwdX * 350 - rgtX * 260, y: world.ship.y - fwdY * 350 - rgtY * 260, name: 'SAFE HARBOUR' },
    ];
    // v7 on the cover: three beacons triangulate the route home, and the
    // daily contract points at Pyra-8 (not yet surveyed in this shot).
    world.triangulated = true;
    world.discoveries += 1;
    world.daily = { date: '2026-12-06', targetId: 'pyra', targetName: 'Pyra-8', reward: 100, done: false };
    addLog(world, 'TRIANGULATION COMPLETE — three beacons fix the route home · +1 discovery · +50 cr');
    // v8 on the cover: the ship has GROWN — FRIGATE tier, 7 ships eaten,
    // one patrol bounty claimed — and wears the shipyard: armored plate,
    // twin booms, plasma drive, comet decal. A shuttle is being absorbed
    // right at the nose (gold burst + floating text), a patrol circles
    // beyond it, and Pip rides along at Lv2.
    world.sizeTier = 2;
    world.eatsInTier = 2;
    world.eaten = 7;
    world.bounties = 1;
    world.mined = 2;
    world.gatesUsed = 1;
    world.rescues = 1;
    world.custom = { hull: 'armored', wings: 'twin', engine: 'plasma', decal: 'comet', weapon: 'spread' };
    world.customOwned = { hull: ['standard', 'armored'], wings: ['delta', 'twin'], engine: ['ion', 'plasma'], decal: ['star', 'comet'], weapon: ['pulse', 'spread'] };
    world.pet.level = 2;
    world.pet.scoops = 6;
    world.pet.x = world.ship.x - 50;
    world.pet.y = world.ship.y + 55;
    // v9 on the cover: the gun is live — the SPREAD CANNON is fitted, three
    // kills on the board, a pirate shot half to pieces (SOFTENED — EATABLE)
    // with two gold tracers in flight and a red pirate shot inbound, the
    // shield at 20/25, and a damage number over the pirate.
    // v10: both ships sit inside the forward cone (shuttle 150 ahead and
    // 30 to port, pirate 200 ahead and 55 to starboard) so the cockpit
    // projection puts them in the glass, flanking Ossa-7; the tracers fly
    // from the nose toward them. NO event panel on the cover any more.
    // v11: all of it staged in the heading frame (fwd/rgt above), since
    // the ship's heading is the outward radial now, not east.
    world.kills = 3;
    world.killStreak = 3;
    world.killStreakBest = 3;
    world.pirateKills = 1;
    world.shield = 20;
    world.prey = [
      { kind: 'shuttle', name: 'SHUTTLE', size: 1, x: world.ship.x + fwdX * 150 - rgtX * 30, y: world.ship.y + fwdY * 150 - rgtY * 30, vx: -10, vy: 0, angle: Math.PI, life: 2, hp: 10, maxHp: 10, fireTimer: 0, fleeing: false },
      { kind: 'pirate', name: 'PIRATE', size: 2, x: world.ship.x + fwdX * 200 + rgtX * 55, y: world.ship.y + fwdY * 200 + rgtY * 55, vx: 0, vy: 10, angle: 0.5, life: 4, hp: 12, maxHp: 25, fireTimer: 1.5, fleeing: false },
    ];
    world.bullets = [
      { x: world.ship.x + fwdX * 110 - rgtX * 8, y: world.ship.y + fwdY * 110 - rgtY * 8, vx: fwdX * 520 - rgtX * 40, vy: fwdY * 520 - rgtY * 40, dmg: 6, pierce: false, life: 0.1, range: 620, from: 'player', hit: false },
      { x: world.ship.x + fwdX * 95 + rgtX * 8, y: world.ship.y + fwdY * 95 + rgtY * 8, vx: fwdX * 520 + rgtX * 40, vy: fwdY * 520 + rgtY * 40, dmg: 6, pierce: false, life: 0.06, range: 620, from: 'player', hit: false },
      { x: world.ship.x + fwdX * 170 + rgtX * 40, y: world.ship.y + fwdY * 170 + rgtY * 40, vx: -fwdX * 300, vy: -fwdY * 300, dmg: 4, pierce: false, life: 0.1, range: 650, from: 'pirate', hit: false },
    ];
    spawnFloatText(world, world.ship.x + fwdX * 200 + rgtX * 25, world.ship.y + fwdY * 200 + rgtY * 25, '-6', '#ffd34d');
    spawnFloatText(world, world.ship.x + fwdX * 150 - rgtX * 55, world.ship.y + fwdY * 150 - rgtY * 55, 'EATEN SHUTTLE +25cr', '#f0d47a');
    addLog(world, 'Absorbed a SHUTTLE — +25 cr · the ship grows');
    // v11 on the cover: the creatures join the frame — the Comet Moth
    // rides 12° to port of the ship's radial bearing (its orbit puts it
    // ahead, wings and tail in the glass beside Ossa-7), the Gilded Moth
    // is staged 420px ahead and 160px to starboard (gold wings beside
    // Ossa-7), and Pip rides just off the nose to starboard, clear of the
    // comet's label. The focal is still one giant planet + the dashboard
    // — no new panels, no extra text rows.
    const mothTX = world.ship.x + fwdX * 420 + rgtX * 160;
    const mothTY = world.ship.y + fwdY * 420 + rgtY * 160;
    world.trader.angle = Math.atan2(mothTY, mothTX);
    world.trader.orbit = Math.hypot(mothTX, mothTY);
    world.trader.x = mothTX;
    world.trader.y = mothTY;
    // The Comet Moth sits 12° to port of the ship's radial bearing — in
    // the glass beside Ossa-7, not behind it (on the ship's bearing it
    // hides inside the giant's disc).
    world.comet.angle = Math.atan2(world.ship.y, world.ship.x) - 0.21;
    world.comet.x = Math.cos(world.comet.angle) * 2920;
    world.comet.y = Math.sin(world.comet.angle) * 2920;
    world.pet.x = world.ship.x + fwdX * 90 + rgtX * 120;
    world.pet.y = world.ship.y + fwdY * 90 + rgtY * 120;
    world.mouseTarget = { x: ossa.x, y: ossa.y };
    world.event = null;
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
    addLog(world, 'SS Rust Tide away — recover 9 Echoes, survey 20 worlds, home by Sol 48');
    world.log.sort((a, b) => a.t - b.t);
    // v5 on the map: relay lit on Ossa-7, two named beacons, fragments 1/3.
    world.relay = { planetId: 'ossa', name: 'Ossa-7' };
    world.outpost = world.relay;
    // v6 on the map: Lv2 colony, two tech nodes, one blueprint, Guild 42.
    world.colony = { planetId: 'ossa', name: 'Ossa-7', level: 2, plantedSol: 5, lastPaidSol: 6 };
    world.techOwned = ['deep-scan', 'ion-drive'];
    world.guildRep = 42;
    world.blueprints = ['salvage-rig'];
    world.wrecks[0].salvaged = true;
    const ossaM = findPlanet(world, 'ossa');
    world.beacons = [
      { x: ossaM.x - 300, y: ossaM.y + 260, name: 'WAYPOINT' },
      { x: findPlanet(world, 'keth').x + 200, y: findPlanet(world, 'keth').y - 180, name: 'ECHO MARK' },
    ];
    world.fragments = 1;
    world.streak = 3;
    world.powerRoute = 'ENGINE';
    // v7 on the map: the daily contract points at Fable-17 (unsurveyed
    // here), oxygen 94, heat 22 after a pass by the sun.
    world.daily = { date: '2026-12-06', targetId: 'fable', targetName: 'Fable-17', reward: 80, done: false };
    world.oxygen = 94;
    world.heat = 22;
    world.maxHeat = 22;
    const fable = findPlanet(world, 'fable');
    placeShipNear(world, fable, -320, 180);
    // v8 on the map: SKIFF tier, 4 ships eaten, a freighter and a shuttle
    // on the map, a rescue pod drifting near the ship, Pip at Lv2, and the
    // sleek / swept / fusion / eye shipyard fit.
    world.sizeTier = 1;
    world.eatsInTier = 1;
    world.eaten = 4;
    world.bounties = 1;
    world.mined = 2;
    world.gatesUsed = 1;
    world.rescues = 1;
    world.custom = { hull: 'sleek', wings: 'swept', engine: 'fusion', decal: 'eye', weapon: 'pulse' };
    world.customOwned = { hull: ['standard', 'sleek'], wings: ['delta', 'swept'], engine: ['ion', 'fusion'], decal: ['star', 'eye'], weapon: ['pulse'] };
    world.pet.level = 2;
    world.pet.scoops = 6;
    world.pet.x = world.ship.x - 40;
    world.pet.y = world.ship.y + 50;
    // v9 on the map: busier skies — a pirate chasing the ship, a shuttle
    // and a freighter in the same frame, two kills on the board.
    world.kills = 2;
    world.killStreak = 2;
    world.killStreakBest = 2;
    world.pirateKills = 1;
    world.shield = 22;
    world.prey = [
      { kind: 'pirate', name: 'PIRATE', size: 2, x: world.ship.x + 260, y: world.ship.y - 160, vx: -40, vy: 30, angle: 2.5, life: 2, hp: 18, maxHp: 25, fireTimer: 1.0, fleeing: false },
      { kind: 'shuttle', name: 'SHUTTLE', size: 1, x: world.ship.x + 300, y: world.ship.y - 200, vx: 0, vy: 0, angle: 0, life: 2, hp: 10, maxHp: 10, fireTimer: 0, fleeing: false },
      { kind: 'freighter', name: 'FREIGHTER', size: 2, x: world.ship.x - 500, y: world.ship.y + 350, vx: 0, vy: 0, angle: 2, life: 2, hp: 20, maxHp: 20, fireTimer: 0, fleeing: false },
    ];
    // v11 on the map: the creatures are in frame — the Gilded Moth sails
    // 300px off the bow, the Comet Moth rides the ship's bearing, Pip
    // rides just off the nose, so the map shows the living systems too.
    const mFwdX = Math.cos(world.ship.angle);
    const mFwdY = Math.sin(world.ship.angle);
    const mTX = world.ship.x + mFwdX * 1400 - mFwdY * 600;
    const mTY = world.ship.y + mFwdY * 1400 + mFwdX * 600;
    world.trader.angle = Math.atan2(mTY, mTX);
    world.trader.orbit = Math.hypot(mTX, mTY);
    world.trader.x = mTX;
    world.trader.y = mTY;
    world.comet.angle = Math.atan2(world.ship.y, world.ship.x);
    world.comet.x = Math.cos(world.comet.angle) * 2920;
    world.comet.y = Math.sin(world.comet.angle) * 2920;
    world.pet.x = world.ship.x + 60;
    world.pet.y = world.ship.y + 40;
    world.rescuePod = { x: world.ship.x + 420, y: world.ship.y + 260, vx: 0, vy: 0, life: 40 };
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
    addLog(world, 'SS Rust Tide away — recover 9 Echoes, survey 20 worlds, home by Sol 48');
    world.log.sort((a, b) => a.t - b.t);
    const fable = findPlanet(world, 'fable');
    // v11: inside Fable's orbit, heading outward at it — same geometry as
    // the cover, so the Comet Moth can sit ahead of the ship in the glass.
    const fablePos = planetPosition(fable);
    const fableR = Math.hypot(fablePos.x, fablePos.y);
    world.ship.x = fablePos.x - (fablePos.x / fableR) * (fable.size + 70);
    world.ship.y = fablePos.y - (fablePos.y / fableR) * (fable.size + 70);
    world.ship.vx = 0;
    world.ship.vy = 0;
    world.ship.angle = Math.atan2(fablePos.y, fablePos.x);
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
    // v11: the creatures are in the glass behind the encounter — the
    // Comet Moth on the ship's bearing, the Gilded Moth off the bow.
    const cFwdX = Math.cos(world.ship.angle);
    const cFwdY = Math.sin(world.ship.angle);
    const cTX = world.ship.x + cFwdX * 420 - cFwdY * 200;
    const cTY = world.ship.y + cFwdY * 420 + cFwdX * 200;
    world.trader.angle = Math.atan2(cTY, cTX);
    world.trader.orbit = Math.hypot(cTX, cTY);
    world.trader.x = cTX;
    world.trader.y = cTY;
    world.comet.angle = Math.atan2(world.ship.y, world.ship.x) - 0.21;
    world.comet.x = Math.cos(world.comet.angle) * 2920;
    world.comet.y = Math.sin(world.comet.angle) * 2920;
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
    // v5 at the win: the MOTH RUN was caught, the relay stands on Ossa-7,
    // three beacons mark the route home.
    world.mothCaught = true;
    world.relay = { planetId: 'ossa', name: 'Ossa-7' };
    world.outpost = world.relay;
    // v6 at the win: Lv3 colony, every tech node, every blueprint, Guild 78.
    world.colony = { planetId: 'ossa', name: 'Ossa-7', level: 3, plantedSol: 5, lastPaidSol: 22 };
    world.techOwned = ['deep-scan', 'ion-drive', 'shield-mesh', 'cargo-racks', 'echo-array', 'field-medbay'];
    world.guildRep = 78;
    world.blueprints = ['salvage-rig', 'reinforced-hull', 'survey-array'];
    const ossaW = findPlanet(world, 'ossa');
    world.beacons = [
      { x: ossaW.x - 300, y: ossaW.y + 260, name: 'WAYPOINT' },
      { x: findPlanet(world, 'keth').x + 200, y: findPlanet(world, 'keth').y - 180, name: 'ECHO MARK' },
      { x: world.station.x + 260, y: world.station.y + 180, name: 'SAFE HARBOUR' },
    ];
    world.fragments = 0;
    world.streak = 12;
    world.powerRoute = 'SCANNER';
    // v7 at the win: the daily contract is done, the route is
    // triangulated, the crew are veterans, and the ship once flew heat 85
    // by the sun and lived — 10 of 12 medals.
    // v8 at the win: LEVIATHAN tier, 9 ships eaten, 3 bounties, 3 rescues,
    // 2 warps, 4 asteroids mined, Pip Lv3, the escape pod fired once, and
    // two black-market deals — 14 of 16 medals.
    world.sizeTier = 4;
    world.eatsInTier = 0;
    world.eaten = 9;
    world.bounties = 3;
    world.rescues = 3;
    world.gatesUsed = 2;
    world.mined = 4;
    world.pet.level = 3;
    world.pet.scoops = 12;
    world.escapePodUsed = true;
    world.blackMarketDeals = 2;
    // v9 at the win: 12 gun kills, 5 pirates sunk, a ×5 streak, the
    // RAILGUN fitted and all three guns owned, every bounty paid — 18 of
    // 20 medals.
    world.kills = 12;
    world.pirateKills = 5;
    world.killStreakBest = 5;
    world.killStreak = 5;
    world.shield = 25;
    world.bountyBoard = world.bountyBoard.map((b) => ({ ...b, done: true, paid: true }));
    world.custom = { hull: 'armored', wings: 'twin', engine: 'fusion', decal: 'comet', weapon: 'railgun' };
    world.customOwned = { hull: ['standard', 'armored'], wings: ['delta', 'twin'], engine: ['ion', 'fusion'], decal: ['star', 'comet'], weapon: ['pulse', 'spread', 'railgun'] };
    world.daily = { date: '2026-12-06', targetId: 'cinder', targetName: 'Cinder-10', reward: 120, done: true };
    world.triangulated = true;
    world.maxHeat = 85;
    world.heat = 5;
    world.oxygen = 98;
    world.crew.ilya.xp = 6;
    world.crew.bex.xp = 6;
    world.crew.mara.xp = 6;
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
