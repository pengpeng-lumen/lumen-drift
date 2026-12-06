// Lumen Drift v6 — Chart Relay colony (Starsector-style outpost, our own
// fiction: a relay planted on a surveyed world grows into a colony).
// Shallow but real: the relay becomes a colony at level 1, grows one level
// every 2 sols (max 3), and pays 15 credits per level every Sol. All state
// lives on the world object; this module only computes and mutates it.
import { RELAY_TRICKLE } from './config.js';

export const COLONY_MAX_LEVEL = 3;
export const COLONY_GROWTH_SOLS = 2; // sols on station per level

export function colonyIncome(world) {
  return world.colony ? RELAY_TRICKLE * world.colony.level : 0;
}

// Called once per new Sol (the caller passes the current sol). Returns
// { paid, leveled } or null when there is no relay/colony yet.
export function tickColony(world, sol) {
  if (!world.relay) return null;
  if (!world.colony) {
    // The colony dates from when the relay was planted (relayLastSol),
    // not from when this first tick runs — otherwise the first Sol's
    // payout would be skipped.
    const planted = world.relayLastSol ?? sol;
    world.colony = {
      planetId: world.relay.planetId,
      name: world.relay.name,
      level: 1,
      plantedSol: planted,
      lastPaidSol: planted,
    };
  }
  const c = world.colony;
  if (sol <= c.lastPaidSol) return null;
  c.lastPaidSol = sol;
  const paid = RELAY_TRICKLE * c.level;
  world.credits += paid;
  let leveled = false;
  if (sol - c.plantedSol >= COLONY_GROWTH_SOLS && c.level < COLONY_MAX_LEVEL) {
    c.level += 1;
    leveled = true;
  }
  return { paid, leveled, level: c.level, name: c.name };
}

export function colonyLine(world) {
  if (!world.colony) return world.relay ? `COLONY ${world.relay.name} Lv1` : 'COLONY — (G to plant relay)';
  const c = world.colony;
  return `COLONY ${c.name} Lv${c.level} +${RELAY_TRICKLE * c.level}cr/Sol`;
}
