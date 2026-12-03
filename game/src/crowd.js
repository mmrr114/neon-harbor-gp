// Cheering spectators — the field's missing piece. Grandstands at the start/finish
// and signature corners, trackside fans along the route, all drawn as coloured
// dot-matrix people doing the wave (a cheap phase offset per column). Fans react:
// when the player passes or overtakes near them they burst into waving and throw a
// capped puff of confetti. Pure state here; the renderers draw it in both views.
//
// Crowd colours are the four team colours plus gold and white; night venues get
// glow sticks (bright dots), Sunset Quay gets warm sunset colours.

import { TRACK_WIDTH } from './config.js';
import { dressingLateral } from './venues.js';
import { pointAt } from './track.js';
import { spawnConfetti } from './particles.js';

export const CROWD_COLORS = ['#f2c94c', '#ff2e88', '#19d3ff', '#eef1f5', '#a6ff00', '#ff7a00'];
export const CROWD_COLORS_SUNSET = ['#ffd98a', '#ff9ecf', '#ff7a3c', '#f5f2e8', '#19d3ff', '#f2c94c'];

/** How close the player must pass a fan group to set it off, in world px. */
export const FAN_REACT_DIST = 380;
/** Excitement decays back to calm over this many seconds. */
export const EXCITEMENT_DECAY = 1.6;

/**
 * Build the crowd for a venue from its dressing list: grandstands (with their
 * width and roof) and fan groups (standing figures at corners and the home
 * straight). Positions come from the track itself, so every venue gets its own.
 */
export function createCrowd(track, venue) {
  const grandstands = [];
  const fans = [];
  for (const item of venue.dressing) {
    const dist = track.totalLength * item.frac;
    const p = pointAt(track, dist);
    const lateral = dressingLateral(item.kind, item.side);
    const x = p.x + p.nx * lateral;
    const y = p.y + p.ny * lateral;
    if (item.kind === 'grandstand') {
      grandstands.push({
        x, y, w: item.w, h: 64, angle: p.angle,
        colors: venue.id === 'sunset' ? CROWD_COLORS_SUNSET : CROWD_COLORS,
        phase: item.frac * 9,
      });
    } else if (item.kind === 'fans') {
      fans.push({
        x, y, count: item.count, angle: p.angle,
        colors: venue.id === 'sunset' ? CROWD_COLORS_SUNSET : CROWD_COLORS,
        excitement: 0, phase: item.frac * 13, dist,
      });
    }
  }
  return { grandstands, fans };
}

/** The wave offset (px) for crowd column `c`, row `r` at wall-clock `nowMs`. */
export function waveOffset(nowMs, c, r, phase = 0) {
  return Math.sin(nowMs / 320 + c * 0.8 + r * 1.7 + phase) * 2;
}

/**
 * One fixed step of crowd reaction: excitement decays, and a fan group the player
 * just passed bursts into waving and throws a capped puff of confetti. `onOvertake`
 * is true on the step the player gains a place — every nearby group joins in.
 */
export function updateCrowd(game, dt, onOvertake) {
  const crowd = game.crowd;
  if (!crowd) return;
  const player = game.player;
  for (const group of crowd.fans) {
    group.excitement = Math.max(0, group.excitement - dt / EXCITEMENT_DECAY);
    const d = Math.hypot(player.x - group.x, player.y - group.y);
    if (d < FAN_REACT_DIST || (onOvertake && d < FAN_REACT_DIST * 2)) {
      if (group.excitement < 0.6) {
        spawnConfetti(game.particles, group.x, group.y - 10, group.colors);
      }
      group.excitement = 1;
    }
  }
  // The home grandstand roars when the player crosses the line.
  const home = crowd.grandstands[0];
  if (home) {
    const d = Math.hypot(player.x - home.x, player.y - home.y);
    if (d < FAN_REACT_DIST) home.roar = 1;
  }
  // Every grandstand's roar decays back to calm once the moment has passed.
  for (const g of crowd.grandstands) {
    if (g.roar) g.roar = Math.max(0, g.roar - dt / EXCITEMENT_DECAY);
  }
}

/**
 * A big clash near the stands: the crowd gasps — every fan group and grandstand
 * within earshot bursts into waving (the roar reads as glow sticks in both views).
 * Confetti comes later, when the player recovers a place out of the incident
 * (updateCrowd's overtake burst).
 */
export function crowdClash(game, x, y) {
  const crowd = game.crowd;
  if (!crowd) return;
  for (const group of crowd.fans) {
    if (Math.hypot(x - group.x, y - group.y) < 600) group.excitement = 1;
  }
  for (const g of crowd.grandstands) {
    if (Math.hypot(x - g.x, y - g.y) < 700) g.roar = 1;
  }
}
