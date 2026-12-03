// The screenshot scenes behind ?shot=start|play|end|title. Each one plays the real
// rules forward from a fresh game for a fixed number of steps, steered by the same
// autopilot brain the rivals use, so the frame is what a short game really looks like
// and the same seed always gives the same frame.
//
// v6 staging:
//   start — the cover: the TRACK SELECT — three venue cards with zone-coloured
//           circuit maps, landmark labels and venue accent glows.
//   play  — CHASE VIEW mid-race on HARBOUR LOOP with Riko Tachibana's LIVE
//           commentary panel showing (excited expression) and the dashboard.
//   end   — TOP-DOWN on VOLT DISTRICT, eight seconds in — the richer street
//           scenery (shopfronts, traffic lights, rail line, fountain) and the crowd.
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
    // name plates under each queen — and Riko Tachibana's broadcast intro panel
    // with the venue and race-variable call.
    return { screen: SCREEN_GRID, bestMs: 0 };
  }
  if (name === 'start') {
    // The cover: the track select — three venue cards with zone-coloured circuit
    // maps, landmark labels and venue accent glows; Sunset Quay selected.
    return { screen: SCREEN_TRACKS, trackSelectIndex: 1, bestMs: 0 };
  }
  if (name === 'end') {
    // Top-down race action on VOLT DISTRICT, eight seconds in — shopfronts,
    // traffic lights, the rail line, the plaza fountain and the cheering crowd.
    // The staged race runs clear so the neon street scene reads.
    if (!opts.venue) setVenue(game, 'volt');
    game.event = flavorEvent(game.venue, { ...RACE_EVENTS.clear, type: 'clear', rainFromLapsDone: 1, gustPhase: 0 });
    simulate(game, PLAY_RACE_SECONDS);
    return { screen: SCREEN_RACE, bestMs: 0, view: opts.view || 'top' };
  }
  // play: eight seconds of racing from the grid on HARBOUR LOOP in the CHASE VIEW,
  // with Riko's LIVE commentary panel staged (an overtake call, excited face) and
  // the dashboard along the bottom. The staged race runs clear so the panel and
  // the dashboard read. The simulation itself can fire cut-ins (a skill, an item,
  // a spin), so they are cleared before the staged commentary — otherwise a
  // cut-in would queue over the panel's moment.
  game.event = flavorEvent(game.venue, { ...RACE_EVENTS.clear, type: 'clear', rainFromLapsDone: 1, gustPhase: 0 });
  simulate(game, PLAY_RACE_SECONDS);
  game.cutins = createCutins();
  stageCommentary(game, 'overtake');
  return { screen: SCREEN_RACE, bestMs: 0, view: opts.view || 'chase' };
}
