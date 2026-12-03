// Animated street scenery: the cheap phase-based effects that move — the Volt
// District train sliding along its elevated rail line, the Sunset Quay lighthouse
// beam sweeping, the District traffic lights cycling, and gulls drifting over the
// beach. Pure functions of the wall clock (nowMs), so the renderers can call them
// every frame for almost nothing and the mechanics tests can check they advance.
// Nothing here touches the race rules; the train never blocks the road.

/** The train crosses the rail line in this many wall-clock ms, then loops. */
export const TRAIN_CYCLE_MS = 9000;
/** The lighthouse beam makes a full sweep in this many wall-clock ms. */
export const BEAM_CYCLE_MS = 12000;
/** Each traffic-light colour holds for this many wall-clock ms. */
export const TRAFFIC_LIGHT_MS = 1800;

/**
 * The train's position along its rail line, 0..1: it slides from one end to the
 * other and loops. The renderer maps 0..1 onto the line's length.
 */
export function trainPhase(nowMs) {
  return (((nowMs % TRAIN_CYCLE_MS) + TRAIN_CYCLE_MS) % TRAIN_CYCLE_MS) / TRAIN_CYCLE_MS;
}

/** The lighthouse beam's sweep angle, in radians, rotating slowly. */
export function beamAngle(nowMs) {
  return (((nowMs % BEAM_CYCLE_MS) + BEAM_CYCLE_MS) % BEAM_CYCLE_MS) / BEAM_CYCLE_MS * Math.PI * 2;
}

/** The traffic light's colour right now: green, amber, then red, on a loop. */
export function trafficLightState(nowMs) {
  const step = Math.floor(nowMs / TRAFFIC_LIGHT_MS) % 3;
  return step === 0 ? 'green' : step === 1 ? 'amber' : 'red';
}

/** The lit colour for a traffic-light state. */
export function trafficLightColor(state) {
  if (state === 'green') return '#37e08b';
  if (state === 'amber') return '#f2c94c';
  return '#ff2b2b';
}

/**
 * Three gulls drifting over the beach: each circles slowly around `anchor`
 * (world x, y) with its own radius, speed and phase, so the flock never moves
 * as one block. Returns [{ x, y, flap }] in world px; `flap` is -1..1 for the wing.
 */
export function gullPositions(nowMs, anchorX, anchorY) {
  const gulls = [];
  for (let i = 0; i < 3; i += 1) {
    const t = nowMs / 1000;
    const a = t * (0.12 + i * 0.05) + i * 2.1;
    const r = 60 + i * 45;
    gulls.push({
      x: anchorX + Math.cos(a) * r,
      y: anchorY + Math.sin(a * 0.8) * 34 - i * 22,
      flap: Math.sin(t * 6 + i * 2.4),
    });
  }
  return gulls;
}
