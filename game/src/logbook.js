// Lumen Drift v6 — captain's logbook: priced log entries plus the medals
// (achievements) panel. Pure data: the render layer draws it, the world
// layer owns the stats it reads.
export const MEDALS = [
  { id: 'first-light', name: 'FIRST LIGHT', desc: 'Survey your first world' },
  { id: 'cartographer', name: 'CARTOGRAPHER', desc: 'Survey 10 worlds in one run' },
  { id: 'echo-hunter', name: 'ECHO HUNTER', desc: 'Recover 5 Echoes' },
  { id: 'comet-chaser', name: 'COMET CHASER', desc: 'Catch the Comet Moth in a MOTH RUN' },
  { id: 'card-shark', name: 'CARD SHARK', desc: 'Play 10 cards' },
  { id: 'bounty-hunter', name: 'BOUNTY HUNTER', desc: 'Win a card encounter' },
  { id: 'colonist', name: 'COLONIST', desc: 'Grow the Chart Relay colony to Lv 2' },
  { id: 'master-surveyor', name: 'MASTER SURVEYOR', desc: 'Survey all 20 worlds' },
  // v7 medals: the daily contract, the beacon triangulation, flying hot
  // by the sun and surviving, and a crew that has grown together.
  { id: 'daily-hero', name: 'DAILY HERO', desc: 'Complete the daily contract' },
  { id: 'triangulator', name: 'TRIANGULATOR', desc: 'Place 3 beacons and triangulate' },
  { id: 'sun-diver', name: 'SUN DIVER', desc: 'Fly with heat over 80 and survive' },
  { id: 'veteran-crew', name: 'VETERAN CREW', desc: 'Crew levels total 6 or more' },
];

export function computeMedals(world) {
  const done = {
    'first-light': world.surveyedCount >= 1,
    cartographer: world.surveyedCount >= 10,
    'echo-hunter': world.echoShards >= 5,
    'comet-chaser': world.mothCaught === true,
    'card-shark': (world.cards?.played ?? 0) >= 10,
    'bounty-hunter': (world.cards?.encountersWon ?? 0) >= 1,
    colonist: (world.colony?.level ?? 0) >= 2,
    'master-surveyor': world.surveyedCount >= 20,
    'daily-hero': world.daily?.done === true,
    triangulator: world.triangulated === true,
    'sun-diver': (world.maxHeat ?? 0) >= 80,
    'veteran-crew': Object.values(world.crew || {}).reduce((s, c) => s + Math.min(3, Math.floor((c.xp || 0) / 3)), 0) >= 6,
  };
  return MEDALS.map((m) => ({ ...m, done: !!done[m.id] }));
}

export function medalCount(world) {
  return computeMedals(world).filter((m) => m.done).length;
}
