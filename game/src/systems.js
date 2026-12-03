// Race systems: driver traits, special skills, item boxes and race variables.
// All rules live here so the tests can drive them without a canvas. Everything is
// deterministic: the event comes from the game's seeded RNG, item grants use the same
// RNG, and item boxes respawn on the race clock.

import { TOTAL_LAPS, TRACK_WIDTH } from './config.js';
import { DRIVERS, ITEMS, ITEM_IDS, RACE_EVENTS, SKILLS } from './world.js';
import { inFeatureZone } from './venues.js';
import { curvatureMax, pointAt, wrappedDelta } from './track.js';
import { cutinSpec, triggerCutin } from './cutins.js';
import { noteCommentary } from './commentary.js';

/** Item boxes sit on the racing line and respawn 8 s after being taken. Positions are
 * lap fractions, so the boxes land on the racing line of every venue's lap. */
export const ITEM_BOX_FRACS = [0.135, 0.29, 0.445, 0.60, 0.75, 0.91];
export const ITEM_BOX_LATERALS = [-40, 40, -30, 30, -45, 45];
export const ITEM_RESPAWN_MS = 8000;
export const OIL_SLICK_MS = 6000;
export const SPIN_SECONDS = 0.9;

/** The harbour sweep is the west side of the loop, past the cranes and the basin. */
export function onHarbourSweep(track, dist) {
  return pointAt(track, dist).x < 650;
}

/** The venue's fast feature zone — the sweep where the Harbour Instinct trait and
 * the wind gusts apply (per venue: harbour sweep, beach straight, sign canyon). */
export function onFeatureZone(game, dist) {
  return inFeatureZone(game.venue, game.track, dist);
}

/** Pick one race variable deterministically from the game's seeded RNG. */
export function chooseEvent(rng) {
  const roll = rng();
  const id = roll < 0.34 ? 'rain' : roll < 0.67 ? 'wind' : 'clear';
  return { ...RACE_EVENTS[id], type: id, rainFromLapsDone: 1, gustPhase: 0 };
}

/** Is the rain falling right now? Rain starts once the player is into lap 2. */
export function rainActive(game) {
  return game.event.type === 'rain' && game.player.lapsDone >= game.event.rainFromLapsDone;
}

/** Wind gust strength right now, -1..1: gusts pulse on the venue's feature zone. */
export function windGust(game) {
  if (game.event.type !== 'wind') return 0;
  return Math.sin(game.race.clockMs / 1400);
}

/** The nearest car ahead of `car` by total lap distance, or null. */
export function carAhead(game, car) {
  let best = null;
  let bestGap = Infinity;
  for (const other of game.cars) {
    if (other === car) continue;
    const gap = other.totalDist - car.totalDist;
    if (gap > 0 && gap < bestGap) {
      bestGap = gap;
      best = other;
    }
  }
  return best ? { car: best, gap: bestGap } : null;
}

/** The nearest car behind `car` by total lap distance, or null. */
export function carBehind(game, car) {
  let best = null;
  let bestGap = Infinity;
  for (const other of game.cars) {
    if (other === car) continue;
    const gap = car.totalDist - other.totalDist;
    if (gap > 0 && gap < bestGap) {
      bestGap = gap;
      best = other;
    }
  }
  return best ? { car: best, gap: bestGap } : null;
}

/** Is `car` drafting — a car ahead within 150 px on a similar line? */
export function drafting(game, car) {
  const ahead = carAhead(game, car);
  if (!ahead || ahead.gap > 150) return null;
  if (Math.abs((ahead.car.lateral || 0) - (car.lateral || 0)) > 70) return null;
  return ahead;
}

/**
 * The handling modifiers for one car this step: every trait, active skill, item
 * effect and race variable folded into one object the physics step consumes.
 * All multipliers default to 1; only the ones that apply are set.
 */
export function computeMods(game, car) {
  const mods = {
    brakeMult: 1,
    maxSpeedMult: 1,
    accelMult: 1,
    gripMult: 1,
    boostFillMult: 1,
    boostDrainMult: 1,
    offTrackMaxMult: 1,
    steerLock: 0,
  };
  const driver = DRIVERS[car.liveryIndex];
  const trait = driver.trait;
  const skill = SKILLS[driver.skill];
  const raining = rainActive(game);
  const onSweep = onFeatureZone(game, car.progress);
  const draft = drafting(game, car);

  // --- Traits (passive, always on) ---
  if (trait === 'harbour-instinct' && onSweep) mods.boostFillMult *= 1.5;
  if (trait === 'late-braker') {
    mods.brakeMult *= 1.25;
    mods.maxSpeedMult *= 1.02; // carries more speed into corners (AI target speed too)
  }
  if (trait === 'mirror-line') {
    const behind = carBehind(game, car);
    if (behind && behind.gap <= 140) mods.maxSpeedMult *= 1.04;
  }
  if (trait === 'slipstream' && draft) mods.maxSpeedMult *= 1.04;
  if (trait === 'kerb-rider') mods.offTrackMaxMult *= 1.3;
  if (trait === 'closer' && car.lapsDone >= TOTAL_LAPS - 1) {
    mods.maxSpeedMult *= 1.05;
    mods.accelMult *= 1.1;
  }

  // --- Race variables ---
  if (raining) {
    // Rain: grip down for everyone, least for the rain dancer and the tyre whisperer.
    mods.gripMult *= trait === 'rain-dancer' ? 0.98 : trait === 'tyre-whisperer' ? 0.95 : 0.85;
    mods.maxSpeedMult *= trait === 'rain-dancer' ? 0.99 : 0.97;
  }

  // --- Drafting: a tow in the wake, stronger for the slipstream artist ---
  if (draft) {
    mods.maxSpeedMult *= trait === 'slipstream' ? 1.09 : 1.05;
    mods.boostFillMult *= 1.3;
    if (car.skillActive > 0 && driver.skill === 'slip-surge') mods.maxSpeedMult *= 1.05;
  }

  // --- Active skill ---
  if (car.skillActive > 0) {
    if (driver.skill === 'second-wind') mods.gripMult *= 1.2;
    if (driver.skill === 'dive-bomb') {
      mods.maxSpeedMult *= 1.12;
      mods.steerLock = 0.4;
    }
    if (driver.skill === 'iron-curtain') mods.maxSpeedMult *= 1.04;
    if (driver.skill === 'apex-ghost') mods.gripMult *= 1.3;
    if (driver.skill === 'red-mist') {
      mods.accelMult *= 1.25;
      mods.maxSpeedMult *= 1.08;
    }
    if (driver.skill === 'boost-bank') mods.boostDrainMult *= 0.5;
    if (driver.skill === 'tide-surge') mods.boostFillMult *= 2;
    if (driver.skill === 'slip-surge') mods.boostFillMult *= 1.5;
  }

  // --- Held item effects ---
  if (car.magnetTimer > 0) {
    const ahead = carAhead(game, car);
    if (ahead && ahead.gap <= 600) {
      mods.maxSpeedMult *= 1.1;
      mods.accelMult *= 1.3;
    }
  }
  return mods;
}

/** Create the per-race system state: item boxes, oil slicks, toasts, counters. */
export function createSystems(game) {
  const L = game.track.totalLength;
  const boxes = ITEM_BOX_FRACS.map((frac, i) => {
    const dist = L * frac;
    const p = pointAt(game.track, dist);
    return {
      dist,
      lateral: ITEM_BOX_LATERALS[i],
      x: p.x + p.nx * ITEM_BOX_LATERALS[i],
      y: p.y + p.ny * ITEM_BOX_LATERALS[i],
      active: true,
      respawnAtMs: 0,
    };
  });
  return {
    boxes,
    oilSlicks: [],
    skillBanner: null,
    itemToast: null,
    aiSkillUses: 0,
    aiItemUses: 0,
    itemsPickedUp: 0,
  };
}

/** Fire a driver's special skill. Returns false when it is still cooling down. */
export function activateSkill(game, car) {
  const driver = DRIVERS[car.liveryIndex];
  const skill = SKILLS[driver.skill];
  if (car.skillCd > 0 || car.skillActive > 0) return false;
  car.skillActive = skill.duration;
  car.skillCd = skill.cooldown;
  // Instant effects.
  if (driver.skill === 'second-wind') car.boost = Math.min(1, car.boost + 0.5);
  if (driver.skill === 'boost-bank') car.boost = Math.min(1, car.boost + 0.6);
  if (driver.skill === 'iron-curtain') car.shield = true;
  const label = `${driver.short} — ${skill.name.toUpperCase()}!`;
  game.systems.skillBanner = { text: label, untilMs: game.race.clockMs + 2200 };
  // The player's skill fires a portrait cut-in (focused face, signature line); a
  // rival's stays a banner, so the screen never stacks cut-ins. Riko calls the
  // player's skill live from the booth, whatever the driver.
  if (game.cutins && car === game.player) {
    triggerCutin(game.cutins, cutinSpec('skill', car.liveryIndex), game.race.clockMs);
  }
  if (car === game.player) noteCommentary(game, 'skill', game.race.clockMs);
  return true;
}

/** Use the held item. Returns false when the slot is empty. */
export function useItem(game, car) {
  if (!car.item) return false;
  const id = car.item;
  car.item = null;
  if (id === 'boost') {
    car.boost = 1;
    car.itemBoostTimer = 2;
  } else if (id === 'oil') {
    // The slick keeps the lap distance where it was dropped, so the chase view can
    // place it ahead of the player without a nearest-sample search.
    game.systems.oilSlicks.push({ x: car.x, y: car.y, dist: car.progress, untilMs: game.race.clockMs + OIL_SLICK_MS });
  } else if (id === 'aegis') {
    car.shield = true;
  } else if (id === 'magnet') {
    car.magnetTimer = 2.5;
  } else if (id === 'flare') {
    const behind = carBehind(game, car);
    if (behind && behind.gap <= 400) behind.car.flareTimer = 1.5;
  }
  const driver = DRIVERS[car.liveryIndex];
  game.systems.itemToast = {
    text: `${driver.short} USES ${ITEMS[id].name}`,
    untilMs: game.race.clockMs + 1800,
  };
  if (game.cutins && car === game.player) {
    triggerCutin(game.cutins, cutinSpec('itemUse', car.liveryIndex), game.race.clockMs);
  }
  if (car === game.player) noteCommentary(game, 'itemUse', game.race.clockMs);
  return true;
}

/** Grant a random item (seeded RNG) to a car with an empty slot. */
export function grantItem(game, car) {
  if (car.item) return null;
  const id = ITEM_IDS[Math.floor(game.rng() * ITEM_IDS.length)];
  car.item = id;
  game.systems.itemsPickedUp += 1;
  if (car === game.player) noteCommentary(game, 'itemPickup', game.race.clockMs);
  return id;
}

/** One fixed step of the systems layer: timers, boxes, slicks, wind, AI use. */
export function updateSystems(game, dt) {
  const { race, systems, track } = game;
  const L = track.totalLength;
  const now = race.clockMs;

  for (const car of game.cars) {
    if (car.finished) continue;
    if (car.skillCd > 0) car.skillCd = Math.max(0, car.skillCd - dt);
    if (car.skillActive > 0) {
      car.skillActive = Math.max(0, car.skillActive - dt);
      if (car.skillActive === 0 && DRIVERS[car.liveryIndex].skill === 'iron-curtain') car.shield = false;
    }
    if (car.itemBoostTimer > 0) car.itemBoostTimer = Math.max(0, car.itemBoostTimer - dt);
    if (car.magnetTimer > 0) car.magnetTimer = Math.max(0, car.magnetTimer - dt);
    if (car.flareTimer > 0) car.flareTimer = Math.max(0, car.flareTimer - dt);
    // A defensive block's telegraphed indicator runs out with the block itself.
    if (car.blockTimer > 0) car.blockTimer = Math.max(0, car.blockTimer - dt);
  }

  // Item boxes: respawn on the clock; a car through an active box with an empty
  // slot picks up a random item.
  for (const box of systems.boxes) {
    if (!box.active && now >= box.respawnAtMs) box.active = true;
    if (!box.active) continue;
    for (const car of game.cars) {
      if (car.finished || car.item) continue;
      const alongGap = Math.abs(wrappedDelta(car.progress, box.dist, L));
      if (alongGap < 45 && Math.abs((car.lateral || 0) - box.lateral) < 42) {
        grantItem(game, car);
        box.active = false;
        box.respawnAtMs = now + ITEM_RESPAWN_MS;
        break;
      }
    }
  }

  // Oil slicks: expire, and spin any car that crosses one (a held Aegis or an
  // Iron Curtain shield absorbs it instead).
  systems.oilSlicks = systems.oilSlicks.filter((s) => now < s.untilMs);
  for (const slick of systems.oilSlicks) {
    for (const car of game.cars) {
      if (car.finished || car.spinTimer > 0) continue;
      const dx = car.x - slick.x;
      const dy = car.y - slick.y;
      if (dx * dx + dy * dy < 34 * 34) {
        if (car.shield) {
          car.shield = false;
        } else if (car.item === 'aegis') {
          car.item = null;
          game.systems.itemToast = { text: `${DRIVERS[car.liveryIndex].short} — AEGIS BLOCKS THE SLICK`, untilMs: now + 1800 };
        } else {
          car.spinTimer = SPIN_SECONDS;
          // Spun out on a slick: the victim's portrait cut-in (frustrated face).
          if (game.cutins && car === game.player) {
            triggerCutin(game.cutins, cutinSpec('itemHit', car.liveryIndex), game.race.clockMs);
          }
          // Riko calls the spin live — the player's spin or a rival's, either way
          // it is the incident of the lap.
          noteCommentary(game, 'incident', game.race.clockMs);
        }
      }
    }
  }

  // Quay wind: gusts on the venue's feature zone push cars sideways in pulses.
  const gust = windGust(game);
  if (Math.abs(gust) > 0.35) {
    const dir = Math.sin(now / 9000) >= 0 ? 1 : -1;
    const push = 260 * Math.abs(gust) * dir;
    for (const car of game.cars) {
      if (car.finished) continue;
      if (!onFeatureZone(game, car.progress)) continue;
      const p = pointAt(track, car.progress);
      car.vx += p.nx * push * dt;
      car.vy += p.ny * push * dt;
    }
  }

  // AI skill and item use, on readable logic: a straight, a duel, or the final lap.
  for (let i = 1; i < game.cars.length; i += 1) {
    const car = game.cars[i];
    if (car.finished) continue;
    const curvAhead = curvatureMax(track, car.progress + 100, car.progress + 500);
    const onStraight = curvAhead < 0.0015;
    const ahead = carAhead(game, car);
    const behind = carBehind(game, car);
    const duelling = (ahead && ahead.gap < 300) || (behind && behind.gap < 300);
    const finalLap = car.lapsDone >= TOTAL_LAPS - 1;
    if (car.skillCd <= 0 && car.skillActive <= 0 && onStraight && (duelling || finalLap)) {
      if (activateSkill(game, car)) systems.aiSkillUses += 1;
    }
    if (car.item) {
      let useIt = false;
      if (car.item === 'boost' && onStraight) useIt = true;
      if (car.item === 'oil' && behind && behind.gap < 250) useIt = true;
      if (car.item === 'magnet' && ahead && ahead.gap < 500) useIt = true;
      if (car.item === 'flare' && behind && behind.gap < 300) useIt = true;
      if (car.item === 'aegis') useIt = false; // held until a slick would spin the car
      if (useIt) {
        if (useItem(game, car)) systems.aiItemUses += 1;
      }
    }
  }

  // Toasts expire on the race clock.
  if (systems.skillBanner && now > systems.skillBanner.untilMs) systems.skillBanner = null;
  if (systems.itemToast && now > systems.itemToast.untilMs) systems.itemToast = null;
}
