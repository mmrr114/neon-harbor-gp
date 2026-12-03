// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh game for a fixed number of steps, steered by the same autopilot brain the
// rivals use, so the frame is what a short game really looks like and the same seed always
// gives the same frame.

import { STEP } from './config.js';
import { autopilotInput, resetGame, stepGame } from './game.js';
import { SCREEN_GRID, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const START_RACE_SECONDS = 3;
const END_LIMIT_SECONDS = 420;

/** Advance the race `seconds` with the autopilot driving the player; stop early if it ends. */
function simulate(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepGame(game, autopilotInput(game, 0), STEP);
    if (game.race.over) break;
  }
}

/**
 * Set `game` to the named scene (start, play or end) and return the screen to draw over it
 * and the best lap to show.
 */
export function stageShot(name, game) {
  resetGame(game);
  if (name === 'title') {
    // The title screen: hero car beside the Harbour Lights captain.
    return { screen: SCREEN_TITLE, bestMs: 84320 };
  }
  if (name === 'play') {
    // The pre-race grid: the four Harbour Lights lining the grid with the 8 cars,
    // name plates under each queen — the money shot.
    return { screen: SCREEN_GRID, bestMs: 0 };
  }
  if (name === 'end') {
    // A whole race, driven by the autopilot, until the player takes the flag: the
    // podium screen with the queens, wreath and trophy, plus real standings.
    simulate(game, END_LIMIT_SECONDS);
    return { screen: game.race.over ? SCREEN_RESULTS : SCREEN_RACE, bestMs: game.player.bestLapMs || 0 };
  }
  // start: three seconds of racing from the grid — mid-pack on the start/finish straight.
  simulate(game, START_RACE_SECONDS);
  return { screen: SCREEN_RACE, bestMs: 0 };
}
