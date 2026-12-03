// Car movement: arcade physics with a drift model. Velocity is split into forward and
// lateral parts each step; the handbrake drops lateral grip so the tail steps out, steering
// sharpens, and the drift fills the boost meter. Off the asphalt the car is capped slow and
// drags. Nothing here knows about laps or positions — race.js owns that.

import { CAR, TRACK_WIDTH } from './config.js';
import { nearestProgress } from './track.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createCar(liveryIndex, x, y, angle) {
  return {
    liveryIndex,
    x, y, angle,
    vx: 0, vy: 0,
    boost: 0.5,
    drifting: false,
    boosting: false,
    braking: false,
    offTrack: false,
    speedKmh: 0,
    // Race state, owned by race.js but kept on the car so every module sees one object.
    nearestIndex: 0,
    progress: 0,
    totalDist: 0,
    lapsDone: 0,
    nextCrossing: 0,
    lapStartMs: 0,
    lapTimesMs: [],
    bestLapMs: 0,
    wrongWayTime: 0,
    finished: false,
    finishTimeMs: 0,
    position: 8,
  };
}

/**
 * Advance one car one fixed step. `input` is { throttle, brake, steer (-1..1),
 * handbrake, boost }. Returns { drifting, offTrack, boosting, speedKmh } for effects.
 */
export function stepCar(car, input, dt, track) {
  const near = nearestProgress(track, car.x, car.y, car.nearestIndex);
  car.nearestIndex = near.index;
  const offTrack = Math.abs(near.lateral) > TRACK_WIDTH / 2 + 6;
  car.offTrack = offTrack;

  const boosting = input.boost && car.boost > CAR.boostMinToUse;
  car.boosting = boosting;
  if (boosting) car.boost = Math.max(0, car.boost - CAR.boostDrainPerSecond * dt);

  const maxSpeed = boosting ? CAR.boostMaxSpeed : offTrack ? CAR.offTrackMaxSpeed : CAR.maxSpeed;
  const accel = boosting ? CAR.boostAccel : CAR.accel;

  let fwdX = Math.cos(car.angle);
  let fwdY = Math.sin(car.angle);
  const rgtX = -fwdY;
  const rgtY = fwdX;
  let vF = car.vx * fwdX + car.vy * fwdY;
  let vL = car.vx * rgtX + car.vy * rgtY;
  // Braking with forward speed: the renderer flares the brake lights on this.
  car.braking = input.brake && vF > 5;

  if (input.throttle) vF += accel * dt;
  if (input.brake) {
    if (vF > 5) vF -= CAR.brake * dt;
    else vF -= CAR.reverseAccel * dt;
  }
  if (vF > maxSpeed) vF = Math.max(maxSpeed, vF - CAR.brake * 1.4 * dt);
  if (vF < -CAR.maxReverse) vF = -CAR.maxReverse;
  // Rolling drag, heavier off the asphalt.
  vF -= vF * (offTrack ? 0.9 : 0.22) * dt;

  const drifting = input.handbrake && Math.abs(vF) > 140;
  car.drifting = drifting;
  const speedFactor = clamp(vF / 160, -1, 1);
  const turn = input.steer * CAR.turnRate * speedFactor * (drifting ? CAR.driftTurn : 1) * dt;
  car.angle += turn;

  // Lateral grip: high normally, loose while drifting, worse off-track.
  const grip = (drifting ? CAR.driftGrip : CAR.grip) * (offTrack ? 0.6 : 1);
  vL *= Math.exp(-grip * dt);

  if (drifting && Math.abs(vF) > 150) {
    car.boost = Math.min(1, car.boost + CAR.boostFillPerSecond * dt);
  }

  fwdX = Math.cos(car.angle);
  fwdY = Math.sin(car.angle);
  const nRgtX = -fwdY;
  const nRgtY = fwdX;
  car.vx = fwdX * vF + nRgtX * vL;
  car.vy = fwdY * vF + nRgtY * vL;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speedKmh = Math.round(Math.hypot(car.vx, car.vy) * 0.45);
  return { drifting, offTrack, boosting, speedKmh: car.speedKmh, lateral: near.lateral };
}
