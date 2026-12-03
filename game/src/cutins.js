// In-race portrait cut-ins: when a notable moment happens, the driver's portrait
// slides in at the screen edge with their current expression and a signature line —
// brief, stylish, never blocking the driving view. Timing runs on the race clock
// (game.race.clockMs), so a cut-in lasts the same race time in both camera views and
// stays put in a staged screenshot, where the clock is frozen. The slide animation
// runs on the wall clock (performance.now), so it still moves in live play.
//
// A cut-in spec is { portraitKind: 'driver' | 'queen' | 'director', index, expression,
// line, title, sub }: everything the renderer needs, nothing it must look up.

import { DIRECTOR_LINES, DRIVERS, QUEENS, SKILLS, lineFor } from './world.js';

/** How long a cut-in stays on screen, in race-clock ms. */
export const CUTIN_MS = 2200;
/** Slide-in / slide-out time, in wall-clock ms. */
export const CUTIN_SLIDE_MS = 250;

export function createCutins() {
  return { current: null, queue: [] };
}

function nowWall() {
  return typeof performance !== 'undefined' ? performance.now() : 0;
}

/**
 * Build a cut-in spec for a race moment. `kind` is one of: skill, overtake, itemUse,
 * itemHit, finalLap (driverIndex = the driver's livery index) or event (eventType =
 * 'rain' | 'wind' | 'clear', the race director announcing the night's variable).
 */
export function cutinSpec(kind, driverIndex = 0, eventType = 'clear') {
  if (kind === 'event') {
    return {
      portraitKind: 'director',
      index: 0,
      expression: 'focused',
      line: DIRECTOR_LINES[eventType] ?? DIRECTOR_LINES.clear,
      title: 'RACE CONTROL',
      sub: 'DIR. YUKO AMAMIYA',
    };
  }
  const driver = DRIVERS[driverIndex];
  const skill = SKILLS[driver.skill];
  const base = {
    portraitKind: 'driver',
    index: driverIndex,
    title: `#${driver.number} ${driver.short}`,
    sub: `${skill.name.toUpperCase()} · ${driver.epithet.toUpperCase()}`,
  };
  if (kind === 'skill') return { ...base, expression: 'focused', line: lineFor('driver', driverIndex, 'skill') };
  if (kind === 'overtake') return { ...base, expression: 'confident', line: lineFor('driver', driverIndex, 'overtake') };
  if (kind === 'itemUse') return { ...base, expression: 'confident', line: lineFor('driver', driverIndex, 'itemUse') };
  if (kind === 'itemHit') return { ...base, expression: 'frustrated', line: lineFor('driver', driverIndex, 'itemHit') };
  if (kind === 'finalLap') return { ...base, expression: 'focused', line: lineFor('driver', driverIndex, 'finalLap') };
  return { ...base, expression: 'confident', line: lineFor('driver', driverIndex, 'overtake') };
}

/** A queen's cut-in (grid/podium moments): ceremony, victory or surprise. */
export function queenCutinSpec(queenIndex, kind = 'ceremony') {
  const queen = QUEENS[queenIndex];
  const expression = kind === 'surprise' ? 'surprised' : 'confident';
  return {
    portraitKind: 'queen',
    index: queenIndex,
    expression,
    line: lineFor('queen', queenIndex, kind),
    title: queen.name.toUpperCase(),
    sub: queen.role.toUpperCase(),
  };
}

/**
 * Queue a cut-in. When one is already showing, the new one waits (at most one queued —
 * a third moment in the same second is dropped, so the screen never stacks cut-ins).
 * `opts.instant` skips the slide-in (staged screenshots, where the wall clock barely
 * moves between staging and painting).
 */
export function triggerCutin(cutins, spec, clockMs, opts = {}) {
  const cutin = {
    ...spec,
    enteredMs: clockMs,
    untilMs: clockMs + CUTIN_MS,
    enteredWallMs: nowWall() - (opts.instant ? CUTIN_SLIDE_MS + 1 : 0),
  };
  if (!cutins.current) cutins.current = cutin;
  else if (cutins.queue.length === 0) cutins.queue.push(cutin);
  return cutin;
}

/** Expire a finished cut-in and promote the queued one, if any. */
export function updateCutins(cutins, clockMs) {
  if (cutins.current && clockMs >= cutins.current.untilMs) {
    cutins.current = cutins.queue.shift() || null;
  }
}

/** The cut-in on screen right now, or null. */
export function activeCutin(cutins, clockMs) {
  updateCutins(cutins, clockMs);
  return cutins.current;
}

/** Slide progress 0..1 for the cut-in's entry animation (wall clock). */
export function cutinSlideIn(cutin) {
  if (!cutin) return 1;
  const t = (nowWall() - cutin.enteredWallMs) / CUTIN_SLIDE_MS;
  return t >= 1 ? 1 : Math.max(0, t);
}
