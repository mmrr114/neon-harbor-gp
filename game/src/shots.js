// The screenshot scenes behind ?shot=start|play|end|title. Each one plays the real
// rules forward from a fresh game for a fixed number of steps, steered by the same
// autopilot brain the rivals use, so the frame is what a short game really looks like
// and the same seed always gives the same frame.
//
// v4 staging:
//   start — the cover: the CHASE VIEW at speed in the rain, rivals ahead, the full
//           racing dashboard (speedometer, boost, skill, item) along the bottom.
//   play  — top-down race action with a driver CUT-IN (expression + catchphrase).
//   end   — the pre-race GRID with the Harbour Lights presenting.
//   title — the TEAM PRESENTATION: the queens in their racing suits.

import { STEP } from './config.js';
import { autopilotInput, resetGame, stepGame } from './game.js';
import { createCutins } from './cutins.js';
import { RACE_EVENTS } from './world.js';
import { SCREEN_CODEX, SCREEN_GRID, SCREEN_RACE } from './render.js';

const START_RACE_SECONDS = 3;
const PLAY_RACE_SECONDS = 6;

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
 * and any cut-in to stage.
 */
export function stageShot(name, game) {
  resetGame(game);
  if (name === 'title') {
    // The team presentation: the four Harbour Lights in their racing suits
    // presenting the league teams, with the new drivers and the race director.
    return { screen: SCREEN_CODEX, codexTab: 2, bestMs: 0 };
  }
  if (name === 'end') {
    // The pre-race grid: the four Harbour Lights lining the grid with the 8 cars,
    // name plates under each queen — the money shot.
    return { screen: SCREEN_GRID, bestMs: 0 };
  }
  if (name === 'play') {
    // Top-down race action, six seconds in, with Ren's overtake cut-in staged at the
    // screen edge: confident face, signature line. The simulation itself can fire
    // cut-ins (a skill, an item, a spin), so they are cleared before the staged one
    // is triggered — otherwise it would queue behind a moment from the sim.
    game.event = { ...RACE_EVENTS.rain, type: 'rain', rainFromLapsDone: 0, gustPhase: 0 };
    simulate(game, PLAY_RACE_SECONDS);
    game.cutins = createCutins();
    return { screen: SCREEN_RACE, bestMs: 0, view: 'top', cutin: { kind: 'overtake', driverIndex: 0 } };
  }
  // start: three seconds of racing from the grid in the RAIN event, in the CHASE VIEW
  // — wet sheen, rain streaks, rivals ahead, the dashboard along the bottom. The
  // staged race rains from the start so the cover shows the weather.
  game.event = { ...RACE_EVENTS.rain, type: 'rain', rainFromLapsDone: 0, gustPhase: 0 };
  simulate(game, START_RACE_SECONDS);
  return { screen: SCREEN_RACE, bestMs: 0, view: 'chase' };
}
