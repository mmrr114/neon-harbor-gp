// Automated checks for the racing rules, run with `node --test game/tests/`.
// Pure logic only: track, physics, AI and race — no browser, no canvas.

import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, TOTAL_LAPS } from '../src/config.js';
import { buildTrack, pointAt, wrappedDelta } from '../src/track.js';
import { createCar, stepCar } from '../src/physics.js';
import { createDriver, driveAI } from '../src/ai.js';
import { createRace, startRace, updateRace, computePositions, teleportCarToDistance } from '../src/race.js';
import { autopilotInput, createGame, resetGame, stepGame } from '../src/game.js';
import { createRandom } from '../src/random.js';
import { CIRCUIT, DRIVERS, LEAGUE, QUEENS, TEAMS, teamOf } from '../src/world.js';

const FULL_THROTTLE = { throttle: true, brake: false, steer: 0, handbrake: false, boost: false };

/** Place a car at `dist` px along the lap, facing the driving direction, at 400 px/s. */
function placeCar(track, car, dist, speed = 400) {
  const p = pointAt(track, dist);
  car.x = p.x;
  car.y = p.y;
  car.angle = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  car.nearestIndex = p.index;
  car.progress = dist;
  car.totalDist = dist;
}

/** Move a car to `dist` px along the lap without touching its lap bookkeeping, so the
 * race rules see the movement as a real delta (teleporting with placeCar would hide it). */
function moveCar(track, car, dist, speed = 400) {
  const p = pointAt(track, dist);
  car.x = p.x;
  car.y = p.y;
  car.angle = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  car.nearestIndex = p.index;
}

/** Move a car facing against the driving direction and driving forwards: wrong-way. */
function moveCarReversed(track, car, dist, speed = 400) {
  const p = pointAt(track, dist);
  car.x = p.x;
  car.y = p.y;
  car.angle = p.angle + Math.PI;
  car.vx = Math.cos(car.angle) * speed;
  car.vy = Math.sin(car.angle) * speed;
  car.nearestIndex = p.index;
}

/** Place a car facing against the driving direction and driving forwards: wrong-way. */
function placeCarReversed(track, car, dist, speed = 400) {
  const p = pointAt(track, dist);
  car.x = p.x;
  car.y = p.y;
  car.angle = p.angle + Math.PI;
  car.vx = Math.cos(car.angle) * speed;
  car.vy = Math.sin(car.angle) * speed;
  car.nearestIndex = p.index;
  car.progress = dist;
  car.totalDist = dist;
}

/** A straight stretch of track (low curvature for the next ~800 px) for speed comparisons. */
function findStraight(track) {
  for (let i = 0; i < track.samples.length; i += 1) {
    let ok = true;
    for (let k = 0; k < 140; k += 1) {
      if (Math.abs(track.samples[(i + k) % track.samples.length].curv) > 0.0008) {
        ok = false;
        break;
      }
    }
    if (ok) return track.samples[i].dist;
  }
  throw new Error('no straight stretch found');
}

test('track: closed loop, sane length, pointAt wraps', () => {
  const track = buildTrack();
  assert.ok(track.totalLength > 4000, `lap length ${track.totalLength}`);
  assert.ok(track.totalLength < 12000, `lap length ${track.totalLength}`);
  const a = pointAt(track, 0);
  const b = pointAt(track, track.totalLength);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1, 'start meets end');
  const c = pointAt(track, -50);
  const d = pointAt(track, track.totalLength - 50);
  assert.ok(Math.hypot(c.x - d.x, c.y - d.y) < 1, 'negative distance wraps');
  for (const s of track.samples) assert.ok(Number.isFinite(s.curv), 'curvature finite');
});

test('race: a lap counts only across the line in the driving direction', () => {
  const game = createGame(1);
  resetGame(game);
  const { track, race, player } = game;
  const L = track.totalLength;
  // Drive forward across the line: lap 1 starts, no lap banked yet.
  placeCar(track, player, -10);
  player.totalDist = -10;
  player.progress = -10;
  moveCar(track, player, 10);
  updateRace(race, 0.05);
  assert.equal(player.lapsDone, 0);
  assert.equal(player.lapTimesMs.length, 0);
  // Reverse back across the line, facing against the driving direction and driving
  // forwards: still no lap, and the wrong-way flag rises.
  for (let d = 10; d >= -120; d -= 20) {
    moveCarReversed(track, player, d);
    updateRace(race, 0.05);
  }
  assert.equal(player.lapsDone, 0);
  assert.equal(player.lapTimesMs.length, 0);
  assert.ok(player.wrongWayTime > 0.2, `wrong-way time ${player.wrongWayTime}`);
  // Drive forward across a full lap: exactly one lap banked, with a real time.
  for (let d = -100; d <= L + 60; d += 40) {
    moveCar(track, player, d, 400);
    updateRace(race, 0.05);
  }
  assert.equal(player.lapsDone, 1);
  assert.equal(player.lapTimesMs.length, 1);
  assert.ok(player.lapTimesMs[0] > 0, 'lap time recorded');
  // Cross the same line backwards and forwards again: no double count.
  for (let d = L + 10; d >= L - 100; d -= 20) {
    moveCarReversed(track, player, d);
    updateRace(race, 0.05);
  }
  for (let d = L - 100; d <= L + 10; d += 40) {
    moveCar(track, player, d, 400);
    updateRace(race, 0.05);
  }
  assert.equal(player.lapsDone, 1);
  assert.equal(player.lapTimesMs.length, 1);
});

test('race: positions order by progress, finished cars first', () => {
  const game = createGame(2);
  resetGame(game);
  const { race, cars } = game;
  const dists = [500, 1200, 1200, 0, -100, 200, 800, 300];
  cars.forEach((car, i) => {
    car.totalDist = dists[i];
    car.finished = false;
    car.finishTimeMs = 0;
  });
  cars[2].finished = true;
  cars[2].finishTimeMs = 90000;
  cars[3].finished = true;
  cars[3].finishTimeMs = 80000;
  const order = computePositions(race);
  assert.equal(order[0], cars[3], 'earliest finisher first');
  assert.equal(order[1], cars[2], 'later finisher second');
  assert.equal(order[2], cars[1], 'further along first of the rest');
  assert.equal(cars[3].position, 1);
  assert.equal(cars[0].position, 5);
  assert.equal(cars[4].position, 8);
});

test('race: lap timing follows the clock', () => {
  const game = createGame(3);
  resetGame(game);
  const { track, race, player } = game;
  const L = track.totalLength;
  placeCar(track, player, -10);
  player.totalDist = -10;
  player.progress = -10;
  updateRace(race, 0.05);
  placeCar(track, player, 10);
  updateRace(race, 0.05);
  // Two seconds of racing, then cross the lap line.
  for (let i = 0; i < 40; i += 1) updateRace(race, 0.05);
  placeCar(track, player, L + 10);
  updateRace(race, 0.05);
  assert.equal(player.lapTimesMs.length, 1);
  assert.ok(player.lapTimesMs[0] >= 1950 && player.lapTimesMs[0] <= 2150, `lap time ${player.lapTimesMs[0]}`);
});

test('physics: drifting fills the boost meter and boost raises top speed', () => {
  const track = buildTrack();
  const p = pointAt(track, 500);
  const car = createCar(0, p.x, p.y, p.angle);
  car.nearestIndex = p.index;
  car.progress = 500;
  // Get up to speed.
  for (let i = 0; i < 120; i += 1) stepCar(car, FULL_THROTTLE, STEP, track);
  const speedBefore = Math.hypot(car.vx, car.vy);
  assert.ok(speedBefore > 300, `up to speed: ${speedBefore}`);
  const boostBefore = car.boost;
  // Drift for a second: handbrake + steering.
  for (let i = 0; i < 60; i += 1) {
    stepCar(car, { throttle: true, brake: false, steer: 1, handbrake: true, boost: false }, STEP, track);
  }
  assert.ok(car.boost > boostBefore + 0.2, `boost filled ${boostBefore.toFixed(2)} -> ${car.boost.toFixed(2)}`);
  // Boost vs no boost from the same state: compare peak speeds, since the meter runs dry.
  const plain = createCar(0, p.x, p.y, p.angle);
  plain.nearestIndex = p.index;
  plain.progress = 500;
  plain.vx = car.vx;
  plain.vy = car.vy;
  const boosted = createCar(0, p.x, p.y, p.angle);
  boosted.nearestIndex = p.index;
  boosted.progress = 500;
  boosted.vx = car.vx;
  boosted.vy = car.vy;
  boosted.boost = 1;
  let maxPlain = 0;
  let maxBoost = 0;
  for (let i = 0; i < 120; i += 1) {
    stepCar(plain, FULL_THROTTLE, STEP, track);
    stepCar(boosted, { ...FULL_THROTTLE, boost: true }, STEP, track);
    maxPlain = Math.max(maxPlain, Math.hypot(plain.vx, plain.vy));
    maxBoost = Math.max(maxBoost, Math.hypot(boosted.vx, boosted.vy));
  }
  assert.ok(maxBoost > maxPlain + 40, `boost peak ${maxBoost.toFixed(0)} vs plain peak ${maxPlain.toFixed(0)}`);
  assert.ok(boosted.boost < 1, 'boost drains while used');
});

test('physics: off-track running is much slower than on-track', () => {
  const track = buildTrack();
  const straight = findStraight(track);
  const p = pointAt(track, straight);
  const onTrack = createCar(0, p.x, p.y, p.angle);
  onTrack.nearestIndex = p.index;
  onTrack.progress = straight;
  const offTrack = createCar(0, p.x + p.nx * 200, p.y + p.ny * 200, p.angle);
  offTrack.nearestIndex = p.index;
  offTrack.progress = straight;
  for (let i = 0; i < 90; i += 1) {
    stepCar(onTrack, FULL_THROTTLE, STEP, track);
    stepCar(offTrack, FULL_THROTTLE, STEP, track);
  }
  const vOn = Math.hypot(onTrack.vx, onTrack.vy);
  const vOff = Math.hypot(offTrack.vx, offTrack.vy);
  assert.ok(offTrack.offTrack, 'the offset car is off the asphalt');
  assert.ok(!onTrack.offTrack, 'the centred car is on the asphalt');
  assert.ok(vOff < vOn * 0.6, `off-track ${vOff.toFixed(0)} vs on-track ${vOn.toFixed(0)}`);
});

test('ai: every car completes a lap, and the player can finish the race', () => {
  const game = createGame(7);
  resetGame(game);
  const { race, cars } = game;
  let steps = 0;
  const lapCap = Math.round(150 / STEP);
  while (steps < lapCap && cars.some((c) => c.lapsDone < 1)) {
    stepGame(game, autopilotInput(game, 0), STEP);
    steps += 1;
  }
  for (const car of cars) {
    assert.ok(car.lapsDone >= 1, `car ${car.liveryIndex} lapsDone ${car.lapsDone} after ${steps} steps`);
  }
  const finishCap = Math.round(240 / STEP);
  while (steps < finishCap && !race.over) {
    stepGame(game, autopilotInput(game, 0), STEP);
    steps += 1;
  }
  assert.ok(race.over, `race did not finish in ${steps * STEP}s`);
  assert.ok(game.player.finished, 'player finished');
  assert.equal(race.results.length, 8, 'eight standings');
  assert.ok(game.player.lapTimesMs.length === TOTAL_LAPS, 'three lap times');
  assert.ok(game.player.bestLapMs > 0, 'best lap recorded');
});

test('ai: a driver steers toward the racing line and brakes for hairpins', () => {
  const track = buildTrack();
  const rng = createRandom(11);
  const p = pointAt(track, 500);
  const car = createCar(1, p.x + p.nx * 60, p.y + p.ny * 60, p.angle);
  car.nearestIndex = p.index;
  car.progress = 500;
  car.totalDist = 500;
  const driver = createDriver(car, 1.0, rng);
  const input = driveAI(driver, track, 500);
  assert.ok(input.throttle, 'throttles on a straight');
  assert.ok(Math.abs(input.steer) > 0, 'steers back toward the line');
  // Park the car just before the sharpest corner on the lap at speed: the driver must brake.
  let hairpin = 0;
  let hairpinCurv = 0;
  for (let i = 0; i < track.samples.length; i += 1) {
    const s = track.samples[i];
    if (s.dist > 500 && Math.abs(s.curv) > hairpinCurv) {
      hairpinCurv = Math.abs(s.curv);
      hairpin = s.dist;
    }
  }
  assert.ok(hairpinCurv > 0.004, `sharpest corner curv ${hairpinCurv}`);
  const hp = pointAt(track, hairpin - 260);
  car.x = hp.x;
  car.y = hp.y;
  car.angle = hp.angle;
  car.vx = Math.cos(hp.angle) * 520;
  car.vy = Math.sin(hp.angle) * 520;
  car.nearestIndex = hp.index;
  car.progress = hairpin - 260;
  car.totalDist = hairpin - 260;
  const hairpinInput = driveAI(driver, track, hairpin - 260);
  assert.ok(hairpinInput.brake, 'brakes for the hairpin');
});

test('track: wrappedDelta handles the start-line seam', () => {
  const L = 6000;
  assert.equal(wrappedDelta(L - 10, 20, L), 30);
  assert.equal(wrappedDelta(20, L - 10, L), -30);
  assert.equal(wrappedDelta(100, 150, L), 50);
});

test('race: teleporting near the finish sets up a real finish', () => {  const game = createGame(5);
  resetGame(game);
  const { track, race, player } = game;
  teleportCarToDistance(race, player, track.totalLength * TOTAL_LAPS - 60);
  assert.equal(player.lapsDone, TOTAL_LAPS - 1);
  for (let i = 0; i < 120 && !race.over; i += 1) {
    stepGame(game, autopilotInput(game, 0), STEP);
  }
  assert.ok(player.finished, 'teleported player finishes');
  assert.ok(race.over, 'race ends when the player finishes');
});

test('world: four teams of two drivers cover all eight liveries', () => {
  assert.equal(TEAMS.length, 4, 'four teams');
  const covered = TEAMS.flatMap((t) => t.drivers).sort((a, b) => a - b);
  assert.deepEqual(covered, [0, 1, 2, 3, 4, 5, 6, 7], 'every livery index belongs to exactly one team');
  assert.equal(DRIVERS.length, 8, 'eight drivers');
  const numbers = DRIVERS.map((d) => d.number);
  assert.equal(new Set(numbers).size, 8, 'driver numbers are unique');
  for (let i = 0; i < 8; i += 1) {
    const d = DRIVERS[i];
    assert.ok(teamOf(i), `driver ${i} has a team`);
    assert.equal(teamOf(i).id, d.team, `driver ${i} team matches`);
    assert.ok(d.rival >= 0 && d.rival < 8 && d.rival !== i, `driver ${i} has a real rival`);
    assert.ok(d.epithet.length > 0 && d.bio.length > 0, `driver ${i} has epithet and bio`);
  }
  assert.ok(LEAGUE.name.length > 0 && LEAGUE.history.length >= 2, 'league has a name and history');
  assert.ok(CIRCUIT.corners.length >= 3, 'circuit has named corners');
});

test('world: the Harbour Lights are four named adults with distinct roles', () => {
  assert.equal(QUEENS.length, 4, 'four race queens');
  const roles = QUEENS.map((q) => q.role);
  assert.equal(new Set(roles).size, 4, 'roles are distinct');
  const names = QUEENS.map((q) => q.name);
  assert.equal(new Set(names).size, 4, 'names are distinct');
  for (const q of QUEENS) {
    assert.ok(q.age >= 18, `${q.name} is an adult (age ${q.age})`);
    assert.ok(q.personality.length > 0 && q.bio.length > 0, `${q.name} has a profile`);
    assert.ok(['flag', 'trophy', 'wreath', 'parasol'].includes(q.accessory), `${q.name} has a ceremony accessory`);
  }
  assert.ok(QUEENS.some((q) => q.role.startsWith('Captain')), 'the team has a named captain');
});
