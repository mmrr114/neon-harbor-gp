// The game as one object: track, cars, drivers, race state and particles. main.js owns
// the screens and the loop; shots.js and the tests drive this module directly. A fresh
// createGame(seed) is fully deterministic.

import { BEST_LAP_KEY, CAR_COUNT, TRACK_WIDTH } from './config.js';
import { createRandom } from './random.js';
import { buildTrack, pointAt } from './track.js';
import { createCar, stepCar } from './physics.js';
import { createDriver, driveAI } from './ai.js';
import { createRace, startRace, updateRace, computePositions } from './race.js';
import { chooseEvent, computeMods, createSystems, updateSystems } from './systems.js';
import { createCutins } from './cutins.js';
import { createParticles, spawnBoostFlame, spawnDriftSmoke, spawnKerbSparks, spawnOffTrackDust } from './particles.js';

export function createGame(seed) {
  const rng = createRandom(seed);
  const track = buildTrack();
  const cars = [];
  for (let i = 0; i < CAR_COUNT; i += 1) {
    // Same grid as startRace: the player (index 0) takes the back slot.
    const slot = i === 0 ? CAR_COUNT - 1 : i - 1;
    const p = pointAt(track, -30 - Math.floor(slot / 2) * 52);
    const side = slot % 2 === 0 ? -34 : 34;
    cars.push(createCar(i, p.x + p.nx * side, p.y + p.ny * side, p.angle));
  }
  const race = createRace(track, cars);
  const drivers = cars.map((car, i) => createDriver(car, i === 0 ? 1.0 : 0.9 + rng() * 0.12, rng));
  const particles = createParticles(rng);
  const game = {
    rng,
    track,
    cars,
    player: cars[0],
    drivers,
    race,
    particles,
    // One race variable per race, chosen deterministically from the seed.
    event: chooseEvent(rng),
    systems: null,
    // Camera view: 'top' (v3 top-down) or 'chase' (v4 tail camera). The choice is the
    // player's and persists across races; only the rendering changes.
    view: 'top',
    // In-race portrait cut-ins, one per notable moment (see cutins.js).
    cutins: createCutins(),
    bestLapMs: readBestLap(),
    camera: { x: 1300, y: 900, zoom: 0.85 },
  };
  game.systems = createSystems(game);
  return game;
}

export function readBestLap() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_LAP_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

export function saveBestLap(value) {
  try {
    window.localStorage.setItem(BEST_LAP_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

/** The autopilot input for `carIndex` (0 = the player, used by staged shots). */
export function autopilotInput(game, carIndex) {
  return driveAI(game.drivers[carIndex], game.track, game.player.totalDist);
}

/**
 * One fixed step of a live race: the player by `playerInput`, every rival by its driver,
 * then the race rules, positions and particles. Traits, skills, items and race
 * variables all fold in through the systems layer (systems.js).
 */
export function stepGame(game, playerInput, dt) {
  const { track, cars, race, particles } = game;
  for (let i = 0; i < cars.length; i += 1) {
    const car = cars[i];
    if (car.finished) continue;
    let input = i === 0 ? playerInput : driveAI(game.drivers[i], track, game.player.totalDist);
    // A held boost canister forces the boost; a decoy flare lifts the car off.
    if (car.itemBoostTimer > 0) input = { ...input, boost: true };
    if (car.flareTimer > 0) input = { throttle: false, brake: true, steer: 0, handbrake: false, boost: false };
    const mods = computeMods(game, car);
    const fx = stepCar(car, input, dt, track, mods);
    if (fx.drifting && car.speedKmh > 60) spawnDriftSmoke(particles, car);
    if (fx.boosting) spawnBoostFlame(particles, car);
    if (fx.offTrack && car.speedKmh > 60) spawnOffTrackDust(particles, car);
    // Riding the kerb at speed throws sparks from the loaded wheel.
    const kerbEdge = TRACK_WIDTH / 2;
    if (!fx.offTrack && Math.abs(fx.lateral) > kerbEdge - 14 && car.speedKmh > 200 && game.rng() < 0.5) {
      spawnKerbSparks(particles, car, fx.lateral > 0 ? 1 : -1);
    }
  }
  updateSystems(game, dt);
  updateRace(race, dt);
  computePositions(race);
  particles.update(dt);
}

/** Reset for a new race from the title/overview screens. */
export function resetGame(game) {
  startRace(game.race);
  game.systems = createSystems(game);
  // A fresh race gets fresh cut-ins; the camera choice carries over.
  game.cutins = createCutins();
  for (const car of game.cars) {
    car.skillCd = 0;
    car.skillActive = 0;
    car.item = null;
    car.shield = false;
    car.spinTimer = 0;
    car.itemBoostTimer = 0;
    car.magnetTimer = 0;
    car.flareTimer = 0;
  }
  game.camera.x = game.player.x;
  game.camera.y = game.player.y;
}
