// Car-to-car contact, rivalry and aggression: the v7 collision system. Pure logic,
// no canvas — the mechanics tests drive it directly. Every pair of cars is checked
// once a step (8 cars = 28 pairs); a swept-circle test catches contacts even when a
// fast car would otherwise tunnel through another between steps. All masses are
// equal, so the impulse is a symmetric momentum exchange along the impact normal.
// Aggression is arcade spice, never race-ruining: no permanent damage, no AI that
// camps or griefs, recovery always quick.

import { CAR, TRACK_WIDTH } from './config.js';
import { DRIVERS } from './world.js';
import { curvatureMax, pointAt, wrappedDelta } from './track.js';
import { spawnCollisionSparks } from './particles.js';
import { noteCommentary } from './commentary.js';
import { crowdClash } from './crowd.js';

/** Contact radius per car (the car is 34 px long, 18 wide): centres closer than
 * 2x this are touching. */
export const CONTACT_RADIUS = 17;
/** Closing speed (px/s) that counts as a hard hit: grip loss, slide, shake, thud. */
export const HARD_FORCE = 240;
/** Closing speed that leaves visible wear (scratch/dent decals, visual only). */
export const WEAR_FORCE = 160;
/** Closing speed that also freezes the frame for a beat (hit-stop). */
export const SHUNT_FORCE = 380;
/** The capped lateral shove of a shoulder bump (px/s): rattles, never wrecks. */
export const BUMP_FORCE = 110;
/** A bump only happens at racing speed, in a corner, side by side. */
export const BUMP_SPEED_MIN = 250;
export const BUMP_LATERAL_MIN = 26;
export const BUMP_LATERAL_MAX = 50;
export const BUMP_ALONG_MAX = 45;
export const BUMP_COOLDOWN_MS = 5000;
/** The cap on a bumped car's lateral speed after the shove. */
export const BUMP_LATERAL_CAP = 220;
/** Near-miss gates: edge-to-edge lateral gap, and the speed that counts. */
export const NEAR_MISS_LATERAL_MAX = 14;
export const NEAR_MISS_ALONG_MAX = 42;
export const NEAR_MISS_SPEED_MIN = 260;
export const NEAR_MISS_COOLDOWN_MS = 1500;
export const NEAR_MISS_COMBO_WINDOW_MS = 2500;
/** Riko calls a clash at most this often, and only when the player is in it. */
export const CLASH_CALL_COOLDOWN_MS = 2500;
/** Defensive blocking: the gap and line a follower must hold to trigger it. */
export const BLOCK_GAP_MAX = 190;
export const BLOCK_LATERAL_MAX = 55;
export const BLOCK_COOLDOWN_MS = 7000;
export const BLOCK_HOLD_MS = 1400;
/** A rival within this lap gap races measurably harder (and shows the RIVAL chip). */
export const RIVAL_GAP_MAX = 260;
export const RIVAL_CHIP_GAP_MAX = 220;

/** Are the two drivers a named codex rivalry (either direction)? */
export function isRivalPair(aIndex, bIndex) {
  return DRIVERS[aIndex].rival === bIndex || DRIVERS[bIndex].rival === aIndex;
}

/** Per-race contact bookkeeping, reset with the race. */
export function createContactState() {
  return {
    lastClashMs: -1e9,
    lastCallMs: -1e9,
    lastScrapeMs: -1e9,
    lastWhooshMs: -1e9,
    nearMissCombo: 0,
    nearMissComboUntilMs: 0,
    nmCooldown: new Map(),
    wallNmUntilMs: 0,
    totalEvents: 0,
    hardHits: 0,
    bumps: 0,
    nearMisses: 0,
  };
}

/**
 * The swept-circle test: the relative segment of b around a over the step, and
 * whether it ever comes within `radius` of the origin. Catches a car that passes
 * clean through another between two sampled positions.
 */
export function sweptHit(ax, ay, apx, apy, bx, by, bpx, bpy, radius) {
  const r0x = apx - bpx;
  const r0y = apy - bpy;
  const r1x = ax - bx;
  const r1y = ay - by;
  const dx = r1x - r0x;
  const dy = r1y - r0y;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 1e-9) {
    t = -(r0x * dx + r0y * dy) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
  }
  const cx = r0x + dx * t;
  const cy = r0y + dy * t;
  return cx * cx + cy * cy < radius * radius;
}

/**
 * Resolve every car-to-car contact this step. Returns the events, each
 * { kind, a, b, force, x, y, nx, ny } with kind 'hard' | 'shunt' | 'soft' |
 * 'scrape'. The impulse is a momentum exchange along the impact normal with
 * restitution 0.35 (0.5 for a rear-end shunt); hard hits also set a recoverable
 * 0.5 s slide on both cars and leave visible wear. Finished cars never collide:
 * they are parked past the flag, off the racing line's fight.
 */
export function resolveCarContacts(game) {
  const cars = game.cars;
  const events = [];
  const R = CONTACT_RADIUS * 2;
  for (let i = 0; i < cars.length; i += 1) {
    const a = cars[i];
    if (a.finished) continue;
    for (let j = i + 1; j < cars.length; j += 1) {
      const b = cars[j];
      if (b.finished) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      // A teleport (a staged shot, a reset) moves a car further in one step than
      // any real speed allows: fall back to the current positions only, so the
      // swept test never invents a contact out of a jump.
      const aMoved = Math.hypot(a.x - (a.px ?? a.x), a.y - (a.py ?? a.y));
      const bMoved = Math.hypot(b.x - (b.px ?? b.x), b.y - (b.py ?? b.y));
      const touching = dist < R || (aMoved < 200 && bMoved < 200
        && sweptHit(a.x, a.y, a.px ?? a.x, a.py ?? a.y, b.x, b.y, b.px ?? b.x, b.py ?? b.y, R));
      if (!touching) continue;
      // Impact normal. From the current positions when the cars overlap — but
      // when they already passed through each other this step (a swept hit with
      // no current overlap), the crossing normal is the relative-motion direction:
      // the current delta points along the line they crossed on, but the wrong
      // way round for the impulse.
      let nx;
      let ny;
      if (dist < R && dist > 1e-6) {
        nx = dx / dist;
        ny = dy / dist;
      } else if (dist >= R) {
        const rx = (a.x - b.x) - ((a.px ?? a.x) - (b.px ?? b.x));
        const ry = (a.y - b.y) - ((a.py ?? a.y) - (b.py ?? b.y));
        const rl = Math.hypot(rx, ry);
        if (rl > 1e-6) {
          nx = rx / rl;
          ny = ry / rl;
        } else {
          nx = dist > 1e-6 ? dx / dist : 1;
          ny = dist > 1e-6 ? dy / dist : 0;
        }
      } else {
        nx = 1;
        ny = 0;
      }
      const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; // > 0: closing
      const force = vn;
      // Positional correction: push the pair apart along the normal.
      if (dist < R && dist > 1e-6) {
        const push = (R - dist) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
      if (force <= 0) {
        // Overlapping but separating (or static): no impulse, but a slow grind
        // still bleeds a little speed and throws a spark tick.
        if (dist < R) {
          events.push({ kind: 'scrape', a, b, force: 0, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, nx, ny });
          a.vx *= 0.985;
          a.vy *= 0.985;
          b.vx *= 0.985;
          b.vy *= 0.985;
        }
        continue;
      }
      // A rear-end shunt is when the normal runs along the victim's heading: the
      // car ahead is the one being pushed, whichever index it holds.
      const aFwdX = Math.cos(a.angle);
      const aFwdY = Math.sin(a.angle);
      const bFwdX = Math.cos(b.angle);
      const bFwdY = Math.sin(b.angle);
      const shuntB = (nx * bFwdX + ny * bFwdY) > 0.7; // b ahead, a shunts it
      const shuntA = (nx * aFwdX + ny * aFwdY) < -0.7; // a ahead, b shunts it
      const shunt = shuntB || shuntA;
      const e = shunt ? 0.5 : 0.35;
      const impulse = ((1 + e) * force) / 2;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      if (shuntB) {
        b.vx += nx * 45;
        b.vy += ny * 45;
        a.vx -= nx * 25;
        a.vy -= ny * 25;
      } else if (shuntA) {
        a.vx -= nx * 45;
        a.vy -= ny * 45;
        b.vx += nx * 25;
        b.vy += ny * 25;
      }
      const hard = force >= HARD_FORCE;
      if (force >= WEAR_FORCE) {
        a.wear = Math.min(4, (a.wear || 0) + 1);
        b.wear = Math.min(4, (b.wear || 0) + 1);
      }
      if (hard) {
        a.slideTimer = 0.5;
        b.slideTimer = 0.5;
      }
      events.push({
        kind: hard ? (shunt ? 'shunt' : 'hard') : 'soft',
        a, b, force,
        x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, nx, ny,
      });
    }
  }
  return events;
}

/**
 * Shoulder bumps: an aggressive-trait driver (Sera's Dive Bomb character, Sable's
 * Red Mist) leaning on a car alongside through a corner. Once per encounter
 * (5 s cooldown per driver), force-capped so the target is rattled, never wrecked.
 */
export function updateBumps(game) {
  const events = [];
  const clock = game.race.clockMs;
  const L = game.track.totalLength;
  for (let i = 1; i < game.cars.length; i += 1) {
    const car = game.cars[i];
    if (car.finished || car.spinTimer > 0) continue;
    const driver = game.drivers[i];
    const trait = DRIVERS[car.liveryIndex].trait;
    const skill = DRIVERS[car.liveryIndex].skill;
    const aggressive = trait === 'late-braker' || skill === 'red-mist' || skill === 'dive-bomb';
    if (!aggressive) continue;
    if (clock < driver.bumpCdMs) continue;
    if (Math.hypot(car.vx, car.vy) < BUMP_SPEED_MIN) continue;
    // Bumps happen in corners, not on straights.
    if (Math.abs(curvatureMax(game.track, car.progress + 50, car.progress + 400)) < 0.002) continue;
    let target = null;
    let targetAlong = Infinity;
    for (const other of game.cars) {
      if (other === car || other.finished || other.spinTimer > 0) continue;
      const along = Math.abs(wrappedDelta(car.progress, other.progress, L));
      const lat = Math.abs((other.lateral || 0) - (car.lateral || 0));
      if (along < BUMP_ALONG_MAX && lat > BUMP_LATERAL_MIN && lat < BUMP_LATERAL_MAX && along < targetAlong) {
        target = other;
        targetAlong = along;
      }
    }
    if (!target) continue;
    if (Math.hypot(target.vx, target.vy) < BUMP_SPEED_MIN) continue;
    // A capped lateral lean along the track normal, away from the bumper.
    const p = pointAt(game.track, car.progress);
    const dir = Math.sign((target.lateral || 0) - (car.lateral || 0)) || 1;
    const nx = p.nx * dir;
    const ny = p.ny * dir;
    // The target's right vector is the track normal when it is on the racing
    // line, so the shove lands on its lateral speed — capped, so it can never
    // spin the target out.
    const tFwdX = Math.cos(target.angle);
    const tFwdY = Math.sin(target.angle);
    const tRgtX = -tFwdY;
    const tRgtY = tFwdX;
    const vF = target.vx * tFwdX + target.vy * tFwdY;
    const vL = target.vx * tRgtX + target.vy * tRgtY;
    const cappedL = Math.max(-BUMP_LATERAL_CAP, Math.min(BUMP_LATERAL_CAP, vL + BUMP_FORCE * dir)) - vL;
    target.vx = tFwdX * vF + tRgtX * (vL + cappedL);
    target.vy = tFwdY * vF + tRgtY * (vL + cappedL);
    car.vx *= 0.98;
    car.vy *= 0.98; // leaning on costs the bumper a little speed
    driver.bumpCdMs = clock + BUMP_COOLDOWN_MS;
    events.push({
      kind: 'bump', a: car, b: target, force: BUMP_FORCE,
      x: (car.x + target.x) / 2, y: (car.y + target.y) / 2, nx, ny,
    });
  }
  return events;
}

/** A near miss: alongside at speed, edge-to-edge within a whisker, no contact.
 * Chains into a combo counter while they keep coming inside the window. */
function registerNearMiss(game, clock) {
  const state = game.contact;
  state.nearMisses += 1;
  state.nearMissCombo = clock <= state.nearMissComboUntilMs ? state.nearMissCombo + 1 : 1;
  state.nearMissComboUntilMs = clock + NEAR_MISS_COMBO_WINDOW_MS;
  const points = 10 * state.nearMissCombo;
  game.rituals.nearMiss = {
    text: `NEAR MISS +${points}${state.nearMissCombo > 1 ? ` ×${state.nearMissCombo}` : ''}`,
    untilMs: clock + 2200,
  };
  game.fx.audio.push({ type: 'whoosh' });
  if (clock - state.lastWhooshMs > 4000) {
    state.lastWhooshMs = clock;
    noteCommentary(game, 'nearMiss', clock);
  }
}

export function updateNearMiss(game) {
  const player = game.player;
  const clock = game.race.clockMs;
  const state = game.contact;
  const speed = Math.hypot(player.vx, player.vy);
  const L = game.track.totalLength;
  for (const other of game.cars) {
    if (other === player || other.finished) continue;
    const along = Math.abs(wrappedDelta(player.progress, other.progress, L));
    if (along > NEAR_MISS_ALONG_MAX) continue;
    const edgeGap = Math.abs((other.lateral || 0) - (player.lateral || 0)) - CAR.width;
    if (edgeGap < 0 || edgeGap > NEAR_MISS_LATERAL_MAX) continue;
    if (speed < NEAR_MISS_SPEED_MIN) continue;
    if (clock < (state.nmCooldown.get(other.liveryIndex) || 0)) continue;
    state.nmCooldown.set(other.liveryIndex, clock + NEAR_MISS_COOLDOWN_MS);
    registerNearMiss(game, clock);
    return;
  }
  // Wall near-miss: kissing the track edge at speed, not drifting, not off-track.
  if (!player.drifting && !player.offTrack && player.speedKmh >= 240) {
    const edge = Math.abs(player.lateral || 0);
    if (edge > TRACK_WIDTH / 2 - 12 && edge < TRACK_WIDTH / 2 - 2 && clock >= state.wallNmUntilMs) {
      state.wallNmUntilMs = clock + 3000;
      registerNearMiss(game, clock);
    }
  }
}

/**
 * One step of the whole contact layer: resolve the physics, run the bumps, turn
 * every event into sparks, shake, sound, chips, commentary and crowd reaction,
 * then watch for near misses. Returns the events, for the tests.
 */
export function updateContacts(game, dt) {
  void dt;
  const clock = game.race.clockMs;
  const state = game.contact;
  const events = resolveCarContacts(game);
  events.push(...updateBumps(game));
  for (const ev of events) {
    state.totalEvents += 1;
    const hard = ev.kind === 'hard' || ev.kind === 'shunt';
    if (ev.kind === 'bump') state.bumps += 1;
    if (hard) state.hardHits += 1;
    spawnCollisionSparks(game.particles, ev.x, ev.y, ev.nx, ev.ny, ev.force);
    const playerInvolved = ev.a === game.player || ev.b === game.player;
    if (hard) {
      game.fx.shake = Math.min(0.8, Math.max(game.fx.shake, ev.force / 700));
      if (ev.force >= SHUNT_FORCE) game.fx.hitStop = Math.max(game.fx.hitStop, 0.05);
      game.fx.audio.push({ type: 'thud', force: Math.min(1, ev.force / 500) });
      game.rituals.clash = {
        text: `CLASH — ${DRIVERS[ev.a.liveryIndex].short} × ${DRIVERS[ev.b.liveryIndex].short}`,
        untilMs: clock + 2200,
        anchor: ev.b.liveryIndex,
        playerInvolved,
      };
      if (playerInvolved) state.lastClashMs = clock;
      if (ev.force >= 300) crowdClash(game, ev.x, ev.y);
      if (playerInvolved && clock - state.lastCallMs > CLASH_CALL_COOLDOWN_MS) {
        state.lastCallMs = clock;
        noteCommentary(game, 'clash', clock);
      }
    } else if (ev.kind === 'bump') {
      game.fx.shake = Math.min(0.8, Math.max(game.fx.shake, 0.25));
      game.fx.audio.push({ type: 'thud', force: 0.4 });
      game.rituals.clash = {
        text: `BUMP — ${DRIVERS[ev.a.liveryIndex].short} LEANS ON ${DRIVERS[ev.b.liveryIndex].short}`,
        untilMs: clock + 2200,
        anchor: ev.b.liveryIndex,
        playerInvolved,
      };
      if (playerInvolved) state.lastClashMs = clock;
      if (playerInvolved && clock - state.lastCallMs > CLASH_CALL_COOLDOWN_MS) {
        state.lastCallMs = clock;
        noteCommentary(game, 'clash', clock);
      }
    } else if (ev.kind === 'scrape') {
      if (clock - state.lastScrapeMs > 400) {
        state.lastScrapeMs = clock;
        game.fx.audio.push({ type: 'scrape' });
      }
    } else {
      // Soft contact: a nudge and a spark tick, no drama.
      game.fx.shake = Math.min(0.8, Math.max(game.fx.shake, 0.12));
    }
  }
  updateNearMiss(game);
  return events;
}

/**
 * The RIVAL chip: a named rival immediately ahead of or behind the player reads
 * on screen while the fight is on. Set fresh each step it holds; the expiry
 * retires it the moment the gap opens.
 */
export function updateRivalChip(game) {
  const clock = game.race.clockMs;
  const player = game.player;
  for (const other of game.cars) {
    if (other === player || other.finished) continue;
    const gap = other.totalDist - player.totalDist;
    if (Math.abs(gap) < RIVAL_CHIP_GAP_MAX && isRivalPair(0, other.liveryIndex)) {
      game.rituals.rival = {
        short: DRIVERS[other.liveryIndex].short,
        dir: gap > 0 ? 'AHEAD' : 'BEHIND',
        untilMs: clock + 400,
      };
      return;
    }
  }
}
