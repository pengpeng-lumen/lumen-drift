// Lumen Drift v8 — the shipyard: ship parts and skins. Pure helpers only:
// the world module owns the state and the buying, this module only answers
// questions about parts. No imports from world.js (the world imports this
// one), so there is no import cycle.
import { SHIP_PARTS, SHIP_PART_SLOTS } from './config.js';

export function partSlots() {
  return SHIP_PART_SLOTS;
}

export function partOptions(slot) {
  return SHIP_PARTS[slot] || [];
}

export function partById(slot, id) {
  return partOptions(slot).find((p) => p.id === id) || partOptions(slot)[0];
}

export function partOwned(world, slot, id) {
  return (world.customOwned?.[slot] || []).includes(id);
}

// How many parts the ship carries beyond the factory set (score + HUD).
export function partsOwnedCount(world) {
  let n = 0;
  for (const slot of SHIP_PART_SLOTS) {
    for (const id of world.customOwned?.[slot] || []) {
      if (partById(slot, id).cost > 0) n += 1;
    }
  }
  return n;
}

// Real effects, read by world.js hullMax / thrustPower / stepShip.
export function customHullBonus(world) {
  return world.custom?.hull === 'armored' ? 25 : 0;
}

export function customThrustMult(world) {
  let m = 1;
  if (world.custom?.hull === 'sleek') m *= 1.1;
  if (world.custom?.wings === 'swept') m *= 1.05;
  if (world.custom?.engine === 'plasma') m *= 1.1;
  return m;
}

export function customFuelMult(world) {
  return world.custom?.engine === 'fusion' ? 0.85 : 1;
}

export function customTurnMult(world) {
  let m = 1;
  if (world.custom?.wings === 'swept') m *= 1.1;
  if (world.custom?.wings === 'twin') m *= 1.15;
  return m;
}

export function customLine(world) {
  const c = world.custom || {};
  return `SHIP ${partById('hull', c.hull).name} · ${partById('wings', c.wings).name} · ${partById('engine', c.engine).name} · ${partById('decal', c.decal).name}`;
}
