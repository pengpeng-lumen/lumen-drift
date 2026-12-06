// Lumen Drift v6 — wreck salvage (Starsector-style, ours: three dead
// ships adrift in the system, each holding one blueprint module).
// Shallow but real: fly within range of a wreck and press Z to salvage it.
// Each blueprint is a real passive: +1 fragment per survey, +20 hull max,
// or +15% scan range.
import { BLUEPRINTS, WRECKS } from './config.js';

export function wreckBlueprints() {
  return BLUEPRINTS;
}

export function nearestWreck(world, range) {
  let best = null;
  let bestD = Infinity;
  for (const w of world.wrecks || []) {
    if (w.salvaged) continue;
    const d = Math.hypot(world.ship.x - w.x, world.ship.y - w.y);
    if (d < range && d < bestD) { best = w; bestD = d; }
  }
  return best;
}

// Salvage the nearest wreck in range. Returns the blueprint, or null.
export function salvageWreck(world) {
  if (world.phase !== 'playing' || world.event !== null || world.encounter !== null) return null;
  const wreck = nearestWreck(world, 170);
  if (!wreck) return null;
  wreck.salvaged = true;
  const bp = BLUEPRINTS.find((b) => b.id === wreck.blueprint);
  if (bp && !(world.blueprints || []).includes(bp.id)) {
    world.blueprints = [...(world.blueprints || []), bp.id];
  }
  world.stats.salvaged = (world.stats.salvaged ?? 0) + 1;
  return bp || null;
}

export function blueprintLine(world) {
  return `BLUEPRINTS ${(world.blueprints || []).length}/${BLUEPRINTS.length}`;
}
