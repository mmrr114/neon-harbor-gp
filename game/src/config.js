// Every tuning number and colour in one place. The world is a fixed 2600x1800 harbour
// district; the renderer scales it to the 960x540 canvas, so no rule depends on the screen.

export const VIEW = { width: 960, height: 540 };
export const WORLD = { width: 2600, height: 1800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const TOTAL_LAPS = 3;
export const CAR_COUNT = 8;
export const TRACK_WIDTH = 170;
export const TRACK_NAME = 'Harbour Loop';
export const GAME_TITLE = 'NEON HARBOR GP';
export const BEST_LAP_KEY = 'neon-harbor-gp.best-lap';

/** Car handling. Speeds are px/s on the world map; the HUD shows speed * 0.45 as km/h. */
export const CAR = {
  length: 34,
  width: 18,
  accel: 540,
  brake: 860,
  reverseAccel: 380,
  maxSpeed: 560,
  maxReverse: 190,
  turnRate: 2.9,
  grip: 8.5,
  driftGrip: 2.4,
  driftTurn: 1.65,
  offTrackMaxSpeed: 250,
  boostAccel: 980,
  boostMaxSpeed: 730,
  boostFillPerSecond: 0.5,
  boostDrainPerSecond: 0.45,
  boostMinToUse: 0.25,
};

/** One livery per car. Index 0 is the player. */
export const LIVERIES = [
  { name: 'REN', color: '#19d3ff', accent: '#ffffff', number: '7' },
  { name: 'SABLE', color: '#ff2e88', accent: '#ffd7ea', number: '3' },
  { name: 'JUNO', color: '#a6ff00', accent: '#1c2b00', number: '12' },
  { name: 'ROOK', color: '#ff7a00', accent: '#fff1dd', number: '27' },
  { name: 'SERA', color: '#ff2b2b', accent: '#ffe0e0', number: '44' },
  { name: 'AURELIO', color: '#ffd500', accent: '#3a2f00', number: '9' },
  { name: 'ODETTE', color: '#8b5cff', accent: '#e6dcff', number: '55' },
  { name: 'MARA', color: '#00e0b8', accent: '#00382e', number: '21' },
];

export const PALETTE = {
  water: '#0b1e33',
  waterDeep: '#081627',
  land: '#262b3a',
  quay: '#1d2230',
  asphalt: '#2e3340',
  asphaltSpeck: '#3a4052',
  runoff: '#3d4256',
  kerbRed: '#e5484d',
  kerbWhite: '#f5f2e8',
  edgeLine: '#e8e6da',
  gravel: '#6b6252',
  crane: '#d8a03c',
  grandstand: '#39415a',
  text: '#eef1f5',
  muted: '#9aa3b5',
  gold: '#f2c94c',
  cyan: '#19d3ff',
  pink: '#ff2e88',
  panel: 'rgba(10, 16, 28, 0.72)',
  panelSolid: '#0d1526',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
