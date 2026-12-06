// Lumen Drift v6 — station refinery (Astroneer-style chain, ours: raw
// resources are refined into better ones at the home station).
// Shallow but real: three 2-step recipes, one key (Q) near the station
// refines the next recipe in rotation when its inputs are held.
import { REFINERY_RECIPES } from './config.js';

export function refineryRecipes() {
  return REFINERY_RECIPES;
}

// Refine the next recipe in rotation (world.refineIndex). Returns the
// recipe that ran, or null when docked nowhere / inputs are missing.
// (Docking is enforced by the world's refine() wrapper via nearStation;
// this module only checks the phase so it stays import-cycle-free.)
export function refineAtStation(world) {
  if (world.phase !== 'playing') return null;
  const recipes = REFINERY_RECIPES;
  for (let tries = 0; tries < recipes.length; tries++) {
    const recipe = recipes[world.refineIndex % recipes.length];
    world.refineIndex = (world.refineIndex + 1) % recipes.length;
    const inputs = recipe.in || {};
    const ok = Object.entries(inputs).every(([k, v]) => (world.resources[k] ?? 0) >= v);
    if (!ok) continue;
    for (const [k, v] of Object.entries(inputs)) world.resources[k] -= v;
    for (const [k, v] of Object.entries(recipe.out || {})) world.resources[k] += v;
    if (recipe.outFuel) world.ship.fuel = Math.min(100, world.ship.fuel + recipe.outFuel);
    world.stats.refined = (world.stats.refined ?? 0) + 1;
    return recipe;
  }
  return null;
}

export function refineryLine(world) {
  const next = REFINERY_RECIPES[world.refineIndex % REFINERY_RECIPES.length];
  return `REFINERY Q: ${next.name}`;
}
