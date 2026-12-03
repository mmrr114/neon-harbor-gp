// The world of the Neon Harbor GP: the league, the four teams, all eight drivers,
// the Harbour Lights ceremony team, the race director, and the circuit's own history.
// Pure data — no canvas, no browser — so the rules tests can check it and the renderer
// and README both read from the same source. Every character is an adult; nothing here
// is suggestive. Factual only: this is the lore the codex screen shows.
//
// Season 3 shake-up: SERA KATSURAGI and ODETTE MARCHAND join the grid as the league's
// headline duel, and NYX OKAFOR and DANTE KURO step back to reserve drivers.

export const LEAGUE = {
  name: 'Neon Coast League',
  season: 'Season 3',
  tagline: 'Eight cars, one harbour, one night a year the whole coast stops to watch.',
  history: [
    'The Neon Coast League was founded to race where the cargo used to roll: the old quay roads of the harbour district, resurfaced and lit in neon for one showcase night round a season.',
    'The Harbour GP is that round. Teams arrive by ferry, the cranes keep working until dusk, and when the floodlights come on the whole docklands crowd gathers on the quay.',
    'Season 3 is the first year the grid is full: four teams, eight cars, and the Harbour Lights — the event\u2019s own ceremony team — presenting the grid and the podium.',
    'Season 3 also brings the grid\u2019s first mid-season shake-up: Sera Katsuragi and Odette Marchand join as the league\u2019s headline duel, while Nyx Okafor and Dante Kuro step back to reserve drivers.',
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
 * Passive racing identities: one per driver, each with a real numeric effect
 * (see systems.js). `icon` is the letter the HUD tower and grid cards show.
 */
export const TRAITS = {
  'harbour-instinct': { id: 'harbour-instinct', name: 'Harbour Instinct', icon: 'H', short: 'Boost fills 50% faster on the venue\u2019s fast sweep.' },
  closer: { id: 'closer', name: 'The Closer', icon: 'C', short: 'Final lap: +5% top speed, +10% acceleration.' },
  slipstream: { id: 'slipstream', name: 'Slipstream Artist', icon: 'S', short: 'Draft bonus nearly doubled in another car\u2019s wake.' },
  'kerb-rider': { id: 'kerb-rider', name: 'Kerb Rider', icon: 'K', short: 'Kerb strikes and off-track running cost far less speed.' },
  'late-braker': { id: 'late-braker', name: 'Late Braker', icon: 'L', short: 'Brakes 25% harder, carries 6% more speed into corners.' },
  'tyre-whisperer': { id: 'tyre-whisperer', name: 'Tyre Whisperer', icon: 'T', short: 'Loses almost no grip in the rain or off the racing line.' },
  'mirror-line': { id: 'mirror-line', name: 'Mirror Line', icon: 'M', short: 'A rival right behind her only makes her faster: +4% top speed when pressured.' },
  'rain-dancer': { id: 'rain-dancer', name: 'Rain Dancer', icon: 'R', short: 'The wet barely touches her: the rain grip penalty almost vanishes.' },
};

/**
 * Active special skills: cooldown-based, fired with F by the player, used by the AI
 * on readable logic (a straight, a duel, or the final lap). `duration` is seconds.
 */
export const SKILLS = {
  'second-wind': { id: 'second-wind', name: 'Second Wind', icon: 'W', cooldown: 20, duration: 4, short: 'Grip +20%, boost refills halfway.' },
  'red-mist': { id: 'red-mist', name: 'Red Mist', icon: 'R', cooldown: 22, duration: 4, short: '+25% acceleration, +8% top speed.' },
  'slip-surge': { id: 'slip-surge', name: 'Slipstream Surge', icon: 'S', cooldown: 20, duration: 4, short: 'Draft doubled, boost meter surges.' },
  'apex-ghost': { id: 'apex-ghost', name: 'Apex Ghost', icon: 'G', cooldown: 20, duration: 4, short: '+30% grip through every corner.' },
  'dive-bomb': { id: 'dive-bomb', name: 'Dive Bomb', icon: 'D', cooldown: 22, duration: 3.5, short: '+12% top speed, steering locked.' },
  'boost-bank': { id: 'boost-bank', name: 'Boost Bank', icon: 'B', cooldown: 24, duration: 5, short: '+60% boost now, drains half as fast.' },
  'iron-curtain': { id: 'iron-curtain', name: 'Iron Curtain', icon: 'I', cooldown: 24, duration: 4, short: 'Shield up — blocks one spin or slow.' },
  'tide-surge': { id: 'tide-surge', name: 'Tide Surge', icon: 'T', cooldown: 20, duration: 5, short: 'Boost fills twice as fast.' },
};

/**
 * Race items, handed out by the glowing item boxes on the circuit. One held at a
 * time; E uses the held item (the AI uses theirs on simple logic).
 */
export const ITEMS = {
  boost: { id: 'boost', name: 'BOOST CANISTER', icon: 'B', color: '#19d3ff', short: 'Instant boost: meter fills, car surges for 2s.' },
  oil: { id: 'oil', name: 'OIL SLICK', icon: 'O', color: '#3a2f22', short: 'Drops a slick behind: the next car across it spins.' },
  aegis: { id: 'aegis', name: 'AEGIS SHIELD', icon: 'A', color: '#f2c94c', short: 'Blocks one spin or slow effect, then breaks.' },
  magnet: { id: 'magnet', name: 'MAGNET TOW', icon: 'M', color: '#ff2e88', short: 'A two-second pull toward the car ahead.' },
  flare: { id: 'flare', name: 'DECOY FLARE', icon: 'F', color: '#ff7a00', short: 'The nearest car behind lifts off the throttle.' },
};
export const ITEM_IDS = ['boost', 'oil', 'aegis', 'magnet', 'flare'];

/**
 * Race variables: one event per race, chosen deterministically from the seed and
 * announced by the race director. Rain starts on lap 2; wind gusts on the sweep.
 */
export const RACE_EVENTS = {
  clear: { id: 'clear', name: 'CLEAR NIGHT', short: 'No event — the fastest laps of the season.' },
  rain: { id: 'rain', name: 'HARBOUR RAIN', short: 'A shower from lap 2: wet sheen, less grip.' },
  wind: { id: 'wind', name: 'QUAY WIND', short: 'Gusts on the harbour sweep push cars sideways.' },
};

/**
 * All eight drivers, indexed by livery index (0 is the player, REN #7). `epithet` is
 * the one-line handle the codex and the commentators use; `rival` names the driver
 * index they duel most (a friendly rivalry, noted in the codex). `look` drives the
 * portrait painter: hair, eye and style per driver. Every driver is an adult.
 */
export const DRIVERS = [
  {
    name: 'Ren Kaito', short: 'REN', number: '7', team: 'aurora', age: 24,
    epithet: 'The Dockside Rookie',
    bio: 'Quay-kid turned grid leader — he grew up on these roads and knows every kerb of the Loop by heart.',
    rival: 1, trait: 'harbour-instinct', skill: 'second-wind',
    look: { hair: '#23262e', hairDark: '#0f1116', hairStyle: 'short', eye: '#1fa8d8' },
  },
  {
    name: 'Sable Moreau', short: 'SABLE', number: '3', team: 'scarlet', age: 27,
    epithet: 'The Scarlet Blade',
    bio: 'Precision duellist. Never misses an apex twice — and never lets Ren forget the one time he did.',
    rival: 0, trait: 'closer', skill: 'red-mist',
    look: { hair: '#d8c08a', hairDark: '#9a7f45', hairStyle: 'short', eye: '#7a4a1f' },
  },
  {
    name: 'Juno Park', short: 'JUNO', number: '12', team: 'volt', age: 25,
    epithet: 'The Live Wire',
    bio: 'Sprint-race specialist and the quickest off the line in the whole league.',
    rival: 5, trait: 'slipstream', skill: 'slip-surge',
    look: { hair: '#3a2b22', hairDark: '#1c130e', hairStyle: 'short', eye: '#4d9b57' },
  },
  {
    name: 'Rook Ashford', short: 'ROOK', number: '27', team: 'nightforge', age: 29,
    epithet: 'The Ember',
    bio: 'Drift artist — fills his boost meter before the first corner and spends it like it owes him money.',
    rival: 4, trait: 'kerb-rider', skill: 'apex-ghost',
    look: { hair: '#7a2b1e', hairDark: '#4a1a10', hairStyle: 'short', eye: '#ff7a00' },
  },
  {
    name: 'Sera Katsuragi', short: 'SERA', number: '44', team: 'nightforge', age: 26,
    epithet: 'The Late-Braking Duelist',
    bio: 'Half of the league\u2019s headline duel: brakes later than anyone dares and never lifts. Odette is the one driver she cannot shake — and Ren is next.',
    rival: 6, trait: 'late-braker', skill: 'dive-bomb',
    look: { hair: '#e8e8f0', hairDark: '#a8a8c0', hairStyle: 'long', eye: '#c22e2e' },
  },
  {
    name: 'Aurelio Finch', short: 'AURELIO', number: '9', team: 'volt', age: 31,
    epithet: 'The Golden Standard',
    bio: 'Three-time pole sitter. Smooth is fast, fast is gold — and Juno keeps trying to prove him wrong.',
    rival: 2, trait: 'tyre-whisperer', skill: 'boost-bank',
    look: { hair: '#1c1c26', hairDark: '#000000', hairStyle: 'short', eye: '#8a6d1d' },
  },
  {
    name: 'Odette Marchand', short: 'ODETTE', number: '55', team: 'scarlet', age: 25,
    epithet: 'The Smooth Line-Keeper',
    bio: 'The duel\u2019s other half: a defensive wall on wheels. Sera has spent a season trying to pass her — and Ren is next on her list.',
    rival: 4, trait: 'mirror-line', skill: 'iron-curtain',
    look: { hair: '#5b3a8c', hairDark: '#3a2360', hairStyle: 'wavy', eye: '#6b4bd8' },
  },
  {
    name: 'Mara Ivers', short: 'MARA', number: '21', team: 'aurora', age: 28,
    epithet: 'The Tide Runner',
    bio: 'Ex-ferry pilot, fastest through the harbour-front sweep — and Ren\u2019s harbour-side sparring partner.',
    rival: 4, trait: 'rain-dancer', skill: 'tide-surge',
    look: { hair: '#14564f', hairDark: '#0a2f2b', hairStyle: 'bob', eye: '#00a88a' },
  },
];

/** The two drivers who stepped back to reserves in Season 3 — still in the codex. */
export const RESERVE_DRIVERS = [
  {
    name: 'Nyx Okafor', short: 'NYX', number: '88', team: 'nightforge', age: 26,
    epithet: 'The Hex',
    bio: 'Unpredictable lines, impossible saves. Reserve for Season 3 — the grid\u2019s wild card, waiting for a seat.',
    look: { hair: '#2b2b3a', hairDark: '#14141c', hairStyle: 'long', eye: '#8b5cff' },
  },
  {
    name: 'Dante Kuro', short: 'DANTE', number: '66', team: 'scarlet', age: 30,
    epithet: 'The Crimson Comet',
    bio: 'All-or-nothing overtaker. Reserve for Season 3 — his brake lights are a rumour; his divebombs are a fact.',
    look: { hair: '#1c1c26', hairDark: '#000000', hairStyle: 'short', eye: '#c22e2e' },
  },
];

/** The league's race director: announces the night's race variable from race control. */
export const DIRECTOR = {
  name: 'Yuko Amamiya', short: 'YUKO', age: 34, role: 'Race Director',
  bio: 'Former endurance champion, now the voice of race control. She calls the weather, the wind and the rules — and every driver listens.',
  look: { hair: '#3a2b2b', hairDark: '#1e1515', hairStyle: 'bob', eye: '#2e2a26' },
  outfit: '#1d2b45', outfitDark: '#101827',
};

/**
 * The league's live commentator: Riko Tachibana, "the voice of the Neon Coast
 * League" — an adult female broadcast commentator in a glamorous fully-covering
 * broadcast outfit (deep magenta jacket, gold trim, broadcast headset and mic).
 * She calls every race live from the booth: the pre-race intro, every overtake,
 * drift, item and incident as it happens, and presents the podium at the flag.
 */
export const COMMENTATOR = {
  name: 'Riko Tachibana', short: 'RIKO', age: 29, role: 'Live Commentator',
  bio: 'The voice of the Neon Coast League. Former pit-lane reporter, now the booth — she has called every Harbour GP since Season 1 and never once lost her voice mid-race.',
  look: { hair: '#2b1e33', hairDark: '#160f1a', hairStyle: 'long', eye: '#c22e6e' },
  outfit: '#8b2a5c', outfitDark: '#4a1533',
  catchphrases: [
    'And the harbour holds its breath!',
    'You heard it here first — live from the Neon Coast!',
    'What a night on the coast!',
  ],
};

/**
 * Riko's five expression variants, by broadcast moment: bright smile (neutral),
 * excited (big moments), surprised (incidents and item hits), intense (final lap
 * and close battles), celebrating (finish and podium). The painter reads them as
 * 'confident' | 'excited' | 'surprised' | 'focused' | 'celebrating' — see queens.js.
 */
export const COMMENTATOR_EXPRESSIONS = ['neutral', 'excited', 'surprised', 'intense', 'celebrating'];

/** The painter expression behind each of Riko's five broadcast expressions. */
export function commentatorPainterExpression(expression) {
  if (expression === 'neutral') return 'confident';
  if (expression === 'intense') return 'focused';
  return expression;
}

/**
 * Riko's live commentary lines: 2–3 punchy broadcast-English variants per race
 * event, chosen by the seeded RNG. `commentaryLine(type, rng)` is the single
 * lookup; the event stream that drives it lives in commentary.js.
 */
export const COMMENTATOR_LINES = {
  start: [
    'AND WE\u2019RE OFF! Eight cars, one harbour — and Ren Kaito charging from the back!',
    'Lights out at the Neon Coast — the harbour roars as the field charges in!',
    'Green light, green light! The Season 3 showcase is UNDERWAY!',
  ],
  overtake: [
    'Ren slices past — what a move! The harbour crowd is on its feet!',
    'There it is! Ren takes the place — clean, clinical, beautiful!',
    'Overtake! Ren climbs another spot — the rookie means business tonight!',
  ],
  positionLoss: [
    'Oh no — Ren loses the place! The pack swallows him whole!',
    'A place slips away from Ren — he\u2019ll want that one back, fast!',
  ],
  drift: [
    'Look at that drift! Ren holds the slide — the boost meter loves it!',
    'Drift chain building — Ren is painting the asphalt out there!',
  ],
  itemPickup: [
    'Ren grabs an item box — what\u2019s in the slot tonight?',
    'Item secured! Ren has something up his sleeve now.',
  ],
  itemUse: [
    'Ren fires the item — the crowd gasps!',
    'There goes the item! Ren plays his hand!',
  ],
  skill: [
    'Second Wind! Ren digs deep — the rookie\u2019s signature move!',
    'Skill unleashed! Ren is flying down the straight!',
  ],
  incident: [
    'Spun around! A rival\u2019s race just came undone at the corner!',
    'Chaos on the circuit! Someone\u2019s night just got harder!',
    'Oh! A spin! The field scatters like startled gulls!',
  ],
  clash: [
    'Contact! Two cars trade paint — the crowd is on its feet!',
    'They bang wheels into the corner — what a battle this is!',
    'Sparks fly! That was no love tap — that was a proper clash!',
  ],
  nearMiss: [
    'A near miss at full speed — inches in it! The crowd gasps!',
    'That was close! They thread the needle and somehow both stay in it!',
  ],
  sector: [
    'Sector one done — Ren through the first split, steady as she goes.',
    'Through the sector — Ren keeps the rhythm, lap after lap.',
  ],
  sectorBest: [
    'Sector best! Ren is quicker than his best lap — the pace is real!',
    'Green sector! Ren is up on his best — keep pushing!',
  ],
  lap: [
    'Lap two begins — Ren settles in for the middle stint.',
    'Another lap in the books — the harbour night rolls on.',
  ],
  finalLap: [
    'FINAL LAP! Everything on the line now — hold nothing back!',
    'One lap to glory! This is what the whole night was for!',
  ],
  finish: [
    'And across the line! What a race at the Neon Coast!',
    'Checkered flag! The harbour has its hero tonight!',
  ],
  intro: [
    'Welcome to the Neon Coast League — I\u2019m Riko Tachibana, and tonight the harbour belongs to the brave!',
  ],
  podium: [
    'What a night on the coast — I\u2019m Riko Tachibana, and the harbour will remember this one!',
  ],
};

/** The commentary event types Riko can call, in broadcast order. */
export const COMMENTARY_TYPES = Object.keys(COMMENTATOR_LINES);

/** One lookup for a commentary line: the event type and a seeded RNG pick the variant. */
export function commentaryLine(type, rng) {
  const lines = COMMENTATOR_LINES[type] || COMMENTATOR_LINES.intro;
  return lines[Math.floor((rng ? rng() : Math.random()) * lines.length)];
}

/**
 * The Harbour Lights — the event's official ceremony team: four named adult women
 * who present the grid, the flag and the podium. `age` is recorded so the adult-only
 * line is checkable in the tests. Outfits are glamorous racing-team ceremony wear
 * (dresses and jackets in the event colours), fully covering and elegant. Each queen
 * also has a racing suit — full-coverage team overalls in her signature colour — for
 * the team presentation screen and the codex outfit toggle.
 */
export const QUEENS = [
  {
    name: 'Aria Marlowe', age: 26, role: 'Captain · Flag Bearer',
    hair: '#cdd8f2', hairDark: '#8fa3d4', hairStyle: 'long', eye: '#2e7fd9',
    outfit: '#19d3ff', outfitDark: '#0e6f8a', accessory: 'flag',
    suitColor: '#19d3ff', suitDark: '#0e6f8a', team: 'aurora', teamName: 'Aurora Works',
    personality: 'Warm and unflappable — the whole grid listens when she raises the flag.',
    bio: 'Harbour-born, ex-signal officer on the ferries. Calls the start with the same calm she used to call the tides.',
  },
  {
    name: 'Vivienne Cross', age: 28, role: 'Trophy Bearer',
    hair: '#a34a24', hairDark: '#6e2f16', hairStyle: 'wavy', eye: '#7a4a1f',
    outfit: '#ff2e88', outfitDark: '#8f1747', accessory: 'trophy',
    suitColor: '#ff2e88', suitDark: '#8f1747', team: 'scarlet', teamName: 'Scarlet Union',
    personality: 'Theatrical and precise — presents every trophy like a coronation.',
    bio: 'Former theatre stage manager. Treats the podium like a stage, because to the crowd, it is one.',
  },
  {
    name: 'Noa Hayami', age: 22, role: 'Wreath Bearer',
    hair: '#1c1c26', hairDark: '#000000', hairStyle: 'bob', eye: '#3d6b35',
    outfit: '#f2c94c', outfitDark: '#8a6d1d', accessory: 'wreath',
    suitColor: '#f2c94c', suitDark: '#8a6d1d', team: 'volt', teamName: 'Volt Forge',
    personality: 'Quiet and exact — weaves each winner\u2019s wreath by hand before the race.',
    bio: 'Botanist\u2019s apprentice from the harbour gardens. Her laurels are cut the morning of the race, never before.',
  },
  {
    name: 'Cleo Fontaine', age: 24, role: 'Parasol Bearer',
    hair: '#f2d06b', hairDark: '#b98f2e', hairStyle: 'curls', eye: '#8b5cff',
    outfit: '#8b5cff', outfitDark: '#4a2d8f', accessory: 'parasol',
    suitColor: '#8b5cff', suitDark: '#4a2d8f', team: 'nightforge', teamName: 'Nightforge',
    personality: 'Breezy and sharp-tongued — keeps the sun off the grid and the gossip on it.',
    bio: 'Grid-walk veteran of three seasons. Knows every driver\u2019s tells and every team\u2019s superstitions.',
  },
];

/**
 * Signature catchphrases （口上）: one verbal tic set per character, in English to match
 * the game's UI language. Drivers get a line for each race moment — skill use, overtake,
 * using an item, being hit by an item, victory, defeat and the final lap. Queens get
 * ceremony, victory and surprise lines; the director gets an announcement per race
 * variable plus final-lap and photo-finish calls. All lines are clean and public-safe.
 * `lineFor(kind, index, event)` is the single lookup the cut-ins, speech chips and the
 * LINES codex page all read from.
 */
export const EXPRESSIONS = ['confident', 'focused', 'frustrated', 'surprised'];

export const DRIVER_LINES = [
  {
    skill: 'Second wind — watch me fly!',
    overtake: 'Out of my way — harbour kid coming through!',
    itemUse: 'Take this — harbour special!',
    itemHit: 'Hey! That was dirty!',
    victory: 'From last on the grid to first. The harbour knew.',
    defeat: 'Not this time... but I will be back.',
    finalLap: 'One more lap. Everything I have got.',
  },
  {
    skill: 'Red mist — try to keep up.',
    overtake: 'The apex is mine. It always was.',
    itemUse: 'A blade cuts cleanest from behind.',
    itemHit: 'You dare—? I will remember that.',
    victory: 'Precision wins. As always.',
    defeat: 'A loss is a lesson in disguise.',
    finalLap: 'Final lap. No mistakes now.',
  },
  {
    skill: 'Slipstream surge — catch me if you can!',
    overtake: 'Drafted, passed, gone!',
    itemUse: 'Surprise delivery!',
    itemHit: 'Whoa—! Not cool!',
    victory: 'Fastest off the line, fastest at the flag!',
    defeat: 'So close... next time I launch harder.',
    finalLap: 'Last lap — full send!',
  },
  {
    skill: 'Apex ghost — you never saw me.',
    overtake: 'Drifted past you like smoke.',
    itemUse: 'A little gift from the Ember.',
    itemHit: 'Oil?! Who drives like that?!',
    victory: 'The Ember burns brightest at dusk.',
    defeat: 'The drift betrayed me this time.',
    finalLap: 'One lap left. Light it up.',
  },
  {
    skill: 'Dive bomb — brake later, win bigger!',
    overtake: 'I brake when I say so. Out of my way!',
    itemUse: 'Catch this — if you can.',
    itemHit: 'Tch. Cheap shot.',
    victory: 'Late braking wins races. I told you so.',
    defeat: 'Impossible... I will take it back next round.',
    finalLap: 'Final lap — no lifting. Ever.',
  },
  {
    skill: 'Boost bank — smooth is fast.',
    overtake: 'A clean pass, as it should be.',
    itemUse: 'A gentleman shares his gifts.',
    itemHit: 'Hmph. Most unsporting.',
    victory: 'Gold suits me. It always has.',
    defeat: 'The standard slipped today. It will not again.',
    finalLap: 'Final lap. Smooth hands, steady heart.',
  },
  {
    skill: 'Iron curtain — nothing gets through.',
    overtake: 'The mirror line holds. You were never passing.',
    itemUse: 'A small courtesy, from behind.',
    itemHit: 'How... inelegant.',
    victory: 'Composure wins. It always does.',
    defeat: 'The line broke. I will rebuild it.',
    finalLap: 'Final lap. The mirror does not crack.',
  },
  {
    skill: 'Tide surge — ride the water!',
    overtake: 'The tide takes the lead now!',
    itemUse: 'From the ferry lanes — with love!',
    itemHit: 'Hey! Watch the spray!',
    victory: 'The harbour cheers for its own!',
    defeat: 'The tide goes out... and comes back.',
    finalLap: 'Last lap — let the tide carry me!',
  },
];

export const QUEEN_LINES = [
  {
    ceremony: 'Drivers, to your marks — the harbour is watching!',
    victory: 'And the winner takes the harbour’s crown!',
    surprise: 'Oh my — a photo finish!',
  },
  {
    ceremony: 'The stage is set, the lights are warm — shine for us!',
    victory: 'A trophy worthy of a coronation!',
    surprise: 'By the stage lights — that was close!',
  },
  {
    ceremony: 'The wreaths are woven. Race well, all of you.',
    victory: 'A laurel for the swiftest — cut this morning.',
    surprise: 'Oh! The wreath nearly slipped!',
  },
  {
    ceremony: 'Sun’s down, gossip’s up — give the crowd a show!',
    victory: 'The grid salutes you, champion!',
    surprise: 'Well, well — the crowd got its money’s worth!',
  },
];

export const DIRECTOR_LINES = {
  rain: 'Race control: harbour rain from lap two. Mind the grip.',
  wind: 'Race control: quay wind tonight. Hold your line on the sweep.',
  clear: 'Race control: clear night. Fastest laps of the season.',
  finalLap: 'Race control: final lap. All cars, keep it clean.',
  photoFinish: 'Race control: photo finish — decided at the line.',
};

/**
 * One lookup for every spoken line: kind 'driver' | 'queen' | 'director'.
 * Drivers: skill, overtake, itemUse, itemHit, victory, defeat, finalLap.
 * Queens: ceremony, victory, surprise. Director: rain, wind, clear, finalLap, photoFinish.
 */
export function lineFor(kind, index, event) {
  if (kind === 'driver') return DRIVER_LINES[index]?.[event] ?? '';
  if (kind === 'queen') return QUEEN_LINES[index]?.[event] ?? '';
  if (kind === 'director') return DIRECTOR_LINES[event] ?? '';
  return '';
}

export function teamOf(driverIndex) {
  return TEAMS.find((t) => t.drivers.includes(driverIndex));
}

export function driverOf(liveryIndex) {
  return DRIVERS[liveryIndex];
}

export function traitOf(driverIndex) {
  return TRAITS[DRIVERS[driverIndex].trait];
}

export function skillOf(driverIndex) {
  return SKILLS[DRIVERS[driverIndex].skill];
}
