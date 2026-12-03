// Rival drivers: each follows the racing line with its own lateral offset and a gentle
// wobble, brakes for corners by the curvature ahead, drifts the tight ones, and spends
// boost on straights. Rubber-banding is kept subtle (±7%) so the field stays close for a
// whole race without feeling rigged. The same brain steers the player in staged shots.

import { CAR } from './config.js';
import { DRIVERS } from './world.js';
import { curvatureMax, nearestProgress, pointAt } from './track.js';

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
  };
}

/** The input (same shape stepCar takes) this driver wants this step. */
export function driveAI(driver, track, playerTotalDist) {
  const car = driver.car;
  const near = nearestProgress(track, car.x, car.y, car.nearestIndex);
  car.nearestIndex = near.index;
  const speed = Math.hypot(car.vx, car.vy);

  // Aim at a point ahead on the racing line, with the driver's own offset and wobble.
  const ahead = 130 + speed * 0.45;
  const target = pointAt(track, near.along + ahead);
  const wobble = Math.sin(car.totalDist * 0.0016 + driver.phase) * 12;
  const off = driver.lateralOffset + wobble;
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

  // Subtle rubber-banding: a little quicker when behind the player, a little slower ahead.
  const gap = playerTotalDist - car.totalDist;
  if (gap > 500) targetSpeed *= 1.07;
  else if (gap < -500) targetSpeed *= 0.93;

  const throttle = speed < targetSpeed;
  const brake = speed > targetSpeed + (trait === 'late-braker' ? 25 : 40);
  const handbrake = Math.abs(diff) > 0.55 && speed > 320;
  const boost = car.boost > 0.65 && curv < 0.0012 && speed > 300;
  return { throttle, brake, steer, handbrake, boost };
}
