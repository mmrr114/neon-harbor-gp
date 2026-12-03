// The game as one object: track, cars, drivers, race state and particles. main.js owns
// the screens and the loop; shots.js and the tests drive this module directly. A fresh
// createGame(seed) is fully deterministic.

import { CAR_COUNT, TOTAL_LAPS, TRACK_WIDTH } from './config.js';
import { createRandom } from './random.js';
import { buildTrack, pointAt } from './track.js';
import { createCar, stepCar } from './physics.js';
import { createDriver, driveAI } from './ai.js';
import { createRace, startRace, updateRace, computePositions } from './race.js';
import { chooseEvent, computeMods, createSystems, updateSystems } from './systems.js';
import { createCutins } from './cutins.js';
import { createParticles, spawnBoostFlame, spawnDriftSmoke, spawnKerbSparks, spawnOffTrackDust } from './particles.js';
import { DEFAULT_VENUE_ID, bestLapKeyFor, bestSectorsKeyFor, flavorEvent, venueById } from './venues.js';
import { createRituals, recordLapSectors, updateDrift, updateOvertake, updateSectors } from './rituals.js';
import { createCrowd, updateCrowd } from './crowd.js';
import { createCommentary, noteCommentary } from './commentary.js';
import { createContactState, updateContacts, updateRivalChip } from './contact.js';

/** A fresh game on a venue: the track, cars, race state, crowd and rituals. */
export function createGame(seed, venueId = DEFAULT_VENUE_ID) {
  const rng = createRandom(seed);
  const venue = venueById(venueId);
  const track = buildTrack(venue.controlPoints);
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
    venue,
    track,
    cars,
    player: cars[0],
    drivers,
    race,
    particles,
    // One race variable per race, chosen deterministically from the seed and
    // renamed for the venue (rain at the Quay is a sea shower).
    event: null,
    systems: null,
    // Camera view: 'top' (v3 top-down) or 'chase' (v4 tail camera). The choice is the
    // player's and persists across races; only the rendering changes.
    view: 'top',
    // In-race portrait cut-ins, one per notable moment (see cutins.js).
    cutins: createCutins(),
    // Best lap and best sector splits, kept per venue.
    bestLapMs: readBestLap(venue.id),
    bestSectors: readBestSectors(venue.id),
    // Spectators and race rituals (drift score, sector splits, overtake callouts).
    crowd: createCrowd(track, venue),
    rituals: createRituals(),
    // Live commentary: Riko Tachibana calls the race from the booth (see commentary.js).
    commentary: createCommentary(),
    // Car-to-car contact (see contact.js): collision state and the frame effects
    // it drives — screen shake, hit-stop and the impact sounds main.js plays.
    contact: createContactState(),
    fx: { shake: 0, hitStop: 0, audio: [] },
    camera: { x: 1300, y: 900, zoom: 0.85 },
  };
  game.event = flavorEvent(venue, chooseEvent(rng));
  game.systems = createSystems(game);
  return game;
}

/**
 * Switch the game to another venue: a new track, crowd and systems, the race
 * reset on the new grid, and that venue's own best lap and sector records.
 */
export function setVenue(game, venueId) {
  const venue = venueById(venueId);
  game.venue = venue;
  game.track = buildTrack(venue.controlPoints);
  game.race = createRace(game.track, game.cars);
  game.event = flavorEvent(venue, chooseEvent(game.rng));
  game.systems = createSystems(game);
  game.crowd = createCrowd(game.track, venue);
  game.rituals = createRituals();
  game.bestLapMs = readBestLap(venue.id);
  game.bestSectors = readBestSectors(venue.id);
  resetGame(game);
  return venue;
}

export function readBestLap(venueId = DEFAULT_VENUE_ID) {
  try {
    return Number.parseInt(window.localStorage.getItem(bestLapKeyFor(venueId)) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

export function saveBestLap(value, venueId = DEFAULT_VENUE_ID) {
  try {
    window.localStorage.setItem(bestLapKeyFor(venueId), String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

/** The venue's best sector splits ({ s1, s2 } in ms, or { s1: 0, s2: 0 }). */
export function readBestSectors(venueId = DEFAULT_VENUE_ID) {
  try {
    const raw = window.localStorage.getItem(bestSectorsKeyFor(venueId));
    if (!raw) return { s1: 0, s2: 0 };
    const parsed = JSON.parse(raw);
    return { s1: parsed.s1 | 0, s2: parsed.s2 | 0 };
  } catch {
    return { s1: 0, s2: 0 };
  }
}

export function saveBestSectors(sectors, venueId = DEFAULT_VENUE_ID) {
  try {
    window.localStorage.setItem(bestSectorsKeyFor(venueId), JSON.stringify({ s1: sectors.s1 | 0, s2: sectors.s2 | 0 }));
  } catch {
    // Storage can be off: the splits then last this visit only.
  }
}

/** The autopilot input for `carIndex` (0 = the player, used by staged shots). */
export function autopilotInput(game, carIndex) {
  return driveAI(game.drivers[carIndex], game.track, game.player.totalDist, game);
}

/**
 * One fixed step of a live race: the player by `playerInput`, every rival by its driver,
 * then the race rules, positions and particles. Traits, skills, items and race
 * variables all fold in through the systems layer (systems.js).
 */
export function stepGame(game, playerInput, dt) {
  const { track, cars, race, particles } = game;
  const player = game.player;
  // The commentary hooks read the race's own event stream, so the baselines are
  // captured before anything in this step can move them.
  const positionBefore = player.position;
  const driftBankedBefore = game.rituals.drift.banked;
  for (let i = 0; i < cars.length; i += 1) {
    const car = cars[i];
    if (car.finished) continue;
    // The swept-circle contact test reads the previous position, so it is saved
    // before the physics step moves the car.
    car.px = car.x;
    car.py = car.y;
    let input = i === 0 ? playerInput : driveAI(game.drivers[i], track, game.player.totalDist, game);
    // A held boost canister forces the boost; a decoy flare lifts the car off.
    if (car.itemBoostTimer > 0) input = { ...input, boost: true };
    if (car.flareTimer > 0) input = { throttle: false, brake: true, steer: 0, handbrake: false, boost: false };
    const mods = computeMods(game, car);
    const fx = stepCar(car, input, dt, track, mods);
    if (fx.drifting && car.speedKmh > 60) spawnDriftSmoke(particles, car, car.speedKmh > 240 || car.slideTimer > 0);
    if (fx.boosting) spawnBoostFlame(particles, car);
    if (fx.offTrack && car.speedKmh > 60) spawnOffTrackDust(particles, car);
    // Riding the kerb at speed throws sparks from the loaded wheel.
    const kerbEdge = TRACK_WIDTH / 2;
    if (!fx.offTrack && Math.abs(fx.lateral) > kerbEdge - 14 && car.speedKmh > 200 && game.rng() < 0.5) {
      spawnKerbSparks(particles, car, fx.lateral > 0 ? 1 : -1);
    }
    // The player's drift score: points bank when the drift ends.
    if (i === 0) updateDrift(game.rituals, fx.drifting, car.speedKmh, dt, race.clockMs);
  }
  // Car-to-car contact: collision resolution, shoulder bumps and near misses,
  // with their sparks, shake, sound queue, chips and commentary.
  updateContacts(game, dt);
  updateSystems(game, dt);
  const lapsBefore = player.lapTimesMs.length;
  const storedBestBefore = game.bestLapMs;
  updateRace(race, dt);
  computePositions(race);
  // A named rival immediately ahead of or behind the player reads as a RIVAL chip.
  updateRivalChip(game);
  // Lights out: the first step of a live race is Riko's start call.
  if (race.started && !game.commentary.started) {
    game.commentary.started = true;
    noteCommentary(game, 'start', race.clockMs);
  }
  // Rituals that read the finished step: sector splits off the player's lap
  // distance, the overtake callout off the new positions, and the crowd's reaction.
  const split = updateSectors(game.rituals, player.totalDist, player.lapStartMs, race.clockMs, track.totalLength, game.bestSectors);
  const overtook = updateOvertake(game.rituals, player.position, race.clockMs);
  // Commentary, from the same finished step: overtake, position loss, drift bank,
  // sector split (best or not), lap changes and the final lap.
  if (overtook) noteCommentary(game, 'overtake', race.clockMs);
  else if (player.position > positionBefore) noteCommentary(game, 'positionLoss', race.clockMs);
  if (game.rituals.drift.banked > driftBankedBefore) noteCommentary(game, 'drift', race.clockMs);
  if (split) noteCommentary(game, split.hasBest && split.deltaMs <= 0 ? 'sectorBest' : 'sector', race.clockMs);
  if (player.lapTimesMs.length > lapsBefore) {
    noteCommentary(game, player.lapsDone >= TOTAL_LAPS - 1 ? 'finalLap' : 'lap', race.clockMs);
  }
  if (race.over && !game.commentary.finished) {
    game.commentary.finished = true;
    noteCommentary(game, 'finish', race.clockMs);
  }
  game.commentary.prevPosition = player.position;
  // A lap just completed that beats the venue record banks its sector splits, so
  // the next lap's deltas compare against it.
  if (player.lapTimesMs.length > lapsBefore) {
    const lastLap = player.lapTimesMs[player.lapTimesMs.length - 1];
    if (storedBestBefore === 0 || lastLap < storedBestBefore) {
      game.bestLapMs = lastLap;
      saveBestLap(lastLap, game.venue.id);
      const best = recordLapSectors(game.rituals, lastLap, game.rituals.sectors.lapS1Ms, storedBestBefore);
      if (best) {
        game.bestSectors = best;
        saveBestSectors(best, game.venue.id);
      }
    }
  }
  updateCrowd(game, dt, !!overtook);
  // The shake from a clash decays back to a steady frame.
  game.fx.shake = Math.max(0, game.fx.shake - dt * 2.0);
  particles.update(dt);
}

/** Reset for a new race from the title/overview screens. */
export function resetGame(game) {
  startRace(game.race);
  game.systems = createSystems(game);
  // A fresh race gets fresh cut-ins, rituals and commentary; the camera choice carries over.
  game.cutins = createCutins();
  game.rituals = createRituals();
  game.commentary = createCommentary();
  game.contact = createContactState();
  game.fx.shake = 0;
  game.fx.hitStop = 0;
  game.fx.audio.length = 0;
  for (const car of game.cars) {
    car.skillCd = 0;
    car.skillActive = 0;
    car.item = null;
    car.shield = false;
    car.spinTimer = 0;
    car.itemBoostTimer = 0;
    car.magnetTimer = 0;
    car.flareTimer = 0;
    car.slideTimer = 0;
    car.wear = 0;
    car.blockTimer = 0;
    car.roll = 0;
    car.pitch = 0;
    car.px = car.x;
    car.py = car.y;
  }
  game.camera.x = game.player.x;
  game.camera.y = game.player.y;
}
