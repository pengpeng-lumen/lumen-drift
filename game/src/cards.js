// Lumen Drift v4 — the card library: a roguelike deckbuilder inside the
// space exploration game. Every card is ours: original names, text, numbers
// and glyphs. Inspired by deckbuilders in general (draw a hand, spend energy,
// draft new cards after wins), never a copy of any one card game's cards.
//
// A card: { id, name, cost, type, rarity, icon, desc, effect, power }.
// type: thrust | scan | strike | shield | repair | trade | special.
// effect is the key world.js applies; power is the base number.
// rarity: common | uncommon | rare. Upgraded cards (+1 level) add +50% power.

export const CARD_TYPES = ['thrust', 'scan', 'strike', 'shield', 'repair', 'trade', 'special'];

export const CARDS = [
  // --- common (12) ---
  { id: 'ion-kick', name: 'ION KICK', cost: 0, type: 'thrust', rarity: 'common', icon: '»»', desc: 'Thrust +180 · fuel -2', effect: 'thrust', power: 180 },
  { id: 'long-lens', name: 'LONG LENS', cost: 1, type: 'scan', rarity: 'common', icon: '◎', desc: 'Scan +50% progress', effect: 'scan', power: 50 },
  { id: 'harpoon', name: 'HARPOON', cost: 1, type: 'strike', rarity: 'common', icon: '→', desc: 'Deal 8 damage', effect: 'strike', power: 8 },
  { id: 'aegis-weave', name: 'AEGIS WEAVE', cost: 1, type: 'shield', rarity: 'common', icon: '▣', desc: 'Block 8', effect: 'shield', power: 8 },
  { id: 'patchwork', name: 'PATCHWORK', cost: 1, type: 'repair', rarity: 'common', icon: '+', desc: 'Hull +8', effect: 'repair', power: 8 },
  { id: 'barter-chip', name: 'BARTER CHIP', cost: 0, type: 'trade', rarity: 'common', icon: '◆', desc: '+15 credits', effect: 'trade', power: 15 },
  { id: 'chart-sense', name: 'CHART SENSE', cost: 0, type: 'scan', rarity: 'common', icon: '♪', desc: 'Reveal next clue · +1 discovery', effect: 'clue', power: 1 },
  { id: 'spore-bloom', name: 'SPORE BLOOM', cost: 1, type: 'repair', rarity: 'common', icon: '✿', desc: '+6 bio · hull +2', effect: 'bio', power: 6 },
  { id: 'fuel-scoop', name: 'FUEL SCOOP', cost: 1, type: 'thrust', rarity: 'common', icon: '⛽', desc: 'Fuel +10 · thrust +60', effect: 'scoop', power: 10 },
  { id: 'scrap-salvage', name: 'SCRAP SALVAGE', cost: 1, type: 'trade', rarity: 'common', icon: '⚙', desc: '+4 metal · +5 cr', effect: 'salvage', power: 4 },
  { id: 'signal-boost', name: 'SIGNAL BOOST', cost: 1, type: 'scan', rarity: 'common', icon: '📡', desc: '+1 discovery · scan +25%', effect: 'boost', power: 25 },
  { id: 'hull-foam', name: 'HULL FOAM', cost: 0, type: 'repair', rarity: 'common', icon: '◍', desc: 'Hull +4', effect: 'repair', power: 4 },
  // --- uncommon (12) ---
  { id: 'twin-burn', name: 'TWIN BURN', cost: 1, type: 'thrust', rarity: 'uncommon', icon: '»»»', desc: 'Thrust +260 · fuel +4', effect: 'thrust', power: 260 },
  { id: 'deep-scan', name: 'DEEP SCAN', cost: 2, type: 'scan', rarity: 'uncommon', icon: '◉', desc: 'Scan +100% · +1 discovery', effect: 'scan', power: 100 },
  { id: 'rail-lance', name: 'RAIL LANCE', cost: 2, type: 'strike', rarity: 'uncommon', icon: '⇢', desc: 'Deal 16 damage', effect: 'strike', power: 16 },
  { id: 'bulwark', name: 'BULWARK', cost: 1, type: 'shield', rarity: 'uncommon', icon: '▦', desc: 'Block 14', effect: 'shield', power: 14 },
  { id: 'field-medic', name: 'FIELD MEDIC', cost: 2, type: 'repair', rarity: 'uncommon', icon: '✚', desc: 'Hull +16 · crew +1 XP', effect: 'medic', power: 16 },
  { id: 'market-tip', name: 'MARKET TIP', cost: 1, type: 'trade', rarity: 'uncommon', icon: '§', desc: '+30 cr · next sell +25%', effect: 'tip', power: 30 },
  { id: 'echo-ear', name: 'ECHO EAR', cost: 1, type: 'scan', rarity: 'uncommon', icon: '♫', desc: '+2 discoveries · clue +1', effect: 'clue', power: 2 },
  { id: 'lantern-bee', name: 'LANTERN BEE', cost: 2, type: 'special', rarity: 'uncommon', icon: '🐝', desc: '+1 escort drone (max 3)', effect: 'drone', power: 1 },
  { id: 'comet-net', name: 'COMET NET', cost: 1, type: 'special', rarity: 'uncommon', icon: '☄', desc: '+8 ice · +4 data', effect: 'comet', power: 8 },
  { id: 'mine-sweeper', name: 'MINE SWEEPER', cost: 1, type: 'strike', rarity: 'uncommon', icon: '✕', desc: 'Clear mines in 300px · +5 cr each', effect: 'sweep', power: 5 },
  { id: 'solar-sail', name: 'SOLAR SAIL', cost: 0, type: 'thrust', rarity: 'uncommon', icon: '☀', desc: 'Fuel +6 · thrust +90', effect: 'scoop', power: 6 },
  { id: 'seed-pod', name: 'SEED POD', cost: 1, type: 'special', rarity: 'uncommon', icon: '❀', desc: '+10 bio · +1 discovery', effect: 'bio', power: 10 },
  // --- rare (6) ---
  { id: 'void-lance', name: 'VOID LANCE', cost: 3, type: 'strike', rarity: 'rare', icon: '⚡', desc: 'Deal 30 damage', effect: 'strike', power: 30 },
  { id: 'first-chart', name: 'FIRST CHART', cost: 3, type: 'scan', rarity: 'rare', icon: '★', desc: 'Scan +100% · +4 discoveries', effect: 'chart', power: 100 },
  { id: 'titan-plate', name: 'TITAN PLATE', cost: 2, type: 'shield', rarity: 'rare', icon: '▧', desc: 'Block 25', effect: 'shield', power: 25 },
  { id: 'phoenix-weld', name: 'PHOENIX WELD', cost: 3, type: 'repair', rarity: 'rare', icon: '🔥', desc: 'Hull +30 · fuel +10', effect: 'phoenix', power: 30 },
  { id: 'guild-charter', name: 'GUILD CHARTER', cost: 2, type: 'trade', rarity: 'rare', icon: '⚜', desc: '+80 credits', effect: 'trade', power: 80 },
  { id: 'starforge', name: 'STARFORGE', cost: 2, type: 'special', rarity: 'rare', icon: '✦', desc: 'Upgrade a random card in hand', effect: 'forge', power: 1 },
  // --- v7 (6) — life support, heat, triangulation and the daily run ---
  { id: 'o2-recycler', name: 'O2 RECYCLER', cost: 1, type: 'repair', rarity: 'common', icon: '◐', desc: 'Oxygen +30 · hull +4', effect: 'oxygen', power: 30 },
  { id: 'heat-sink', name: 'HEAT SINK', cost: 1, type: 'shield', rarity: 'common', icon: '❄', desc: 'Heat -40 · block +4', effect: 'cool', power: 40 },
  { id: 'sun-diver', name: 'SUN DIVER', cost: 2, type: 'thrust', rarity: 'uncommon', icon: '☀', desc: 'Thrust +300 · fuel -2', effect: 'thrust', power: 300 },
  { id: 'triangulator', name: 'TRIANGULATOR', cost: 1, type: 'scan', rarity: 'uncommon', icon: '△', desc: '+2 discoveries · +1 more if triangulated', effect: 'tri', power: 2 },
  { id: 'daily-double', name: 'DAILY DOUBLE', cost: 2, type: 'trade', rarity: 'rare', icon: '§§', desc: '+50 cr · surveys pay +25%', effect: 'tip', power: 50 },
  { id: 'first-ink', name: 'FIRST INK', cost: 3, type: 'scan', rarity: 'rare', icon: '✒', desc: 'Scan +100% · +4 discoveries', effect: 'chart', power: 100 },
];

export const RARITY_COLOR = { common: '#c8d4ff', uncommon: '#8fe8dd', rare: '#f0d47a' };
export const RARITY_WEIGHT = { common: 60, uncommon: 30, rare: 10 };

// Starting deck: 10 cards. Ilya, Bex and Mara each contribute their
// signature card — the crew is in the deck from the first launch.
export const STARTING_DECK = [
  'ion-kick', 'ion-kick',
  'long-lens', 'long-lens',
  'harpoon', 'aegis-weave',
  'patchwork', // Bex, signature: patch the hull
  'barter-chip',
  'chart-sense', // Ilya, signature: read the chart
  'spore-bloom', // Mara, signature: grow the spores
];

// Unlockable starter cards, earned by the best run so far. They are added
// to the starting deck of the NEXT run, and shown on the title screen.
export const UNLOCKS = [
  { id: 'lantern-bee', label: 'LANTERN BEE', need: 'Survey 10 worlds in one run' },
  { id: 'echo-ear', label: 'ECHO EAR', need: 'Recover 5 Echoes in one run' },
  { id: 'void-lance', label: 'VOID LANCE', need: 'Score 8000 in one run' },
];

export function cardById(id) {
  return CARDS.find((c) => c.id === id) ?? null;
}

export function deckCount(deck, cardId) {
  return deck.filter((e) => e.cardId === cardId).length;
}

export function collectionCounts(deck) {
  const out = {};
  for (const c of CARDS) out[c.id] = deckCount(deck, c.id);
  return out;
}

// Synergies: playing a Scan this turn makes the next Strike hit harder;
// playing a Shield this turn makes the next Repair heal more. The deck
// rewards planning a turn, not just playing the biggest card.
export function synergyBonus(playedTypes, effect) {
  if (effect === 'strike' && playedTypes.includes('scan')) return 6;
  if (effect === 'repair' && playedTypes.includes('shield')) return 6;
  return 0;
}

export function upgradedPower(card, upgraded) {
  return upgraded ? Math.round(card.power * 1.5) : card.power;
}
