// The chase (tail) camera: a behind-the-car perspective view of the SAME race —
// same physics, AI, positions and items, only the rendering changes. Everything here
// is pure geometry over the track's own centreline data, so the mechanics tests can
// check it without a canvas: project a world point into screen space, build the road
// strips ahead of the player, list the roadside objects, and read the dashboard values.
//
// Projection: the camera sits behind the player car looking along its heading. For a
// world point, z is the distance ahead along the heading, x the lateral offset; the
// screen scale is focal / z, the screen y rises toward the horizon as z grows. A road
// strip is the quad between two centreline points d and d + step ahead of the player.

import { TOTAL_LAPS, TRACK_WIDTH } from './config.js';
import { pointAt, wrapDistance, wrappedDelta } from './track.js';

export const VIEW_TOP = 'top';
export const VIEW_CHASE = 'chase';

/** How far ahead the road is drawn, and the step between road strips. */
export const CHASE_DRAW_DIST = 1150;
export const CHASE_STEP = 40;
/** Focal length of the perspective projection (px) and the horizon line (screen px). */
export const CHASE_FOCAL = 300;
export const CHASE_HORIZON = 192;
/** Camera height above the road, in world px — sets how steeply the road climbs. */
export const CHASE_CAM_HEIGHT = 96;
/** Screen centre x for the chase view (the 960x540 canvas). */
export const CHASE_CENTER_X = 480;

/** Flip the camera view; the race underneath is untouched — only the rendering changes. */
export function toggleView(game) {
  game.view = game.view === VIEW_CHASE ? VIEW_TOP : VIEW_CHASE;
  return game.view;
}

/** Set the camera view explicitly (staging, tests). */
export function setView(game, view) {
  game.view = view === VIEW_CHASE ? VIEW_CHASE : VIEW_TOP;
  return game.view;
}

/**
 * Project a world point into chase-view screen space. Returns null when the point
 * is behind the camera plane (z too small), so a hairpin curving back never draws.
 */
export function projectChase(player, wx, wy, focal = CHASE_FOCAL, horizon = CHASE_HORIZON, camH = CHASE_CAM_HEIGHT, centerX = CHASE_CENTER_X) {
  const fx = Math.cos(player.angle);
  const fy = Math.sin(player.angle);
  const rx = -fy;
  const ry = fx;
  const dx = wx - player.x;
  const dy = wy - player.y;
  const z = dx * fx + dy * fy;
  if (z < 12) return null;
  const x = dx * rx + dy * ry;
  const scale = focal / z;
  return { sx: centerX + x * scale, sy: horizon + camH * scale, scale, z };
}

/**
 * One road strip: the quad between the centreline at `d` and `d + step` ahead of the
 * player, projected to screen space. Returns null when either end is behind the camera.
 * `halfW` is the road half-width in screen px at each end; `curv` the centreline
 * curvature there (the renderer kerbs the strip harder in corners).
 */
export function chaseStrip(track, player, d, step = CHASE_STEP) {
  const p0 = pointAt(track, player.progress + d);
  const p1 = pointAt(track, player.progress + d + step);
  const a = projectChase(player, p0.x, p0.y);
  const b = projectChase(player, p1.x, p1.y);
  if (!a || !b) return null;
  const halfW0 = (TRACK_WIDTH / 2) * a.scale;
  const halfW1 = (TRACK_WIDTH / 2) * b.scale;
  return {
    d,
    x0: a.sx, y0: a.sy, left0: a.sx - halfW0, right0: a.sx + halfW0, scale0: a.scale,
    x1: b.sx, y1: b.sy, left1: b.sx - halfW1, right1: b.sx + halfW1, scale1: b.scale,
    curv: p0.curv,
  };
}

/** Every road strip from the player's nose to the draw distance, near to far. */
export function chaseStrips(track, player, drawDist = CHASE_DRAW_DIST, step = CHASE_STEP) {
  const strips = [];
  for (let d = step; d <= drawDist; d += step) {
    const strip = chaseStrip(track, player, d, step);
    if (!strip) break;
    strips.push(strip);
  }
  return strips;
}

/** Rival cars ahead of the player within the draw distance, far to near (painter's order). */
export function chaseCarsAhead(game, maxDist = CHASE_DRAW_DIST) {
  const player = game.player;
  const L = game.track.totalLength;
  const list = [];
  for (const car of game.cars) {
    if (car === player) continue;
    const gap = wrappedDelta(player.progress, car.progress, L);
    if (gap <= 0 || gap > maxDist) continue;
    const proj = projectChase(player, car.x, car.y);
    if (!proj) continue;
    list.push({ car, gap, proj });
  }
  // Far first so nearer cars paint over them.
  list.sort((a, b) => b.gap - a.gap);
  return list;
}

/** Item boxes ahead of the player within the draw distance, far to near. */
export function chaseBoxesAhead(game, maxDist = CHASE_DRAW_DIST) {
  const player = game.player;
  const L = game.track.totalLength;
  const list = [];
  for (const box of game.systems.boxes) {
    if (!box.active) continue;
    const gap = wrappedDelta(player.progress, box.dist, L);
    if (gap <= 0 || gap > maxDist) continue;
    const proj = projectChase(player, box.x, box.y);
    if (!proj) continue;
    list.push({ box, gap, proj });
  }
  list.sort((a, b) => b.gap - a.gap);
  return list;
}

/** Oil slicks ahead of the player within the draw distance, far to near. */
export function chaseSlicksAhead(game, maxDist = CHASE_DRAW_DIST) {
  const player = game.player;
  const L = game.track.totalLength;
  const list = [];
  for (const slick of game.systems.oilSlicks) {
    // A slick keeps the lap distance where it was dropped (systems.js), so the gap
    // never needs a nearest-sample search.
    const gap = wrappedDelta(player.progress, slick.dist ?? 0, L);
    if (gap <= 0 || gap > maxDist) continue;
    const proj = projectChase(player, slick.x, slick.y);
    if (!proj) continue;
    list.push({ slick, gap, proj });
  }
  list.sort((a, b) => b.gap - a.gap);
  return list;
}

/** The nearest centreline sample to (x, y), brute-forced once for static dressing. */
function nearestSample(track, x, y) {
  let best = track.samples[0];
  let bestD2 = Infinity;
  for (const s of track.samples) {
    const dx = x - s.x;
    const dy = y - s.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = s;
    }
  }
  const dx = x - best.x;
  const dy = y - best.y;
  return { dist: best.dist, lateral: dx * best.nx + dy * best.ny };
}

// The track dressing the chase view places by the road, in the same spots the top-down
// renderer bakes them: the start gantry, six floodlight masts, five neon billboards,
// two dock cranes and three grandstands. `dist` is px along the lap, `lateral` px from
// the centreline (positive = left of the driving direction).
const BILLBOARDS = [
  { x: 1650, y: 1150, label: 'NEON HARBOR GP', color: '#19d3ff' },
  { x: 2430, y: 700, label: 'SCARLET UNION', color: '#ff2e88' },
  { x: 900, y: 240, label: 'VOLT FORGE', color: '#a6ff00' },
  { x: 250, y: 500, label: 'NIGHTFORGE', color: '#8b5cff' },
  { x: 2200, y: 1480, label: 'HARBOUR LIGHTS', color: '#f2c94c' },
];

/** Every roadside object for the chase view, derived from the track's own dressing. */
export function chaseObjects(track) {
  const L = track.totalLength;
  const objects = [{ dist: 0, lateral: 0, kind: 'gantry' }];
  for (let f = 0; f < 6; f += 1) {
    const dist = wrapDistance(track, L * (0.03 + f * 0.19));
    objects.push({ dist, lateral: (f % 2 === 0 ? 1 : -1) * (TRACK_WIDTH / 2 + 46), kind: 'floodlight' });
  }
  for (const b of BILLBOARDS) {
    const near = nearestSample(track, b.x, b.y);
    objects.push({ dist: near.dist, lateral: near.lateral, kind: 'billboard', label: b.label, color: b.color });
  }
  for (const [x, y] of [[330, 800], [330, 1130]]) {
    const near = nearestSample(track, x, y);
    objects.push({ dist: near.dist, lateral: near.lateral, kind: 'crane' });
  }
  for (const [x, y] of [[950, 1590], [1350, 268], [2360, 700]]) {
    const near = nearestSample(track, x, y);
    objects.push({ dist: near.dist, lateral: near.lateral, kind: 'grandstand' });
  }
  return objects;
}

/**
 * The dashboard's numbers, read straight off the live race — the single source the
 * chase dashboard and the top-down HUD both draw from, so the two views can never
 * disagree about speed, boost, lap or position.
 */
export function dashboardValues(game) {
  const p = game.player;
  const race = game.race;
  const speedRatio = Math.min(1, Math.max(0, p.speedKmh / 280));
  const gear = p.speedKmh < 1 ? 'N' : String(Math.min(6, 1 + Math.floor(p.speedKmh / 48)));
  const rpm = 0.3 + 0.7 * ((p.speedKmh % 48) / 48);
  const lapMs = race.started ? race.clockMs - p.lapStartMs : 0;
  const lastLapMs = p.lapTimesMs.length > 0 ? p.lapTimesMs[p.lapTimesMs.length - 1] : 0;
  const bestLapMs = p.bestLapMs || game.bestLapMs;
  const order = [...game.cars].sort((a, b) => a.position - b.position);
  return {
    speedKmh: p.speedKmh,
    speedRatio,
    boost: p.boost,
    boosting: p.boosting,
    braking: p.braking,
    drifting: p.drifting,
    gear,
    rpm,
    lap: Math.min(p.lapsDone + 1, TOTAL_LAPS),
    lapsTotal: TOTAL_LAPS,
    position: p.position,
    cars: game.cars.length,
    lapMs,
    lastLapMs,
    bestLapMs,
    skillActive: p.skillActive > 0,
    skillCd: p.skillCd,
    skillReady: p.skillCd <= 0 && p.skillActive <= 0,
    item: p.item,
    eventType: game.event.type,
    finished: p.finished,
    order,
  };
}
