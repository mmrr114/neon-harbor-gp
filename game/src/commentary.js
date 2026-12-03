// Live commentary: Riko Tachibana calls the race from the booth. Pure logic, no
// canvas — the game hooks the event stream it already emits (overtakes, drift
// banks, sector splits, item pickups and uses, skill fires, spins, laps) and this
// module turns each event into a line + expression for the commentary panel.
// Nothing here invents events: every trigger is a real moment the race produced.
//
// A commentary line is { type, line, expression, untilMs } on the race clock.
// `expression` is one of Riko's five broadcast expressions — neutral, excited,
// surprised, intense, celebrating — mapped to the painter in world.js.

import { COMMENTATOR_LINES, commentatorPainterExpression, commentaryLine } from './world.js';

/** How long a commentary line stays on screen, in race-clock ms. */
export const COMMENTARY_MS = 4200;
/** How long a staged commentary line stays up in a screenshot, in race-clock ms. */
export const COMMENTARY_STAGE_MS = 6000;

/** The expression Riko wears for each race event. */
export const COMMENTARY_EXPRESSIONS = {
  start: 'excited',
  overtake: 'excited',
  positionLoss: 'surprised',
  drift: 'excited',
  itemPickup: 'neutral',
  itemUse: 'excited',
  skill: 'excited',
  incident: 'surprised',
  clash: 'surprised',
  nearMiss: 'excited',
  sector: 'neutral',
  sectorBest: 'excited',
  lap: 'neutral',
  finalLap: 'intense',
  finish: 'celebrating',
  intro: 'neutral',
  podium: 'celebrating',
};

/** The event types this module can be told about. */
export const COMMENTARY_EVENT_TYPES = Object.keys(COMMENTARY_EXPRESSIONS);

export function createCommentary() {
  return {
    current: null,
    // Bookkeeping the hooks in game.js use to spot new events.
    started: false,
    finished: false,
    prevPosition: 8,
    driftBanked: 0,
  };
}

/**
 * Tell Riko about a race event: pick a line variant from the seeded RNG, set the
 * expression for the event, and put it on screen for COMMENTARY_MS of race time.
 * A newer line replaces the one showing — live booth, latest moment wins.
 * Returns the line shown, or null when the game has no commentary state.
 */
export function noteCommentary(game, type, clockMs) {
  if (!game || !game.commentary) return null;
  const expression = COMMENTARY_EXPRESSIONS[type] || 'neutral';
  const line = commentaryLine(type, game.rng);
  const shown = {
    type,
    line,
    expression,
    painterExpression: commentatorPainterExpression(expression),
    untilMs: clockMs + COMMENTARY_MS,
  };
  game.commentary.current = shown;
  return shown;
}

/** Stage a commentary line for a screenshot: same as a live note, longer expiry. */
export function stageCommentary(game, type) {
  if (!game || !game.commentary) return null;
  const expression = COMMENTARY_EXPRESSIONS[type] || 'neutral';
  const line = commentaryLine(type, game.rng);
  const shown = {
    type,
    line,
    expression,
    painterExpression: commentatorPainterExpression(expression),
    untilMs: game.race.clockMs + COMMENTARY_STAGE_MS,
  };
  game.commentary.current = shown;
  return shown;
}

/** The commentary line on screen right now, or null once its race-clock expiry passes. */
export function activeCommentary(commentary, clockMs) {
  if (!commentary || !commentary.current) return null;
  if (clockMs >= commentary.current.untilMs) {
    commentary.current = null;
    return null;
  }
  return commentary.current;
}

/** Is `type` a real commentary event with lines and an expression? */
export function isCommentaryType(type) {
  return Object.prototype.hasOwnProperty.call(COMMENTATOR_LINES, type)
    && Object.prototype.hasOwnProperty.call(COMMENTARY_EXPRESSIONS, type);
}
