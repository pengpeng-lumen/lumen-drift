// Lumen Drift v8 — eat-to-grow and the living system. Pure helpers only:
// the world module owns the state and the step functions, this module only
// answers questions about size, weather and prey. No imports from world.js
// (the world imports this one), so there is no import cycle.
import {
  SIZE_TIERS, PREY_TYPES, SHIP_RADIUS, WEATHERS,
} from './config.js';

// Player size value: 1 (DART) .. 5 (LEVIATHAN). A ship can be eaten when
// its size is at most the player's — except hostile patrols, which only
// the bigger ship can eat (see canEat).
export function shipSizeValue(world) {
  return (world.sizeTier ?? 0) + 1;
}

export function shipScale(world) {
  return SIZE_TIERS[world.sizeTier ?? 0]?.scale ?? 1;
}

export function sizeTierName(world) {
  return SIZE_TIERS[world.sizeTier ?? 0]?.name ?? 'DART';
}

export function shipRadius(world) {
  return SHIP_RADIUS * shipScale(world);
}

export function preyDef(kind) {
  return PREY_TYPES.find((p) => p.kind === kind) || PREY_TYPES[0];
}

export function preyRadius(prey) {
  return 10 + preyDef(prey.kind).size * 4;
}

// Can the player's ship eat this prey right now? Non-hostile prey is
// edible at equal size; a hostile patrol only when the player outgrows it
// — or when the gun has shot its hull half away (v9: soften it, then eat).
export function canEat(world, prey) {
  const def = preyDef(prey.kind);
  const size = shipSizeValue(world);
  if (def.hostile) {
    if (size > def.size) return true;
    return prey.hp !== undefined && prey.hp <= (def.hp ?? 30) / 2;
  }
  return size >= def.size;
}

// A prey too big to eat is still a ship in the way: it is pushed aside,
// never eaten, never damaging (unless it is a hostile patrol — that one
// fights back, handled in world.js).
export function preyTooBig(world, prey) {
  return !canEat(world, prey) && !preyDef(prey.kind).hostile;
}

// World weather: fixed by the planet's name, so a given world always has
// the same sky. STORM worlds scan slower, DUST worlds a little slower.
export function weatherOf(planet) {
  let hash = 0;
  for (const ch of planet.id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return WEATHERS[hash % WEATHERS.length];
}

export function weatherScanMult(planet) {
  const w = weatherOf(planet);
  if (w === 'STORM') return 1.25;
  if (w === 'DUST') return 1.1;
  return 1;
}
