// Race rituals: the cheap moments that make a race feel like an event. Pure logic,
// no canvas, so the mechanics tests drive them directly.
//
// - DRIFT SCORE: drifting banks points while the tail is out; the chain multiplier
//   grows one step every two seconds of continuous drift, up to x5. When the drift
//   ends, the points bank and a popup shows for a moment.
// - SECTOR SPLITS: two splits a lap (at 1/3 and 2/3), each compared with the best
//   lap's sector — a negative delta means the driver is up on their best.
// - OVERTAKE CALLOUTS: when the player gains a place, a chip names the new position.
// - START LIGHTS: the gantry lights — three reds counting down, out at GO.

import { SECTOR_FRACS } from './venues.js';

/** Drift points per second of drifting, before the chain multiplier. */
export const DRIFT_POINTS_PER_SECOND = 12;
/** A drift shorter than this banks nothing — it was a wiggle, not a drift. */
export const DRIFT_MIN_SECONDS = 0.5;
/** How long the drift popup stays on screen after the drift ends, in race-clock ms. */
export const DRIFT_POPUP_MS = 1500;
/** How long an overtake chip or a sector split stays on screen, in race-clock ms. */
export const CALLOUT_MS = 2200;

export function createRituals() {
  return {
    drift: { drifting: false, chainTime: 0, points: 0, banked: 0, popupText: '', popupUntilMs: 0 },
    sectors: { bestS1Ms: 0, bestS2Ms: 0, lapS1Ms: 0, lastSplit: null },
    overtake: { from: 0, to: 0, untilMs: 0 },
    // v7 contact chips: a clash callout, a near-miss popup and the RIVAL flag —
    // all { text, untilMs } (rival: { short, dir, untilMs }), all null when quiet.
    clash: null,
    nearMiss: null,
    rival: null,
    prevPosition: 8,
    prevTotalDist: 0,
  };
}

/** The chain multiplier for `chainTime` seconds of continuous drift: +1 per 2 s, capped at x5. */
export function driftChainMult(chainTime) {
  return 1 + Math.min(4, Math.floor(chainTime / 2));
}

/**
 * One fixed step of drift scoring for the player's car. `drifting` and `speedKmh`
 * come from the physics step; `clockMs` is the race clock. Points only count
 * above 60 km/h, and only bank when the drift lasted at least half a second.
 */
export function updateDrift(rituals, drifting, speedKmh, dt, clockMs) {
  const d = rituals.drift;
  const active = drifting && speedKmh > 60;
  if (active) {
    d.drifting = true;
    d.chainTime += dt;
    d.points += DRIFT_POINTS_PER_SECOND * driftChainMult(d.chainTime) * dt;
  } else if (d.drifting) {
    d.drifting = false;
    if (d.chainTime >= DRIFT_MIN_SECONDS && d.points >= 10) {
      const banked = Math.floor(d.points);
      d.banked += banked;
      const mult = driftChainMult(d.chainTime);
      d.popupText = `DRIFT +${banked}${mult > 1 ? `  ×${mult}` : ''}`;
      d.popupUntilMs = clockMs + DRIFT_POPUP_MS;
    }
    d.chainTime = 0;
    d.points = 0;
  }
  return d;
}

/**
 * Watch the player's total lap distance for sector crossings. A sector boundary is
 * crossed when the lap distance passes it (the race clock gives the sector time).
 * Returns the split just recorded, or null. `bestSectors` is { s1, s2 } in ms from
 * the venue's best lap (0 when no best lap is set).
 */
export function updateSectors(rituals, totalDist, lapStartMs, clockMs, totalLength, bestSectors) {
  const s = rituals.sectors;
  const L = totalLength;
  const lapBase = Math.floor(totalDist / L) * L;
  let split = null;
  for (let i = 0; i < SECTOR_FRACS.length; i += 1) {
    const boundary = lapBase + L * SECTOR_FRACS[i];
    if (rituals.prevTotalDist < boundary && totalDist >= boundary) {
      const sectorMs = clockMs - lapStartMs - (i === 1 ? s.lapS1Ms : 0);
      if (i === 0) s.lapS1Ms = sectorMs;
      const best = i === 0 ? (bestSectors?.s1 ?? 0) : (bestSectors?.s2 ?? 0);
      const deltaMs = best > 0 ? sectorMs - best : 0;
      split = {
        sector: i === 0 ? 'S1' : 'S2',
        sectorMs,
        deltaMs,
        hasBest: best > 0,
        untilMs: clockMs + CALLOUT_MS,
      };
      s.lastSplit = split;
    }
  }
  rituals.prevTotalDist = totalDist;
  return split;
}

/** Format a sector delta in seconds: "-0.234" (up on best) or "+0.512". */
export function formatSectorDelta(deltaMs) {
  const sign = deltaMs <= 0 ? '−' : '+';
  return `${sign}${(Math.abs(deltaMs) / 1000).toFixed(3)}`;
}

/**
 * When a lap completes, keep its sector splits if the lap is the best so far.
 * Returns the new best sectors, or null when the lap was not a best.
 */
export function recordLapSectors(rituals, lapMs, lapS1Ms, bestLapMs) {
  if (lapMs <= 0 || lapS1Ms <= 0 || lapS1Ms >= lapMs) return null;
  if (bestLapMs !== 0 && lapMs >= bestLapMs) return null;
  const best = { s1: Math.round(lapS1Ms), s2: Math.round(lapMs - lapS1Ms) };
  rituals.sectors.bestS1Ms = best.s1;
  rituals.sectors.bestS2Ms = best.s2;
  return best;
}

/**
 * One step of the overtake callout: when the player's position improves, name the
 * new position for a moment. Returns the callout just set, or null.
 */
export function updateOvertake(rituals, position, clockMs) {
  const prev = rituals.prevPosition;
  rituals.prevPosition = position;
  if (position < prev) {
    rituals.overtake = { from: prev, to: position, untilMs: clockMs + CALLOUT_MS };
    return rituals.overtake;
  }
  // Losing a place retires the chip at once: a stale "OVERTAKE — P7" over a P8
  // tower would read as a bug, not a celebration.
  if (position > prev) rituals.overtake = null;
  return null;
}

/**
 * The gantry start lights for a screen and countdown label. Returns { reds, green }:
 * three reds lit while waiting on the grid, counting down 3-2-1, all out at GO and
 * green once the race is running.
 */
export function startLightsFor(screen, countdownText) {
  if (screen === 'countdown') {
    if (countdownText === '3') return { reds: 3, green: false };
    if (countdownText === '2') return { reds: 2, green: false };
    if (countdownText === '1') return { reds: 1, green: false };
    return { reds: 0, green: true };
  }
  if (screen === 'grid') return { reds: 3, green: false };
  return { reds: 0, green: true };
}
