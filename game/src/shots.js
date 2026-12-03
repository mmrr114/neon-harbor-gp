// The screenshot scenes behind ?shot=start|play|end|title. Each one plays the real
// rules forward from a fresh game for a fixed number of steps, steered by the same
// autopilot brain the rivals use, so the frame is what a short game really looks like
// and the same seed always gives the same frame.
//
// v7 staging:
//   start — the cover: CHASE VIEW clash moment — Sera pulls alongside the player
//           and they trade paint: sparks, a CLASH chip, Riko's LIVE panel reacting
//           (surprised), the dashboard full.
//   play  — TOP-DOWN multi-car battle into a corner — the player, Sera and Odette
//           side by side at the hairpin, CLASH and NEAR MISS popups visible, the
//           crowd alive.
//   end   — the TRACK SELECT — three venue cards with zone-coloured circuit maps,
//           landmark labels and venue accent glows.
//   title — the pre-race GRID with Riko's broadcast intro panel beside the queens.
//
// ?venue=X&view=Y override the staged venue and camera (headless verification of
// every venue in both views).

import { STEP } from './config.js';
import { autopilotInput, resetGame, setVenue, stepGame } from './game.js';
import { createCutins } from './cutins.js';
import { stageCommentary } from './commentary.js';
import { flavorEvent } from './venues.js';
import { RACE_EVENTS } from './world.js';
import { SCREEN_GRID, SCREEN_RACE, SCREEN_TRACKS } from './render.js';
import { spawnCollisionSparks } from './particles.js';
import { pointAt } from './track.js';

const PLAY_RACE_SECONDS = 8;

/** Advance the race `seconds` with the autopilot driving the player; stop early if it ends. */
function simulate(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepGame(game, autopilotInput(game, 0), STEP);
    if (game.race.over) break;
  }
}

/** Park a car at `dist` px along the lap at `lateral`, facing the driving direction. */
function placeStagedCar(game, car, dist, lateral, speed) {
  const p = pointAt(game.track, dist);
  car.x = p.x + p.nx * lateral;
  car.y = p.y + p.ny * lateral;
  car.angle = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  car.nearestIndex = p.index;
  car.progress = dist;
  car.totalDist = dist;
}

/**
 * Set `game` to the named scene (start, play, end or title) and return the screen to
 * draw over it, the codex tab for codex scenes, the best lap to show, the camera view
 * and any cut-in to stage. `opts` carries the ?venue= / ?view= overrides.
 */
export function stageShot(name, game, opts = {}) {
  resetGame(game);
  if (opts.venue) setVenue(game, opts.venue);
  if (name === 'title') {
    // The pre-race grid: the four Harbour Lights lining the grid with the 8 cars,
    // name plates under each queen — and Riko Tachibana's broadcast intro panel
    // with the venue and race-variable call.
    return { screen: SCREEN_GRID, bestMs: 0 };
  }
  if (name === 'end') {
    // The cover: the track select — three venue cards with zone-coloured circuit
    // maps, landmark labels and venue accent glows; Sunset Quay selected.
    return { screen: SCREEN_TRACKS, trackSelectIndex: 1, bestMs: 0 };
  }
  if (name === 'start') {
    // The cover: a chase-view clash moment on HARBOUR LOOP. Eight seconds of
    // racing, then Sera pulls alongside the player and they trade paint: sparks
    // at the contact point, a CLASH chip, Riko's LIVE panel reacting (surprised
    // face) and the dashboard full. The staged race runs clear so the panel and
    // the dashboard read.
    game.event = flavorEvent(game.venue, { ...RACE_EVENTS.clear, type: 'clear', rainFromLapsDone: 1, gustPhase: 0 });
    simulate(game, PLAY_RACE_SECONDS);
    const player = game.player;
    const sera = game.cars[4];
    // Sera alongside and just ahead, close enough to read as contact in the
    // chase view: her rear wing fills the frame ahead of the player's nose. She
    // sits well out to the left (lateral -60): at -30 she hid behind the
    // player's own roofline and the clash read as a car directly ahead. At the
    // same 180 px gap she rides up-left of the player's nose, clear of the
    // dashboard below and of Riko's panel to the left — a shallower gap put her
    // behind the dashboard instead.
    placeStagedCar(game, sera, player.progress + 180, -60, 520);
    placeStagedCar(game, player, player.progress, 0, 520);
    sera.wear = 2;
    player.wear = 1;
    spawnCollisionSparks(game.particles, (player.x + sera.x) / 2, (player.y + sera.y) / 2, 0, -1, 320);
    game.rituals.clash = {
      text: 'CLASH — REN × SERA',
      untilMs: game.race.clockMs + 6000,
      anchor: 4,
      playerInvolved: true,
    };
    game.cutins = createCutins();
    stageCommentary(game, 'clash');
    game.fx.shake = 0.45;
    return { screen: SCREEN_RACE, bestMs: 0, view: 'chase' };
  }
  // play: a top-down multi-car battle into the first hairpin — the player, Sera
  // and Odette side by side through the corner, CLASH and NEAR MISS popups
  // visible, the crowd alive at the hairpin stands. The staged race runs clear
  // so the scene reads. The simulation itself can fire cut-ins (a skill, an
  // item, a spin), so they are cleared before the staged commentary — otherwise
  // a cut-in would queue over the panel's moment.
  game.event = flavorEvent(game.venue, { ...RACE_EVENTS.clear, type: 'clear', rainFromLapsDone: 1, gustPhase: 0 });
  simulate(game, PLAY_RACE_SECONDS);
  const corner = game.venue.corners.find((c) => c.frac > 0.15) || game.venue.corners[1];
  const cornerDist = game.track.totalLength * corner.frac;
  placeStagedCar(game, game.player, cornerDist - 30, -30, 380);
  placeStagedCar(game, game.cars[4], cornerDist + 10, 5, 380);
  placeStagedCar(game, game.cars[6], cornerDist - 50, 32, 380);
  game.player.wear = 1;
  game.cars[4].wear = 2;
  game.cars[6].wear = 1;
  spawnCollisionSparks(game.particles,
    (game.player.x + game.cars[4].x) / 2, (game.player.y + game.cars[4].y) / 2, 0, -1, 320);
  game.rituals.clash = {
    text: 'CLASH — REN × SERA',
    untilMs: game.race.clockMs + 6000,
    anchor: 4,
    playerInvolved: true,
  };
  game.rituals.nearMiss = { text: 'NEAR MISS +10 ×2', untilMs: game.race.clockMs + 6000 };
  game.cutins = createCutins();
  stageCommentary(game, 'clash');
  return { screen: SCREEN_RACE, bestMs: 0, view: opts.view || 'top' };
}
