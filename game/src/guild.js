// Lumen Drift v6 — the Charters' Guild (Elite/No Man's Sky-style standing,
// ours: one neutral guild, one reputation number).
// Shallow but real: finishing jobs, ferrying passengers and selling goods
// raise standing; fleeing a fight lowers it. Higher standing pays better
// sell prices at the station market.
export const GUILD_NAME = "CHARTERS' GUILD";
export const GUILD_START_REP = 10;

export function addGuildRep(world, delta) {
  world.guildRep = Math.max(0, Math.min(100, (world.guildRep ?? GUILD_START_REP) + delta));
  return world.guildRep;
}

// Sell-price multiplier from standing: +0.2% per point, max +20%.
export function guildSellMult(world) {
  return 1 + Math.min(world.guildRep ?? GUILD_START_REP, 100) * 0.002;
}

export function guildLine(world) {
  const rep = world.guildRep ?? GUILD_START_REP;
  return `GUILD ${GUILD_NAME} REP ${rep} · sell +${Math.round((guildSellMult(world) - 1) * 100)}%`;
}
