// Lumen Drift — tuning and system layout. One star system, six worlds, one station.
// Every number here is ours: the fiction is a survey run, so the layout is fixed by
// design (not random) and only the asteroids drift from a seed.

export const VIEW_W = 1280;
export const VIEW_H = 720;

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

// Planets are fixed by design so every run surveys the same six worlds.
// yield: what a finished survey banks. flavor: the discovery line the log prints.
export const PLANETS = [
  {
    id: 'keth', name: 'Keth-2', orbit: 365, size: 30, angle: 0.6,
    color: '#c07a3e', dark: '#7d4a22', accent: '#e8a860',
    kind: 'Rust dunes', yield: { metal: 14, crystal: 0, bio: 0 },
    flavor: 'Ferric dunes',
  },
  {
    id: 'vela', name: 'Vela-3', orbit: 565, size: 38, angle: 2.4,
    color: '#4fc4b8', dark: '#2a7a72', accent: '#8fe8dd',
    kind: 'Crystal vents', yield: { metal: 0, crystal: 12, bio: 0 },
    flavor: 'Crystal vents',
  },
  {
    id: 'iro', name: 'Iro-4', orbit: 785, size: 32, angle: 4.1,
    color: '#7fc95a', dark: '#4a7d33', accent: '#b5e89a',
    kind: 'Spore meadows', yield: { metal: 0, crystal: 0, bio: 10 },
    flavor: 'Spore meadows',
  },
  {
    id: 'nym', name: 'Nym-5', orbit: 1015, size: 44, angle: 5.3,
    color: '#b98ad4', dark: '#6f4d86', accent: '#ddb8f0',
    kind: 'Glass reefs', yield: { metal: 10, crystal: 8, bio: 0 },
    flavor: 'Glass reefs',
  },
  {
    id: 'tal', name: 'Tal-6', orbit: 1265, size: 36, angle: 1.5,
    color: '#9fc4e8', dark: '#5d7fa3', accent: '#cfe6fa',
    kind: 'Frozen tide-pools', yield: { metal: 6, crystal: 0, bio: 12 },
    flavor: 'Frozen tide-pools',
  },
  {
    id: 'ossa', name: 'Ossa-7', orbit: 1525, size: 48, angle: 3.5,
    color: '#e0a83c', dark: '#8a6420', accent: '#f5cd7d',
    kind: 'Amber caverns', yield: { metal: 0, crystal: 10, bio: 8 },
    flavor: 'Amber caverns',
  },
];

export const ASTEROID_BELT_INNER = 1105;
export const ASTEROID_BELT_OUTER = 1245;
export const ASTEROID_COUNT = 26;

// Resource display order and colours (HUD chips and log).
export const RESOURCES = [
  { key: 'metal', label: 'METAL', color: '#e8a860' },
  { key: 'crystal', label: 'CRYSTAL', color: '#8fe8dd' },
  { key: 'bio', label: 'BIO', color: '#b5e89a' },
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
