// Lumen Drift v9 — ship combat. Pure helpers only: the world module owns
// the state and the step functions, this module only answers questions
// about guns, targets, shields and bounties. No imports from world.js
// (the world imports this one), so there is no import cycle.
import {
  WEAPONS, BOUNTY_BOARD, SHIELD_MAX,
} from './config.js';
import { preyDef, preyRadius } from './prey.js';

export function weaponDef(id) {
  return WEAPONS.find((w) => w.id === id) || WEAPONS[0];
}

export function weaponName(world) {
  return weaponDef(world.custom?.weapon || 'pulse').name;
}

export function shieldMax() {
  return SHIELD_MAX;
}

// The nearest ship worth shooting: any live prey within range, closest
// first. Pirates and patrols count the same as shuttles — the gun does
// not care what it hits.
export function nearestCombatTarget(world, maxRange = 800) {
  let best = null;
  let bestD = maxRange;
  for (const p of world.prey || []) {
    const d = Math.hypot(p.x - world.ship.x, p.y - world.ship.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// Aim: at the nearest target, else straight out the nose.
export function aimAngle(world) {
  const target = nearestCombatTarget(world);
  if (target) return Math.atan2(target.y - world.ship.y, target.x - world.ship.x);
  return world.ship.angle;
}

// A hostile ship can be eaten once its hull is shot half away — the gun
// softens it up, the ram finishes it. (Full rule lives in prey.js canEat;
// this is the combat half of it, for the HUD label.)
export function preySoftened(prey) {
  const def = preyDef(prey.kind);
  return prey.hp !== undefined && prey.hp <= (def.hp ?? 30) / 2;
}

// Bounty board progress: how far along is this contract, from live stats?
export function bountyProgress(world, def) {
  if (def.kind === 'pirateKills') return world.pirateKills ?? 0;
  if (def.kind === 'kills') return world.kills ?? 0;
  if (def.kind === 'killStreakBest') return world.killStreakBest ?? 0;
  return 0;
}

export function bountyBoardDefs() {
  return BOUNTY_BOARD;
}

// How many contracts are complete (done, paid or not)?
export function bountiesDone(world) {
  return (world.bountyBoard || []).filter((b) => b.done).length;
}

// Prey hit-box for bullets: the ship's drawn radius plus a little grace.
export function preyHitRadius(prey) {
  return preyRadius(prey) + 6;
}
