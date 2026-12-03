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
    lateral: 0,
    // Skill, item and spin state, owned by systems.js but kept on the car so every
    // module sees one object.
    skillCd: 0,
    skillActive: 0,
    item: null,
    shield: false,
    spinTimer: 0,
    // Contact state, owned by contact.js: a hard hit leaves a recoverable slide
    // (grip loss, ~0.5 s), notable hits leave visible wear (visual only), and a
    // defensive block shows a telegraphed indicator while it holds.
    slideTimer: 0,
    wear: 0,
    blockTimer: 0,
    // Body pose for the renderer: roll under lateral load, squat/dive under
    // acceleration and braking. Visual only — the handling never reads these.
    roll: 0,
    pitch: 0,
    // Previous position, saved by stepGame before each step: the swept-circle
    // contact test in contact.js reads it, so a fast car cannot tunnel through
    // another between two sampled positions.
    px: x,
    py: y,
    itemBoostTimer: 0,
    magnetTimer: 0,
    flareTimer: 0,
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
 * handbrake, boost }. `mods` folds in traits, skills, items and race variables
 * (see systems.js); every multiplier defaults to 1. A spinning car (oil slick)
 * ignores its input, sheds speed and rotates until the spin runs out. Returns
 * { drifting, offTrack, boosting, speedKmh } for effects.
 */
export function stepCar(car, input, dt, track, mods = {}) {
  const near = nearestProgress(track, car.x, car.y, car.nearestIndex);
  car.nearestIndex = near.index;
  const offTrack = Math.abs(near.lateral) > TRACK_WIDTH / 2 + 6;
  car.offTrack = offTrack;
  car.lateral = near.lateral;

  // A spin: no input, heavy speed loss, the car rotates in place.
  if (car.spinTimer > 0) {
    car.spinTimer = Math.max(0, car.spinTimer - dt);
    car.slideTimer = 0;
    car.roll += (0 - car.roll) * Math.min(1, 5 * dt);
    car.pitch += (0 - car.pitch) * Math.min(1, 5 * dt);
    car.angle += 5.5 * dt;
    car.drifting = false;
    car.boosting = false;
    car.braking = false;
    const fwdX = Math.cos(car.angle);
    const fwdY = Math.sin(car.angle);
    const rgtX = -fwdY;
    const rgtY = fwdX;
    let vF = car.vx * fwdX + car.vy * fwdY;
    let vL = car.vx * rgtX + car.vy * rgtY;
    vF -= vF * 2.2 * dt;
    vL *= Math.exp(-CAR.grip * dt);
    car.vx = fwdX * vF + rgtX * vL;
    car.vy = fwdY * vF + rgtY * vL;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speedKmh = Math.round(Math.hypot(car.vx, car.vy) * 0.45);
    return { drifting: false, offTrack, boosting: false, speedKmh: car.speedKmh, lateral: near.lateral };
  }

  const brakeMult = mods.brakeMult ?? 1;
  const maxSpeedMult = mods.maxSpeedMult ?? 1;
  const accelMult = mods.accelMult ?? 1;
  const gripMult = mods.gripMult ?? 1;
  const boostFillMult = mods.boostFillMult ?? 1;
  const boostDrainMult = mods.boostDrainMult ?? 1;
  const offTrackMaxMult = mods.offTrackMaxMult ?? 1;
  const steerLock = mods.steerLock ?? 0;

  // A contact slide: the grip is gone for half a second while the car recovers.
  if (car.slideTimer > 0) car.slideTimer = Math.max(0, car.slideTimer - dt);

  const boosting = input.boost && car.boost > CAR.boostMinToUse;
  car.boosting = boosting;
  if (boosting) car.boost = Math.max(0, car.boost - CAR.boostDrainPerSecond * boostDrainMult * dt);

  const maxSpeed = (boosting ? CAR.boostMaxSpeed : offTrack ? CAR.offTrackMaxSpeed * offTrackMaxMult : CAR.maxSpeed) * maxSpeedMult;
  const accel = (boosting ? CAR.boostAccel : CAR.accel) * accelMult;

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
    if (vF > 5) vF -= CAR.brake * brakeMult * dt;
    else vF -= CAR.reverseAccel * dt;
  }
  if (vF > maxSpeed) vF = Math.max(maxSpeed, vF - CAR.brake * 1.4 * dt);
  if (vF < -CAR.maxReverse) vF = -CAR.maxReverse;
  // Rolling drag, heavier off the asphalt.
  vF -= vF * (offTrack ? 0.9 : 0.22) * dt;

  const drifting = input.handbrake && Math.abs(vF) > 140;
  car.drifting = drifting;
  const speedFactor = clamp(vF / 160, -1, 1);
  const steer = steerLock > 0 ? clamp(input.steer, -steerLock, steerLock) : input.steer;
  const turn = steer * CAR.turnRate * speedFactor * (drifting ? CAR.driftTurn : 1) * dt;
  car.angle += turn;

  // Body roll under lateral load and squat/dive under acceleration and braking,
  // eased so the pose never jumps: the car reads its speed and its contact.
  const rollTarget = clamp(steer * speedFactor * 0.14, -0.18, 0.18) + (drifting ? steer * 0.06 : 0);
  car.roll += (rollTarget - car.roll) * Math.min(1, 7 * dt);
  const pitchTarget = (input.brake && vF > 5) ? 0.07 : input.throttle ? -0.05 : 0;
  car.pitch += (pitchTarget - car.pitch) * Math.min(1, 6 * dt);

  // Lateral grip: high normally, loose while drifting, worse off-track — and
  // nearly gone while a contact slide is still running out.
  const grip = (drifting ? CAR.driftGrip : CAR.grip) * (offTrack ? 0.6 : 1) * gripMult * (car.slideTimer > 0 ? 0.4 : 1);
  vL *= Math.exp(-grip * dt);

  if (drifting && Math.abs(vF) > 150) {
    car.boost = Math.min(1, car.boost + CAR.boostFillPerSecond * boostFillMult * dt);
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
