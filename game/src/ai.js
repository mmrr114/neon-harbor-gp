// Rival drivers: each follows the racing line with its own lateral offset and a gentle
// wobble, brakes for corners by the curvature ahead, drifts the tight ones, and spends
// boost on straights. Rubber-banding is kept subtle (±7%) so the field stays close for a
// whole race without feeling rigged. The same brain steers the player in staged shots.
//
// v7: personality-driven aggression. A defensive-trait driver (Odette's Mirror Line)
// covers the inside line once per approach when a rival closes in directly behind —
// telegraphed, never a swerve-into. Named rivals race each other measurably harder:
// tighter following, later braking. The shoulder bump itself lives in contact.js.

import { CAR } from './config.js';
import { DRIVERS } from './world.js';
import { curvatureMax, nearestProgress, pointAt } from './track.js';
import { carAhead, carBehind } from './systems.js';
import { BLOCK_GAP_MAX, BLOCK_LATERAL_MAX, BLOCK_COOLDOWN_MS, BLOCK_HOLD_MS, RIVAL_GAP_MAX, isRivalPair } from './contact.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createDriver(car, skill, rng) {
  return {
    car,
    skill,
    lateralOffset: (rng() * 2 - 1) * 38,
    phase: rng() * Math.PI * 2,
    aggression: 0.92 + rng() * 0.12,
    // Defensive blocking (v7): one inside-line cover per approach, on a cooldown.
    blockCdMs: 0,
    blockUntilMs: 0,
    blockOffset: 0,
    // Shoulder bumps (v7): one lean per encounter, on a cooldown.
    bumpCdMs: 0,
  };
}

/** The input (same shape stepCar takes) this driver wants this step. `game` is
 * optional — without it (unit tests, bare AI checks) the driver just races the
 * line; with it, blocking and rivalry switch on. */
export function driveAI(driver, track, playerTotalDist, game = null) {
  const car = driver.car;
  const near = nearestProgress(track, car.x, car.y, car.nearestIndex);
  car.nearestIndex = near.index;
  const speed = Math.hypot(car.vx, car.vy);
  const clockMs = game ? game.race.clockMs : 0;

  // Defensive blocking: a Mirror Line driver covers the inside line once per
  // approach when a rival closes in directly behind — telegraphed by the
  // BLOCK indicator on the car, never a swerve-into, and only when a corner is
  // coming up (there has to be an inside line worth covering).
  let blockOffset = 0;
  if (game && DRIVERS[car.liveryIndex].trait === 'mirror-line') {
    const behind = carBehind(game, car);
    if (behind && behind.gap < BLOCK_GAP_MAX
      && Math.abs((behind.car.lateral || 0) - (car.lateral || 0)) < BLOCK_LATERAL_MAX) {
      const curvAhead = curvatureMax(track, near.along + 150, near.along + 450);
      if (Math.abs(curvAhead) > 0.001 && clockMs >= driver.blockCdMs) {
        driver.blockOffset = Math.sign(curvAhead) * 42;
        driver.blockUntilMs = clockMs + BLOCK_HOLD_MS;
        driver.blockCdMs = clockMs + BLOCK_COOLDOWN_MS;
        car.blockTimer = BLOCK_HOLD_MS / 1000;
      }
    }
    if (clockMs < driver.blockUntilMs) blockOffset = driver.blockOffset;
  }

  // Named rivalries: a rival immediately ahead or behind makes this driver race
  // measurably harder — a touch more pace, and later braking into the corner.
  let rivalNear = false;
  if (game) {
    const ahead = carAhead(game, car);
    const behind = carBehind(game, car);
    if (ahead && ahead.gap < RIVAL_GAP_MAX && isRivalPair(car.liveryIndex, ahead.car.liveryIndex)) rivalNear = true;
    if (behind && behind.gap < RIVAL_GAP_MAX && isRivalPair(car.liveryIndex, behind.car.liveryIndex)) rivalNear = true;
  }

  // Aim at a point ahead on the racing line, with the driver's own offset and wobble.
  const ahead = 130 + speed * 0.45;
  const target = pointAt(track, near.along + ahead);
  const wobble = Math.sin(car.totalDist * 0.0016 + driver.phase) * 12;
  const off = driver.lateralOffset + wobble + blockOffset;
  const tx = target.x + target.nx * off;
  const ty = target.y + target.ny * off;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = normAngle(desired - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);

  // Corner speed from the worst curvature in the window ahead: v = sqrt(lateral grip / curvature).
  const curv = curvatureMax(track, near.along + 120, near.along + 520);
  let targetSpeed = Math.sqrt(520 / Math.max(curv, 0.0009));
  targetSpeed = Math.min(targetSpeed, CAR.maxSpeed * driver.skill * driver.aggression);
  // Traits shape the AI's cornering: the Late Braker carries more speed in and
  // brakes later than the rest of the field.
  const trait = DRIVERS[car.liveryIndex].trait;
  if (trait === 'late-braker') targetSpeed *= 1.06;
  if (rivalNear) targetSpeed *= 1.03;

  // Subtle rubber-banding: a little quicker when behind the player, a little slower ahead.
  const gap = playerTotalDist - car.totalDist;
  if (gap > 500) targetSpeed *= 1.07;
  else if (gap < -500) targetSpeed *= 0.93;

  const throttle = speed < targetSpeed;
  const brake = speed > targetSpeed + (trait === 'late-braker' ? 25 : 40) + (rivalNear ? 25 : 0);
  const handbrake = Math.abs(diff) > 0.55 && speed > 320;
  const boost = car.boost > 0.65 && curv < 0.0012 && speed > 300;
  return { throttle, brake, steer, handbrake, boost };
}
