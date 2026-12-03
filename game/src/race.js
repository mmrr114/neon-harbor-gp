// Race rules: lap counting, timing, positions and standings. A lap counts only when a car
// crosses the start/finish line in the driving direction; crossing it backwards, or cutting
// across the infield, moves no lap — progress is re-derived from the car's position every
// step, so it cannot be faked. Positions come from total lap distance, so a car a lap down
// can never outrank one ahead of it. All times are milliseconds.

import { TOTAL_LAPS } from './config.js';
import { nearestProgress, pointAt, wrappedDelta } from './track.js';

export function createRace(track, cars) {
  return {
    track,
    cars,
    clockMs: 0,
    started: false,
    over: false,
    results: null,
  };
}

/** Put every car on its grid slot (staggered, behind the line) and reset the clock. */
export function startRace(race) {
  const { track, cars } = race;
  race.clockMs = 0;
  race.started = true;
  race.over = false;
  race.results = null;
  cars.forEach((car, i) => {
    // The player starts at the back of the grid (slot 7) and fights through the field;
    // the rivals take slots 0-6 in order.
    const slot = i === 0 ? cars.length - 1 : i - 1;
    const back = 30 + Math.floor(slot / 2) * 52;
    const side = slot % 2 === 0 ? -34 : 34;
    const p = pointAt(track, -back);
    car.x = p.x + p.nx * side;
    car.y = p.y + p.ny * side;
    car.angle = p.angle;
    car.vx = 0;
    car.vy = 0;
    car.boost = 0.5;
    // Per-step display state lives on the car and is only rewritten by stepCar, so
    // a reset must zero it too — otherwise the countdown dashboard shows the last
    // race's speed and gear while the cars sit still on the grid.
    car.speedKmh = 0;
    car.drifting = false;
    car.boosting = false;
    car.braking = false;
    car.offTrack = false;
    car.lateral = 0;
    car.nearestIndex = p.index;
    car.progress = -back;
    car.totalDist = -back;
    car.lapsDone = 0;
    car.nextCrossing = 0;
    car.lapStartMs = 0;
    car.lapTimesMs = [];
    car.bestLapMs = 0;
    car.wrongWayTime = 0;
    car.finished = false;
    car.finishTimeMs = 0;
  });
}

/**
 * Teleport `car` to `dist` px along the lap (used by the staged end shot and the self-test
 * to jump a car near the finish). All lap bookkeeping is reset to match the new spot.
 */
export function teleportCarToDistance(race, car, dist) {
  const p = pointAt(race.track, dist);
  car.x = p.x;
  car.y = p.y;
  car.angle = p.angle;
  car.vx = Math.cos(p.angle) * 300;
  car.vy = Math.sin(p.angle) * 300;
  car.nearestIndex = p.index;
  car.progress = dist;
  car.totalDist = dist;
  const L = race.track.totalLength;
  car.lapsDone = Math.max(0, Math.floor(dist / L));
  car.nextCrossing = (car.lapsDone + 1) * L;
  car.lapStartMs = race.clockMs - 80000;
  car.wrongWayTime = 0;
}

/** Advance the clock, unwrap each car's progress, count laps and watch for wrong-way driving. */
export function updateRace(race, dt) {
  if (!race.started || race.over) return;
  race.clockMs += dt * 1000;
  const L = race.track.totalLength;
  for (const car of race.cars) {
    if (car.finished) continue;
    const near = nearestProgress(race.track, car.x, car.y, car.nearestIndex);
    car.nearestIndex = near.index;
    const delta = wrappedDelta(car.progress, near.along, L);
    car.totalDist += delta;
    car.progress = near.along;
    const vF = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
    if (delta < -0.5 && vF > 60) car.wrongWayTime += dt;
    else car.wrongWayTime = Math.max(0, car.wrongWayTime - dt * 2);
    // Lap crossings sit at 0, L, 2L, 3L. Crossing 0 starts lap 1; crossing kL finishes
    // lap k. A car that reverses over the line never crosses: totalDist only grows while
    // driving forwards, and nextCrossing only ever moves up.
    while (car.totalDist >= car.nextCrossing) {
      const crossed = car.nextCrossing;
      car.nextCrossing += L;
      if (crossed === 0) {
        car.lapStartMs = race.clockMs;
      } else {
        const lapMs = race.clockMs - car.lapStartMs;
        car.lapTimesMs.push(lapMs);
        if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
        car.lapStartMs = race.clockMs;
        car.lapsDone += 1;
        if (car.lapsDone >= TOTAL_LAPS) {
          car.finished = true;
          car.finishTimeMs = race.clockMs;
        }
      }
    }
  }
  if (race.cars[0].finished) {
    race.over = true;
    race.results = computeResults(race);
  }
}

/** Live positions: finished cars first by finish time, the rest by total lap distance. */
export function computePositions(race) {
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalDist - a.totalDist;
  });
  order.forEach((car, i) => {
    car.position = i + 1;
  });
  return order;
}

/** Final standings. Cars still racing get a projected finish time from their average speed. */
export function computeResults(race) {
  const order = computePositions(race);
  return order.map((car) => {
    let timeMs = car.finishTimeMs;
    let projected = false;
    if (!car.finished) {
      const remaining = TOTAL_LAPS * race.track.totalLength - car.totalDist;
      const avgSpeed = Math.max(120, car.totalDist / Math.max(race.clockMs / 1000, 1));
      timeMs = race.clockMs + (remaining / avgSpeed) * 1000;
      projected = true;
    }
    return { car, timeMs, projected };
  });
}

export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export function formatClock(ms) {
  if (!ms || ms <= 0) return '0:00.000';
  return formatTime(ms);
}
