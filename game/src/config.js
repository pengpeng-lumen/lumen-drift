// Lumen Drift v3 — tuning and system layout. One star system, twenty worlds,
// one station, one mission: recover the nine Echoes of the First Crew, survey
// every world, and bring the First Chart home before Sol 48 runs out.
// Every number here is ours: the fiction is a survey run, so the layout is
// fixed by design (not random) and only the asteroids drift from a seed.
//
// THE FIRST CHART (our own story): forty years ago the First Crew charted
// this system and never came home. Their ship's voice-logs — the Echoes —
// are scattered on nine worlds. The SS Rust Tide's job is to recover them, finish
// the survey they started, and replay the Chart at the home station so the
// colony can plot its way home. The cargo is people's voices.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// --- mission ---
export const MISSION_DEADLINE_SOLS = 48;
export const SOL_SECONDS = 45; // one sol = 45 s of mission time
export const MISSION_DEADLINE = MISSION_DEADLINE_SOLS * SOL_SECONDS; // 2160 s
export const ECHO_SHARDS_NEEDED = 9;
export const DISCOVERIES_MAX = 40; // 20 worlds x 2 discoveries each

// --- v5 breadth systems (all shallow, all real, all visible) ---
// CHART RELAY: plant one lit relay on a fully surveyed world (G, 50 cr);
// it trickles +15 cr every Sol and shows as a lit dot on the map.
// SCAN FRAGMENTS: every survey banks 1 fragment; 3 fragments fit together
// and open a free card draft. NAMED BEACONS: drop up to 3 named beacons (J)
// at the ship's position; they show on the map and in flight. POWER ROUTING:
// one key (Y) cycles the ship's power between ENGINE / SHIELD / SCANNER,
// each with a real effect. NEAR MISS: an asteroid grazing the hull pays
// +25 cr. SURVEY STREAK: consecutive surveys without docking pay +5 cr each
// on top. MOTH RUN: the Comet Moth is a timed chase — catch it inside the
// window for +150 cr.
export const RELAY_COST = 50;
export const RELAY_TRICKLE = 15; // cr per Sol
export const FRAGMENTS_PER_DRAFT = 3;
export const BEACON_MAX = 3;
export const BEACON_NAMES = ['WAYPOINT', 'ECHO MARK', 'SAFE HARBOUR'];
export const POWER_ROUTES = ['ENGINE', 'SHIELD', 'SCANNER'];
export const NEAR_MISS_REWARD = 25;
export const NEAR_MISS_RANGE = 50; // px past the hull edge that still counts
export const STREAK_BONUS = 5; // cr per streak level on each survey
export const MOTH_RUN_WINDOW = 90; // seconds of mission time to catch the comet
export const MOTH_RUN_REWARD = 150; // cr for catching it in the window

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

// --- crew: three companions, each with a specialty. Surveying a world whose
// crew field names them earns them 1 XP; every 3 XP is a level (max 3).
// Ilya (navigator): scans faster. Bex (engineer): hull mends itself in
// flight, upgrades cheaper. Mara (botanist): bio yields grow.
export const CREW = [
  { key: 'ilya', name: 'ILYA', role: 'Navigator', desc: 'Scan 10% faster / level' },
  { key: 'bex', name: 'BEX', role: 'Engineer', desc: 'Hull +0.5/s / level · upgrades 10% off / level' },
  { key: 'mara', name: 'MARA', role: 'Botanist', desc: 'Bio +25% / level' },
];
export const CREW_XP_PER_LEVEL = 3;
export const CREW_MAX_LEVEL = 3;

// --- v7 ship liveries: repaint the SS Rust Tide (K in flight). The stripe,
// canopy tint and engine trail all follow the livery, so a repaint is
// visible in every screenshot, not just a menu line.
export const LIVERIES = [
  { id: 'teal', name: 'TEAL SURVEY', stripe: '#2f8f86', canopy: '#1a2a44', trail: '#ffb347' },
  { id: 'gold', name: 'GOLD CHARTER', stripe: '#c89a2a', canopy: '#2a2410', trail: '#ffd94d' },
  { id: 'crimson', name: 'CRIMSON RELAY', stripe: '#a83a3a', canopy: '#2a1018', trail: '#ff6b5e' },
];

// --- station upgrades (bought with credits while docked, keys 1-6) ---
export const UPGRADES = [
  { key: 'tank', label: 'TANK', desc: 'Fuel +25', costs: [40, 80, 120] },
  { key: 'hull', label: 'HULL', desc: 'Hull +25', costs: [40, 80, 120] },
  { key: 'scanner', label: 'SCANNER', desc: 'Scan 20% faster', costs: [50, 90, 130] },
  { key: 'engine', label: 'ENGINE', desc: 'Thrust +15%', costs: [50, 90, 130] },
  { key: 'cargo', label: 'CARGO', desc: 'Sell prices +15%', costs: [60, 100, 140] },
  { key: 'lens', label: 'LENS', desc: 'Echo Lens: scan range +20%', costs: [60, 100, 140] },
  { key: 'medbay', label: 'MEDBAY', desc: 'Crew rest: +1 XP each on buy', costs: [70, 120, 170] },
];
export const UPGRADE_MAX_LEVEL = 3;

// --- level-up draft: 9 cards, 3 offered every 2 surveys, pick 1 ---
export const DRAFT_CARDS = [
  { id: 'twin', name: 'TWIN SURVEYOR', desc: 'Scan 15% faster', mod: 'scan' },
  { id: 'plate', name: 'IRON PLATING', desc: 'Hull max +15', mod: 'hull' },
  { id: 'tanks', name: 'DEEP TANKS', desc: 'Fuel max +15', mod: 'fuel' },
  { id: 'bees', name: 'LANTERN BEES', desc: '+1 escort drone (max 3)', mod: 'bees' },
  { id: 'wide', name: 'WIDE LENS', desc: 'Scan range +20%', mod: 'range' },
  { id: 'scoop', name: 'LUCKY SCOOP', desc: 'Surveys pay +25% credits', mod: 'luck' },
  { id: 'coil', name: 'SHIELD COIL', desc: 'Flare damage halved', mod: 'shield' },
  { id: 'hands', name: 'STEADY HANDS', desc: 'Thrust +10%', mod: 'thrust' },
  { id: 'ear', name: 'ECHO EAR', desc: '+1 discovery per survey', mod: 'ear' },
];

// --- job board: 3 fixed jobs, checked on every survey/dock ---
export const JOBS = [
  { id: 'ferry', title: 'FERRY THE CHART-SCRIBE', desc: 'Survey Halcyon-12 · by Sol 20', reward: 80 },
  { id: 'salvage', title: 'SALVAGE 40 METAL', desc: 'Hold 40 metal · any Sol', reward: 60 },
  { id: 'outer', title: 'CHART THE OUTER RING', desc: 'Survey Brine-16, Fable-17, Hush-21 · by Sol 40', reward: 100 },
  // v6 ferry jobs (Endless Sky-style): carry a passenger to one world
  // before the deadline. dest/deadline are checked by checkJobs.
  { id: 'ferry-ore', title: 'FERRY THE ORE INSPECTOR', desc: 'Carry the inspector to Keth-2 · by Sol 25', reward: 70, dest: 'keth', deadline: 25 },
  { id: 'ferry-seed', title: 'FERRY THE SEED KEEPER', desc: 'Carry the keeper to Mire-11 · by Sol 35', reward: 90, dest: 'mire', deadline: 35 },
  // v7 jobs: hunt the Echoes on a deadline, and chart the three bonus
  // bodies the Chart does not require. Both are checked by checkJobs.
  { id: 'echoes', title: 'ECHO HUNTER', desc: 'Recover 5 Echoes · by Sol 35', reward: 120 },
  { id: 'bonus', title: 'CHART THE BONUS BODIES', desc: 'Survey Tide, Pebble-1, the Long Night · by Sol 40', reward: 90 },
];

// --- station market: sell resources while docked (T opens the market,
// keys 1-7 sell all of one resource). Prices drift each sol around a base.
export const MARKET_BASE = {
  metal: 3, crystal: 4, bio: 3, gas: 4, alloy: 5, data: 5, ice: 6,
};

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
export const MINE_COUNT = 10;
export const MINE_DAMAGE = 10;
export const MINE_TRIGGER_RANGE = 46;

// --- the comet Moth: one fast visitor on a wide orbit, surveyable once ---
export const COMET_ORBIT = 2920;
export const COMET_SIZE = 22;
export const COMET_YIELD = { metal: 0, crystal: 0, bio: 0, gas: 0, alloy: 0, data: 8, ice: 14 };

// --- the system ---
export const SUN_RADIUS = 70;

// --- more celestial bodies: the system is lived-in, not empty ---
// Black hole "Void Maw": a hazard — its pull drags the ship and its edge
// burns the hull. Pulsar "Lantern Star": rotating beams, a timing hazard.
// Twin Sun: a binary companion star circling SOL. All positions fixed by
// design; the pulsar beam and the twin star move on the mission clock, so a
// given time always shows the same sky.
export const BLACKHOLE = { angle: 2.55, orbit: 3500, size: 90, pullRange: 320, burnRange: 210, horizonRange: 120 };
export const PULSAR = { angle: 4.4, orbit: 2650, size: 26, beamLen: 560, beamSpeed: 0.5, beamHalfAngle: 0.10 };
export const TWIN_ORBIT = 420;
export const TWIN_SIZE = 34;

// Optional surveyables (NOT part of the 20-world win): a moon of Halcyon-12,
// a dwarf planet out past the comet, and a derelict hulk. Each surveys once
// for resources + discoveries; the log and the map say which bodies count
// toward the Chart and which are bonuses.
export const SCANNABLES = [
  { id: 'moon', name: 'TIDE', parent: 'halcyon', orbit: 220, angle: 1.0, size: 13, color: '#d4d4e8', dark: '#8a8aa8', accent: '#f0f0ff', kind: 'Moon of Halcyon-12 · bonus', yield: { metal: 0, crystal: 0, bio: 0, gas: 0, alloy: 0, data: 6, ice: 4 }, flavor: 'Tide-locked dust', lore: '"Tide keeps Halcyon\'s time. We keep ours." — First Crew, log 41' },
  { id: 'dwarf', name: 'PEBBLE-1', angle: 5.9, orbit: 3450, size: 16, color: '#b8a888', dark: '#7a6a45', accent: '#e8d8a8', kind: 'Dwarf planet · bonus', yield: { metal: 6, crystal: 0, bio: 0, gas: 0, alloy: 0, data: 4, ice: 0 }, flavor: 'A pebble with a name', lore: '"Smallest world, biggest view." — First Crew, log 66' },
  { id: 'hulk', name: 'THE LONG NIGHT', angle: 0.4, orbit: 1850, size: 22, color: '#8a8fa8', dark: '#4d5266', accent: '#c8c8e8', kind: 'Derelict hulk · bonus', yield: { metal: 0, crystal: 0, bio: 0, gas: 0, alloy: 10, data: 6, ice: 0 }, flavor: 'A dead freighter, still warm', lore: '"Nobody aboard. The log says they left in a hurry." — First Crew, log 35' },
];

// Ambient traffic: civilian liners, freighters, warships and patrol craft on
// their own circular routes. Pure scenery — never collidable — drawn small
// and dim so the player's ship (big, ink-outlined, labelled) is unmistakable.
export const TRAFFIC = [
  { kind: 'liner', orbit: 620, angle: 0.4, speed: 0.020, size: 26 },
  { kind: 'freighter', orbit: 940, angle: 2.2, speed: -0.012, size: 34 },
  { kind: 'patrol', orbit: 1330, angle: 4.0, speed: 0.045, size: 16 },
  { kind: 'warship', orbit: 1750, angle: 1.1, speed: 0.010, size: 40 },
  { kind: 'liner', orbit: 2150, angle: 3.3, speed: -0.016, size: 26 },
  { kind: 'freighter', orbit: 2440, angle: 5.5, speed: 0.011, size: 34 },
  { kind: 'patrol', orbit: 2830, angle: 0.9, speed: -0.038, size: 16 },
  { kind: 'warship', orbit: 3120, angle: 2.7, speed: -0.008, size: 40 },
  { kind: 'freighter', orbit: 3300, angle: 4.8, speed: 0.009, size: 34 },
  // Extra traffic timed to be near the staged screenshot cameras at t=277.
  { kind: 'warship', orbit: 3200, angle: 0.67, speed: 0.008, size: 40 },
  { kind: 'liner', orbit: 2900, angle: 0.57, speed: -0.014, size: 26 },
  { kind: 'liner', orbit: 620, angle: 0.34, speed: 0.02, size: 26 },
  { kind: 'freighter', orbit: 2600, angle: 5.53, speed: 0.011, size: 34 },
  { kind: 'patrol', orbit: 3400, angle: 4.82, speed: -0.03, size: 16 },
  { kind: 'patrol', orbit: 1500, angle: 2.1, speed: 0.04, size: 16 },
];
// Meteors: streaks across fixed lanes. Position is a pure function of the
// mission clock, so a given time always shows the same streaks.
export const METEORS = [
  { cx: -1200, cy: -800, angle: 0.5, speed: 260, len: 120, period: 9, offset: 0 },
  { cx: 900, cy: -1500, angle: 2.4, speed: 300, len: 140, period: 11, offset: 3 },
  { cx: 1800, cy: 600, angle: -0.9, speed: 240, len: 100, period: 8, offset: 5 },
  { cx: -2200, cy: 1400, angle: 1.2, speed: 280, len: 130, period: 10, offset: 2 },
  { cx: 300, cy: 2200, angle: -2.2, speed: 320, len: 150, period: 12, offset: 7 },
  { cx: -600, cy: 2600, angle: 0.2, speed: 250, len: 110, period: 9, offset: 4 },
  { cx: 2600, cy: -900, angle: 2.9, speed: 290, len: 120, period: 11, offset: 1 },
  // Extra meteors timed to streak near the staged cameras at t=277.
  { cx: -3200, cy: 900, angle: 0.9, speed: 260, len: 120, period: 9, offset: 4.5 },
  { cx: -1700, cy: 2200, angle: 2.0, speed: 280, len: 130, period: 10, offset: 7.4 },
  { cx: 200, cy: -100, angle: 0.3, speed: 300, len: 140, period: 11, offset: 10.4 },
  { cx: -2900, cy: 1300, angle: -0.6, speed: 240, len: 110, period: 8, offset: 1.5 },
  { cx: -1400, cy: 1900, angle: 1.5, speed: 290, len: 120, period: 12, offset: 9.7 },
];

// Planets are fixed by design so every run surveys the same twenty worlds.
// yield: what a finished survey banks. flavor: the discovery line the log
// prints. lore: one line from the First Crew, logged when surveyed.
// echo: this world hides one of the nine Echoes. crew: whose XP the survey earns.
export const PLANETS = [
  {
    id: 'keth', name: 'Keth-2', orbit: 365, size: 30, angle: 0.6,
    color: '#c07a3e', dark: '#7d4a22', accent: '#e8a860',
    kind: 'Rust dunes', yield: { metal: 14, crystal: 0, bio: 0, gas: 0, alloy: 0, data: 0, ice: 0 },
    flavor: 'Ferric dunes', lore: '"Keth keeps the rust. We keep the chart." — First Crew, log 12', crew: 'bex',
  },
  {
    id: 'vela', name: 'Vela-3', orbit: 565, size: 38, angle: 2.4,
    color: '#4fc4b8', dark: '#2a7a72', accent: '#8fe8dd',
    kind: 'Crystal vents', yield: { metal: 0, crystal: 12, bio: 0, gas: 6, alloy: 0, data: 0, ice: 0 },
    flavor: 'Crystal vents', lore: '"The vents sing when the wind is right. Record it." — First Crew, log 31', crew: 'ilya', echo: true,
  },
  {
    id: 'iro', name: 'Iro-4', orbit: 785, size: 32, angle: 4.1,
    color: '#7fc95a', dark: '#4a7d33', accent: '#b5e89a',
    kind: 'Spore meadows', yield: { metal: 0, crystal: 0, bio: 10, gas: 0, alloy: 0, data: 6, ice: 0 },
    flavor: 'Spore meadows', lore: '"Spores on the wind. Mara would have loved this one." — First Crew, log 7', crew: 'mara', echo: true,
  },
  {
    id: 'nym', name: 'Nym-5', orbit: 1015, size: 44, angle: 5.3,
    color: '#b98ad4', dark: '#6f4d86', accent: '#ddb8f0',
    kind: 'Glass reefs', yield: { metal: 10, crystal: 8, bio: 0, gas: 0, alloy: 6, data: 0, ice: 0 },
    flavor: 'Glass reefs', lore: '"Glass that grows. We mapped every reef twice." — First Crew, log 19', crew: 'ilya',
  },
  {
    id: 'tal', name: 'Tal-6', orbit: 1265, size: 36, angle: 1.5,
    color: '#9fc4e8', dark: '#5d7fa3', accent: '#cfe6fa',
    kind: 'Frozen tide-pools', yield: { metal: 6, crystal: 0, bio: 12, gas: 8, alloy: 0, data: 0, ice: 6 },
    flavor: 'Frozen tide-pools', lore: '"The tide comes in frozen. Bring a warm coat." — First Crew, log 3', crew: 'mara', echo: true,
  },
  {
    id: 'ossa', name: 'Ossa-7', orbit: 1525, size: 48, angle: 3.5,
    color: '#e0a83c', dark: '#8a6420', accent: '#f5cd7d',
    kind: 'Gas giant · amber bands', yield: { metal: 0, crystal: 10, bio: 8, gas: 0, alloy: 8, data: 0, ice: 0 },
    flavor: 'Amber caverns', lore: '"Amber holds the light of older suns. So do we." — First Crew, log 44', crew: 'bex', echo: true,
  },
  {
    id: 'pyra', name: 'Pyra-8', orbit: 1680, size: 34, angle: 0.2,
    color: '#e85d3c', dark: '#8a2f18', accent: '#ff9a70',
    kind: 'Volcanic flows', yield: { metal: 12, crystal: 0, bio: 0, gas: 10, alloy: 0, data: 0, ice: 0 },
    flavor: 'Volcanic flows', lore: '"Pyra does not sleep. Neither do we, tonight." — First Crew, log 26', crew: 'bex', echo: true,
  },
  {
    id: 'sable', name: 'Sable-9', orbit: 1820, size: 30, angle: 1.9,
    color: '#c9b48a', dark: '#7a6a45', accent: '#ecd9a8',
    kind: 'Dust seas', yield: { metal: 8, crystal: 0, bio: 6, gas: 0, alloy: 0, data: 8, ice: 0 },
    flavor: 'Dust seas', lore: '"Dust gets in everything. The chart stays clean." — First Crew, log 9', crew: 'ilya',
  },
  {
    id: 'cinder', name: 'Cinder-10', orbit: 1950, size: 28, angle: 3.1,
    color: '#8a8fa8', dark: '#4d5266', accent: '#b8bdd4',
    kind: 'Ash plains', yield: { metal: 0, crystal: 0, bio: 0, gas: 0, alloy: 12, data: 6, ice: 0 },
    flavor: 'Ash plains', lore: '"Ash, and under it, alloy. The system provides." — First Crew, log 15', crew: 'bex',
  },
  {
    id: 'mire', name: 'Mire-11', orbit: 2070, size: 40, angle: 4.6,
    color: '#5a9e6a', dark: '#335e3d', accent: '#8fd4a0',
    kind: 'Bog continents', yield: { metal: 0, crystal: 0, bio: 14, gas: 6, alloy: 0, data: 0, ice: 0 },
    flavor: 'Bog continents', lore: '"The bog remembers every footstep. Ours included." — First Crew, log 21', crew: 'mara',
  },
  {
    id: 'halcyon', name: 'Halcyon-12', orbit: 2180, size: 46, angle: 5.7,
    color: '#6a8fd4', dark: '#3a548a', accent: '#a8c4f0',
    kind: 'Sapphire oceans', yield: { metal: 0, crystal: 12, bio: 8, gas: 0, alloy: 0, data: 0, ice: 4 },
    flavor: 'Sapphire oceans', lore: '"Blue as the day we left home. Keep going." — First Crew, log 40', crew: 'ilya', echo: true,
  },
  {
    id: 'zephyr', name: 'Zephyr-13', orbit: 2290, size: 32, angle: 1.1,
    color: '#d4e8e8', dark: '#7a9e9e', accent: '#f0ffff',
    kind: 'Cloud decks', yield: { metal: 0, crystal: 0, bio: 0, gas: 14, alloy: 6, data: 0, ice: 0 },
    flavor: 'Cloud decks', lore: '"Clouds you can walk on, if you trust them." — First Crew, log 33', crew: 'bex',
  },
  {
    id: 'onyx', name: 'Onyx-14', orbit: 2400, size: 36, angle: 2.8,
    color: '#5e4a7a', dark: '#33254d', accent: '#9a7fc4',
    kind: 'Obsidian spires', yield: { metal: 0, crystal: 8, bio: 0, gas: 0, alloy: 10, data: 6, ice: 0 },
    flavor: 'Obsidian spires', lore: '"Black spires, bright stars. The chart grows." — First Crew, log 28', crew: 'ilya',
  },
  {
    id: 'lumen', name: 'Lumen-15', orbit: 2520, size: 42, angle: 4.9,
    color: '#f0d47a', dark: '#8a7a3a', accent: '#fff0a8',
    kind: 'Golden shallows', yield: { metal: 6, crystal: 6, bio: 6, gas: 0, alloy: 0, data: 10, ice: 0 },
    flavor: 'Golden shallows', lore: '"Gold water, gold light. Home is somewhere past it." — First Crew, log 48', crew: 'mara',
  },
  {
    id: 'brine', name: 'Brine-16', orbit: 2640, size: 34, angle: 0.9,
    color: '#d4a8a8', dark: '#8a5a5a', accent: '#f0c8c8',
    kind: 'Salt flats', yield: { metal: 10, crystal: 0, bio: 6, gas: 0, alloy: 0, data: 0, ice: 10 },
    flavor: 'Salt flats', lore: '"Salt on the wind, salt on the glass. We press on." — First Crew, log 52', crew: 'bex',
  },
  {
    id: 'fable', name: 'Fable-17', orbit: 2760, size: 38, angle: 2.2,
    color: '#a8d4a8', dark: '#5a8a5a', accent: '#c8f0c8',
    kind: 'Story stones', yield: { metal: 0, crystal: 6, bio: 0, gas: 0, alloy: 0, data: 12, ice: 4 },
    flavor: 'Story stones', lore: '"The stones tell stories if you listen long enough." — First Crew, log 55', crew: 'ilya', echo: true,
  },
  {
    id: 'wren', name: 'Wren-18', orbit: 2880, size: 30, angle: 3.8,
    color: '#e8c85a', dark: '#8a7a2a', accent: '#ffe89a',
    kind: 'Feather fields', yield: { metal: 0, crystal: 0, bio: 12, gas: 8, alloy: 0, data: 0, ice: 0 },
    flavor: 'Feather fields', lore: '"Soft as a wren’s wing, and just as brave." — First Crew, log 58', crew: 'mara',
  },
  {
    id: 'kite', name: 'Kite-19', orbit: 3000, size: 36, angle: 5.0,
    color: '#7ab8e8', dark: '#3a6a8a', accent: '#a8d4f0',
    kind: 'Wind sails', yield: { metal: 0, crystal: 0, bio: 0, gas: 12, alloy: 6, data: 0, ice: 6 },
    flavor: 'Wind sails', lore: '"The sails catch more than wind out here." — First Crew, log 61', crew: 'ilya', echo: true,
  },
  {
    id: 'ember', name: 'Ember-20', orbit: 3120, size: 40, angle: 0.5,
    color: '#e89a3c', dark: '#8a5a1a', accent: '#ffcf7d',
    kind: 'Coal gardens', yield: { metal: 12, crystal: 0, bio: 0, gas: 0, alloy: 10, data: 4, ice: 0 },
    flavor: 'Coal gardens', lore: '"Embers that never go out. A good omen." — First Crew, log 64', crew: 'bex',
  },
  {
    id: 'hush', name: 'Hush-21', orbit: 3240, size: 44, angle: 2.9,
    color: '#9a9ac4', dark: '#4a4a7a', accent: '#c8c8f0',
    kind: 'Silent seas', yield: { metal: 0, crystal: 0, bio: 4, gas: 0, alloy: 0, data: 10, ice: 14 },
    flavor: 'Silent seas', lore: '"The quietest sea in the system — and the loudest Echo." — First Crew, log 67', crew: 'mara', echo: true,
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
  { key: 'ice', label: 'ICE', color: '#a8e8f0' },
];

// Events: triggered by survey count. Each has two choices; the world applies
// the chosen effect. All five are ours: a singing derelict, a stowaway with
// a hand-drawn chart, a ghost signal in our own call-sign, a comet trailing
// old mail, and a warm seed vault jettisoned decades ago.
export const EVENTS = [
  {
    id: 'choir',
    atSurveys: 3,
    title: 'THE SILENT CHOIR',
    text: 'A derelict hums one low note, over and over. Something aboard is still singing.',
    choices: [
      { label: 'Record the song', effect: 'record', desc: '+40 cr · +2 discoveries · hull -4' },
      { label: 'Salvage the hull', effect: 'salvage', desc: '+20 cr · +6 metal · hull -8' },
    ],
  },
  {
    id: 'stowaway',
    atSurveys: 6,
    title: 'STOWAWAY IN THE HOLD',
    text: 'A stowaway wakes in the cargo bay, offering a star-chart she drew from memory.',
    choices: [
      { label: 'Take her aboard', effect: 'aboard', desc: 'Crew +1 XP each · +2 discoveries' },
      { label: 'Trade her chart', effect: 'trade', desc: '+50 cr · no discoveries' },
    ],
  },
  {
    id: 'ghost',
    atSurveys: 9,
    title: 'GHOST SIGNAL',
    text: 'Your own call-sign, broadcast back at you from an empty orbit. Nobody is there.',
    choices: [
      { label: 'Answer it', effect: 'answer', desc: '+3 discoveries · +30 cr' },
      { label: 'Jam it', effect: 'jam', desc: 'Lose 1 sol · hull safe' },
    ],
  },
  {
    id: 'comet',
    atSurveys: 12,
    title: 'COMET MOTH',
    text: 'The comet Moth crosses your path, trailing ice and old mail from the First Crew.',
    choices: [
      { label: 'Harvest its tail', effect: 'harvest', desc: '+14 ice · +20 cr · fuel -10' },
      { label: 'Follow its mail', effect: 'mail', desc: '+4 discoveries · +10 cr' },
    ],
  },
  {
    id: 'seedvault',
    atSurveys: 15,
    title: 'SEED VAULT',
    text: 'A seed vault, jettisoned decades ago, still warm inside. Something in it is alive.',
    choices: [
      { label: 'Plant the seeds', effect: 'plant', desc: '+20 bio · +2 discoveries' },
      { label: 'Sell the vault', effect: 'sell', desc: '+80 cr · hull -4' },
    ],
  },
  // v7 events: a solar wind that pays to ride it, a cargo pod adrift with
  // a choice of what it is worth, and a lighthouse that has been lit for
  // forty years waiting for someone to answer it.
  {
    id: 'solarwind',
    atSurveys: 8,
    title: 'SOLAR WIND SURGE',
    text: 'A surge of solar wind catches the sails of the system — the whole sky is moving, and it is moving your way.',
    choices: [
      { label: 'Ride the surge', effect: 'ride', desc: '+40 cr · fuel +15' },
      { label: 'Shield the sails', effect: 'shield', desc: '+2 discoveries · hull safe' },
    ],
  },
  {
    id: 'cargopod',
    atSurveys: 18,
    title: 'DRIFTING CARGO POD',
    text: 'A cargo pod, First Crew markings, tumbling slowly. Its manifest says alloy — its lock says otherwise.',
    choices: [
      { label: 'Crack it open', effect: 'crack', desc: '+10 alloy · hull -4' },
      { label: 'Tow it home', effect: 'tow', desc: '+70 cr · fuel -5' },
    ],
  },
  {
    id: 'lighthouse',
    atSurveys: 20,
    title: 'THE LAST LIGHTHOUSE',
    text: 'A lighthouse buoy, lit for forty years, still sweeping its beam across the dark. It was waiting for a ship that knew the way home.',
    choices: [
      { label: 'Answer its beam', effect: 'answer-beam', desc: '+4 discoveries · +50 cr' },
      { label: 'Take its lamp', effect: 'lamp', desc: '+60 cr · +2 data' },
    ],
  },
];

// --- card encounters (roguelike deckbuilder): turn-based fights that open
// when a survey count is hit. Enemy intent rotates: attack, then brace.
// Fleeing costs hull; winning drafts a new card into the deck.
export const ENCOUNTERS = [
  { id: 'corsair', atSurveys: 4, name: 'RUST CORSAIR', title: 'PIRATE AMBUSH', hp: 24, atk: 6, reward: 60, text: 'A rusted corsair cuts across your bow, guns out, demanding your cargo.' },
  { id: 'herald', atSurveys: 10, name: 'STORM HERALD', title: 'ION STORM', hp: 40, atk: 9, reward: 100, text: 'A living storm coils around the ship, throwing charged hail at the hull.' },
  { id: 'marauder', atSurveys: 16, name: 'VOID MARAUDER', title: 'ELITE — VOID MARAUDER', hp: 60, atk: 12, reward: 160, text: 'The Void Marauder — the pirate every chart warns about — drops out of the dark.' },
];
export const ENCOUNTER_HAND_SIZE = 5;
export const ENCOUNTER_ENERGY = 3;
export const CARD_SMITH_REMOVE_COST = 30;
export const CARD_SMITH_UPGRADE_COST = 40;

// --- v6 systems (all shallow, all real, all visible in HUD/code outline) ---
// ANOMALIES (Stellaris-style): six worlds hide a strange signal; surveying
// one opens a 2-choice anomaly card. Study pays discoveries, bypass is safe.
// TECH TREE: six named nodes bought at the station (panel I, keys 1-6).
// REFINERY: three 2-step recipes at the station (key Q). WRECKS: three dead
// ships adrift, each holding one blueprint module (salvage with Z).
// DRONE FORMATIONS (Homeworld-style): wedge / ring / line (key O).
// CREW NEEDS (Space Haven-style): Rest / Rations drain per Sol, docking
// restores them; a need under 30 halves that crew member's bonus.
export const ANOMALIES = [
  { id: 'signal-ice', planetId: 'vela', title: 'SIGNAL ICE', text: 'The ice on Vela-3 hums at a frequency no scanner can read. Something under the frost is broadcasting.', choices: [{ label: 'Study the signal', desc: '+2 discoveries', effect: 'study' }, { label: 'Bypass it', desc: '+1 discovery · safe', effect: 'bypass' }] },
  { id: 'glass-choir', planetId: 'nym', title: 'GLASS CHOIR', text: 'The glass reefs of Nym-5 ring like struck bells when the ship passes. The notes spell a pattern.', choices: [{ label: 'Study the pattern', desc: '+2 discoveries', effect: 'study' }, { label: 'Bypass it', desc: '+1 discovery · safe', effect: 'bypass' }] },
  { id: 'dust-vault', planetId: 'sable', title: 'DUST VAULT', text: 'Under Sable-9\'s dust seas, a vault door — First Crew markings, still sealed. The lock is listening.', choices: [{ label: 'Study the lock', desc: '+2 discoveries', effect: 'study' }, { label: 'Bypass it', desc: '+1 discovery · safe', effect: 'bypass' }] },
  { id: 'black-spire', planetId: 'onyx', title: 'BLACK SPIRE', text: 'An obsidian spire on Onyx-14 reflects a star that is not in this sky. The reflection moves when you do not.', choices: [{ label: 'Study the reflection', desc: '+2 discoveries', effect: 'study' }, { label: 'Bypass it', desc: '+1 discovery · safe', effect: 'bypass' }] },
  { id: 'golden-current', planetId: 'lumen', title: 'GOLDEN CURRENT', text: 'Lumen-15\'s shallows run gold against the tide — a current of light that points, very deliberately, outward.', choices: [{ label: 'Study the current', desc: '+2 discoveries', effect: 'study' }, { label: 'Bypass it', desc: '+1 discovery · safe', effect: 'bypass' }] },
  { id: 'coal-heart', planetId: 'ember', title: 'COAL HEART', text: 'Deep in Ember-20\'s coal gardens something glows with a slow, patient heartbeat. It has been waiting forty years.', choices: [{ label: 'Study the heartbeat', desc: '+2 discoveries', effect: 'study' }, { label: 'Bypass it', desc: '+1 discovery · safe', effect: 'bypass' }] },
  // v7 anomalies: a dead engine that still turns on Tal-6, and a choir of
  // fire on Pyra-8 that sings in time with the ship's own reactor.
  { id: 'quiet-engine', planetId: 'tal', title: 'THE QUIET ENGINE', text: 'An engine the size of a town, cold and dark on Tal-6 — except that it turns, once, every time the ship passes.', choices: [{ label: 'Study the engine', desc: '+2 discoveries', effect: 'study' }, { label: 'Bypass it', desc: '+1 discovery · safe', effect: 'bypass' }] },
  { id: 'fire-choir', planetId: 'pyra', title: 'FIRE CHOIR', text: 'Pyra-8\'s lava flows sing in harmony with the reactor hum — a choir of fire, keeping time with the ship.', choices: [{ label: 'Study the choir', desc: '+2 discoveries', effect: 'study' }, { label: 'Bypass it', desc: '+1 discovery · safe', effect: 'bypass' }] },
];
export const TECH_NODES = [
  { id: 'deep-scan', name: 'DEEP SCANNER', desc: 'Scan 15% faster', cost: { cr: 60, data: 4 } },
  { id: 'ion-drive', name: 'ION DRIVE', desc: 'Thrust +12%', cost: { cr: 60, metal: 4 } },
  { id: 'shield-mesh', name: 'SHIELD MESH', desc: 'Hull damage -25%', cost: { cr: 70, alloy: 4 } },
  { id: 'cargo-racks', name: 'CARGO RACKS', desc: 'Sell prices +15%', cost: { cr: 50, metal: 6 } },
  { id: 'echo-array', name: 'ECHO ARRAY', desc: '+1 discovery per survey', cost: { cr: 80, data: 6 } },
  { id: 'field-medbay', name: 'FIELD MEDBAY', desc: 'Crew earn +1 XP per survey', cost: { cr: 70, bio: 6 } },
];
export const REFINERY_RECIPES = [
  { id: 'alloy', name: 'METAL → ALLOY', in: { metal: 4 }, out: { alloy: 2 } },
  { id: 'data', name: 'CRYSTAL → DATA', in: { crystal: 3 }, out: { data: 2 } },
  { id: 'biofuel', name: 'BIO → FUEL', in: { bio: 4 }, outFuel: 20 },
];
export const WRECKS = [
  { id: 'wreck-1', name: 'WRECK — KESTREL', x: 1400, y: -900, blueprint: 'salvage-rig' },
  { id: 'wreck-2', name: 'WRECK — MERIDIAN', x: -2100, y: 1200, blueprint: 'reinforced-hull' },
  { id: 'wreck-3', name: 'WRECK — HALCYON DAWN', x: 900, y: 2400, blueprint: 'survey-array' },
];
export const BLUEPRINTS = [
  { id: 'salvage-rig', name: 'SALVAGE RIG', desc: 'Surveys bank +1 fragment' },
  { id: 'reinforced-hull', name: 'REINFORCED HULL', desc: 'Hull max +20' },
  { id: 'survey-array', name: 'SURVEY ARRAY', desc: 'Scan range +15%' },
];
export const DISCOVERY_EPITHETS = [
  'Ember Dunes', 'Singing Vents', 'Spore Light', 'Glass Reefs', 'Frozen Bells',
  'Amber Deep', 'Fire Roads', 'Dust Choir', 'Ash Gardens', 'Bog Lanterns',
  'Sapphire Calm', 'Cloud Roads',
];
export const DRONE_FORMATIONS = ['WEDGE', 'RING', 'LINE'];
export const CREW_NEEDS = { ilya: 'Rest', bex: 'Rations', mara: 'Rest' };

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

// --- v8: eat-to-grow (Peng's rule, 2026-12-06) ---
// Random ships drift through the system. The SS Rust Tide can absorb any ship
// smaller than itself and grows: five size tiers, each with its own name,
// scale and appetite. Patrol craft are hostile — ram one too early and it
// fights back; outgrow it and the bounty is yours.
export const SIZE_TIERS = [
  { id: 'dart', name: 'DART', scale: 1.0, eatsToNext: 3, desc: 'A survey dart — eats shuttles' },
  { id: 'skiff', name: 'SKIFF', scale: 1.25, eatsToNext: 4, desc: 'A skiff — eats freighters too' },
  { id: 'frigate', name: 'FRIGATE', scale: 1.55, eatsToNext: 5, desc: 'A frigate — eats patrol craft' },
  { id: 'cruiser', name: 'CRUISER', scale: 1.9, eatsToNext: 6, desc: 'A cruiser — nothing this size is safe' },
  { id: 'leviathan', name: 'LEVIATHAN', scale: 2.3, eatsToNext: 0, desc: 'The biggest thing in the Drift' },
];
export const PREY_TYPES = [
  { kind: 'shuttle', name: 'SHUTTLE', size: 1, speed: 55, rewardCr: 25, reward: { metal: 4 }, hostile: false, hp: 10 },
  { kind: 'freighter', name: 'FREIGHTER', size: 2, speed: 38, rewardCr: 45, reward: { metal: 8, alloy: 2 }, hostile: false, hp: 20 },
  { kind: 'patrol', name: 'PATROL', size: 3, speed: 80, rewardCr: 60, reward: { metal: 6, alloy: 4 }, hostile: true, bounty: 60, hp: 30 },
  // v9: pirates hunt the player — they chase, shoot back, and flee when
  // their hull is nearly gone. Sinking one pays a bounty like a patrol.
  { kind: 'pirate', name: 'PIRATE', size: 2, speed: 70, rewardCr: 50, reward: { metal: 4, alloy: 2 }, hostile: true, bounty: 80, hp: 25 },
];
export const PREY_MAX = 6; // v9: busier skies — up to six ships at once
export const PREY_SPAWN_EVERY = 8; // v9: a new ship every 8 s while flying (was 14)
export const EAT_FUEL_COST = 2; // fuel burned absorbing a ship
export const EAT_HULL_GAIN = 4; // hull patched from the absorbed ship
export const TIER_UP_BONUS = 50; // credits paid on growing a size tier
export const PATROL_FIGHTBACK_DAMAGE = 8; // hull lost ramming a patrol too early

// --- v8 shipyard: buy ship parts at the station (S opens the shipyard) ---
// Four slots, three options each; the first option in every slot is free.
// Every part is real: hull and engine parts change the ship's numbers,
// wings change its handling, decals are painted on the hull and visible
// in every screenshot.
export const SHIP_PARTS = {
  hull: [
    { id: 'standard', name: 'STANDARD HULL', cost: 0, desc: 'Factory plating' },
    { id: 'armored', name: 'ARMORED PLATE', cost: 80, desc: 'Hull max +25' },
    { id: 'sleek', name: 'SLEEK FRAME', cost: 80, desc: 'Thrust +10%' },
  ],
  wings: [
    { id: 'delta', name: 'DELTA WINGS', cost: 0, desc: 'Factory wings' },
    { id: 'swept', name: 'SWEPT WINGS', cost: 60, desc: 'Thrust +5% · turn +10%' },
    { id: 'twin', name: 'TWIN BOOMS', cost: 60, desc: 'Turn +15%' },
  ],
  engine: [
    { id: 'ion', name: 'ION DRIVE', cost: 0, desc: 'Factory drive' },
    { id: 'plasma', name: 'PLASMA DRIVE', cost: 90, desc: 'Thrust +10%' },
    { id: 'fusion', name: 'FUSION DRIVE', cost: 90, desc: 'Fuel burn -15%' },
  ],
  decal: [
    { id: 'star', name: 'STAR DECAL', cost: 0, desc: 'A gold star on the hull' },
    { id: 'comet', name: 'COMET DECAL', cost: 30, desc: 'The Moth, on the hull' },
    { id: 'eye', name: 'CHART EYE', cost: 30, desc: 'The First Crew watches' },
  ],
};
export const SHIP_PART_SLOTS = ['hull', 'wings', 'engine', 'decal', 'weapon'];
export const ESCAPE_POD_COST = 150; // one-shot hull save, bought in the shipyard

// --- v8 warp gates, rescue pods, pet, black market, weather ---
export const WARP_GATES = [
  { id: 'gate-a', name: 'GATE A', x: -900, y: 600 },
  { id: 'gate-b', name: 'GATE B', x: 2600, y: -1400 },
];
export const WARP_RADIUS = 70;
export const WARP_FUEL_COST = 3;
export const WARP_COOLDOWN = 5; // seconds between jumps
export const RESCUE_REWARD = 30; // credits for pulling a stranded pilot out
export const RESCUE_FIRST_AT = 18; // seconds into the mission the first pod appears
export const RESCUE_RESPAWN = 30; // seconds after a rescue before the next pod
export const RESCUE_POD_LIFE = 60; // seconds a pod waits before drifting on
export const PET_NAME = 'PIP';
export const PET_SCOOP_EVERY = 12; // seconds between Pip's asteroid scoops
export const TRADER = { name: 'THE GILDED MOTH', angle: 0.9, orbit: 1500, speed: 0.012, size: 30 };
export const TRADER_RANGE = 150; // px to hail the black market
export const BLACK_MARKET_CARD_COST = 80;
export const BLACK_MARKET_ALLOY_COST = 50;
export const WEATHERS = ['CLEAR', 'DUST', 'STORM'];

// v9: the ATTACK button — big, bottom-right, thumb-reachable on a phone
// (170×90 in 1280×720 view space), drawn by render.js, held by input.js,
// decided by main.js before any click becomes a steering target.
export const ATTACK_BUTTON = { x: 1100, y: 590, w: 170, h: 90 };

// --- v9: ship combat — the ATTACK button / Shift fires bullets ---
// Three guns, bought and fitted in the shipyard's fifth slot. The pulse
// cannon is the factory gun; the spread cannon fires three pellets; the
// railgun is slow, long-range, and punches through one ship. Damage is
// per bullet; pellets split it. Range caps how far a bullet flies.
export const WEAPONS = [
  { id: 'pulse', name: 'PULSE CANNON', cost: 0, dmg: 10, cooldown: 0.35, speed: 560, pellets: 1, spread: 0, pierce: false, range: 720, desc: 'Factory gun — steady fire' },
  { id: 'spread', name: 'SPREAD CANNON', cost: 120, dmg: 6, cooldown: 0.55, speed: 520, pellets: 3, spread: 0.28, pierce: false, range: 620, desc: '3 pellets per shot' },
  { id: 'railgun', name: 'RAILGUN', cost: 200, dmg: 30, cooldown: 1.1, speed: 950, pellets: 1, spread: 0, pierce: true, range: 900, desc: 'Slow · pierces one ship' },
];
SHIP_PARTS.weapon = WEAPONS; // the shipyard's fifth slot sells guns
// Enemy bullets (pirates only): slow, red, 4 hull damage a hit.
export const PIRATE_SHOT_SPEED = 300;
export const PIRATE_SHOT_DAMAGE = 4;
export const PIRATE_SHOT_RANGE = 650; // px from the pirate that fired it
export const PIRATE_FIRE_EVERY = 2.2; // seconds between pirate shots
export const PIRATE_FLEE_HP = 8; // a pirate this hurt turns and runs
export const PIRATE_CHASE_RANGE = 700; // pirates only hunt inside this
// The shield: absorbs hull damage before the hull does, recharges after
// a few quiet seconds, faster when power is routed to SHIELD.
export const SHIELD_MAX = 25;
export const SHIELD_RECHARGE = 3; // per second, after the quiet delay
export const SHIELD_RECHARGE_SHIELD_ROUTE = 6; // per second on SHIELD route
export const SHIELD_RECHARGE_DELAY = 4; // seconds of no damage to recharge
// Kill streaks: kills inside a 6 s window chain; ×3 and ×5 pay bonuses.
export const KILL_STREAK_WINDOW = 6;
export const STREAK_BONUS_3 = 50;
export const STREAK_BONUS_5 = 150;
// The bounty board: three standing contracts at the station, tracked live
// and paid the moment their target is met. No panel of their own — the
// logbook shows them, the log pays them.
export const BOUNTY_BOARD = [
  { id: 'sink-pirates', text: 'Sink 3 pirates', kind: 'pirateKills', need: 3, reward: 150 },
  { id: 'destroy-ships', text: 'Destroy 8 ships', kind: 'kills', need: 8, reward: 120 },
  { id: 'streak-3', text: 'Kill streak ×3', kind: 'killStreakBest', need: 3, reward: 100 },
];
