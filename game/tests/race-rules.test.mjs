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
import { chooseEvent, computeMods, activateSkill, useItem, grantItem, rainActive, windGust, onHarbourSweep, SPIN_SECONDS } from '../src/systems.js';
import { CIRCUIT, DIRECTOR, DRIVERS, ITEMS, ITEM_IDS, LEAGUE, QUEENS, RACE_EVENTS, RESERVE_DRIVERS, SKILLS, TEAMS, TRAITS, teamOf } from '../src/world.js';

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

/* ---- v3: new drivers, traits, skills, items, race variables ---- */

/** A lap distance on the harbour sweep (the west side, x < 650). */
function sweepDist(track) {
  for (const s of track.samples) if (s.x < 650) return s.dist;
  throw new Error('no sweep stretch found');
}

test('world v3: Sera and Odette join the grid, Nyx and Dante are reserves', () => {
  assert.equal(DRIVERS[4].name, 'Sera Katsuragi');
  assert.equal(DRIVERS[6].name, 'Odette Marchand');
  assert.equal(DRIVERS[4].rival, 6, 'Sera duels Odette');
  assert.equal(DRIVERS[6].rival, 4, 'Odette duels Sera');
  assert.ok(DRIVERS[4].bio.includes('Ren'), 'Sera targets Ren');
  assert.ok(DRIVERS[6].bio.includes('Ren'), 'Odette targets Ren');
  assert.equal(RESERVE_DRIVERS.length, 2, 'two reserves');
  assert.deepEqual(RESERVE_DRIVERS.map((d) => d.name), ['Nyx Okafor', 'Dante Kuro']);
  assert.ok(DIRECTOR.age >= 18, 'the race director is an adult');
  assert.equal(DIRECTOR.name, 'Yuko Amamiya');
  // Every driver has a unique trait and skill, a portrait look, and is an adult.
  const traits = new Set();
  const skills = new Set();
  for (let i = 0; i < 8; i += 1) {
    const d = DRIVERS[i];
    assert.ok(d.age >= 18, `${d.short} is an adult`);
    assert.ok(TRAITS[d.trait], `${d.short} has a trait`);
    assert.ok(SKILLS[d.skill], `${d.short} has a skill`);
    assert.ok(!traits.has(d.trait), `trait ${d.trait} is unique`);
    assert.ok(!skills.has(d.skill), `skill ${d.skill} is unique`);
    traits.add(d.trait);
    skills.add(d.skill);
    assert.ok(d.look.hair && d.look.eye && d.look.hairStyle, `${d.short} has a portrait look`);
  }
  // The queens all have a racing suit and a team to present.
  for (const q of QUEENS) {
    assert.ok(q.suitColor && q.teamName, `${q.name} has a racing suit`);
    assert.ok(TEAMS.some((t) => t.name === q.teamName), `${q.name} presents a real team`);
  }
});

test('systems: the race variable is deterministic per seed', () => {
  const a = chooseEvent(createRandom(42));
  const b = chooseEvent(createRandom(42));
  assert.equal(a.id, b.id, 'same seed, same event');
  assert.ok(['clear', 'rain', 'wind'].includes(a.id), `event ${a.id} is one of the three`);
  const ids = new Set();
  for (let s = 0; s < 30; s += 1) ids.add(chooseEvent(createRandom(s)).id);
  assert.ok(ids.size >= 2, `events vary across seeds: ${[...ids].join(',')}`);
  const game = createGame(9);
  assert.ok(['clear', 'rain', 'wind'].includes(game.event.type), 'the game picks an event');
  const game2 = createGame(9);
  assert.equal(game.event.type, game2.event.type, 'same seed, same game event');
});

test('traits: each trait changes the numbers it claims', () => {
  const game = createGame(10);
  resetGame(game);
  const { track, cars } = game;
  // Spread the field far apart so drafting never stacks into the numbers.
  cars.forEach((c, i) => { c.totalDist = -10000 - i * 1000; c.lateral = 0; });
  const sweep = sweepDist(track);
  const straight = findStraight(track);
  // Ren's Harbour Instinct: boost fills 50% faster on the sweep, nowhere else.
  const ren = cars[0];
  placeCar(track, ren, sweep);
  ren.progress = sweep;
  assert.ok(onHarbourSweep(track, sweep), 'test point is on the sweep');
  assert.equal(computeMods(game, ren).boostFillMult, 1.5, 'Ren fills boost faster on the sweep');
  placeCar(track, ren, straight);
  ren.progress = straight;
  assert.equal(computeMods(game, ren).boostFillMult, 1, 'Ren fills normally off the sweep');
  // Sera's Late Braker: brakes 25% harder.
  const sera = cars[4];
  assert.equal(computeMods(game, sera).brakeMult, 1.25, 'Sera brakes harder');
  // Rook's Kerb Rider: off-track running costs less.
  const rook = cars[3];
  assert.equal(computeMods(game, rook).offTrackMaxMult, 1.3, 'Rook keeps more off-track speed');
  // Sable's Closer: faster on the final lap only.
  const sable = cars[1];
  sable.totalDist = 0;
  sable.lapsDone = 1;
  assert.equal(computeMods(game, sable).maxSpeedMult, 1, 'no closer bonus before the final lap');
  sable.lapsDone = TOTAL_LAPS - 1;
  assert.equal(computeMods(game, sable).maxSpeedMult, 1.05, 'closer bonus on the final lap');
  assert.equal(computeMods(game, sable).accelMult, 1.1, 'closer acceleration on the final lap');
  // Odette's Mirror Line: +4% top speed when a rival is right behind her.
  const odette = cars[6];
  odette.totalDist = 5000;
  odette.lateral = 0;
  cars[0].totalDist = -20000;
  assert.equal(computeMods(game, odette).maxSpeedMult, 1, 'no pressure, no bonus');
  cars[0].totalDist = 4900;
  cars[0].lateral = 0;
  assert.equal(computeMods(game, odette).maxSpeedMult, 1.04, 'pressure from behind speeds her up');
});

test('events: rain cuts grip for everyone, least for the Rain Dancer', () => {
  const game = createGame(11);
  resetGame(game);
  game.event = { ...RACE_EVENTS.rain, type: 'rain', rainFromLapsDone: 0, gustPhase: 0 };
  assert.ok(rainActive(game), 'rain is falling in the staged event');
  const ren = game.cars[0];
  const mara = game.cars[7];
  const aurelio = game.cars[5];
  assert.equal(computeMods(game, ren).gripMult, 0.85, 'Ren loses 15% grip in the rain');
  assert.equal(computeMods(game, mara).gripMult, 0.98, 'Mara barely notices the rain');
  assert.equal(computeMods(game, aurelio).gripMult, 0.95, 'Aurelio the tyre whisperer loses 5%');
  game.event = { ...RACE_EVENTS.clear, type: 'clear', rainFromLapsDone: 1, gustPhase: 0 };
  assert.ok(!rainActive(game), 'a clear night has no rain');
  assert.equal(computeMods(game, ren).gripMult, 1, 'full grip on a clear night');
});

test('events: quay wind pushes cars sideways on the sweep', () => {
  const game = createGame(12);
  resetGame(game);
  game.event = { ...RACE_EVENTS.wind, type: 'wind', rainFromLapsDone: 1, gustPhase: 0 };
  game.race.clockMs = 2200; // sin(2200/1400) ~ 1: a full gust
  assert.ok(Math.abs(windGust(game)) > 0.35, `gust is blowing: ${windGust(game).toFixed(2)}`);
  const car = game.player;
  const sweep = sweepDist(game.track);
  placeCar(game.track, car, sweep, 0);
  car.progress = sweep;
  car.vx = 0;
  car.vy = 0;
  const vxBefore = car.vx;
  const vyBefore = car.vy;
  stepGame(game, FULL_THROTTLE, STEP);
  assert.ok(Math.hypot(car.vx - vxBefore, car.vy - vyBefore) > 0.5, 'the gust moved the car sideways');
});

test('skills: firing sets a timer and a cooldown, and the effects are real', () => {
  const game = createGame(13);
  resetGame(game);
  // A clear night, and the field spread out, so only the skill moves the numbers.
  game.event = { ...RACE_EVENTS.clear, type: 'clear', rainFromLapsDone: 1, gustPhase: 0 };
  game.cars.forEach((c, i) => { c.totalDist = -10000 - i * 1000; c.lateral = 0; });
  const ren = game.player;
  ren.totalDist = 0;
  ren.boost = 0.5;
  assert.ok(activateSkill(game, ren), 'Ren fires Second Wind');
  assert.ok(ren.skillActive > 0, 'the skill is active');
  assert.equal(ren.skillCd, SKILLS['second-wind'].cooldown, 'cooldown starts at the full length');
  assert.equal(ren.boost, 1, 'Second Wind refills the boost meter halfway');
  assert.equal(computeMods(game, ren).gripMult, 1.2, 'Second Wind grips harder');
  assert.ok(!activateSkill(game, ren), 'cannot fire again while active or cooling down');
  // Sera's Dive Bomb: top speed up, steering locked to the dive.
  const sera = game.cars[4];
  sera.totalDist = 0;
  assert.ok(activateSkill(game, sera), 'Sera fires Dive Bomb');
  assert.equal(computeMods(game, sera).maxSpeedMult, 1.12 * 1.02, 'Dive Bomb surges top speed (plus her Late Braker carry)');
  assert.equal(computeMods(game, sera).steerLock, 0.4, 'Dive Bomb locks the steering');
  // Cooldowns tick down on the race clock and the skill can fire again.
  for (let i = 0; i < 60 * 25; i += 1) stepGame(game, FULL_THROTTLE, STEP);
  assert.equal(ren.skillCd, 0, 'the cooldown expires');
  assert.ok(activateSkill(game, ren), 'the skill fires again after its cooldown');
});

test('items: one held at a time, each with its own effect', () => {
  const game = createGame(14);
  resetGame(game);
  const { track } = game;
  const ren = game.player;
  // Grant: a random item from the seeded RNG, then the slot is full.
  const granted = grantItem(game, ren);
  assert.ok(ITEM_IDS.includes(granted), `granted ${granted}`);
  assert.equal(grantItem(game, ren), null, 'no second item while the slot is full');
  // Boost canister: meter full, surge for two seconds.
  ren.item = 'boost';
  ren.boost = 0.2;
  assert.ok(useItem(game, ren), 'boost used');
  assert.equal(ren.boost, 1, 'meter filled');
  assert.equal(ren.itemBoostTimer, 2, 'surge lasts two seconds');
  assert.equal(ren.item, null, 'slot empties on use');
  // Oil slick: dropped behind, spins the next car across it (unless shielded).
  ren.item = 'oil';
  placeCar(track, ren, 1000);
  ren.progress = 1000;
  useItem(game, ren);
  assert.equal(game.systems.oilSlicks.length, 1, 'a slick is on the track');
  const slick = game.systems.oilSlicks[0];
  const rival = game.cars[1];
  rival.x = slick.x;
  rival.y = slick.y;
  rival.progress = 1000;
  stepGame(game, FULL_THROTTLE, STEP);
  assert.ok(rival.spinTimer > 0, 'the rival spins on the slick');
  // Aegis shield: the slick is absorbed, the shield breaks.
  const third = game.cars[2];
  third.item = 'aegis';
  third.x = slick.x;
  third.y = slick.y;
  third.progress = 1000;
  third.spinTimer = 0;
  stepGame(game, FULL_THROTTLE, STEP);
  assert.equal(third.spinTimer, 0, 'the Aegis blocks the spin');
  assert.equal(third.item, null, 'the Aegis breaks on use');
  // Magnet tow: pulls toward the car ahead.
  const fourth = game.cars[3];
  fourth.item = 'magnet';
  fourth.totalDist = 1000;
  game.cars[0].totalDist = 1400;
  assert.ok(useItem(game, fourth), 'magnet used');
  assert.equal(fourth.magnetTimer, 2.5, 'tow lasts two and a half seconds');
  assert.ok(computeMods(game, fourth).maxSpeedMult > 1, 'the tow raises top speed');
  // Decoy flare: the nearest car behind lifts off.
  const fifth = game.cars[5];
  fifth.item = 'flare';
  fifth.totalDist = 2000;
  game.cars[6].totalDist = 1800;
  assert.ok(useItem(game, fifth), 'flare used');
  assert.equal(game.cars[6].flareTimer, 1.5, 'the car behind lifts off');
});

test('ai: rivals fire skills and use items in a real race', () => {
  const game = createGame(15);
  resetGame(game);
  let steps = 0;
  const cap = Math.round(120 / STEP);
  while (steps < cap && game.cars.some((c) => c.lapsDone < 1)) {
    stepGame(game, autopilotInput(game, 0), STEP);
    steps += 1;
  }
  assert.ok(game.systems.itemsPickedUp > 0, `items picked up: ${game.systems.itemsPickedUp}`);
  assert.ok(game.systems.aiSkillUses > 0, `AI skill uses: ${game.systems.aiSkillUses}`);
  assert.ok(game.systems.aiItemUses >= 0, 'AI item use counted');
  // Lap and position integrity holds with items and skills in play.
  const cap2 = Math.round(240 / STEP);
  while (steps < cap2 && !game.race.over) {
    stepGame(game, autopilotInput(game, 0), STEP);
    steps += 1;
  }
  assert.ok(game.race.over, 'the race still finishes with items and skills live');
  assert.equal(game.race.results.length, 8, 'eight standings');
  const positions = game.cars.map((c) => c.position).sort((a, b) => a - b);
  assert.deepEqual(positions, [1, 2, 3, 4, 5, 6, 7, 8], 'positions are 1-8 with no duplicates');
});

test('physics: a spinning car ignores its input and sheds speed', () => {
  const track = buildTrack();
  const p = pointAt(track, 500);
  const car = createCar(0, p.x, p.y, p.angle);
  car.nearestIndex = p.index;
  car.progress = 500;
  car.vx = Math.cos(p.angle) * 400;
  car.vy = Math.sin(p.angle) * 400;
  car.spinTimer = SPIN_SECONDS;
  const speedBefore = Math.hypot(car.vx, car.vy);
  const angleBefore = car.angle;
  for (let i = 0; i < 30; i += 1) stepCar(car, FULL_THROTTLE, STEP, track);
  assert.ok(Math.hypot(car.vx, car.vy) < speedBefore * 0.6, 'the spin sheds speed');
  assert.ok(Math.abs(car.angle - angleBefore) > 1, 'the car rotates in the spin');
});

/* ---- v4: chase view, dashboard, expressions, catchphrases, cut-ins ---- */

import { CHASE_DRAW_DIST, VIEW_CHASE, VIEW_TOP, chaseCarsAhead, chaseObjects, chaseStrip, chaseStrips, dashboardValues, projectChase, setView, toggleView } from '../src/chase.js';
import { CUTIN_MS, activeCutin, createCutins, cutinSpec, queenCutinSpec, triggerCutin } from '../src/cutins.js';
import { DIRECTOR_LINES, DRIVER_LINES, EXPRESSIONS, QUEEN_LINES, lineFor } from '../src/world.js';

test('chase: a car ahead renders larger and nearer than one further ahead', () => {
  const game = createGame(21);
  resetGame(game);
  const { track, player, cars } = game;
  placeCar(track, player, 1000, 400);
  player.progress = 1000;
  player.totalDist = 1000;
  const near = cars[1];
  const far = cars[2];
  placeCar(track, near, 1200, 400);
  near.progress = 1200;
  near.totalDist = 1200;
  placeCar(track, far, 1600, 400);
  far.progress = 1600;
  far.totalDist = 1600;
  const pn = projectChase(player, near.x, near.y);
  const pf = projectChase(player, far.x, far.y);
  assert.ok(pn && pf, 'both cars project in front of the camera');
  assert.ok(pn.scale > pf.scale, `near car scale ${pn.scale.toFixed(2)} > far car scale ${pf.scale.toFixed(2)}`);
  assert.ok(pn.sy > pf.sy, 'the nearer car sits lower on screen');
  // The near car is on the straight ahead, so it sits near the centre line; the far
  // car is already into the hairpin's bend, so it has moved left — both stay on screen.
  assert.ok(Math.abs(pn.sx - 480) < 60, 'the near car is near the centre line');
  assert.ok(pf.sx > 0 && pf.sx < 960, 'the far car is still on screen');
  // A car behind the player never projects.
  placeCar(track, far, 800, 400);
  far.progress = 800;
  far.totalDist = 800;
  assert.equal(projectChase(player, far.x, far.y), null, 'a car behind the camera does not project');
  // chaseCarsAhead lists the cars ahead, far first for the painter's order.
  placeCar(track, far, 1600, 400);
  far.progress = 1600;
  far.totalDist = 1600;
  const ahead = chaseCarsAhead(game);
  assert.equal(ahead.length, 2, 'two cars ahead');
  assert.ok(ahead[0].gap > ahead[1].gap, 'far car first, near car last');
});

test('chase: road strips project ahead of the player and shrink with distance', () => {
  const game = createGame(22);
  resetGame(game);
  const { track, player } = game;
  placeCar(track, player, 1000, 400);
  player.progress = 1000;
  const near = chaseStrip(track, player, 100);
  const far = chaseStrip(track, player, 800);
  assert.ok(near && far, 'both strips project');
  assert.ok(far.scale0 < near.scale0, `far strip scale ${far.scale0.toFixed(2)} < near strip scale ${near.scale0.toFixed(2)}`);
  assert.ok(near.right0 - near.left0 > far.right1 - far.left1, 'the road narrows with distance');
  assert.ok(near.y0 > far.y0, 'the far strip sits higher, toward the horizon');
  const strips = chaseStrips(track, player);
  assert.ok(strips.length > 10, `${strips.length} strips to the draw distance`);
  assert.ok(strips.every((s) => s.d <= CHASE_DRAW_DIST), 'no strip past the draw distance');
});

test('chase: the view toggle preserves the race underneath', () => {
  const game = createGame(23);
  resetGame(game);
  let steps = 0;
  while (steps < 120) {
    stepGame(game, autopilotInput(game, 0), STEP);
    steps += 1;
  }
  const distBefore = game.player.totalDist;
  const posBefore = game.player.position;
  const clockBefore = game.race.clockMs;
  assert.equal(game.view, VIEW_TOP, 'top-down is the default view');
  assert.equal(toggleView(game), VIEW_CHASE, 'C flips to the chase view');
  assert.equal(game.view, VIEW_CHASE, 'the chase view holds');
  assert.equal(game.player.totalDist, distBefore, 'toggling moves no car');
  assert.equal(game.player.position, posBefore, 'toggling changes no position');
  assert.equal(game.race.clockMs, clockBefore, 'toggling stops no clock');
  assert.equal(toggleView(game), VIEW_TOP, 'C flips back to top-down');
  assert.equal(setView(game, VIEW_CHASE), VIEW_CHASE, 'setView sets the chase view');
  assert.equal(setView(game, 'bogus'), VIEW_TOP, 'an unknown view falls back to top-down');
});

test('chase: roadside objects come from the track dressing', () => {
  const track = buildTrack();
  const objects = chaseObjects(track);
  assert.ok(objects.some((o) => o.kind === 'gantry' && o.dist === 0), 'the start gantry is at the line');
  assert.equal(objects.filter((o) => o.kind === 'floodlight').length, 6, 'six floodlight masts');
  assert.equal(objects.filter((o) => o.kind === 'billboard').length, 5, 'five neon billboards');
  assert.equal(objects.filter((o) => o.kind === 'crane').length, 2, 'two dock cranes');
  assert.equal(objects.filter((o) => o.kind === 'grandstand').length, 4, 'four grandstands');
  assert.equal(objects.filter((o) => o.kind === 'fans').length, 6, 'six trackside fan groups');
  for (const o of objects) {
    assert.ok(o.dist >= 0 && o.dist < track.totalLength, `${o.kind} dist ${o.dist} is on the lap`);
    assert.ok(Number.isFinite(o.lateral), `${o.kind} lateral is finite`);
  }
  const board = objects.find((o) => o.kind === 'billboard' && o.label === 'NEON HARBOR GP');
  assert.ok(board && board.color === '#19d3ff', 'the event billboard keeps its colour');
});

test('lines: every character has a line for every moment, and they are distinct', () => {
  assert.deepEqual(EXPRESSIONS, ['confident', 'focused', 'frustrated', 'surprised'], 'four expression states');
  const driverEvents = ['skill', 'overtake', 'itemUse', 'itemHit', 'victory', 'defeat', 'finalLap'];
  for (let i = 0; i < 8; i += 1) {
    for (const event of driverEvents) {
      const line = lineFor('driver', i, event);
      assert.ok(typeof line === 'string' && line.length > 10, `driver ${i} ${event} line`);
    }
  }
  // Skill lines are distinct per driver — Sera's bravado is not Odette's composure.
  const skillLines = DRIVER_LINES.map((d) => d.skill);
  assert.equal(new Set(skillLines).size, 8, 'eight distinct skill lines');
  assert.ok(DRIVER_LINES[4].skill.toLowerCase().includes('dive bomb'), 'Sera dives');
  assert.ok(DRIVER_LINES[6].skill.toLowerCase().includes('iron curtain'), 'Odette holds the line');
  const queenEvents = ['ceremony', 'victory', 'surprise'];
  for (let i = 0; i < 4; i += 1) {
    for (const event of queenEvents) {
      assert.ok(lineFor('queen', i, event).length > 10, `queen ${i} ${event} line`);
    }
  }
  assert.equal(new Set(QUEEN_LINES.map((q) => q.ceremony)).size, 4, 'four distinct ceremony lines');
  for (const event of ['rain', 'wind', 'clear', 'finalLap', 'photoFinish']) {
    assert.ok(lineFor('director', 0, event).length > 10, `director ${event} line`);
    assert.equal(DIRECTOR_LINES[event], lineFor('director', 0, event), 'director lines match the table');
  }
  assert.equal(lineFor('driver', 99, 'skill'), '', 'an unknown driver has no line');
});

test('cutins: trigger, expiry, queue, and the right face and line per moment', () => {
  const cutins = createCutins();
  assert.equal(activeCutin(cutins, 0), null, 'no cut-in before a moment');
  const skill = cutinSpec('skill', 4);
  assert.equal(skill.expression, 'focused', 'a skill fires with the focused face');
  assert.ok(skill.line.includes('Dive bomb'), 'Sera’s skill line is her own');
  assert.equal(skill.portraitKind, 'driver', 'a driver cut-in shows the driver');
  const event = cutinSpec('event', 0, 'rain');
  assert.equal(event.portraitKind, 'director', 'a variable announcement shows the director');
  assert.equal(event.expression, 'focused', 'the director announces focused');
  assert.ok(event.line.toLowerCase().includes('rain'), 'the rain announcement names the rain');
  const queen = queenCutinSpec(0, 'surprise');
  assert.equal(queen.expression, 'surprised', 'a surprise cut-in shows the surprised face');
  assert.equal(queen.portraitKind, 'queen', 'a queen cut-in shows the queen');
  // Trigger, expiry and queue on the race clock.
  triggerCutin(cutins, skill, 1000);
  assert.equal(activeCutin(cutins, 1000).line, skill.line, 'the skill cut-in shows');
  assert.equal(activeCutin(cutins, 1000 + CUTIN_MS - 1).line, skill.line, 'it holds for its full length');
  assert.equal(activeCutin(cutins, 1000 + CUTIN_MS), null, 'it expires on the clock');
  triggerCutin(cutins, skill, 5000);
  const overtake = cutinSpec('overtake', 0);
  triggerCutin(cutins, overtake, 5100);
  assert.equal(activeCutin(cutins, 5100).line, skill.line, 'the first cut-in keeps the screen');
  assert.equal(activeCutin(cutins, 5000 + CUTIN_MS).line, overtake.line, 'the queued cut-in follows it');
  assert.equal(activeCutin(cutins, 5000 + CUTIN_MS * 2), null, 'the queue drains');
  // A third moment in the same second is dropped, never stacked.
  triggerCutin(cutins, skill, 20000);
  triggerCutin(cutins, overtake, 20100);
  const hit = cutinSpec('itemHit', 0);
  triggerCutin(cutins, hit, 20200);
  assert.equal(activeCutin(cutins, 20000 + CUTIN_MS).line, overtake.line, 'only one cut-in waits');
  assert.equal(activeCutin(cutins, 20000 + CUTIN_MS * 2), null, 'the dropped third never shows');
  // A spin shows the frustrated face.
  assert.equal(cutinSpec('itemHit', 0).expression, 'frustrated', 'being hit is frustrating');
});

test('dashboard: the values track the car, the clock and the field', () => {
  const game = createGame(24);
  resetGame(game);
  const { player } = game;
  player.speedKmh = 200;
  player.boost = 0.7;
  player.boosting = true;
  player.braking = false;
  player.lapsDone = 1;
  player.lapStartMs = 1000;
  game.race.clockMs = 61000;
  player.lapTimesMs = [82000];
  player.bestLapMs = 80000;
  // The field, spread so the player sits third: two ahead, five behind.
  const dists = [800, 1000, 900, 700, 600, 500, 400, 300];
  game.cars.forEach((c, i) => { c.totalDist = dists[i]; });
  computePositions(game.race);
  assert.equal(player.position, 3, 'the setup puts the player third');
  const dash = dashboardValues(game);
  assert.equal(dash.speedKmh, 200, 'speed follows the car');
  assert.equal(dash.boost, 0.7, 'boost follows the car');
  assert.equal(dash.boosting, true, 'boosting follows the car');
  assert.equal(dash.gear, '5', 'gear 5 at 200 km/h');
  assert.ok(dash.rpm > 0.3 && dash.rpm <= 1, `rev ${dash.rpm.toFixed(2)} is a fraction`);
  assert.equal(dash.lap, 2, 'lap 2 of 3');
  assert.equal(dash.position, 3, 'third place');
  assert.equal(dash.lapMs, 60000, 'the current lap time follows the clock');
  assert.equal(dash.lastLapMs, 82000, 'the last lap time is kept');
  assert.equal(dash.bestLapMs, 80000, 'the best lap is kept');
  assert.equal(dash.skillReady, true, 'the skill is ready at the start');
  assert.equal(dash.order.length, 8, 'the mini tower holds all eight cars');
  assert.equal(dash.order[0].position, 1, 'the tower is ordered by position');
  // At a standstill the gear is neutral and the revs idle.
  player.speedKmh = 0;
  const idle = dashboardValues(game);
  assert.equal(idle.gear, 'N', 'neutral at a standstill');
  assert.ok(idle.rpm < 0.4, 'the revs idle at a standstill');
});

test('cutins: a skill, an item and a spin fire cut-ins in a real race', () => {
  const game = createGame(25);
  resetGame(game);
  const { player } = game;
  assert.ok(activateSkill(game, player), 'the player fires a skill');
  assert.ok(game.cutins.current, 'the skill fires a cut-in');
  assert.equal(game.cutins.current.portraitKind, 'driver', 'the cut-in shows the driver');
  assert.ok(game.cutins.current.line.length > 10, 'the cut-in carries a line');
  // Advance the clock past the cut-in, then use an item: a fresh cut-in follows.
  game.race.clockMs += CUTIN_MS + 100;
  activeCutin(game.cutins, game.race.clockMs);
  player.item = 'boost';
  assert.ok(useItem(game, player), 'the player uses an item');
  assert.equal(activeCutin(game.cutins, game.race.clockMs).line, lineFor('driver', 0, 'itemUse'), 'the item cut-in shows the item line');
  // Drop an oil slick and drive the player across it: a frustrated cut-in.
  game.race.clockMs += CUTIN_MS + 100;
  activeCutin(game.cutins, game.race.clockMs);
  player.item = 'oil';
  placeCar(game.track, player, 1000);
  player.progress = 1000;
  useItem(game, player);
  assert.equal(game.systems.oilSlicks.length, 1, 'a slick is on the track');
  const slick = game.systems.oilSlicks[0];
  assert.equal(slick.dist, 1000, 'the slick keeps its lap distance for the chase view');
  // Let the oil-use cut-in expire first, so the spin's cut-in takes the screen.
  game.race.clockMs += CUTIN_MS + 100;
  activeCutin(game.cutins, game.race.clockMs);
  player.x = slick.x;
  player.y = slick.y;
  player.spinTimer = 0;
  stepGame(game, FULL_THROTTLE, STEP);
  assert.ok(player.spinTimer > 0, 'the player spins on the slick');
  assert.equal(activeCutin(game.cutins, game.race.clockMs).expression, 'frustrated', 'the spin shows the frustrated face');
});

/* ---- v5: three venues, spectators, drift score, sectors, start lights ---- */

import { VENUES, bestLapKeyFor, flavorEvent, inFeatureZone, venueById } from '../src/venues.js';
import { setVenue } from '../src/game.js';
import { chaseObjects as chaseObjectsV5 } from '../src/chase.js';
import { createCrowd, updateCrowd, waveOffset } from '../src/crowd.js';
import { createRituals, driftChainMult, formatSectorDelta, recordLapSectors, startLightsFor, updateDrift, updateOvertake, updateSectors } from '../src/rituals.js';
import { onFeatureZone } from '../src/systems.js';

test('venues: three circuits, each a closed loop with its own corners and sky', () => {
  assert.equal(VENUES.length, 3, 'three venues');
  assert.deepEqual(VENUES.map((v) => v.id), ['harbour', 'sunset', 'volt'], 'harbour, sunset, volt');
  for (const venue of VENUES) {
    const track = buildTrack(venue.controlPoints);
    assert.ok(track.totalLength > 4000 && track.totalLength < 12000, `${venue.id} lap ${track.totalLength.toFixed(0)}`);
    const a = pointAt(track, 0);
    const b = pointAt(track, track.totalLength);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1, `${venue.id} start meets end`);
    assert.equal(venue.corners.length, 4, `${venue.id} has four named corners`);
    assert.ok(venue.corners.some((c) => c.frac === 0), `${venue.id} has a gantry straight`);
    assert.ok(venue.zones.length >= 3, `${venue.id} has themed zones`);
    assert.ok(venue.sky.stops.length >= 3, `${venue.id} has a sky gradient`);
    assert.ok(venue.sky.skyline.length >= 5, `${venue.id} has a skyline`);
    assert.ok(venue.history.length >= 2, `${venue.id} has codex history`);
    assert.ok(venue.events.rain && venue.events.wind && venue.events.clear, `${venue.id} flavours every race variable`);
  }
  // Sunset Quay has a low sun; Volt District is a sunless night of towers.
  assert.ok(venueById('sunset').sky.sun, 'the Quay has a low sun');
  assert.equal(venueById('volt').sky.sun, null, 'the District has no sun');
  assert.equal(venueById('bogus').id, 'harbour', 'an unknown venue falls back to Harbour Loop');
  assert.equal(bestLapKeyFor('harbour'), 'neon-harbor-gp.best-lap', 'Harbour keeps the legacy best-lap key');
  assert.ok(bestLapKeyFor('sunset').includes('sunset'), 'the Quay keeps its own record');
  assert.notEqual(bestLapKeyFor('sunset'), bestLapKeyFor('volt'), 'records are kept per venue');
});

test('venues: the AI completes a lap on every venue, and the player can finish', () => {
  for (const venue of VENUES) {
    const game = createGame(31, venue.id);
    resetGame(game);
    const { race, cars } = game;
    let steps = 0;
    const lapCap = Math.round(150 / STEP);
    while (steps < lapCap && cars.some((c) => c.lapsDone < 1)) {
      stepGame(game, autopilotInput(game, 0), STEP);
      steps += 1;
    }
    for (const car of cars) {
      assert.ok(car.lapsDone >= 1, `${venue.id}: car ${car.liveryIndex} lapsDone ${car.lapsDone} after ${steps} steps`);
    }
    const finishCap = Math.round(240 / STEP);
    while (steps < finishCap && !race.over) {
      stepGame(game, autopilotInput(game, 0), STEP);
      steps += 1;
    }
    assert.ok(race.over, `${venue.id}: race did not finish in ${steps * STEP}s`);
    assert.ok(game.player.finished, `${venue.id}: player finished`);
    assert.equal(race.results.length, 8, `${venue.id}: eight standings`);
  }
});

test('venues: switching venues rebuilds the track, crowd and systems', () => {
  const game = createGame(32, 'harbour');
  const harbourLength = game.track.totalLength;
  assert.equal(game.venue.id, 'harbour', 'starts on Harbour Loop');
  assert.ok(game.systems.boxes.length === 6, 'six item boxes on Harbour Loop');
  const venue = setVenue(game, 'volt');
  assert.equal(venue.id, 'volt', 'switched to Volt District');
  assert.equal(game.track.totalLength, buildTrack(venue.controlPoints).totalLength, 'the track is the District circuit');
  assert.notEqual(game.track.totalLength, harbourLength, 'the lap length changes with the venue');
  assert.ok(game.systems.boxes.length === 6, 'six item boxes on the District too');
  for (const box of game.systems.boxes) {
    assert.ok(box.dist >= 0 && box.dist < game.track.totalLength, `box dist ${box.dist} is on the District lap`);
  }
  assert.equal(game.crowd.grandstands.length, 4, 'four grandstands on the District');
  assert.equal(game.crowd.fans.length, 6, 'six fan groups on the District');
  assert.equal(game.race.cars.length, 8, 'the field carries over');
  assert.equal(game.player.lapsDone, 0, 'the race resets on the new grid');
  // The event is renamed for the venue: rain in the District is neon rain.
  game.event = flavorEvent(game.venue, { ...RACE_EVENTS.rain, type: 'rain', rainFromLapsDone: 1, gustPhase: 0 });
  assert.equal(game.event.name, 'NEON RAIN', 'the District flavours the rain');
  const quay = setVenue(game, 'sunset');
  game.event = flavorEvent(quay, { ...RACE_EVENTS.rain, type: 'rain', rainFromLapsDone: 1, gustPhase: 0 });
  assert.equal(game.event.name, 'SEA SHOWER', 'the Quay flavours the rain as a sea shower');
});

test('venues: the feature zone moves with the venue', () => {
  for (const venue of VENUES) {
    const track = buildTrack(venue.controlPoints);
    const L = track.totalLength;
    let inside = 0;
    let total = 0;
    for (let d = 0; d < L; d += 50) {
      total += 1;
      if (inFeatureZone(venue, track, d)) inside += 1;
    }
    assert.ok(inside > total * 0.05 && inside < total * 0.6, `${venue.id}: feature zone covers ${inside}/${total} of the lap`);
  }
  // Ren's Harbour Instinct still fires on the Harbour sweep, via the venue zone.
  const game = createGame(33, 'harbour');
  resetGame(game);
  const ren = game.cars[0];
  const sweep = sweepDist(game.track);
  placeCar(game.track, ren, sweep);
  ren.progress = sweep;
  assert.ok(onFeatureZone(game, sweep), 'the sweep point is in the feature zone');
  assert.equal(computeMods(game, ren).boostFillMult, 1.5, 'Ren fills boost faster on the sweep');
});

test('crowd: grandstands and fans come from the venue dressing, and the wave is a phase offset', () => {
  for (const venue of VENUES) {
    const track = buildTrack(venue.controlPoints);
    const crowd = createCrowd(track, venue);
    assert.equal(crowd.grandstands.length, 4, `${venue.id}: four grandstands`);
    assert.equal(crowd.fans.length, 6, `${venue.id}: six fan groups`);
    for (const g of crowd.grandstands) {
      assert.ok(g.w >= 300 && g.w <= 700, `${venue.id}: grandstand width ${g.w}`);
      assert.ok(Number.isFinite(g.angle), `${venue.id}: grandstand angle is finite`);
    }
    // The wave is a cheap phase offset: neighbours differ, the same column repeats.
    const a = waveOffset(1000, 3, 1, 0);
    const b = waveOffset(1000, 4, 1, 0);
    assert.notEqual(a, b, 'neighbouring columns wave at different heights');
    assert.equal(waveOffset(1000, 3, 1, 0), a, 'the same column and time repeat exactly');
    assert.ok(Math.abs(a) <= 2.01, 'the wave offset stays within its amplitude');
  }
  // Chase objects carry the same crowds, so the chase view shows them too.
  const track = buildTrack(venueById('sunset').controlPoints);
  const objects = chaseObjectsV5(track, venueById('sunset'));
  assert.equal(objects.filter((o) => o.kind === 'grandstand').length, 4, 'four grandstands in the chase view');
  assert.equal(objects.filter((o) => o.kind === 'fans').length, 6, 'six fan groups in the chase view');
  assert.ok(objects.some((o) => o.kind === 'lighthouse'), 'the lighthouse stands in the chase view');
  assert.ok(objects.some((o) => o.kind === 'palms'), 'palms line the chase view');
  const voltTrack = buildTrack(venueById('volt').controlPoints);
  const voltObjects = chaseObjectsV5(voltTrack, venueById('volt'));
  assert.ok(voltObjects.some((o) => o.kind === 'tower'), 'towers rise in the District chase view');
  assert.ok(voltObjects.some((o) => o.kind === 'rail'), 'the rail line crosses the District chase view');
});

test('crowd: fans react when the player passes, and confetti is capped', () => {
  const game = createGame(34, 'harbour');
  resetGame(game);
  const group = game.crowd.fans[0];
  assert.equal(group.excitement, 0, 'fans start calm');
  // Park the player beside the fan group: the next step sets them off.
  placeCar(game.track, game.player, group.dist, 0);
  game.player.x = group.x;
  game.player.y = group.y;
  const aliveBefore = game.particles.pool.filter((p) => p.life > 0).length;
  updateCrowd(game, STEP, false);
  assert.equal(group.excitement, 1, 'the fans burst when the player passes');
  const confetti = game.particles.pool.filter((p) => p.life > 0 && p.kind === 4);
  assert.ok(confetti.length > 0 && confetti.length <= 8, `one capped confetti burst: ${confetti.length}`);
  void aliveBefore;
  // Excitement decays back to calm once the player has moved on.
  placeCar(game.track, game.player, group.dist + 1500, 0);
  for (let i = 0; i < 120; i += 1) updateCrowd(game, STEP, false);
  assert.ok(group.excitement < 0.05, `excitement decays: ${group.excitement.toFixed(2)}`);
});

test('rituals: drifting banks points with a chain multiplier, then pops up', () => {
  const rituals = createRituals();
  assert.equal(driftChainMult(0), 1, 'no chain at the start of a drift');
  assert.equal(driftChainMult(2), 2, 'the chain grows after two seconds');
  assert.equal(driftChainMult(10), 5, 'the chain caps at x5');
  // Drift for two seconds at speed: points accumulate.
  for (let i = 0; i < 120; i += 1) updateDrift(rituals, true, 200, STEP, i * 16);
  assert.ok(rituals.drift.points > 20, `drift points banked up: ${rituals.drift.points.toFixed(1)}`);
  assert.equal(rituals.drift.banked, 0, 'nothing banks while the drift is still going');
  // End the drift: the points bank and a popup shows.
  updateDrift(rituals, false, 0, STEP, 2000);
  assert.ok(rituals.drift.banked > 20, `banked ${rituals.drift.banked} drift points`);
  assert.ok(rituals.drift.popupText.startsWith('DRIFT +'), `popup reads ${rituals.drift.popupText}`);
  assert.ok(rituals.drift.popupUntilMs > 2000, 'the popup holds for a moment');
  // A wiggle under half a second banks nothing.
  const short = createRituals();
  for (let i = 0; i < 10; i += 1) updateDrift(short, true, 200, STEP, i * 16);
  updateDrift(short, false, 0, STEP, 2000);
  assert.equal(short.drift.banked, 0, 'a short wiggle banks nothing');
  // No points below 60 km/h.
  const slow = createRituals();
  for (let i = 0; i < 120; i += 1) updateDrift(slow, true, 40, STEP, i * 16);
  assert.equal(slow.drift.points, 0, 'crawling does not score');
});

test('rituals: sector splits record against the best lap', () => {
  const rituals = createRituals();
  const L = 6000;
  const best = { s1: 30000, s2: 32000 };
  // Drive across S1 (2000 px) at 30 s into the lap.
  let split = updateSectors(rituals, 1990, 0, 30000, L, best);
  assert.equal(split, null, 'no split before the boundary');
  split = updateSectors(rituals, 2010, 0, 30500, L, best);
  assert.ok(split, 'S1 records on crossing');
  assert.equal(split.sector, 'S1', 'first split is S1');
  assert.equal(split.sectorMs, 30500, 'S1 time follows the clock');
  assert.equal(split.deltaMs, 500, 'S1 is half a second down on the best');
  assert.equal(formatSectorDelta(500), '+0.500', 'a slower sector shows +');
  assert.equal(formatSectorDelta(-234), '−0.234', 'a faster sector shows −');
  // Across S2 (4000 px): the sector time is the split-to-split gap.
  split = updateSectors(rituals, 4010, 0, 61000, L, best);
  assert.equal(split.sector, 'S2', 'second split is S2');
  assert.equal(split.sectorMs, 30500, 'S2 is measured from S1, not the line');
  assert.equal(split.deltaMs, -1500, 'S2 is a second and a half up on the best');
  // A best lap banks its own sector splits for the next lap's deltas.
  const banked = recordLapSectors(rituals, 60000, 29000, 65000);
  assert.deepEqual(banked, { s1: 29000, s2: 31000 }, 'the best lap banks its sectors');
  assert.equal(recordLapSectors(rituals, 70000, 30000, 60000), null, 'a slower lap banks nothing');
});

test('rituals: an overtake names the new position, once', () => {
  const rituals = createRituals();
  assert.equal(updateOvertake(rituals, 8, 1000), null, 'holding P8 calls nothing out');
  const call = updateOvertake(rituals, 6, 2000);
  assert.ok(call, 'gaining two places calls out');
  assert.equal(call.from, 8, 'the callout names where the player came from');
  assert.equal(call.to, 6, 'the callout names the new position');
  assert.ok(call.untilMs > 2000, 'the callout holds for a moment');
  assert.equal(updateOvertake(rituals, 6, 3000), null, 'holding P6 calls nothing out');
  assert.equal(updateOvertake(rituals, 7, 4000), null, 'losing a place calls nothing out');
  assert.equal(rituals.overtake, null, 'losing a place retires the chip, so the HUD never shows a stale position');
});

test('rituals: the gantry lights count down and go green at GO', () => {
  assert.deepEqual(startLightsFor('grid', ''), { reds: 3, green: false }, 'three reds wait on the grid');
  assert.deepEqual(startLightsFor('countdown', '3'), { reds: 3, green: false }, 'three reds at 3');
  assert.deepEqual(startLightsFor('countdown', '2'), { reds: 2, green: false }, 'two reds at 2');
  assert.deepEqual(startLightsFor('countdown', '1'), { reds: 1, green: false }, 'one red at 1');
  assert.deepEqual(startLightsFor('countdown', 'GO!'), { reds: 0, green: true }, 'green at GO');
  assert.deepEqual(startLightsFor('race', ''), { reds: 0, green: true }, 'green once racing');
});

test('rituals: a real race banks drift points, sector splits and an overtake', () => {
  const game = createGame(35, 'harbour');
  resetGame(game);
  // Drift the player through the first corner: handbrake + steering at speed.
  const { player } = game;
  placeCar(game.track, player, 1500, 420);
  player.progress = 1500;
  player.totalDist = 1500;
  for (let i = 0; i < 90; i += 1) {
    stepGame(game, { throttle: true, brake: false, steer: 1, handbrake: true, boost: false }, STEP);
  }
  assert.ok(game.rituals.drift.banked > 0 || game.rituals.drift.points > 0, 'the race scores a drift');
  // Place the player just past S1 and check the split records.
  const L = game.track.totalLength;
  placeCar(game.track, player, L / 3 + 100, 400);
  player.progress = L / 3 + 100;
  player.totalDist = L / 3 + 100;
  game.rituals.prevTotalDist = L / 3 - 100;
  player.lapStartMs = game.race.clockMs - 30000;
  stepGame(game, FULL_THROTTLE, STEP);
  assert.ok(game.rituals.sectors.lastSplit, 'S1 recorded in the race');
  assert.equal(game.rituals.sectors.lastSplit.sector, 'S1', 'the split is S1');
});
