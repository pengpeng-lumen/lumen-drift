// Lumen Drift v7 — the daily contract (ours: one bonus job per day,
// picked by the calendar, not by chance). The contract is a pure function
// of the date string, so the same day always offers the same world and the
// same reward, and tests can pin a date and know the answer. Complete it
// by surveying the target world before the run ends: the reward is paid in
// credits, the Guild notices, and the DAILY HERO medal is earned. The
// contract is shown on the title screen, in the HUD and in the logbook.
import { PLANETS } from './config.js';

function hashDate(dateStr) {
  let h = 2166136261;
  for (const ch of String(dateStr)) {
    h ^= ch.charCodeAt(0);
    h = (h * 16777619) >>> 0;
  }
  // Murmur-style finalizer: consecutive dates must land on different
  // worlds, not the same one three days running.
  h ^= h >>> 13;
  h = (h * 0x5bd1e995) >>> 0;
  h ^= h >>> 15;
  return h >>> 0;
}

export function dailyContractFor(dateStr) {
  const h = hashDate(dateStr);
  const planet = PLANETS[h % PLANETS.length];
  const reward = 60 + (h % 5) * 20; // 60, 80, 100, 120 or 140 cr
  return { date: String(dateStr), targetId: planet.id, targetName: planet.name, reward, done: false };
}

export function dailyLine(world) {
  const d = world.daily;
  if (!d) return 'DAILY CONTRACT —';
  return d.done
    ? `DAILY ✓ ${d.targetName} DONE +${d.reward}cr`
    : `DAILY: SURVEY ${d.targetName} · +${d.reward}cr`;
}

// Called from finishScan: surveying the contract world completes it.
export function checkDaily(world, planet) {
  const d = world.daily;
  if (!d || d.done || planet.id !== d.targetId) return false;
  d.done = true;
  world.credits += d.reward;
  return true;
}
