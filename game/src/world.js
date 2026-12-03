// The world of the Neon Harbor GP: the league, the four teams, all eight drivers,
// the Harbour Lights ceremony team, and the circuit's own history. Pure data — no
// canvas, no browser — so the rules tests can check it and the renderer and README
// both read from the same source. Every character is an adult; nothing here is
// suggestive. Factual only: this is the lore the codex screen shows.

export const LEAGUE = {
  name: 'Neon Coast League',
  season: 'Season 3',
  tagline: 'Eight cars, one harbour, one night a year the whole coast stops to watch.',
  history: [
    'The Neon Coast League was founded to race where the cargo used to roll: the old quay roads of the harbour district, resurfaced and lit in neon for one showcase night round a season.',
    'The Harbour GP is that round. Teams arrive by ferry, the cranes keep working until dusk, and when the floodlights come on the whole docklands crowd gathers on the quay.',
    'Season 3 is the first year the grid is full: four teams, eight cars, and the Harbour Lights — the event\u2019s own ceremony team — presenting the grid and the podium.',
  ],
};

export const CIRCUIT = {
  name: 'Harbour Loop',
  lengthKm: '5.2',
  laps: 3,
  history: [
    'Harbour Loop is a docklands course built on the old quay roads: a start/finish straight along the south quay, a tight hairpin up the east side, a fast top straight, a second hairpin in the north-west, and a long harbour-front sweep down the west side past the cranes and the water basin.',
    'The circuit is 5.2 km a lap, raced for three laps at dusk, when the neon signage comes on and the water in the basin catches the floodlights.',
  ],
  corners: [
    { name: 'Gantry Straight', note: 'The start/finish straight on the south quay — lights out under the gantry, flat to the first braking zone.' },
    { name: 'Quay Hairpin', note: 'The tight east hairpin. Brake late, drift it, and the boost meter fills itself.' },
    { name: 'Crane Sweep', note: 'The long harbour-front sweep past the cranes and the basin — the fastest corner on the lap.' },
    { name: 'Basin Bend', note: 'The north-west hairpin over the water. One line in, one line out; the crowd on the quay sees everything.' },
  ],
};

/**
 * The four teams. `color` is the team's lead colour; each driver keeps their own
 * livery colour from config.js, and `drivers` holds their livery indices.
 */
export const TEAMS = [
  {
    id: 'aurora',
    name: 'Aurora Works',
    color: '#19d3ff',
    identity: 'Factory-backed harbour team — the Loop\u2019s home heroes, quickest through the sweep.',
    drivers: [0, 7],
  },
  {
    id: 'scarlet',
    name: 'Scarlet Union',
    color: '#ff2e88',
    identity: 'Old-money racing house — duelling is a point of honour, and the apex is sacred.',
    drivers: [1, 6],
  },
  {
    id: 'volt',
    name: 'Volt Forge',
    color: '#a6ff00',
    identity: 'Workshop upstarts — sprint pace, stubborn reliability, and the fastest pit crew on the coast.',
    drivers: [2, 5],
  },
  {
    id: 'nightforge',
    name: 'Nightforge',
    color: '#8b5cff',
    identity: 'Night-owl privateers — drift, daring and late braking under the floodlights.',
    drivers: [3, 4],
  },
];

/**
 * All eight drivers, indexed by livery index (0 is the player, REN #7). `epithet` is
 * the one-line handle the codex and the commentators use; `rival` names the driver
 * index they duel most (a friendly rivalry, noted in the codex).
 */
export const DRIVERS = [
  {
    name: 'Ren Kaito', short: 'REN', number: '7', team: 'aurora',
    epithet: 'The Dockside Rookie',
    bio: 'Quay-kid turned grid leader — he grew up on these roads and knows every kerb of the Loop by heart.',
    rival: 1,
  },
  {
    name: 'Sable Moreau', short: 'SABLE', number: '3', team: 'scarlet',
    epithet: 'The Scarlet Blade',
    bio: 'Precision duellist. Never misses an apex twice — and never lets Ren forget the one time he did.',
    rival: 0,
  },
  {
    name: 'Juno Park', short: 'JUNO', number: '12', team: 'volt',
    epithet: 'The Live Wire',
    bio: 'Sprint-race specialist and the quickest off the line in the whole league.',
    rival: 5,
  },
  {
    name: 'Rook Ashford', short: 'ROOK', number: '27', team: 'nightforge',
    epithet: 'The Ember',
    bio: 'Drift artist — fills his boost meter before the first corner and spends it like it owes him money.',
    rival: 6,
  },
  {
    name: 'Nyx Okafor', short: 'NYX', number: '44', team: 'nightforge',
    epithet: 'The Hex',
    bio: 'Unpredictable lines, impossible saves. The grid\u2019s wild card — and the sweep\u2019s second-fastest.',
    rival: 7,
  },
  {
    name: 'Aurelio Finch', short: 'AURELIO', number: '9', team: 'volt',
    epithet: 'The Golden Standard',
    bio: 'Three-time pole sitter. Smooth is fast, fast is gold — and Juno keeps trying to prove him wrong.',
    rival: 2,
  },
  {
    name: 'Dante Kuro', short: 'DANTE', number: '55', team: 'scarlet',
    epithet: 'The Crimson Comet',
    bio: 'All-or-nothing overtaker. His brake lights are a rumour; his divebombs are a fact.',
    rival: 3,
  },
  {
    name: 'Mara Ivers', short: 'MARA', number: '21', team: 'aurora',
    epithet: 'The Tide Runner',
    bio: 'Ex-ferry pilot, fastest through the harbour-front sweep — and Ren\u2019s harbour-side sparring partner.',
    rival: 4,
  },
];

/**
 * The Harbour Lights — the event's official ceremony team: four named adult women
 * who present the grid, the flag and the podium. `age` is recorded so the adult-only
 * line is checkable in the tests. Outfits are glamorous racing-team ceremony wear
 * (dresses and jackets in the event colours), fully covering and elegant.
 */
export const QUEENS = [
  {
    name: 'Aria Marlowe', age: 26, role: 'Captain · Flag Bearer',
    hair: '#cdd8f2', hairDark: '#8fa3d4', hairStyle: 'long', eye: '#2e7fd9',
    outfit: '#19d3ff', outfitDark: '#0e6f8a', accessory: 'flag',
    personality: 'Warm and unflappable — the whole grid listens when she raises the flag.',
    bio: 'Harbour-born, ex-signal officer on the ferries. Calls the start with the same calm she used to call the tides.',
  },
  {
    name: 'Vivienne Cross', age: 28, role: 'Trophy Bearer',
    hair: '#a34a24', hairDark: '#6e2f16', hairStyle: 'wavy', eye: '#7a4a1f',
    outfit: '#ff2e88', outfitDark: '#8f1747', accessory: 'trophy',
    personality: 'Theatrical and precise — presents every trophy like a coronation.',
    bio: 'Former theatre stage manager. Treats the podium like a stage, because to the crowd, it is one.',
  },
  {
    name: 'Noa Hayami', age: 22, role: 'Wreath Bearer',
    hair: '#1c1c26', hairDark: '#000000', hairStyle: 'bob', eye: '#3d6b35',
    outfit: '#f2c94c', outfitDark: '#8a6d1d', accessory: 'wreath',
    personality: 'Quiet and exact — weaves each winner\u2019s wreath by hand before the race.',
    bio: 'Botanist\u2019s apprentice from the harbour gardens. Her laurels are cut the morning of the race, never before.',
  },
  {
    name: 'Cleo Fontaine', age: 24, role: 'Parasol Bearer',
    hair: '#f2d06b', hairDark: '#b98f2e', hairStyle: 'curls', eye: '#8b5cff',
    outfit: '#8b5cff', outfitDark: '#4a2d8f', accessory: 'parasol',
    personality: 'Breezy and sharp-tongued — keeps the sun off the grid and the gossip on it.',
    bio: 'Grid-walk veteran of three seasons. Knows every driver\u2019s tells and every team\u2019s superstitions.',
  },
];

export function teamOf(driverIndex) {
  return TEAMS.find((t) => t.drivers.includes(driverIndex));
}

export function driverOf(liveryIndex) {
  return DRIVERS[liveryIndex];
}
