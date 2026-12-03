// The three circuits of the Neon Coast League. Each venue is a complete track data
// set — centreline control points, palette, sky, dressing, corners, zones and the
// race-variable flavour — built on the same track system, so every v3/v4 rule works
// on every venue in both camera views. Distances are lap fractions (0..1) unless
// noted; `side` is the lateral side (+1 = left of the driving direction, -1 = right).
// Every character is an adult; nothing here is suggestive.

import { BEST_LAP_KEY, TRACK_WIDTH } from './config.js';

export const DEFAULT_VENUE_ID = 'harbour';

/** The Harbour Loop: the original neon night harbour circuit (v1–v4). */
const HARBOUR = {
  id: 'harbour',
  name: 'Harbour Loop',
  lengthKm: '5.2',
  tagline: 'Neon night on the old quay roads — cranes, containers and the basin.',
  character: 'The classic: hairpins, a harbour sweep and the floodlit quay.',
  controlPoints: [
    [800, 1460], [1500, 1440], [1950, 1380],
    [2200, 1180], [2280, 880], [2150, 560], [1800, 380],
    [1300, 360], [850, 400], [520, 560], [430, 900],
    [480, 1200], [420, 1420],
  ],
  palette: {
    water: '#0b1e33', waterDeep: '#081627', land: '#262b3a', asphalt: '#2e3340',
    runoff: '#3d4256', kerbRed: '#e5484d', kerbWhite: '#f5f2e8', edgeLine: '#e8e6da',
    grandstand: '#39415a', building: '#1b2130', sand: null, ground: '#1d2230',
  },
  sky: {
    stops: [[0, '#070b1d'], [0.5, '#241a4a'], [0.8, '#6e3358'], [1, '#ff7a3c']],
    sun: null,
    skyline: [[0, 150, 90, 42], [90, 132, 70, 60], [160, 158, 110, 34], [270, 140, 80, 52], [350, 160, 120, 32], [470, 138, 90, 54], [560, 162, 100, 30], [660, 142, 80, 50], [740, 158, 110, 34], [850, 136, 110, 56]],
    signs: [
      { x: 120, y: 128, label: 'NEON HARBOR GP', color: '#19d3ff' },
      { x: 420, y: 132, label: 'SCARLET UNION', color: '#ff2e88' },
      { x: 700, y: 128, label: 'HARBOUR LIGHTS', color: '#f2c94c' },
      { x: 890, y: 132, label: 'VOLT FORGE', color: '#a6ff00' },
    ],
  },
  corners: [
    { frac: 0.0, name: 'GANTRY STRAIGHT', note: 'The start/finish straight on the south quay — lights out under the gantry, flat to the first braking zone.' },
    { frac: 0.289, name: 'QUAY HAIRPIN', note: 'The tight east hairpin. Brake late, drift it, and the boost meter fills itself.' },
    { frac: 0.414, name: 'BASIN BEND', note: 'The north-west hairpin over the water. One line in, one line out; the crowd on the quay sees everything.' },
    { frac: 0.751, name: 'CRANE SWEEP', note: 'The long harbour-front sweep past the cranes and the basin — the fastest corner on the lap.' },
  ],
  zones: ['Container Yard', 'Neon Row', 'Pier', 'Gantry Straight'],
  /** The zone colours for the track-select maps and the in-race minimap: the route
   * is drawn as a ribbon whose segments take their zone's colour. Fractions cover
   * 0..1 with no gaps, in the same order as `zones`. */
  zoneColors: [
    { from: 0.0, to: 0.25, color: '#d8a03c', name: 'Container Yard' },
    { from: 0.25, to: 0.5, color: '#ff2e88', name: 'Neon Row' },
    { from: 0.5, to: 0.75, color: '#19d3ff', name: 'Pier' },
    { from: 0.75, to: 1.0, color: '#f2c94c', name: 'Gantry Straight' },
  ],
  /** Landmark dots for the circuit maps: lap fraction, short label, dot colour. */
  landmarks: [
    { frac: 0.0, label: 'START', color: '#f2c94c' },
    { frac: 0.10, label: 'CONTAINERS', color: '#d8a03c' },
    { frac: 0.289, label: 'HAIRPIN', color: '#e5484d' },
    { frac: 0.751, label: 'CRANES', color: '#f2c94c' },
  ],
  /** The venue's accent colour (card borders and glows) and its map backdrop. */
  accent: '#19d3ff',
  mapGradient: ['#101d33', '#081627'],
  mapDecor: 'basin',
  featureZone: [[0.68, 0.92]],
  events: {
    rain: { name: 'HARBOUR RAIN', short: 'A shower from lap 2: wet sheen, less grip.' },
    wind: { name: 'QUAY WIND', short: 'Gusts on the harbour sweep push cars sideways.' },
    clear: { name: 'CLEAR NIGHT', short: 'No event — the fastest laps of the season.' },
  },
  history: [
    'Harbour Loop is a docklands course built on the old quay roads: a start/finish straight along the south quay, a tight hairpin up the east side, a fast top straight, a second hairpin in the north-west, and a long harbour-front sweep down the west side past the cranes and the water basin.',
    'The circuit is 5.2 km a lap, raced for three laps at dusk, when the neon signage comes on and the water in the basin catches the floodlights.',
  ],
  dressing: [
    { frac: 0.03, side: 1, kind: 'grandstand', w: 700 },
    { frac: 0.12, side: -1, kind: 'grandstand', w: 320 },
    { frac: 0.38, side: 1, kind: 'grandstand', w: 300 },
    { frac: 0.58, side: 1, kind: 'grandstand', w: 520 },
    { frac: 0.06, side: 1, kind: 'fans', count: 14 },
    { frac: 0.20, side: -1, kind: 'fans', count: 10 },
    { frac: 0.289, side: 1, kind: 'fans', count: 12 },
    { frac: 0.50, side: -1, kind: 'fans', count: 10 },
    { frac: 0.751, side: 1, kind: 'fans', count: 14 },
    { frac: 0.90, side: -1, kind: 'fans', count: 10 },
    { frac: 0.10, side: 1, kind: 'billboard', label: 'HARBOUR LIGHTS', color: '#f2c94c' },
    { frac: 0.25, side: -1, kind: 'billboard', label: 'SCARLET UNION', color: '#ff2e88' },
    { frac: 0.45, side: 1, kind: 'billboard', label: 'VOLT FORGE', color: '#a6ff00' },
    { frac: 0.65, side: -1, kind: 'billboard', label: 'NEON HARBOR GP', color: '#19d3ff' },
    { frac: 0.85, side: 1, kind: 'billboard', label: 'NIGHTFORGE', color: '#8b5cff' },
    { frac: 0.72, side: 1, kind: 'crane' },
    { frac: 0.80, side: 1, kind: 'crane' },
    { frac: 0.10, side: 1, kind: 'containers' },
    { frac: 0.90, side: 1, kind: 'containers' },
    { frac: 0.55, side: -1, kind: 'building' },
    // v6 street scenery: vending machines, tyre stacks, cone lines, pier string
    // lights, moored boats, warehouse fronts, queen-poster billboards, distance
    // markers and sponsor barriers.
    { frac: 0.16, side: 1, kind: 'vending' },
    { frac: 0.62, side: -1, kind: 'vending' },
    { frac: 0.34, side: -1, kind: 'tyres' },
    { frac: 0.58, side: 1, kind: 'tyres' },
    { frac: 0.44, side: 1, kind: 'cones' },
    { frac: 0.78, side: -1, kind: 'cones' },
    { frac: 0.72, side: 1, kind: 'stringlights' },
    { frac: 0.70, side: -1, kind: 'boat' },
    { frac: 0.30, side: -1, kind: 'warehouse' },
    { frac: 0.18, side: 1, kind: 'billboard', label: 'ARIA', color: '#19d3ff' },
    { frac: 0.52, side: -1, kind: 'billboard', label: 'VIVIENNE', color: '#ff2e88' },
    { frac: 0.68, side: 1, kind: 'billboard', label: 'NOA', color: '#f2c94c' },
    { frac: 0.95, side: -1, kind: 'billboard', label: 'CLEO', color: '#8b5cff' },
    { frac: 0.33, side: 1, kind: 'marker', label: '1 KM' },
    { frac: 0.66, side: 1, kind: 'marker', label: '2 KM' },
    { frac: 0.05, side: -1, kind: 'barrier', color: '#19d3ff' },
    { frac: 0.48, side: -1, kind: 'barrier', color: '#ff2e88' },
  ],
};

/** Sunset Quay: a sunset coastal circuit — pink-orange sky, a big low sun, the sea
 * and a beach on the west side, palm silhouettes, sand runoffs and a lighthouse. */
const SUNSET = {
  id: 'sunset',
  name: 'Sunset Quay',
  lengthKm: '5.1',
  tagline: 'Golden hour on the coast — sea, sand, palms and a lighthouse at the point.',
  character: 'The flowing one: fast sweepers, a beach straight and a sunset sky.',
  controlPoints: [
    [700, 1490], [1300, 1470], [1800, 1400], [2080, 1230], [2240, 1010],
    [2210, 750], [2020, 550], [1700, 380], [1200, 340], [800, 380],
    [520, 460], [380, 640], [350, 880], [390, 1130], [470, 1320],
  ],
  palette: {
    water: '#3a2a5e', waterDeep: '#241a44', land: '#3d2f2e', asphalt: '#3a3340',
    runoff: '#8a6f52', kerbRed: '#e5484d', kerbWhite: '#f5f2e8', edgeLine: '#efe6d0',
    grandstand: '#4a3a4a', building: '#2e2430', sand: '#c9a86a', ground: '#3a2f28',
  },
  sky: {
    stops: [[0, '#1d2b5c'], [0.45, '#b83a5e'], [0.8, '#ff7a3c'], [1, '#ffc46b']],
    sun: { x: 700, y: 148, r: 46, color: '#ffd98a' },
    skyline: [[0, 168, 120, 24], [120, 172, 90, 20], [210, 166, 130, 26], [340, 174, 100, 18], [440, 168, 110, 24], [550, 176, 90, 16], [640, 170, 100, 22], [740, 174, 110, 18], [850, 168, 110, 24]],
    signs: [
      { x: 130, y: 150, label: 'SUNSET QUAY', color: '#ff9ecf' },
      { x: 430, y: 154, label: 'GOLDEN HOUR', color: '#f2c94c' },
      { x: 720, y: 150, label: 'PALM SWEEP', color: '#19d3ff' },
      { x: 890, y: 154, label: 'SEA BREEZE', color: '#ffffff' },
    ],
  },
  corners: [
    { frac: 0.0, name: 'GANTRY STRAIGHT', note: 'The start/finish straight on the south quay, the sun low over the sea behind the grid.' },
    { frac: 0.338, name: 'SUNSET HAIRPIN', note: 'The tight east hairpin, the sun right in the drivers’ eyes on the way in.' },
    { frac: 0.755, name: 'LIGHTHOUSE POINT', note: 'The north-west point under the lighthouse — brake late, the beam sweeps the corner.' },
    { frac: 0.853, name: 'PALM BEND', note: 'The beach-side bend past the palms, sand on the runoff, the crowd on the dunes.' },
  ],
  zones: ['Beach', 'Palm Bend', 'Lighthouse Point', 'Harbour Wall'],
  zoneColors: [
    { from: 0.0, to: 0.25, color: '#ffc46b', name: 'Beach' },
    { from: 0.25, to: 0.5, color: '#ff7a3c', name: 'Palm Bend' },
    { from: 0.5, to: 0.75, color: '#19d3ff', name: 'Lighthouse Point' },
    { from: 0.75, to: 1.0, color: '#ff9ecf', name: 'Harbour Wall' },
  ],
  landmarks: [
    { frac: 0.0, label: 'START', color: '#f2c94c' },
    { frac: 0.338, label: 'HAIRPIN', color: '#e5484d' },
    { frac: 0.755, label: 'LIGHTHOUSE', color: '#19d3ff' },
    { frac: 0.853, label: 'PALM BEND', color: '#ff7a3c' },
  ],
  accent: '#ff7a3c',
  mapGradient: ['#6e3358', '#2a1a44'],
  mapDecor: 'sea',
  featureZone: [[0.72, 0.95]],
  events: {
    rain: { name: 'SEA SHOWER', short: 'A sea shower from lap 2: warm rain, slick sand on the runoff.' },
    wind: { name: 'SEA BREEZE', short: 'A breeze off the water pushes cars sideways on the beach straight.' },
    clear: { name: 'GOLDEN HOUR', short: 'No event — the sun stays low and the laps stay fast.' },
  },
  history: [
    'Sunset Quay is the league’s coastal round: a flowing circuit along the beach, the sea on the west side for half the lap, a lighthouse at the north-west point and the sun sitting low over the water for the whole race.',
    'The circuit is 5.1 km a lap, raced for three laps at golden hour, when the sand on the runoffs glows and the palms throw long shadows across the road.',
  ],
  dressing: [
    { frac: 0.03, side: 1, kind: 'grandstand', w: 700 },
    { frac: 0.14, side: -1, kind: 'grandstand', w: 320 },
    { frac: 0.34, side: 1, kind: 'grandstand', w: 300 },
    { frac: 0.76, side: 1, kind: 'grandstand', w: 520 },
    { frac: 0.06, side: 1, kind: 'fans', count: 14 },
    { frac: 0.22, side: -1, kind: 'fans', count: 10 },
    { frac: 0.338, side: 1, kind: 'fans', count: 12 },
    { frac: 0.55, side: -1, kind: 'fans', count: 10 },
    { frac: 0.755, side: 1, kind: 'fans', count: 14 },
    { frac: 0.88, side: -1, kind: 'fans', count: 12 },
    { frac: 0.10, side: 1, kind: 'billboard', label: 'GOLDEN HOUR', color: '#f2c94c' },
    { frac: 0.25, side: -1, kind: 'billboard', label: 'SUNSET QUAY', color: '#ff9ecf' },
    { frac: 0.45, side: 1, kind: 'billboard', label: 'PALM SWEEP', color: '#19d3ff' },
    { frac: 0.65, side: -1, kind: 'billboard', label: 'SEA BREEZE', color: '#ffffff' },
    { frac: 0.85, side: 1, kind: 'billboard', label: 'LIGHTHOUSE POINT', color: '#ffd98a' },
    { frac: 0.755, side: 1, kind: 'lighthouse' },
    { frac: 0.80, side: 1, kind: 'palms' },
    { frac: 0.88, side: 1, kind: 'palms' },
    { frac: 0.95, side: 1, kind: 'palms' },
    { frac: 0.30, side: -1, kind: 'palms' },
    { frac: 0.05, side: 1, kind: 'pier' },
    // v6 street scenery: beach umbrellas and huts, boardwalk, ice-cream stand,
    // beach flags, boats on the water, gulls over the beach, distance markers
    // and sponsor barriers.
    { frac: 0.10, side: 1, kind: 'umbrella' },
    { frac: 0.55, side: -1, kind: 'umbrella' },
    { frac: 0.15, side: -1, kind: 'umbrella' },
    { frac: 0.22, side: 1, kind: 'hut' },
    { frac: 0.40, side: -1, kind: 'boardwalk' },
    { frac: 0.48, side: 1, kind: 'icecream' },
    { frac: 0.66, side: 1, kind: 'beachflag' },
    { frac: 0.30, side: -1, kind: 'boat' },
    { frac: 0.62, side: -1, kind: 'boat' },
    { frac: 0.50, side: 1, kind: 'gulls' },
    { frac: 0.33, side: 1, kind: 'marker', label: '1 KM' },
    { frac: 0.66, side: 1, kind: 'marker', label: '2 KM' },
    { frac: 0.05, side: -1, kind: 'barrier', color: '#ff9ecf' },
    { frac: 0.70, side: -1, kind: 'barrier', color: '#ffc46b' },
  ],
};

/** Volt District: a downtown neon street circuit at night — dense towers with lit
 * windows, neon sign canyons in several colours, an elevated rail line and the
 * tightest corners on the calendar. */
const VOLT = {
  id: 'volt',
  name: 'Volt District',
  lengthKm: '4.4',
  tagline: 'Downtown after dark — sign canyons, tower lights and the tightest streets.',
  character: 'The street fight: short lap, sharp corners, walls everywhere.',
  controlPoints: [
    [950, 1400], [1500, 1430], [1950, 1300], [2140, 1050], [2000, 800],
    [2180, 580], [1900, 400], [1450, 360], [1100, 460], [850, 680],
    [680, 950], [700, 1220],
  ],
  palette: {
    water: '#0a0f1e', waterDeep: '#060a14', land: '#1e2030', asphalt: '#2b2b38',
    runoff: '#34343f', kerbRed: '#e5484d', kerbWhite: '#f5f2e8', edgeLine: '#e8e6da',
    grandstand: '#2c3048', building: '#232742', sand: null, ground: '#14121f',
  },
  sky: {
    stops: [[0, '#05070f'], [0.5, '#141033'], [0.8, '#2a1a4a'], [1, '#3d1e5c']],
    sun: null,
    skyline: [[0, 118, 70, 74], [70, 96, 60, 96], [130, 128, 80, 64], [210, 88, 55, 104], [265, 122, 90, 70], [355, 100, 60, 92], [415, 130, 85, 62], [500, 92, 60, 100], [560, 124, 80, 68], [640, 104, 70, 88], [710, 128, 80, 64], [790, 96, 60, 96], [850, 122, 110, 70]],
    signs: [
      { x: 110, y: 120, label: 'VOLT DISTRICT', color: '#19d3ff' },
      { x: 320, y: 112, label: 'NEON CANYON', color: '#ff2e88' },
      { x: 540, y: 118, label: 'TOWER PLAZA', color: '#f2c94c' },
      { x: 760, y: 112, label: 'RAIL CROSSING', color: '#a6ff00' },
      { x: 900, y: 120, label: 'NIGHTFORGE', color: '#8b5cff' },
    ],
  },
  corners: [
    { frac: 0.0, name: 'GANTRY STRAIGHT', note: 'The start/finish straight between the towers — lights out under the gantry, walls on both sides.' },
    { frac: 0.312, name: 'SIGN CANYON', note: 'The east kink through the neon canyons. The signs are bright; the braking zone is not.' },
    { frac: 0.443, name: 'VOLT HAIRPIN', note: 'The sharpest corner on the calendar, under the rail bridge. Brake late and the wall forgives nothing.' },
    { frac: 0.715, name: 'RAIL CROSSING', note: 'Under the elevated rail line — the train passes overhead as the field funnels through.' },
  ],
  zones: ['Sign Canyon', 'Rail Crossing', 'Market Street', 'Tower Plaza'],
  zoneColors: [
    { from: 0.0, to: 0.25, color: '#ff2e88', name: 'Sign Canyon' },
    { from: 0.25, to: 0.5, color: '#a6ff00', name: 'Rail Crossing' },
    { from: 0.5, to: 0.75, color: '#ff7a00', name: 'Market Street' },
    { from: 0.75, to: 1.0, color: '#8b5cff', name: 'Tower Plaza' },
  ],
  landmarks: [
    { frac: 0.0, label: 'START', color: '#f2c94c' },
    { frac: 0.312, label: 'SIGN CANYON', color: '#ff2e88' },
    { frac: 0.443, label: 'HAIRPIN', color: '#e5484d' },
    { frac: 0.715, label: 'RAIL XING', color: '#a6ff00' },
  ],
  accent: '#ff2e88',
  mapGradient: ['#2a1a4a', '#0d0a1e'],
  mapDecor: 'city',
  featureZone: [[0.30, 0.50]],
  events: {
    rain: { name: 'NEON RAIN', short: 'Rain from lap 2: the signs double on the wet asphalt.' },
    wind: { name: 'CANYON WIND', short: 'Wind funnels between the towers and shoves cars sideways.' },
    clear: { name: 'CLEAR NIGHT', short: 'No event — the fastest laps of the season.' },
  },
  history: [
    'Volt District is the league’s street round: a downtown circuit between the towers, the road hemmed in by neon sign canyons, an elevated rail line crossing the north side and the tightest corners on the calendar.',
    'The circuit is 4.4 km a lap, the shortest on the calendar, raced for three laps at night when every window in the district is lit and the signs reflect off the wet streets.',
  ],
  dressing: [
    { frac: 0.03, side: 1, kind: 'grandstand', w: 700 },
    { frac: 0.15, side: -1, kind: 'grandstand', w: 320 },
    { frac: 0.44, side: 1, kind: 'grandstand', w: 300 },
    { frac: 0.72, side: -1, kind: 'grandstand', w: 420 },
    { frac: 0.06, side: 1, kind: 'fans', count: 14 },
    { frac: 0.20, side: -1, kind: 'fans', count: 10 },
    { frac: 0.312, side: 1, kind: 'fans', count: 12 },
    { frac: 0.44, side: -1, kind: 'fans', count: 12 },
    { frac: 0.60, side: 1, kind: 'fans', count: 10 },
    { frac: 0.85, side: -1, kind: 'fans', count: 10 },
    { frac: 0.10, side: 1, kind: 'billboard', label: 'VOLT DISTRICT', color: '#19d3ff' },
    { frac: 0.25, side: -1, kind: 'billboard', label: 'NEON CANYON', color: '#ff2e88' },
    { frac: 0.40, side: 1, kind: 'billboard', label: 'TOWER PLAZA', color: '#f2c94c' },
    { frac: 0.60, side: -1, kind: 'billboard', label: 'RAIL CROSSING', color: '#a6ff00' },
    { frac: 0.85, side: 1, kind: 'billboard', label: 'NIGHTFORGE', color: '#8b5cff' },
    { frac: 0.30, side: 1, kind: 'tower' },
    { frac: 0.44, side: 1, kind: 'tower' },
    { frac: 0.60, side: 1, kind: 'tower' },
    { frac: 0.80, side: -1, kind: 'tower' },
    { frac: 0.55, side: 1, kind: 'market' },
    { frac: 0.715, side: 0, kind: 'rail' },
    { frac: 0.50, side: -1, kind: 'building' },
    // v6 street scenery: shopfronts with awnings and lit signs, vendor stalls,
    // crosswalks, cycling traffic lights, banners strung across the street, a
    // plaza fountain, distance markers and sponsor barriers.
    { frac: 0.08, side: 1, kind: 'shopfront', color: '#ff2e88' },
    { frac: 0.36, side: -1, kind: 'shopfront', color: '#19d3ff' },
    { frac: 0.66, side: 1, kind: 'shopfront', color: '#f2c94c' },
    { frac: 0.88, side: -1, kind: 'shopfront', color: '#a6ff00' },
    { frac: 0.52, side: -1, kind: 'stall', color: '#ff7a00' },
    { frac: 0.20, side: 0, kind: 'crosswalk' },
    { frac: 0.80, side: 0, kind: 'crosswalk' },
    { frac: 0.24, side: 1, kind: 'trafficlight' },
    { frac: 0.62, side: -1, kind: 'trafficlight' },
    { frac: 0.34, side: 0, kind: 'banner', color: '#ff2e88' },
    { frac: 0.68, side: 0, kind: 'banner', color: '#19d3ff' },
    { frac: 0.50, side: -1, kind: 'fountain' },
    { frac: 0.33, side: 1, kind: 'marker', label: '1 KM' },
    { frac: 0.66, side: 1, kind: 'marker', label: '2 KM' },
    { frac: 0.05, side: -1, kind: 'barrier', color: '#a6ff00' },
    { frac: 0.58, side: -1, kind: 'barrier', color: '#ff2e88' },
  ],
};

export const VENUES = [HARBOUR, SUNSET, VOLT];

/** The venue by id; an unknown id falls back to the Harbour Loop. */
export function venueById(id) {
  return VENUES.find((v) => v.id === id) || HARBOUR;
}

/** Sector splits sit at one and two thirds of the lap. */
export const SECTOR_FRACS = [1 / 3, 2 / 3];

/**
 * The best-lap storage key for a venue. Harbour keeps the legacy key so the
 * existing best lap carries over; the new venues get their own keys.
 */
export function bestLapKeyFor(venueId) {
  return venueId === 'harbour' ? BEST_LAP_KEY : `${BEST_LAP_KEY}.${venueId}`;
}

/** Best sector splits live beside the best lap, as JSON { s1, s2 } in ms. */
export function bestSectorsKeyFor(venueId) {
  return `${bestLapKeyFor(venueId)}.sectors`;
}

/** The race variable renamed for the venue: rain at the Quay is a sea shower, wind
 * in the District funnels between the towers. The type and timing stay the same. */
export function flavorEvent(venue, event) {
  const flavor = venue.events[event.type] || venue.events.clear;
  return { ...event, name: flavor.name, short: flavor.short };
}

/** Is `dist` px along the lap inside the venue's fast feature zone (the sweep where
 * the Harbour Instinct trait and the wind gusts apply)? */
export function inFeatureZone(venue, track, dist) {
  const L = track.totalLength;
  const frac = ((dist % L) + L) % L / L;
  return venue.featureZone.some(([from, to]) => frac >= from && frac <= to);
}

/** The lateral offset (px from the centreline) for a dressing item on its side. */
export function dressingLateral(kind, side) {
  if (kind === 'grandstand') return side * (TRACK_WIDTH / 2 + 78);
  if (kind === 'fans') return side * (TRACK_WIDTH / 2 + 30);
  if (kind === 'billboard') return side * (TRACK_WIDTH / 2 + 110);
  if (kind === 'rail') return 0;
  if (kind === 'crosswalk' || kind === 'banner') return 0;
  if (kind === 'marker') return side * (TRACK_WIDTH / 2 + 64);
  if (kind === 'barrier') return side * (TRACK_WIDTH / 2 + 36);
  if (kind === 'trafficlight') return side * (TRACK_WIDTH / 2 + 118);
  if (kind === 'boat') return side * (TRACK_WIDTH / 2 + 210);
  return side * (TRACK_WIDTH / 2 + 150);
}

/** The zone colour at lap fraction `frac` (0..1) for a venue: the colour of the
 * zone the fraction falls in. The last zone covers the line itself. */
export function zoneColorAt(venue, frac) {
  const f = ((frac % 1) + 1) % 1;
  for (const zone of venue.zoneColors) {
    if (f >= zone.from && f < zone.to) return zone.color;
  }
  return venue.zoneColors[venue.zoneColors.length - 1].color;
}
