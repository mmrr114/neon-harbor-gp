// The Harbour Loop: a closed circuit through a neon-dusk harbour district. The centreline
// is a closed Catmull-Rom spline through fourteen control points — a start/finish straight
// along the south quay, a tight hairpin up the east side, a fast top straight, a second
// hairpin in the north-west, and a long harbour-front sweep down the west side past the
// cranes and the water basin. Sampled every ~6 px so progress, curvature and the racing
// line are all cheap lookups; nothing here touches the screen.

import { TRACK_WIDTH } from './config.js';

/** Control points in driving order (world px, y down). The loop runs counter-clockwise:
 * the start line sits mid-way along the south straight — so the grid stands on straight
 * asphalt and a car holding the throttle goes straight down the straight — then a hairpin
 * climbs the east side, a fast top straight, a second hairpin in the north-west, and a
 * harbour-front sweep down the west side past the cranes. */
const CONTROL_POINTS = [
  [800, 1460], [1500, 1440], [1950, 1380],
  [2200, 1180], [2280, 880], [2150, 560], [1800, 380],
  [1300, 360], [850, 400], [520, 560], [430, 900],
  [480, 1200], [420, 1420],
];

const SAMPLE_SPACING = 6;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Build the sampled centreline once; every lookup after this is a binary search or a window.
 * `controlPoints` defaults to the Harbour Loop; each venue passes its own. */
export function buildTrack(controlPoints = CONTROL_POINTS) {
  const n = controlPoints.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = controlPoints[(i - 1 + n) % n];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % n];
    const p3 = controlPoints[(i + 2) % n];
    let len = 0;
    let prev = p1;
    for (let k = 1; k <= 16; k += 1) {
      const q = catmull(p0, p1, p2, p3, k / 16);
      len += Math.hypot(q[0] - prev[0], q[1] - prev[1]);
      prev = q;
    }
    const count = Math.max(2, Math.round(len / SAMPLE_SPACING));
    for (let k = 0; k < count; k += 1) {
      const q = catmull(p0, p1, p2, p3, k / count);
      raw.push({ x: q[0], y: q[1] });
    }
  }
  const pts = raw.filter((p, i) => i === 0 || Math.hypot(p.x - raw[i - 1].x, p.y - raw[i - 1].y) > 0.5);
  const m = pts.length;
  const dist = new Float64Array(m + 1);
  for (let i = 0; i < m; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % m];
    dist[i + 1] = dist[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const totalLength = dist[m];
  const angles = new Float64Array(m);
  for (let i = 0; i < m; i += 1) {
    const prev = pts[(i - 1 + m) % m];
    const next = pts[(i + 1) % m];
    angles[i] = Math.atan2(next.y - prev.y, next.x - prev.x);
  }
  const samples = pts.map((p, i) => {
    const tx = Math.cos(angles[i]);
    const ty = Math.sin(angles[i]);
    const dPrev = dist[i] - dist[(i - 1 + m) % m] + (i === 0 ? totalLength : 0);
    const dNext = dist[(i + 1) % m] - dist[i] + (i === m - 1 ? totalLength : 0);
    const curv = normAngle(angles[(i + 1) % m] - angles[(i - 1 + m) % m]) / Math.max(dPrev + dNext, 1);
    return { x: p.x, y: p.y, tx, ty, nx: -ty, ny: tx, dist: dist[i], curv };
  });
  return { samples, totalLength, width: TRACK_WIDTH, controlPoints };
}

/** Wrap a distance into [0, totalLength). */
export function wrapDistance(track, d) {
  const L = track.totalLength;
  let v = d % L;
  if (v < 0) v += L;
  return v;
}

/** The centreline point `d` px along the lap, with tangent, normal and curvature. */
export function pointAt(track, d) {
  const { samples, totalLength } = track;
  const m = samples.length;
  const w = wrapDistance(track, d);
  let lo = 0;
  let hi = m - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dist <= w) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % m];
  const span = (lo === m - 1 ? totalLength : b.dist) - a.dist;
  const t = span > 0 ? (w - a.dist) / span : 0;
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const tl = Math.hypot(tx, ty) || 1;
  return {
    x, y,
    angle: Math.atan2(ty / tl, tx / tl),
    nx: -ty / tl, ny: tx / tl,
    curv: a.curv + (b.curv - a.curv) * t,
    index: lo,
  };
}

/** Curvature (rad per px) `d` px along the lap. */
export function curvatureAt(track, d) {
  return pointAt(track, d).curv;
}

/**
 * The centreline sample nearest (x, y), searched in a window around `hint` (a car's last
 * sample index — cars move continuously, so the window never misses). Returns the along-lap
 * distance, the signed lateral offset (positive = left of driving direction) and the distance.
 */
export function nearestProgress(track, x, y, hint) {
  const { samples } = track;
  const m = samples.length;
  const WINDOW = 64;
  let best = -1;
  let bestD2 = Infinity;
  const h = Number.isInteger(hint) ? hint : 0;
  for (let k = -WINDOW; k <= WINDOW; k += 1) {
    const i = (((h + k) % m) + m) % m;
    const s = samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const s = samples[best];
  const dx = x - s.x;
  const dy = y - s.y;
  return {
    index: best,
    along: s.dist + dx * s.tx + dy * s.ty,
    lateral: dx * s.nx + dy * s.ny,
    distance: Math.sqrt(bestD2),
  };
}

/** Signed lap-distance change between two along values, wrapped to (-L/2, L/2]. */
export function wrappedDelta(a, b, totalLength) {
  let d = (b - a) % totalLength;
  if (d > totalLength / 2) d -= totalLength;
  else if (d <= -totalLength / 2) d += totalLength;
  return d;
}

/** The largest |curvature| between `from` and `to` px along the lap (a window, so a sharp apex counts even when the samples around it are gentle). */
export function curvatureMax(track, from, to) {
  const { samples, totalLength } = track;
  let best = 0;
  const start = wrapDistance(track, from);
  const span = to - from;
  const step = Math.max(1, Math.floor(samples.length / 400));
  for (let d = 0; d <= span; d += step * (totalLength / samples.length)) {
    const s = pointAt(track, start + d);
    const c = Math.abs(s.curv);
    if (c > best) best = c;
  }
  return best;
}
