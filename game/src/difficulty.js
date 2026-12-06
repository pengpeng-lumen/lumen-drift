// Lumen Drift v7 — difficulty modes (ours: three ways to fly the same
// chart). Picked on the title screen with keys 1/2/3 before launch; the
// choice is real: it changes the fuel burn, the hull damage, the deadline
// and the starting credits, and it is printed on the title, in the HUD and
// on the win screen. STANDARD is the v6 balance, untouched, so every
// existing test still holds.
export const DIFFICULTIES = [
  { id: 'easy', name: 'EASY', desc: 'Gentle drift · 54 sols · fuel -20% · damage -25% · start +50 cr', sols: 54, fuelMult: 0.8, damageMult: 0.75, startCredits: 50 },
  { id: 'standard', name: 'STANDARD', desc: 'The First Chart as charted · 48 sols', sols: 48, fuelMult: 1, damageMult: 1, startCredits: 0 },
  { id: 'hard', name: 'HARD', desc: 'Thin margins · 40 sols · fuel +25% · damage +25%', sols: 40, fuelMult: 1.25, damageMult: 1.25, startCredits: 0 },
];

export function difficultyDef(world) {
  return DIFFICULTIES.find((d) => d.id === (world?.difficulty || 'standard')) || DIFFICULTIES[1];
}

export function diffDeadlineSols(world) {
  return difficultyDef(world).sols;
}

export function diffFuelMult(world) {
  return difficultyDef(world).fuelMult;
}

export function diffDamageMult(world) {
  return difficultyDef(world).damageMult;
}

export function diffStartCredits(world) {
  return difficultyDef(world).startCredits;
}

// Set the difficulty by title-screen key index (0 easy, 1 standard, 2 hard).
// Only before launch; returns the chosen def, or null when it cannot change.
export function setDifficulty(world, index) {
  if (!world || world.phase !== 'title') return null;
  const def = DIFFICULTIES[index];
  if (!def) return null;
  world.difficulty = def.id;
  world.credits = def.startCredits;
  return def;
}

export function difficultyLine(world) {
  const def = difficultyDef(world);
  return `DIFFICULTY ${def.name} · ${def.sols} SOLS`;
}
