// Lumen Drift v2 — tuning and system layout. One star system, fourteen worlds,
// one station, one mission: find the three Ancient Beacon fragments and survey
// every world, then bring the SS Lumen home before Sol 48 runs out.
// Every number here is ours: the fiction is a survey run, so the layout is fixed
// by design (not random) and only the asteroids drift from a seed.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// --- mission ---
export const MISSION_DEADLINE_SOLS = 48;
export const SOL_SECONDS = 45; // one sol = 45 s of mission time
export const MISSION_DEADLINE = MISSION_DEADLINE_SOLS * SOL_SECONDS; // 2160 s
export const BEACON_FRAGMENTS_NEEDED = 3;
export const DISCOVERIES_MAX = 28; // 14 worlds x 2 discoveries each

// --- ship ---
export const SHIP_THRUST = 260; // px/s^2
export const SHIP_TURN = 3.6; // rad/s
export const SHIP_MAX_SPEED = 430; // px/s
export const SHIP_DRAG = 0.1; // /s, gentle drift
export const SHIP_RADIUS = 14;
export const FUEL_MAX = 100;
export const HULL_MAX = 100;
export const FUEL_THRUST_DRAIN = 2.0; // /s while thrusting
export const FUEL_BRAKE_DRAIN = 0.6; // /s while braking
export const SCAN_FUEL_COST = 2;
export const SCAN_TIME = 2.5; // s to finish a survey
export const SCAN_RANGE_PAD = 115; // px beyond a planet's edge

// --- station upgrades (bought with credits while docked, keys 1-4) ---
export const UPGRADES = [
  { key: 'tank', label: 'TANK', desc: 'Fuel +25', costs: [40, 80, 120] },
  { key: 'hull', label: 'HULL', desc: 'Hull +25', costs: [40, 80, 120] },
  { key: 'scanner', label: 'SCANNER', desc: 'Scan 20% faster', costs: [50, 90, 130] },
  { key: 'engine', label: 'ENGINE', desc: 'Thrust +15%', costs: [50, 90, 130] },
];
export const UPGRADE_MAX_LEVEL = 3;

// --- station ---
export const STATION_ORBIT = 195;
export const STATION_DOCK_RANGE = 150;
export const REFUEL_RATE = 30; // fuel/s while docked
export const REPAIR_RATE = 6; // hull/s while docked

// --- hazards ---
export const ASTEROID_HIT_DAMAGE = 12;
export const ASTEROID_HIT_COOLDOWN = 1.0; // s of invulnerability after a hit
export const FLARE_WARN_TIME = 5; // s of warning before a flare
export const FLARE_ACTIVE_TIME = 6; // s a flare burns
export const FLARE_CYCLE = 55; // s between flares
export const FLARE_FIRST_AT = 50; // s into the mission
export const FLARE_DAMAGE = 5; // hull/s while exposed
export const FLARE_SHIELD_RANGE = 300; // px from the sun: inside is safe

// --- the system ---
export const SUN_RADIUS = 70;

// Planets are fixed by design so every run surveys the same fourteen worlds.
// yield: what a finished survey banks. flavor: the discovery line the log prints.
// fragment: this world hides one of the three Ancient Beacon fragments.
export const PLANETS = [
  {
    id: 'keth', name: 'Keth-2', orbit: 365, size: 30, angle: 0.6,
    color: '#c07a3e', dark: '#7d4a22', accent: '#e8a860',
    kind: 'Rust dunes', yield: { metal: 14, crystal: 0, bio: 0, gas: 0, alloy: 0, data: 0 },
    flavor: 'Ferric dunes',
  },
  {
    id: 'vela', name: 'Vela-3', orbit: 565, size: 38, angle: 2.4,
    color: '#4fc4b8', dark: '#2a7a72', accent: '#8fe8dd',
    kind: 'Crystal vents', yield: { metal: 0, crystal: 12, bio: 0, gas: 6, alloy: 0, data: 0 },
    flavor: 'Crystal vents', fragment: true,
  },
  {
    id: 'iro', name: 'Iro-4', orbit: 785, size: 32, angle: 4.1,
    color: '#7fc95a', dark: '#4a7d33', accent: '#b5e89a',
    kind: 'Spore meadows', yield: { metal: 0, crystal: 0, bio: 10, gas: 0, alloy: 0, data: 6 },
    flavor: 'Spore meadows',
  },
  {
    id: 'nym', name: 'Nym-5', orbit: 1015, size: 44, angle: 5.3,
    color: '#b98ad4', dark: '#6f4d86', accent: '#ddb8f0',
    kind: 'Glass reefs', yield: { metal: 10, crystal: 8, bio: 0, gas: 0, alloy: 6, data: 0 },
    flavor: 'Glass reefs',
  },
  {
    id: 'tal', name: 'Tal-6', orbit: 1265, size: 36, angle: 1.5,
    color: '#9fc4e8', dark: '#5d7fa3', accent: '#cfe6fa',
    kind: 'Frozen tide-pools', yield: { metal: 6, crystal: 0, bio: 12, gas: 8, alloy: 0, data: 0 },
    flavor: 'Frozen tide-pools',
  },
  {
    id: 'ossa', name: 'Ossa-7', orbit: 1525, size: 48, angle: 3.5,
    color: '#e0a83c', dark: '#8a6420', accent: '#f5cd7d',
    kind: 'Amber caverns', yield: { metal: 0, crystal: 10, bio: 8, gas: 0, alloy: 8, data: 0 },
    flavor: 'Amber caverns', fragment: true,
  },
  {
    id: 'pyra', name: 'Pyra-8', orbit: 1680, size: 34, angle: 0.2,
    color: '#e85d3c', dark: '#8a2f18', accent: '#ff9a70',
    kind: 'Volcanic flows', yield: { metal: 12, crystal: 0, bio: 0, gas: 10, alloy: 0, data: 0 },
    flavor: 'Volcanic flows',
  },
  {
    id: 'sable', name: 'Sable-9', orbit: 1820, size: 30, angle: 1.9,
    color: '#c9b48a', dark: '#7a6a45', accent: '#ecd9a8',
    kind: 'Dust seas', yield: { metal: 8, crystal: 0, bio: 6, gas: 0, alloy: 0, data: 8 },
    flavor: 'Dust seas',
  },
  {
    id: 'cinder', name: 'Cinder-10', orbit: 1950, size: 28, angle: 3.1,
    color: '#8a8fa8', dark: '#4d5266', accent: '#b8bdd4',
    kind: 'Ash plains', yield: { metal: 0, crystal: 0, bio: 0, gas: 0, alloy: 12, data: 6 },
    flavor: 'Ash plains',
  },
  {
    id: 'mire', name: 'Mire-11', orbit: 2070, size: 40, angle: 4.6,
    color: '#5a9e6a', dark: '#335e3d', accent: '#8fd4a0',
    kind: 'Bog continents', yield: { metal: 0, crystal: 0, bio: 14, gas: 6, alloy: 0, data: 0 },
    flavor: 'Bog continents',
  },
  {
    id: 'halcyon', name: 'Halcyon-12', orbit: 2180, size: 46, angle: 5.7,
    color: '#6a8fd4', dark: '#3a548a', accent: '#a8c4f0',
    kind: 'Sapphire oceans', yield: { metal: 0, crystal: 12, bio: 8, gas: 0, alloy: 0, data: 0 },
    flavor: 'Sapphire oceans', fragment: true,
  },
  {
    id: 'zephyr', name: 'Zephyr-13', orbit: 2290, size: 32, angle: 1.1,
    color: '#d4e8e8', dark: '#7a9e9e', accent: '#f0ffff',
    kind: 'Cloud decks', yield: { metal: 0, crystal: 0, bio: 0, gas: 14, alloy: 6, data: 0 },
    flavor: 'Cloud decks',
  },
  {
    id: 'onyx', name: 'Onyx-14', orbit: 2400, size: 36, angle: 2.8,
    color: '#5e4a7a', dark: '#33254d', accent: '#9a7fc4',
    kind: 'Obsidian spires', yield: { metal: 0, crystal: 8, bio: 0, gas: 0, alloy: 10, data: 6 },
    flavor: 'Obsidian spires',
  },
  {
    id: 'lumen', name: 'Lumen-15', orbit: 2520, size: 42, angle: 4.9,
    color: '#f0d47a', dark: '#8a7a3a', accent: '#fff0a8',
    kind: 'Golden shallows', yield: { metal: 6, crystal: 6, bio: 6, gas: 0, alloy: 0, data: 10 },
    flavor: 'Golden shallows',
  },
];

export const ASTEROID_BELT_INNER = 1105;
export const ASTEROID_BELT_OUTER = 1245;
export const ASTEROID_COUNT = 26;
export const ASTEROID_BELT2_INNER = 2010;
export const ASTEROID_BELT2_OUTER = 2130;
export const ASTEROID2_COUNT = 18;

// Resource display order and colours (HUD chips and log).
export const RESOURCES = [
  { key: 'metal', label: 'METAL', color: '#e8a860' },
  { key: 'crystal', label: 'CRYSTAL', color: '#8fe8dd' },
  { key: 'bio', label: 'BIO', color: '#b5e89a' },
  { key: 'gas', label: 'GAS', color: '#c9a8f0' },
  { key: 'alloy', label: 'ALLOY', color: '#f0d47a' },
  { key: 'data', label: 'DATA', color: '#7fd4ff' },
];

// Events: triggered by survey count. Each has two choices; the world applies
// the chosen effect. IDs are ours, the fiction is the beacon hunt.
export const EVENTS = [
  {
    id: 'derelict',
    atSurveys: 3,
    title: 'DERELICT FREIGHTER',
    text: 'A dead freighter drifts near your course. Its hold is sealed — but its beacon blinks.',
    choices: [
      { label: 'Board it', effect: 'board', desc: '+30 cr · +2 discoveries · hull -6' },
      { label: 'Leave it', effect: 'leave', desc: 'No risk · no reward' },
    ],
  },
  {
    id: 'pirate',
    atSurveys: 7,
    title: 'PIRATE INTERCEPT',
    text: 'A raider cuts across your bow: "Hand over half your cargo — or fight."',
    choices: [
      { label: 'Pay them off', effect: 'pay', desc: '-25% credits · safe passage' },
      { label: 'Outrun them', effect: 'run', desc: 'Burn 15 fuel · keep everything' },
    ],
  },
  {
    id: 'storm',
    atSurveys: 11,
    title: 'ION STORM',
    text: 'An ion storm is rolling in from the outer belt. Your scanner can ride it — or hide.',
    choices: [
      { label: 'Ride the storm', effect: 'ride', desc: '+40 cr · +2 discoveries · hull -8' },
      { label: 'Shelter behind a rock', effect: 'hide', desc: 'Lose 1 sol · hull safe' },
    ],
  },
];

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function formatYield(yield_) {
  return RESOURCES.filter((r) => (yield_[r.key] ?? 0) > 0)
    .map((r) => `+${yield_[r.key]} ${r.label}`)
    .join(' · ');
}

export function yieldTotal(yield_) {
  return RESOURCES.reduce((sum, r) => sum + (yield_[r.key] ?? 0), 0);
}
