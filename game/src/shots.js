// The screenshot scenes behind ?shot=start|play|end|title. Each one plays the real
// rules forward from a fresh game for a fixed number of steps, steered by the same
// autopilot brain the rivals use, so the frame is what a short game really looks like
// and the same seed always gives the same frame.
//
// v5 staging:
//   start — the cover: the CHASE VIEW on SUNSET QUAY at sunset — sea, palms, the low
//           sun, a packed animated grandstand ahead, the full racing dashboard.
//   play  — top-down race action on HARBOUR LOOP at night, eight seconds in, near the
//           top grandstand — neon zones, the cheering crowd, a driver CUT-IN.
//   end   — the TRACK SELECT screen: three venue cards with whole-circuit previews,
//           Sunset Quay selected.
//   title — the pre-race GRID with the Harbour Lights presenting, on Harbour Loop.
//
// ?venue=X&view=Y override the staged venue and camera (headless verification of
// every venue in both views).

import { STEP } from './config.js';
import { autopilotInput, resetGame, setVenue, stepGame } from './game.js';
import { createCutins } from './cutins.js';
import { flavorEvent } from './venues.js';
import { RACE_EVENTS } from './world.js';
import { SCREEN_CODEX, SCREEN_GRID, SCREEN_RACE, SCREEN_TRACKS } from './render.js';

const START_RACE_SECONDS = 2;
const PLAY_RACE_SECONDS = 8;

/** Advance the race `seconds` with the autopilot driving the player; stop early if it ends. */
function simulate(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepGame(game, autopilotInput(game, 0), STEP);
    if (game.race.over) break;
  }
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
    // name plates under each queen — the money shot.
    return { screen: SCREEN_GRID, bestMs: 0 };
  }
  if (name === 'end') {
    // The track select: three venue cards with previews, Sunset Quay selected.
    return { screen: SCREEN_TRACKS, trackSelectIndex: 1, bestMs: 0 };
  }
  if (name === 'play') {
    // Top-down race action, eight seconds in, near the top grandstand, with Ren's
    // overtake cut-in staged at the screen edge: confident face, signature line.
    // The simulation itself can fire cut-ins (a skill, an item, a spin), so they are
    // cleared before the staged one is triggered — otherwise it would queue behind
    // a moment from the sim.
    // The event is flavoured for the venue: rain at the Quay is a sea shower,
    // in the District it is neon rain — the HUD chip must never say HARBOUR on
    // another circuit.
    game.event = flavorEvent(game.venue, { ...RACE_EVENTS.rain, type: 'rain', rainFromLapsDone: 0, gustPhase: 0 });
    simulate(game, PLAY_RACE_SECONDS);
    game.cutins = createCutins();
    return { screen: SCREEN_RACE, bestMs: 0, view: opts.view || 'top', cutin: { kind: 'overtake', driverIndex: 0 } };
  }
  // start: two seconds of racing from the grid on SUNSET QUAY at golden hour, in
  // the CHASE VIEW — sea, palms, the low sun, a packed grandstand ahead, the
  // dashboard along the bottom. The staged race runs clear so the sunset reads.
  // Two seconds, not three: the field reaches the first item box around 2.5 s,
  // and a slick in the cover shot would spin the player out of frame.
  if (!opts.venue) setVenue(game, 'sunset');
  // The clear event, flavoured for the venue: GOLDEN HOUR at the Quay, CLEAR
  // NIGHT elsewhere — the HUD chip must match the sky.
  game.event = flavorEvent(game.venue, { ...RACE_EVENTS.clear, type: 'clear', rainFromLapsDone: 1, gustPhase: 0 });
  simulate(game, START_RACE_SECONDS);
  return { screen: SCREEN_RACE, bestMs: 0, view: opts.view || 'chase' };
}
