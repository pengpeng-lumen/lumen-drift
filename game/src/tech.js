// Lumen Drift v6 — tech tree (Stellaris/Nova Drift-style, ours: six
// named nodes bought at the station, each a real passive bonus).
// Shallow but real: one panel (I), keys 1-6 buy a node with credits plus
// one resource; owned nodes change scan speed, thrust, damage, sell
// prices, discoveries and crew XP through the multipliers below.
import { TECH_NODES } from './config.js';

export function techNodes() {
  return TECH_NODES;
}

export function techOwned(world, id) {
  return (world.techOwned || []).includes(id);
}

// Buy node by index. Returns the node, or null when it cannot be bought.
export function buyTech(world, index) {
  const node = TECH_NODES[index];
  if (!node || techOwned(world, node.id)) return null;
  if (world.phase !== 'playing') return null;
  const cost = node.cost || {};
  if ((world.credits ?? 0) < (cost.cr ?? 0)) return null;
  for (const [k, v] of Object.entries(cost)) {
    if (k === 'cr') continue;
    if ((world.resources[k] ?? 0) < v) return null;
  }
  world.credits -= cost.cr ?? 0;
  for (const [k, v] of Object.entries(cost)) {
    if (k !== 'cr') world.resources[k] -= v;
  }
  world.techOwned = [...(world.techOwned || []), node.id];
  return node;
}

// Passive multipliers applied by world.js.
export function techScanMult(world) {
  return techOwned(world, 'deep-scan') ? 0.85 : 1;
}
export function techThrustMult(world) {
  return techOwned(world, 'ion-drive') ? 1.12 : 1;
}
export function techDamageMult(world) {
  return techOwned(world, 'shield-mesh') ? 0.75 : 1;
}
export function techSellMult(world) {
  return techOwned(world, 'cargo-racks') ? 1.15 : 1;
}
export function techDiscoveryBonus(world) {
  return techOwned(world, 'echo-array') ? 1 : 0;
}
export function techXpBonus(world) {
  return techOwned(world, 'field-medbay') ? 1 : 0;
}
