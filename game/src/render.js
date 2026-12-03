// Everything on screen. The static harbour — water, land, asphalt, kerbs, grandstands,
// cranes, floodlights, pit buildings — is painted once to an offscreen canvas; the neon
// billboards live on a second layer of their own (see below), so they can be kept out of
// the race scene where the HUD sits over the world. Each frame draws that canvas through
// the camera transform, then the animated water shimmer and crowd wave, the cars,
// particles and HUD. Screens: title, track overview, pre-race grid, paddock codex,
// countdown, race, pause, results (podium).

import { CAR, GAME_TITLE, LIVERIES, PALETTE, FONT, TOTAL_LAPS, TRACK_WIDTH, VIEW, WORLD } from './config.js';
import { formatClock, formatTime } from './race.js';
import { buildTrack, pointAt } from './track.js';
import { DIRECTOR, DRIVERS, ITEMS, LEAGUE, QUEENS, RACE_EVENTS, RESERVE_DRIVERS, TEAMS, COMMENTATOR, COMMENTATOR_LINES, lineFor, skillOf, traitOf } from './world.js';
import { VENUES, bestLapKeyFor, dressingLateral, zoneColorAt } from './venues.js';
import { drawCommentatorPortrait, drawDirectorPortrait, drawDriverPortrait, drawLaurel, drawQueenPlate, drawQueenPortrait, drawQueenRacingPortrait } from './queens.js';
import { activeCommentary } from './commentary.js';
import { beamAngle, gullPositions, trafficLightColor, trafficLightState, trainPhase } from './scenery.js';
import { rainActive, windGust } from './systems.js';
import { CHASE_CENTER_X, CHASE_DRAW_DIST, CHASE_FOCAL, CHASE_HORIZON, CHASE_STEP, VIEW_CHASE, chaseBoxesAhead, chaseCarsAhead, chaseFocalFor, chaseObjects, chaseSlicksAhead, chaseStrips, dashboardValues, projectChase } from './chase.js';
import { activeCutin, cutinSlideIn } from './cutins.js';
import { waveOffset } from './crowd.js';
import { formatSectorDelta, startLightsFor } from './rituals.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_OVERVIEW = 'overview';
export const SCREEN_TRACKS = 'tracks';
export const SCREEN_GRID = 'grid';
export const SCREEN_CODEX = 'codex';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

export const CODEX_TABS = ['TEAMS & DRIVERS', 'RACE QUEENS', 'TEAM PRESENTATION', 'TRAITS & ITEMS', 'THE CIRCUIT', 'LINES', 'LIVE COMMENTARY'];

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function shade(hex, f) {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, font, color, align = 'left', baseline = 'alphabetic') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
}

/** Wrap `str` to lines no wider than `maxW` (canvas measure). */
function wrapText(ctx, str, maxW) {
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Shorten `str` with an ellipsis until it fits `maxW` (canvas measure). */
function truncate(ctx, str, maxW) {
  if (ctx.measureText(str).width <= maxW) return str;
  let s = str;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

/** A small chequered flag, drawn at (x, y) with square size `s`. */
function drawMiniFlag(ctx, x, y, s, cols = 6, rows = 4) {
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#14161c' : '#f5f2e8';
      ctx.fillRect(x + c * s, y + r * s, s, s);
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, cols * s, rows * s);
}

/** A palm silhouette: curved trunk and a crown of fronds. */
function drawPalm(ctx, x, y, scale, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#4a3524';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(6, -26, 14, -44);
  ctx.stroke();
  ctx.strokeStyle = '#2c5a3c';
  ctx.lineWidth = 3.5;
  for (let f = 0; f < 6; f += 1) {
    const a = -Math.PI / 2 + (f - 2.5) * 0.5;
    ctx.beginPath();
    ctx.moveTo(14, -44);
    ctx.quadraticCurveTo(14 + Math.cos(a) * 22, -44 + Math.sin(a) * 14, 14 + Math.cos(a) * 34, -44 + Math.sin(a) * 26);
    ctx.stroke();
  }
  ctx.restore();
}

/** A lighthouse: striped tower, gallery and a lamp. The beam itself is drawn live
 * (it sweeps — see drawLiveScenery), so the bake skips it unless `beam` is set. */
function drawLighthouse(ctx, x, y, scale, beam = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#e8e6da';
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(-8, -78);
  ctx.lineTo(8, -78);
  ctx.lineTo(12, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c94f43';
  ctx.fillRect(-10, -26, 20, 12);
  ctx.fillRect(-9, -58, 18, 12);
  ctx.fillStyle = '#141821';
  ctx.fillRect(-10, -88, 20, 10);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(0, -82, 5, 0, Math.PI * 2);
  ctx.fill();
  if (beam) {
    // A fixed beam, for the chase view's small sprite only — the top-down view
    // draws the sweeping beam live.
    ctx.fillStyle = 'rgba(255, 233, 168, 0.10)';
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.lineTo(-70, -100);
    ctx.lineTo(-70, -62);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** A downtown tower: dark slab with lit windows in several colours. */
function drawTower(ctx, x, y, w, h, rng) {
  ctx.fillStyle = '#1b1e33';
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.strokeStyle = '#39415a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - w / 2, y - h, w, h);
  const windowColors = ['rgba(242, 201, 76, 0.85)', 'rgba(25, 211, 255, 0.8)', 'rgba(255, 46, 136, 0.75)', 'rgba(166, 255, 0, 0.7)'];
  for (let wy = y - h + 10; wy < y - 8; wy += 16) {
    for (let wx = x - w / 2 + 8; wx < x + w / 2 - 6; wx += 14) {
      if (rng() < 0.45) {
        ctx.fillStyle = windowColors[Math.floor(rng() * windowColors.length)];
        ctx.fillRect(wx, wy, 6, 8);
      }
    }
  }
  // Roof beacon.
  ctx.fillStyle = '#ff2b2b';
  ctx.beginPath();
  ctx.arc(x, y - h - 4, 3, 0, Math.PI * 2);
  ctx.fill();
}

/** An elevated rail line: track on pillars. The train itself is drawn live (it
 * slides along the line — see drawLiveScenery), so the bake skips it unless set. */
function drawRailLine(ctx, x, y, length, angle, withTrain = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = '#39415a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-length / 2, 0);
  ctx.lineTo(length / 2, 0);
  ctx.stroke();
  ctx.strokeStyle = '#2c3048';
  ctx.lineWidth = 3;
  for (let px = -length / 2 + 20; px < length / 2; px += 70) {
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, 26);
    ctx.stroke();
  }
  if (withTrain) {
    // Three lit cars on the line, at the rail's centre.
    const trainColors = ['#19d3ff', '#ff2e88', '#f2c94c'];
    for (let c = 0; c < 3; c += 1) {
      ctx.fillStyle = trainColors[c];
      ctx.fillRect(-length / 2 + 60 + c * 34, -12, 30, 12);
      ctx.fillStyle = 'rgba(255, 233, 168, 0.9)';
      ctx.fillRect(-length / 2 + 64 + c * 34, -9, 22, 4);
    }
  }
  ctx.restore();
}

/** The train on its rail line, at phase 0..1 along the line (world coords). */
function drawTrain(ctx, x, y, length, angle, phase) {
  const trainColors = ['#19d3ff', '#ff2e88', '#f2c94c'];
  const centre = (phase - 0.5) * (length - 110);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (let c = 0; c < 3; c += 1) {
    ctx.fillStyle = trainColors[c];
    ctx.fillRect(centre - 51 + c * 34, -12, 30, 12);
    ctx.fillStyle = 'rgba(255, 233, 168, 0.9)';
    ctx.fillRect(centre - 47 + c * 34, -9, 22, 4);
  }
  ctx.restore();
}

/** A market street stall: striped awning and a warm glow. */
function drawMarketStall(ctx, x, y, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#141821';
  ctx.fillRect(-22, -8, 44, 16);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-24, -8);
  ctx.lineTo(24, -8);
  ctx.lineTo(18, -20);
  ctx.lineTo(-18, -20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 233, 168, 0.85)';
  ctx.fillRect(-16, -4, 32, 8);
  ctx.restore();
}

/** A pier jutting into the water: planks and posts. */
function drawPier(ctx, x, y, angle, length) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#5a4632';
  ctx.fillRect(-length / 2, -8, length, 16);
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1;
  for (let px = -length / 2 + 10; px < length / 2; px += 14) {
    ctx.beginPath();
    ctx.moveTo(px, -8);
    ctx.lineTo(px, 8);
    ctx.stroke();
  }
  ctx.fillStyle = '#3a2f22';
  for (let px = -length / 2 + 6; px < length / 2; px += 22) {
    ctx.fillRect(px - 2, -12, 4, 24);
  }
  ctx.restore();
}

/** A glowing vending machine: dark body, lit front, neon glow. */
function drawVendingMachine(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.shadowColor = '#19d3ff';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#141821';
  ctx.fillRect(-12, -18, 24, 36);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#19d3ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(-12, -18, 24, 36);
  ctx.fillStyle = 'rgba(25, 211, 255, 0.75)';
  ctx.fillRect(-8, -14, 16, 18);
  ctx.fillStyle = '#f2c94c';
  ctx.fillRect(-8, 8, 16, 4);
  ctx.restore();
}

/** A stack of three tyres with a painted ring. */
function drawTyreStack(ctx, x, y) {
  for (let k = 0; k < 3; k += 1) {
    const ox = (k - 1) * 13;
    ctx.fillStyle = '#15181f';
    ctx.beginPath();
    ctx.arc(x + ox, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = k % 2 === 0 ? '#e5484d' : '#f5f2e8';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/** A line of four traffic cones. */
function drawCones(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (let k = 0; k < 4; k += 1) {
    const cx = -30 + k * 20;
    ctx.fillStyle = '#ff7a00';
    ctx.beginPath();
    ctx.moveTo(cx, -8);
    ctx.lineTo(cx + 5, 6);
    ctx.lineTo(cx - 5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f5f2e8';
    ctx.fillRect(cx - 3, -2, 6, 3);
  }
  ctx.restore();
}

/** String lights along the pier: two posts and a sagging line of warm bulbs. */
function drawStringLights(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = '#3a2f22';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-60, 0);
  ctx.lineTo(-60, -26);
  ctx.moveTo(60, 0);
  ctx.lineTo(60, -26);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(242, 201, 76, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-60, -26);
  ctx.quadraticCurveTo(0, -6, 60, -26);
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  for (let k = 0; k <= 8; k += 1) {
    const t = k / 8;
    const bx = -60 + t * 120;
    const by = -26 + Math.sin(t * Math.PI) * 20;
    ctx.beginPath();
    ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A moored boat with lights: hull, cabin, mast and a warm lamp. */
function drawBoat(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#e8e6da';
  ctx.beginPath();
  ctx.moveTo(-26, 0);
  ctx.lineTo(26, 0);
  ctx.lineTo(18, 12);
  ctx.lineTo(-18, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3f7fb5';
  ctx.fillRect(-10, -10, 20, 10);
  ctx.fillStyle = 'rgba(255, 233, 168, 0.9)';
  ctx.fillRect(-7, -8, 5, 5);
  ctx.fillRect(2, -8, 5, 5);
  ctx.strokeStyle = '#3a2f22';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(0, -30);
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(0, -32, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A warehouse front: big door, sign stripe and a lamp. */
function drawWarehouse(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#232838';
  ctx.fillRect(-50, -26, 100, 52);
  ctx.strokeStyle = '#39415a';
  ctx.lineWidth = 2;
  ctx.strokeRect(-50, -26, 100, 52);
  ctx.fillStyle = '#d8a03c';
  ctx.fillRect(-50, -26, 100, 8);
  ctx.fillStyle = '#141821';
  ctx.fillRect(-18, -6, 36, 32);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  for (let lx = -14; lx <= 14; lx += 7) {
    ctx.beginPath();
    ctx.moveTo(lx, -6);
    ctx.lineTo(lx, 26);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(-46, -18, 8, 6);
  ctx.fillRect(38, -18, 8, 6);
  ctx.restore();
}

/** A beach umbrella: pole and a striped canopy. */
function drawUmbrella(ctx, x, y, color) {
  ctx.strokeStyle = '#5a4632';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 26);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 22, y - 22);
  ctx.quadraticCurveTo(x, y - 42, x + 22, y - 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f5f2e8';
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 22);
  ctx.quadraticCurveTo(x, y - 38, x + 7, y - 22);
  ctx.closePath();
  ctx.fill();
}

/** A beach hut: walls, thatch roof and a door. */
function drawHut(ctx, x, y) {
  ctx.fillStyle = '#8a6f52';
  ctx.fillRect(x - 18, y - 14, 36, 28);
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath();
  ctx.moveTo(x - 24, y - 12);
  ctx.lineTo(x, y - 32);
  ctx.lineTo(x + 24, y - 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a2f22';
  ctx.fillRect(x - 5, y - 2, 10, 16);
}

/** A boardwalk: planks laid across the sand. */
function drawBoardwalk(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#5a4632';
  ctx.fillRect(-70, -12, 140, 24);
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1;
  for (let px = -70 + 10; px < 70; px += 14) {
    ctx.beginPath();
    ctx.moveTo(px, -12);
    ctx.lineTo(px, 12);
    ctx.stroke();
  }
  ctx.restore();
}

/** An ice-cream stand: striped awning, counter and a sign board. */
function drawIceCreamStand(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#ff9ecf';
  ctx.beginPath();
  ctx.moveTo(-24, -8);
  ctx.lineTo(24, -8);
  ctx.lineTo(18, -22);
  ctx.lineTo(-18, -22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f5f2e8';
  for (let k = 0; k < 4; k += 1) {
    ctx.fillRect(-22 + k * 12, -20, 6, 12);
  }
  ctx.fillStyle = '#141821';
  ctx.fillRect(-22, -8, 44, 16);
  ctx.fillStyle = 'rgba(255, 233, 168, 0.85)';
  ctx.fillRect(-16, -4, 32, 8);
  ctx.restore();
}

/** A beach flag: pole and a triangular pennant. */
function drawBeachFlag(ctx, x, y, color) {
  ctx.strokeStyle = '#3a2f22';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 34);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - 34);
  ctx.lineTo(x + 18, y - 28);
  ctx.lineTo(x, y - 22);
  ctx.closePath();
  ctx.fill();
}

/** A shopfront: lit sign, awning and a glowing window. */
function drawShopfront(ctx, x, y, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#1b1e33';
  ctx.fillRect(-34, -30, 68, 52);
  ctx.strokeStyle = '#39415a';
  ctx.lineWidth = 2;
  ctx.strokeRect(-34, -30, 68, 52);
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(-30, -28, 60, 12);
  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  ctx.font = `800 9px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SHOP', 0, -22);
  ctx.restore();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-32, -12);
  ctx.lineTo(32, -12);
  ctx.lineTo(26, -22);
  ctx.lineTo(-26, -22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 233, 168, 0.85)';
  ctx.fillRect(-28, -8, 56, 22);
  ctx.restore();
}

/** A crosswalk: white stripes painted across the road. */
function drawCrosswalk(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(245, 242, 232, 0.55)';
  for (let k = -4; k <= 4; k += 1) {
    ctx.fillRect(k * 18 - 6, -TRACK_WIDTH / 2 + 8, 12, TRACK_WIDTH - 16);
  }
  ctx.restore();
}

/** A traffic-light pole and housing; the lit colour is drawn live. */
function drawTrafficLightPole(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = '#39415a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -52);
  ctx.stroke();
  ctx.fillStyle = '#141821';
  ctx.fillRect(-7, -78, 14, 28);
  ctx.fillStyle = '#2a2f3d';
  ctx.beginPath();
  ctx.arc(0, -71, 4, 0, Math.PI * 2);
  ctx.arc(0, -62, 4, 0, Math.PI * 2);
  ctx.arc(0, -53, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A banner strung across the street: two posts and a sagging band. */
function drawBannerAcross(ctx, x, y, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = '#39415a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-TRACK_WIDTH / 2 - 10, 0);
  ctx.lineTo(-TRACK_WIDTH / 2 - 10, -46);
  ctx.moveTo(TRACK_WIDTH / 2 + 10, 0);
  ctx.lineTo(TRACK_WIDTH / 2 + 10, -46);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-TRACK_WIDTH / 2 - 10, -46);
  ctx.quadraticCurveTo(0, -30, TRACK_WIDTH / 2 + 10, -46);
  ctx.lineTo(TRACK_WIDTH / 2 + 10, -32);
  ctx.quadraticCurveTo(0, -16, -TRACK_WIDTH / 2 - 10, -32);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `800 10px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NEON COAST LEAGUE', 0, -36);
  ctx.restore();
}

/** A plaza fountain: stone basin, water and a spray. */
function drawFountain(ctx, x, y) {
  ctx.fillStyle = '#39415a';
  ctx.beginPath();
  ctx.arc(x, y, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#19d3ff';
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.arc(x, y, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#39415a';
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190, 225, 255, 0.7)';
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 6);
    ctx.quadraticCurveTo(x + Math.cos(a) * 10, y - 16, x + Math.cos(a) * 18, y - 4);
    ctx.stroke();
  }
}

/** A distance marker: a post and a board with the lap distance. */
function drawMarker(ctx, x, y, label) {
  ctx.strokeStyle = '#3a3f4a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 26);
  ctx.stroke();
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(x - 18, y - 42, 36, 18);
  ctx.strokeStyle = '#f2c94c';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - 18, y - 42, 36, 18);
  ctx.fillStyle = '#f5f2e8';
  ctx.font = `800 10px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y - 32);
}

/** A sponsor-coloured roadside barrier: striped blocks. */
function drawBarrier(ctx, x, y, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (let k = 0; k < 3; k += 1) {
    ctx.fillStyle = k % 2 === 0 ? color : '#f5f2e8';
    ctx.fillRect(-33 + k * 22, -6, 20, 12);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-33 + k * 22, -6, 20, 12);
  }
  ctx.restore();
}

/**
 * The venue's backdrop, painted under the track surface: water, landmass and the
 * venue's own scenery — the harbour basin, pit lane and trees for Harbour Loop;
 * the beach, sand and sunset sea for Sunset Quay; the city blocks for Volt District.
 * Buildings and trees are placed clear of the asphalt (checked against the samples).
 */
function paintVenueBackdrop(t, b, rng, track, venue, P) {
  const samples = track.samples;
  // Water everywhere, then the landmass.
  const water = t.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  water.addColorStop(0, P.water);
  water.addColorStop(1, P.waterDeep);
  t.fillStyle = water;
  t.fillRect(0, 0, WORLD.width, WORLD.height);
  t.strokeStyle = 'rgba(120, 180, 255, 0.07)';
  t.lineWidth = 2;
  for (let i = 0; i < 40; i += 1) {
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    t.beginPath();
    t.arc(x, y, 20 + rng() * 46, 0.3, Math.PI - 0.3);
    t.stroke();
  }
  t.fillStyle = P.land;
  roundRect(t, 140, 140, 2320, 1520, 130);
  t.fill();
  // Land speckle.
  t.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 500; i += 1) {
    t.fillRect(150 + rng() * 2300, 150 + rng() * 1500, 3, 3);
  }
  const clearOfTrack = (x, y, clearance) => {
    for (let i = 0; i < samples.length; i += 4) {
      const dx = x - samples[i].x;
      const dy = y - samples[i].y;
      if (dx * dx + dy * dy < clearance * clearance) return false;
    }
    return true;
  };
  if (venue.id === 'harbour') {
    // Harbour basin: water reaching in from the west, the track's west side runs along its quay.
    t.fillStyle = P.water;
    roundRect(t, 96, 640, 320, 620, 40);
    t.fill();
    t.strokeStyle = '#3d4a68';
    t.lineWidth = 4;
    t.beginPath();
    t.moveTo(416, 650);
    t.lineTo(416, 1250);
    t.stroke();
    // Pit-lane buildings in the east infield, beside the top straight's run-off.
    // (They used to stand north of the start straight, where their GARAGE labels sat
    // behind the Harbour Lights on the grid screen; the south side is taken by the
    // grandstand and would crowd the title screen's BEST LAP line.) They sit high
    // enough that a top-down race camera at the east hairpin — the staged play
    // frame — clears them entirely, so no GARAGE label is ever half-cut by the
    // frame's top edge.
    const teamColors = ['#19d3ff', '#ff2e88', '#a6ff00', '#8b5cff', '#ff7a00', '#ffd500'];
    for (let bi = 0; bi < 6; bi += 1) {
      const bx = 1212 + bi * 138;
      const by = 760;
      t.fillStyle = '#1b2130';
      roundRect(t, bx, by, 122, 46, 6);
      t.fill();
      t.strokeStyle = '#39415a';
      t.lineWidth = 2;
      t.stroke();
      t.fillStyle = teamColors[bi];
      t.fillRect(bx, by, 122, 7);
      t.fillStyle = 'rgba(242, 201, 76, 0.75)';
      for (let wx = bx + 10; wx < bx + 112; wx += 20) {
        if (rng() < 0.6) t.fillRect(wx, by + 16, 8, 6);
      }
      t.font = `800 13px ${FONT}`;
      t.fillStyle = '#e8e6da';
      t.textAlign = 'center';
      t.textBaseline = 'middle';
      t.fillText(bi === 0 ? 'PIT LANE' : `GARAGE ${bi}`, bx + 61, by + 36);
    }
    // Infield buildings with lit windows — kept clear of the pit-lane row above.
    const buildings = [
      [1020, 690, 180, 110], [1450, 850, 150, 90], [1150, 1050, 220, 120],
      [1750, 1000, 140, 100], [700, 800, 130, 90],
    ];
    for (const [bx, by, bw, bh] of buildings) {
      t.fillStyle = '#1b2130';
      roundRect(t, bx, by, bw, bh, 8);
      t.fill();
      t.strokeStyle = '#39415a';
      t.lineWidth = 2;
      t.stroke();
      t.fillStyle = 'rgba(242, 201, 76, 0.75)';
      for (let wy = by + 14; wy < by + bh - 8; wy += 18) {
        for (let wx = bx + 12; wx < bx + bw - 8; wx += 20) {
          if (rng() < 0.5) t.fillRect(wx, wy, 7, 5);
        }
      }
    }
    // Trees in the infield, kept well clear of the asphalt.
    let placed = 0;
    let tries = 0;
    while (placed < 60 && tries < 600) {
      tries += 1;
      const x = 600 + rng() * 1400;
      const y = 500 + rng() * 800;
      if (!clearOfTrack(x, y, 150)) continue;
      placed += 1;
      t.fillStyle = placed % 3 === 0 ? '#2c5a3c' : '#356b46';
      t.beginPath();
      t.arc(x, y, 9 + rng() * 8, 0, Math.PI * 2);
      t.fill();
    }
  } else if (venue.id === 'sunset') {
    // The beach: a sand band along the west coast and a strip south of the start
    // straight, with the sun's reflection shimmering on the sea beyond it.
    t.fillStyle = P.sand;
    roundRect(t, 140, 480, 190, 1020, 40);
    t.fill();
    roundRect(t, 140, 1560, 2320, 100, 40);
    t.fill();
    const sunGlow = t.createLinearGradient(0, 0, 340, 0);
    sunGlow.addColorStop(0, 'rgba(255, 196, 107, 0.16)');
    sunGlow.addColorStop(1, 'rgba(255, 196, 107, 0)');
    t.fillStyle = sunGlow;
    t.fillRect(0, 300, 340, 1300);
    // Dune grass tufts on the sand.
    t.strokeStyle = 'rgba(90, 120, 70, 0.8)';
    t.lineWidth = 2;
    for (let i = 0; i < 40; i += 1) {
      const x = 160 + rng() * 150;
      const y = 500 + rng() * 980;
      t.beginPath();
      t.moveTo(x, y);
      t.lineTo(x - 4, y - 10);
      t.moveTo(x + 3, y);
      t.lineTo(x + 6, y - 9);
      t.stroke();
    }
    // A few palms in the infield, clear of the asphalt.
    let placed = 0;
    let tries = 0;
    while (placed < 10 && tries < 200) {
      tries += 1;
      const x = 700 + rng() * 1200;
      const y = 500 + rng() * 800;
      if (!clearOfTrack(x, y, 170)) continue;
      placed += 1;
      drawPalm(t, x, y, 1.1, (rng() - 0.5) * 0.4);
    }
  } else if (venue.id === 'volt') {
    // Downtown blocks: towers with lit windows, packed into the infield and around
    // the loop, clear of the asphalt.
    let placed = 0;
    let tries = 0;
    while (placed < 16 && tries < 400) {
      tries += 1;
      const x = 500 + rng() * 1600;
      const y = 350 + rng() * 1050;
      if (!clearOfTrack(x, y, 210)) continue;
      placed += 1;
      drawTower(t, x, y, 90 + rng() * 70, 60 + rng() * 90, rng);
    }
  }
  void b;
}

/** A grandstand block: base, roof and rows of crowd dots, drawn at (x, y) rotated `angle`. */
function drawGrandstand(ctx, rng, g) {
  const { x, y, w, h, angle } = g;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.grandstand;
  roundRect(ctx, -w / 2, -h / 2, w, h, 6);
  ctx.fill();
  ctx.fillStyle = '#4a5470';
  roundRect(ctx, -w / 2, -h / 2, w, 10, 6);
  ctx.fill();
  // Gold roof stripe and a floodlight pole at each end.
  ctx.fillStyle = 'rgba(242, 201, 76, 0.8)';
  ctx.fillRect(-w / 2, -h / 2 + 4, w, 2);
  ctx.strokeStyle = '#39415a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 6, -h / 2);
  ctx.lineTo(-w / 2 + 6, -h / 2 - 14);
  ctx.moveTo(w / 2 - 6, -h / 2);
  ctx.lineTo(w / 2 - 6, -h / 2 - 14);
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(-w / 2 + 6, -h / 2 - 16, 3, 0, Math.PI * 2);
  ctx.arc(w / 2 - 6, -h / 2 - 16, 3, 0, Math.PI * 2);
  ctx.fill();
  const cols = Math.floor(w / 14);
  const rows = Math.floor((h - 16) / 12);
  const crowd = ['#f2c94c', '#ff2e88', '#19d3ff', '#eef1f5', '#a6ff00', '#ff7a00'];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = crowd[Math.floor(rng() * crowd.length)];
      ctx.beginPath();
      ctx.arc(-w / 2 + 8 + c * 14, -h / 2 + 16 + r * 12, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** A dock crane silhouette: tower, jib, counter-jib and a hanging hook. */
function drawCrane(ctx, x, y, scale, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.strokeStyle = PALETTE.crane;
  ctx.fillStyle = '#2a2f3d';
  ctx.lineWidth = 5;
  ctx.fillRect(-7, -70, 14, 70);
  ctx.strokeRect(-7, -70, 14, 70);
  // Cross-bracing on the tower and a warning light on the cab roof.
  ctx.strokeStyle = shade(PALETTE.crane, 0.7);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-7, -56);
  ctx.lineTo(7, -42);
  ctx.moveTo(7, -56);
  ctx.lineTo(-7, -42);
  ctx.moveTo(-7, -28);
  ctx.lineTo(7, -14);
  ctx.moveTo(7, -28);
  ctx.lineTo(-7, -14);
  ctx.stroke();
  ctx.fillStyle = '#ff2b2b';
  ctx.beginPath();
  ctx.arc(0, -74, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.crane;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, -70);
  ctx.lineTo(64, -96);
  ctx.moveTo(0, -70);
  ctx.lineTo(-30, -88);
  ctx.moveTo(0, -70);
  ctx.lineTo(0, -96);
  ctx.stroke();
  // Tie bars from the masthead to the jib tip and the counter-jib.
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.lineTo(52, -92);
  ctx.moveTo(0, -96);
  ctx.lineTo(-24, -86);
  ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(216, 160, 60, 0.8)';
  ctx.beginPath();
  ctx.moveTo(44, -89);
  ctx.lineTo(44, -58);
  ctx.stroke();
  ctx.fillStyle = PALETTE.crane;
  ctx.fillRect(38, -58, 12, 10);
  ctx.restore();
}

/** A stack of shipping containers. */
function drawContainers(ctx, x, y, angle, rng) {
  const colors = ['#c94f43', '#3f7fb5', '#4d9b57', '#d8a03c', '#7a5fb5'];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 3 - r; c += 1) {
      ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
      ctx.fillRect(c * 34 - 4, -r * 16 - 14, 30, 14);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(c * 34 - 4, -r * 16 - 14, 30, 14);
      // Corrugation ribs and a stencilled label on each container.
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      for (let rib = 0; rib < 4; rib += 1) {
        ctx.moveTo(c * 34 + rib * 7, -r * 16 - 13);
        ctx.lineTo(c * 34 + rib * 7, -r * 16 - 1);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** A neon billboard: glowing frame, event/team name, placed at (x, y) rotated `angle`. */
function drawBillboard(ctx, x, y, w, h, angle, label, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.font = `800 ${Math.floor(h * 0.52)}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1);
  ctx.restore();
}

export function createRenderer(canvas, game, rng) {
  const ctx = canvas.getContext('2d');

  // ---- Pre-render each venue's statics once, at load ---------------------------
  // Every venue gets its own track canvas, billboard layer and minimap, baked from
  // its own control points and palette — so switching venues is a lookup, never a
  // repaint. `P` is the venue's palette over the shared defaults.
  const staticsByVenue = new Map();
  function bakeVenue(venue) {
    const track = buildTrack(venue.controlPoints);
    const samples = track.samples;
    const P = { ...PALETTE, ...venue.palette };
    // The roadside objects the chase view places by the road, from the same dressing
    // the top-down renderer bakes into the static venue.
    const roadside = chaseObjects(track, venue);

    const trackCanvas = document.createElement('canvas');
    trackCanvas.width = WORLD.width;
    trackCanvas.height = WORLD.height;
    const t = trackCanvas.getContext('2d');

    // Neon billboards live on their own layer: the race HUD sits over the world, so a
    // billboard can drift under a HUD panel or the minimap as the camera follows the
    // cars. The layer is composited into the overview and grid backdrops, never the
    // race scene, so no billboard can hide behind — or poke out from under — a HUD panel.
    const billboardCanvas = document.createElement('canvas');
    billboardCanvas.width = WORLD.width;
    billboardCanvas.height = WORLD.height;
    const b = billboardCanvas.getContext('2d');

    // Water, land and the venue's own backdrop (basin, beach, city blocks).
    paintVenueBackdrop(t, b, rng, track, venue, P);

  // Track: run-off, asphalt, edge lines.
  const path = () => {
    t.beginPath();
    t.moveTo(samples[0].x, samples[0].y);
    for (let i = 1; i < samples.length; i += 1) t.lineTo(samples[i].x, samples[i].y);
    t.closePath();
  };
  t.lineJoin = 'round';
  t.lineCap = 'round';
  path();
  t.strokeStyle = P.runoff;
  t.lineWidth = TRACK_WIDTH + 42;
  t.stroke();
  path();
  t.strokeStyle = P.asphalt;
  t.lineWidth = TRACK_WIDTH;
  t.stroke();
  // Asphalt speckle.
  t.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 420; i += 1) {
    const s = samples[Math.floor(rng() * samples.length)];
    t.fillRect(s.x + (rng() - 0.5) * TRACK_WIDTH, s.y + (rng() - 0.5) * TRACK_WIDTH, 3, 3);
  }
  // Edge lines.
  for (const side of [-1, 1]) {
    t.beginPath();
    for (let i = 0; i <= samples.length; i += 1) {
      const s = samples[i % samples.length];
      const x = s.x + s.nx * side * (TRACK_WIDTH / 2 - 5);
      const y = s.y + s.ny * side * (TRACK_WIDTH / 2 - 5);
      if (i === 0) t.moveTo(x, y);
      else t.lineTo(x, y);
    }
    t.strokeStyle = P.edgeLine;
    t.lineWidth = 3;
    t.globalAlpha = 0.75;
    t.stroke();
    t.globalAlpha = 1;
  }
  // Painted direction arrows on the straights, and sponsor decals laid into the
  // asphalt — the track surface reads as a raced-on circuit, not a blank ribbon.
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    if (i % 110 !== 0 || Math.abs(s.curv) > 0.0012) continue;
    t.save();
    t.translate(s.x, s.y);
    t.rotate(Math.atan2(s.ty, s.tx));
    t.fillStyle = 'rgba(232, 230, 218, 0.5)';
    t.beginPath();
    t.moveTo(26, 0);
    t.lineTo(2, -16);
    t.lineTo(2, -6);
    t.lineTo(-26, -6);
    t.lineTo(-26, 6);
    t.lineTo(2, 6);
    t.lineTo(2, 16);
    t.closePath();
    t.fill();
    t.restore();
  }
  const decals = [
    // NEON HARBOR sits just past the line, inside the countdown frame: at 0.08 it
    // landed half off the frame's right edge, reading as a clipped "NEON HARB…".
    { dist: 0.05, label: 'NEON HARBOR', color: 'rgba(25, 211, 255, 0.28)' },
    { dist: 0.34, label: 'VOLT FORGE', color: 'rgba(166, 255, 0, 0.24)' },
    { dist: 0.58, label: 'AURORA WORKS', color: 'rgba(242, 201, 76, 0.26)' },
    { dist: 0.82, label: 'SCARLET UNION', color: 'rgba(255, 46, 136, 0.26)' },
  ];
  for (const decal of decals) {
    const s = pointAt(track, track.totalLength * decal.dist);
    t.save();
    t.translate(s.x, s.y);
    t.rotate(Math.atan2(s.ty, s.tx));
    t.font = `800 34px ${FONT}`;
    t.fillStyle = decal.color;
    t.textAlign = 'center';
    t.textBaseline = 'middle';
    t.fillText(decal.label, 0, 0);
    t.restore();
  }
  // Kerbs on both edges where the corner bites.
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    if (Math.abs(s.curv) < 0.0022) continue;
    const n = samples[(i + 1) % samples.length];
    for (const side of [-1, 1]) {
      t.beginPath();
      t.moveTo(s.x + s.nx * side * (TRACK_WIDTH / 2 + 3), s.y + s.ny * side * (TRACK_WIDTH / 2 + 3));
      t.lineTo(n.x + n.nx * side * (TRACK_WIDTH / 2 + 3), n.y + n.ny * side * (TRACK_WIDTH / 2 + 3));
      t.strokeStyle = ((i >> 3) % 2 === 0) ? P.kerbRed : P.kerbWhite;
      t.lineWidth = 10;
      t.stroke();
    }
  }
  // Chevron runoff paint on the outside of the sharpest corners.
  for (let i = 0; i < samples.length; i += 30) {
    const s = samples[i];
    if (Math.abs(s.curv) < 0.0045) continue;
    const side = s.curv > 0 ? -1 : 1;
    const cx = s.x + s.nx * side * (TRACK_WIDTH / 2 + 34);
    const cy = s.y + s.ny * side * (TRACK_WIDTH / 2 + 34);
    t.save();
    t.translate(cx, cy);
    t.rotate(Math.atan2(s.ty, s.tx) + 0.6);
    t.fillStyle = 'rgba(245, 242, 232, 0.4)';
    t.fillRect(-11, -3, 22, 6);
    t.restore();
  }
  // Chequered start/finish line at sample 0.
  {
    const s = samples[0];
    t.save();
    t.translate(s.x, s.y);
    t.rotate(Math.atan2(s.ty, s.tx));
    const cols = 8;
    const rows = 2;
    const cw = TRACK_WIDTH / cols;
    const ch = 9;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        t.fillStyle = (r + c) % 2 === 0 ? '#111318' : '#f5f2e8';
        t.fillRect(-TRACK_WIDTH / 2 + c * cw, -ch + r * ch, cw, ch);
      }
    }
    t.restore();
    // Start gantry: posts, gold beam and a lit green light in the pod. (No event
    // sign board: it sat right where the Harbour Lights stand on the grid screen.)
    t.save();
    t.translate(s.x, s.y);
    t.rotate(Math.atan2(s.ty, s.tx));
    t.fillStyle = '#141821';
    t.fillRect(-6, -TRACK_WIDTH / 2 - 16, 12, 16);
    t.fillRect(-6, TRACK_WIDTH / 2, 12, 16);
    t.fillStyle = '#f2c94c';
    t.fillRect(-8, -TRACK_WIDTH / 2 - 14, 16, 8);
    // The light pod stays empty in the bake: the start lights are drawn live, so
    // the gantry shows three reds on the grid, counts down and goes green at GO.
    t.restore();
  }
  // Tyre stacks at the sharpest apexes.
  {
    let lastStack = -1000;
    for (let i = 0; i < samples.length; i += 1) {
      const s = samples[i];
      if (Math.abs(s.curv) < 0.0045 || i - lastStack < 100) continue;
      const prev = samples[(i - 1 + samples.length) % samples.length];
      const next = samples[(i + 1) % samples.length];
      if (Math.abs(s.curv) < Math.abs(prev.curv) || Math.abs(s.curv) < Math.abs(next.curv)) continue;
      lastStack = i;
      const side = s.curv > 0 ? -1 : 1;
      const cx = s.x + s.nx * side * (TRACK_WIDTH / 2 + 26);
      const cy = s.y + s.ny * side * (TRACK_WIDTH / 2 + 26);
      for (let k = 0; k < 3; k += 1) {
        const ox = (k - 1) * 13;
        t.fillStyle = '#15181f';
        t.beginPath();
        t.arc(cx + ox, cy, 8, 0, Math.PI * 2);
        t.fill();
        t.strokeStyle = k % 2 === 0 ? P.kerbRed : P.kerbWhite;
        t.lineWidth = 2;
        t.stroke();
      }
    }
  }
  // Floodlight glow pools along the loop, with a mast on the outside of each one.
  for (let f = 0; f < 6; f += 1) {
    const p = pointAt(track, track.totalLength * (0.03 + f * 0.19));
    const glow = t.createRadialGradient(p.x, p.y, 10, p.x, p.y, 280);
    glow.addColorStop(0, 'rgba(190, 225, 255, 0.10)');
    glow.addColorStop(1, 'rgba(190, 225, 255, 0)');
    t.fillStyle = glow;
    t.beginPath();
    t.arc(p.x, p.y, 280, 0, Math.PI * 2);
    t.fill();
    const side = f % 2 === 0 ? 1 : -1;
    const mx = p.x + p.nx * side * (TRACK_WIDTH / 2 + 46);
    const my = p.y + p.ny * side * (TRACK_WIDTH / 2 + 46);
    t.strokeStyle = '#39415a';
    t.lineWidth = 5;
    t.beginPath();
    t.moveTo(mx, my);
    t.lineTo(mx + p.nx * side * -30, my + p.ny * side * -30);
    t.stroke();
    t.fillStyle = '#ffe9a8';
    t.beginPath();
    t.arc(mx + p.nx * side * -30, my + p.ny * side * -30, 6, 0, Math.PI * 2);
    t.fill();
  }
  // The venue's dressing, placed from its own list: neon billboards on the
  // billboard layer (never drawn in the race scene — see above), grandstands,
  // cranes, containers, palms, the lighthouse, towers, the market and the rail
  // line. The grid screen's camera looks at the start straight, so no billboard
  // may sit behind the queens: the event billboard lives in the central infield.
  for (const item of venue.dressing) {
    const dist = track.totalLength * item.frac;
    const p = pointAt(track, dist);
    const lateral = dressingLateral(item.kind, item.side);
    const x = p.x + p.nx * lateral;
    const y = p.y + p.ny * lateral;
    const angle = p.angle;
    if (item.kind === 'billboard') {
      drawBillboard(b, x, y, 280, 44, angle, item.label, item.color);
    } else if (item.kind === 'grandstand') {
      drawGrandstand(t, rng, { x, y, w: item.w, h: 64, angle });
    } else if (item.kind === 'crane') {
      drawCrane(t, x, y, 1.1, angle);
    } else if (item.kind === 'containers') {
      drawContainers(t, x, y, angle, rng);
    } else if (item.kind === 'palms') {
      for (let k = 0; k < 4; k += 1) {
        drawPalm(t, x + (rng() - 0.5) * 90, y + (rng() - 0.5) * 60, 0.9 + rng() * 0.4, (rng() - 0.5) * 0.5);
      }
    } else if (item.kind === 'lighthouse') {
      drawLighthouse(t, x, y, 1.2);
    } else if (item.kind === 'tower') {
      drawTower(t, x, y, 110, 150, rng);
    } else if (item.kind === 'market') {
      drawMarketStall(t, x - 30, y, angle, '#ff2e88');
      drawMarketStall(t, x + 30, y, angle, '#19d3ff');
    } else if (item.kind === 'rail') {
      // The elevated rail line crosses the track here, on pillars; the train is
      // drawn live so it slides along the line (see drawLiveScenery).
      drawRailLine(t, x, y, 420, angle + Math.PI / 2);
    } else if (item.kind === 'pier') {
      drawPier(t, x, y, angle + Math.PI / 2, 180);
    } else if (item.kind === 'building') {
      drawTower(t, x, y, 120, 90, rng);
    } else if (item.kind === 'vending') {
      drawVendingMachine(t, x, y, angle);
    } else if (item.kind === 'tyres') {
      drawTyreStack(t, x, y);
    } else if (item.kind === 'cones') {
      drawCones(t, x, y, angle);
    } else if (item.kind === 'stringlights') {
      drawStringLights(t, x, y, angle);
    } else if (item.kind === 'boat') {
      drawBoat(t, x, y, angle);
    } else if (item.kind === 'warehouse') {
      drawWarehouse(t, x, y, angle);
    } else if (item.kind === 'umbrella') {
      drawUmbrella(t, x, y, ['#ff2e88', '#19d3ff', '#f2c94c'][Math.floor(rng() * 3)]);
    } else if (item.kind === 'hut') {
      drawHut(t, x, y);
    } else if (item.kind === 'boardwalk') {
      drawBoardwalk(t, x, y, angle);
    } else if (item.kind === 'icecream') {
      drawIceCreamStand(t, x, y, angle);
    } else if (item.kind === 'beachflag') {
      drawBeachFlag(t, x, y, ['#ff2e88', '#f2c94c', '#19d3ff'][Math.floor(rng() * 3)]);
    } else if (item.kind === 'shopfront') {
      drawShopfront(t, x, y, angle, item.color || '#ff2e88');
    } else if (item.kind === 'stall') {
      drawMarketStall(t, x, y, angle, item.color || '#ff7a00');
    } else if (item.kind === 'crosswalk') {
      drawCrosswalk(t, x, y, angle);
    } else if (item.kind === 'trafficlight') {
      drawTrafficLightPole(t, x, y, angle);
    } else if (item.kind === 'banner') {
      drawBannerAcross(t, x, y, angle, item.color || '#ff2e88');
    } else if (item.kind === 'fountain') {
      drawFountain(t, x, y);
    } else if (item.kind === 'marker') {
      drawMarker(t, x, y, item.label || '');
    } else if (item.kind === 'barrier') {
      drawBarrier(t, x, y, angle, item.color || '#f2c94c');
    }
    // 'fans' and 'gulls' are drawn live (they wave and drift), not baked.
  }
  // Corner NAME plates: a signed board beside the track and the name painted on
  // the asphalt at the approach, so every corner reads at a glance.
  for (const corner of venue.corners) {
    if (corner.frac === 0) continue;
    const dist = track.totalLength * corner.frac;
    const p = pointAt(track, dist);
    const boardX = p.x + p.nx * (TRACK_WIDTH / 2 + 34);
    const boardY = p.y + p.ny * (TRACK_WIDTH / 2 + 34);
    t.save();
    t.translate(boardX, boardY);
    t.rotate(p.angle);
    t.fillStyle = '#0b1020';
    t.fillRect(-52, -13, 104, 26);
    t.strokeStyle = P.gold;
    t.lineWidth = 2;
    t.strokeRect(-52, -13, 104, 26);
    t.font = `800 12px ${FONT}`;
    t.fillStyle = '#f5f2e8';
    t.textAlign = 'center';
    t.textBaseline = 'middle';
    t.fillText(corner.name, 0, 1);
    t.restore();
    // Painted on the road, 120 px before the corner.
    const approach = pointAt(track, dist - 120);
    t.save();
    t.translate(approach.x, approach.y);
    t.rotate(approach.angle);
    t.font = `800 22px ${FONT}`;
    t.fillStyle = 'rgba(232, 230, 218, 0.30)';
    t.textAlign = 'center';
    t.textBaseline = 'middle';
    t.fillText(corner.name, 0, 0);
    t.restore();
  }

  // ---- Minimap (from the venue's own bounding box) --------------------------
  // A rich mini-map, not a bare line: a venue gradient backdrop with a hint of the
  // place (sea, city blocks or basin), the route as a ribbon coloured by themed
  // zone, landmark dots at signature spots and the gold start marker. The
  // track-select cards and the in-race HUD both draw this same canvas.
  const miniCanvas = document.createElement('canvas');
  miniCanvas.width = 200;
  miniCanvas.height = 140;
  const m = miniCanvas.getContext('2d');
  const mapGrad = m.createLinearGradient(0, 0, 200, 140);
  mapGrad.addColorStop(0, venue.mapGradient[0]);
  mapGrad.addColorStop(1, venue.mapGradient[1]);
  m.fillStyle = mapGrad;
  m.fillRect(0, 0, 200, 140);
  let bbMinX = Infinity;
  let bbMaxX = -Infinity;
  let bbMinY = Infinity;
  let bbMaxY = -Infinity;
  for (const s of samples) {
    bbMinX = Math.min(bbMinX, s.x);
    bbMaxX = Math.max(bbMaxX, s.x);
    bbMinY = Math.min(bbMinY, s.y);
    bbMaxY = Math.max(bbMaxY, s.y);
  }
  const pad = 60;
  const miniScale = Math.min(190 / (bbMaxX - bbMinX + pad * 2), 130 / (bbMaxY - bbMinY + pad * 2));
  const miniOX = (200 - (bbMaxX - bbMinX + pad * 2) * miniScale) / 2;
  const miniOY = (140 - (bbMaxY - bbMinY + pad * 2) * miniScale) / 2;
  const toMini = (x, y) => [miniOX + (x - bbMinX + pad) * miniScale, miniOY + (y - bbMinY + pad) * miniScale];
  // A hint of the place behind the route: the sea band at the Quay, city blocks in
  // the District, the harbour basin on the Loop.
  if (venue.mapDecor === 'sea') {
    m.fillStyle = 'rgba(25, 211, 255, 0.16)';
    m.fillRect(0, 0, 34, 140);
    m.fillStyle = 'rgba(255, 196, 107, 0.25)';
    m.fillRect(34, 0, 4, 140);
  } else if (venue.mapDecor === 'city') {
    m.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let i = 0; i < 8; i += 1) {
      m.fillRect(12 + (i % 4) * 46, 10 + Math.floor(i / 4) * 110, 34, 18);
    }
  } else if (venue.mapDecor === 'basin') {
    m.fillStyle = 'rgba(25, 211, 255, 0.14)';
    roundRect(m, 6, 62, 30, 52, 8);
    m.fill();
  }
  // The route, segment by segment, coloured by themed zone.
  const L = track.totalLength;
  m.lineWidth = 3;
  m.lineJoin = 'round';
  m.lineCap = 'round';
  for (let i = 0; i < samples.length; i += 1) {
    const s0 = samples[i];
    const s1 = samples[(i + 1) % samples.length];
    m.strokeStyle = zoneColorAt(venue, s0.dist / L);
    m.beginPath();
    const [x0, y0] = toMini(s0.x, s0.y);
    const [x1, y1] = toMini(s1.x, s1.y);
    m.moveTo(x0, y0);
    m.lineTo(x1, y1);
    m.stroke();
  }
  // Landmark dots at the signature spots.
  for (const landmark of venue.landmarks) {
    const p = pointAt(track, L * landmark.frac);
    const [lx, ly] = toMini(p.x, p.y);
    m.fillStyle = landmark.color;
    m.beginPath();
    m.arc(lx, ly, 3.5, 0, Math.PI * 2);
    m.fill();
    m.strokeStyle = 'rgba(255,255,255,0.85)';
    m.lineWidth = 1;
    m.stroke();
  }
  {
    const [sx, sy] = toMini(samples[0].x, samples[0].y);
    m.fillStyle = P.gold;
    m.fillRect(sx - 3, sy - 3, 6, 6);
  }

    return { track, trackCanvas, billboardCanvas, miniCanvas, toMini, roadside, palette: P };
  }
  for (const venue of VENUES) staticsByVenue.set(venue.id, bakeVenue(venue));

  /** The baked statics for the game's current venue. */
  function staticsFor() {
    return staticsByVenue.get(game.venue.id) || staticsByVenue.get('harbour');
  }

  // ---- Cars ------------------------------------------------------------------
  // Four body styles, one per team pair: dart (long nose), wide (broad rear wing),
  // fin (shark fin), low (rounded). The livery colour and number stay per driver.
  const BODY_STYLES = [
    { nose: 19, wing: 20, stripe: 'single' },
    { nose: 17, wing: 24, stripe: 'twin' },
    { nose: 18, wing: 20, stripe: 'chevron' },
    { nose: 16, wing: 22, stripe: 'single' },
  ];

  function drawCar(x, y, angle, scale, livery, boosting, braking, car = null, tilt = 0) {
    const style = BODY_STYLES[Math.max(0, LIVERIES.indexOf(livery)) % 4];
    const nose = style.nose;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (tilt) ctx.rotate(tilt);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(1, 3, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Headlight glow cones at dusk: a soft wedge ahead of the nose.
    const beam = ctx.createLinearGradient(nose - 2, 0, nose + 30, 0);
    beam.addColorStop(0, 'rgba(255, 246, 192, 0.20)');
    beam.addColorStop(1, 'rgba(255, 246, 192, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(nose - 2, -6);
    ctx.lineTo(nose + 30, -13);
    ctx.lineTo(nose + 30, 13);
    ctx.lineTo(nose - 2, 6);
    ctx.closePath();
    ctx.fill();
    // Wheels: tyre, tread lines and a grey hub.
    ctx.fillStyle = '#101216';
    ctx.fillRect(9, -12, 8, 4);
    ctx.fillRect(9, 8, 8, 4);
    ctx.fillRect(-15, -12, 8, 4);
    ctx.fillRect(-15, 8, 8, 4);
    ctx.fillStyle = '#3a3f4a';
    ctx.fillRect(11, -11, 4, 2);
    ctx.fillRect(11, 9, 4, 2);
    ctx.fillRect(-13, -11, 4, 2);
    ctx.fillRect(-13, 9, 4, 2);
    // Rear wing with endplates, and the front wing.
    ctx.fillStyle = '#141821';
    ctx.fillRect(-20, -style.wing / 2, 4, style.wing);
    ctx.fillRect(-21, -style.wing / 2, 2, 5);
    ctx.fillRect(-21, style.wing / 2 - 5, 2, 5);
    ctx.fillRect(15, -10, 3, 20);
    // Side mirrors on stalks, ahead of the cockpit.
    ctx.fillStyle = '#141821';
    ctx.fillRect(4, -12, 3, 3);
    ctx.fillRect(4, 9, 3, 3);
    // Shark fin on the engine cover for the fin style.
    if (style.stripe === 'chevron') {
      ctx.fillStyle = shade(livery.color, 0.6);
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(-4, -3);
      ctx.lineTo(-4, 3);
      ctx.closePath();
      ctx.fill();
    }
    // Body: tapered nose, livery colour with a top-light gradient, then panel
    // lines, a roof highlight and a nose accent in the team's accent colour.
    ctx.beginPath();
    ctx.moveTo(-17, -9);
    ctx.lineTo(8, -9);
    ctx.lineTo(nose, -6);
    ctx.lineTo(nose, 6);
    ctx.lineTo(8, 9);
    ctx.lineTo(-17, 9);
    ctx.closePath();
    const bodyShade = ctx.createLinearGradient(0, -9, 0, 9);
    bodyShade.addColorStop(0, shade(livery.color, 1.25));
    bodyShade.addColorStop(0.5, livery.color);
    bodyShade.addColorStop(1, shade(livery.color, 0.62));
    ctx.fillStyle = bodyShade;
    ctx.fill();
    ctx.strokeStyle = shade(livery.color, 0.55);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Panel lines: door cuts and the engine-cover seam.
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-2, -8.5);
    ctx.lineTo(-2, 8.5);
    ctx.moveTo(7, -8.5);
    ctx.lineTo(7, 8.5);
    ctx.moveTo(-16, 0);
    ctx.lineTo(-8, 0);
    ctx.stroke();
    // Roof highlight and a nose accent stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-1, -3.5, 9, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = livery.accent;
    ctx.fillRect(nose - 5, -6.5, 2, 13);
    // Livery stripes.
    ctx.strokeStyle = livery.accent;
    ctx.lineWidth = 3;
    if (style.stripe === 'twin') {
      ctx.beginPath();
      ctx.moveTo(-16, -3.5);
      ctx.lineTo(nose - 3, -3.5);
      ctx.moveTo(-16, 3.5);
      ctx.lineTo(nose - 3, 3.5);
      ctx.stroke();
    } else if (style.stripe === 'chevron') {
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(-2, -5);
      ctx.lineTo(nose - 3, 0);
      ctx.lineTo(-2, 5);
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(nose - 3, 0);
      ctx.stroke();
    }
    // Visible wear: light scratch marks from notable hits, in fixed spots per
    // car (a hash of the livery index), so the damage reads as earned, not random.
    if (car && car.wear > 0) {
      const idx = Math.max(0, LIVERIES.indexOf(livery));
      ctx.strokeStyle = 'rgba(20, 22, 28, 0.55)';
      ctx.lineWidth = 1.2;
      const n = Math.min(3, car.wear);
      for (let k = 0; k < n; k += 1) {
        const sx = -13 + ((idx * 11 + k * 7) % 22);
        const sy = k % 2 === 0 ? -6 : 5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 6 + ((idx + k * 3) % 5), sy + (k % 2 === 0 ? 2 : -2));
        ctx.stroke();
      }
      // A dent reads as a dark nick on the body edge.
      ctx.fillStyle = 'rgba(20, 22, 28, 0.5)';
      ctx.beginPath();
      ctx.arc(10 - ((idx * 5) % 8), 8.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cockpit and windshield.
    ctx.fillStyle = '#16202e';
    roundRect(ctx, -5, -6, 11, 12, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(159, 216, 255, 0.85)';
    ctx.fillRect(5, -6, 3, 12);
    // Number.
    ctx.font = 'bold 8px ' + FONT;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(livery.number, -1, 0.5);
    // Headlights.
    ctx.fillStyle = '#fff6c0';
    ctx.beginPath();
    ctx.arc(nose - 1, -5, 1.8, 0, Math.PI * 2);
    ctx.arc(nose - 1, 5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Brake-light flare: glowing red at the rear wing while braking.
    if (braking) {
      ctx.fillStyle = 'rgba(255, 43, 43, 0.35)';
      ctx.beginPath();
      ctx.arc(-20, -6, 7, 0, Math.PI * 2);
      ctx.arc(-20, 6, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff2b2b';
      ctx.beginPath();
      ctx.arc(-20, -6, 3, 0, Math.PI * 2);
      ctx.arc(-20, 6, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (boosting) {
      ctx.fillStyle = '#ff9a2e';
      ctx.beginPath();
      ctx.moveTo(-20, -4);
      ctx.lineTo(-30 - Math.random() * 6, 0);
      ctx.lineTo(-20, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** Animated water shimmer along the basin edge and the outer water (world coords). */
  /** Animated water shimmer: the basin edge on Harbour Loop, the sea along the
   * beach on Sunset Quay; Volt District has no open water, so it stays dark. */
  function drawWaterShimmer(game, nowMs) {
    if (game.venue.id === 'volt') return;
    ctx.strokeStyle = game.venue.id === 'sunset' ? 'rgba(255, 196, 107, 0.20)' : 'rgba(140, 190, 255, 0.16)';
    ctx.lineWidth = 2;
    if (game.venue.id === 'sunset') {
      for (let i = 0; i < 16; i += 1) {
        const y = 520 + i * 62;
        const a = 0.12 + 0.07 * Math.sin(nowMs / 520 + i * 1.3);
        ctx.globalAlpha = Math.max(0.04, a);
        ctx.beginPath();
        ctx.arc(200, y, 14 + (i % 3) * 7, 0.3, Math.PI - 0.3);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return;
    }
    for (let i = 0; i < 14; i += 1) {
      const y = 690 + i * 40;
      const a = 0.10 + 0.06 * Math.sin(nowMs / 520 + i * 1.3);
      ctx.globalAlpha = Math.max(0.04, a);
      ctx.beginPath();
      ctx.arc(398, y, 12 + (i % 3) * 6, 0.3, Math.PI - 0.3);
      ctx.stroke();
    }
    for (let i = 0; i < 10; i += 1) {
      const x = 320 + i * 200;
      const a = 0.08 + 0.05 * Math.sin(nowMs / 640 + i * 2.1);
      ctx.globalAlpha = Math.max(0.03, a);
      ctx.beginPath();
      ctx.arc(x, 72, 18 + (i % 2) * 8, 0.3, Math.PI - 0.3);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** The grandstand crowd doing the wave (world coords, over the baked crowd). */
  function drawCrowdWave(game, nowMs) {
    const crowd = game.crowd;
    if (!crowd) return;
    for (const g of crowd.grandstands) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      const cols = Math.floor(g.w / 18);
      const rows = Math.floor((g.h - 16) / 14);
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const wave = waveOffset(nowMs, c, r, g.phase);
          ctx.fillStyle = g.colors[(c * 3 + r * 7) % g.colors.length];
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.arc(-g.w / 2 + 15 + c * 18, -g.h / 2 + 22 + r * 14 + wave, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // A roaring stand waves glow sticks over the crowd.
      if (g.roar > 0) {
        ctx.globalAlpha = Math.min(1, g.roar);
        ctx.fillStyle = '#ffe9a8';
        for (let c = 0; c < cols; c += 3) {
          const wave = waveOffset(nowMs, c, 0, g.phase);
          ctx.fillRect(-g.w / 2 + 13 + c * 18, -g.h / 2 + 8 + wave, 3, 7);
        }
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** Trackside fans: small standing figures along the home straight and the
   * corners, waving arms and team-colour flags — bursting when excited. */
  function drawTracksideFans(game, nowMs) {
    const crowd = game.crowd;
    if (!crowd) return;
    for (const group of crowd.fans) {
      ctx.save();
      ctx.translate(group.x, group.y);
      ctx.rotate(group.angle);
      const exc = group.excitement;
      for (let i = 0; i < group.count; i += 1) {
        const fx = -group.count * 6 + i * 12;
        const fy = (i % 2) * 5;
        const color = group.colors[(i * 3 + 1) % group.colors.length];
        // Body and head.
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(fx, fy - 2, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(fx - 1.5, fy, 3, 6);
        // Waving arm: still when calm, flailing when the player roars past.
        const wave = exc > 0.05 ? Math.sin(nowMs / 110 + i * 1.7) * 5 : Math.sin(nowMs / 400 + i) * 1.5;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fx, fy + 1);
        ctx.lineTo(fx + 4, fy - 4 + wave);
        ctx.stroke();
        // Every fourth fan holds a team-colour flag.
        if (i % 4 === 0) {
          ctx.strokeStyle = '#3a3f4a';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(fx - 4, fy + 6);
          ctx.lineTo(fx - 4, fy - 10 + wave * 0.5);
          ctx.stroke();
          ctx.fillStyle = color;
          ctx.fillRect(fx - 4, fy - 10 + wave * 0.5, 7, 5);
        }
      }
      ctx.restore();
    }
  }

  /** The gantry start lights, drawn live over the baked gantry: three reds while
   * waiting, counting down, all out at GO with the green lit. */
  function drawGantryLights(game, lights) {
    if (!lights) return;
    const s = game.track.samples[0];
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    // Three reds across the beam, then the green: the countdown lights them
    // 3-2-1, and the green comes on at GO.
    const defs = [[-60, '#ff2b2b', 0], [-20, '#ff2b2b', 1], [20, '#ff2b2b', 2], [60, '#37e08b', -1]];
    defs.forEach(([dy, color, redIndex]) => {
      const lit = redIndex >= 0 ? (lights ? lights.reds > redIndex : true) : (lights ? lights.green : true);
      ctx.fillStyle = lit ? color : shade(color, 0.35);
      ctx.beginPath();
      ctx.arc(0, dy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      if (lit) {
        ctx.strokeStyle = color === '#37e08b' ? 'rgba(55, 224, 139, 0.5)' : 'rgba(255, 43, 43, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, dy, 10, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  /** Animated street scenery, drawn live over the baked statics (world coords):
   * the Volt District train sliding along its rail line, the Sunset Quay
   * lighthouse beam sweeping, the District traffic lights cycling, and gulls
   * drifting over the beach. All phase-based on the wall clock, so they cost
   * a handful of pointAt calls a frame. */
  function drawLiveScenery(game, nowMs) {
    const track = game.track;
    const venue = game.venue;
    const L = track.totalLength;
    for (const item of venue.dressing) {
      const p = pointAt(track, L * item.frac);
      if (item.kind === 'rail') {
        const lateral = dressingLateral('rail', item.side);
        const x = p.x + p.nx * lateral;
        const y = p.y + p.ny * lateral;
        drawTrain(ctx, x, y, 420, p.angle + Math.PI / 2, trainPhase(nowMs));
      } else if (item.kind === 'lighthouse') {
        const lateral = dressingLateral('lighthouse', item.side);
        const x = p.x + p.nx * lateral;
        const y = p.y + p.ny * lateral;
        // The beam sweeps out over the sea from the lamp, rotating slowly.
        const lampY = y - 82 * 1.2;
        const a = beamAngle(nowMs);
        const beam = ctx.createLinearGradient(x, lampY, x + Math.cos(a) * 260, lampY + Math.sin(a) * 260);
        beam.addColorStop(0, 'rgba(255, 233, 168, 0.22)');
        beam.addColorStop(1, 'rgba(255, 233, 168, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(x, lampY);
        ctx.arc(x, lampY, 260, a - 0.12, a + 0.12);
        ctx.closePath();
        ctx.fill();
      } else if (item.kind === 'trafficlight') {
        const lateral = dressingLateral('trafficlight', item.side);
        const x = p.x + p.nx * lateral;
        const y = p.y + p.ny * lateral;
        // The lit lamp, in the housing the bake painted: red top, amber middle,
        // green bottom, rotated with the pole.
        const state = trafficLightState(nowMs);
        const dy = state === 'red' ? -71 : state === 'amber' ? -62 : -53;
        // The bake rotates the pole by the track angle, so rotate (0, dy) the same way.
        const lx = x - Math.sin(p.angle) * dy;
        const ly = y + Math.cos(p.angle) * dy;
        ctx.fillStyle = trafficLightColor(state);
        ctx.beginPath();
        ctx.arc(lx, ly, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 233, 168, 0.25)';
        ctx.beginPath();
        ctx.arc(lx, ly, 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.kind === 'gulls') {
        const lateral = dressingLateral('gulls', item.side);
        const x = p.x + p.nx * lateral;
        const y = p.y + p.ny * lateral;
        ctx.strokeStyle = 'rgba(20, 24, 33, 0.85)';
        ctx.lineWidth = 2;
        for (const gull of gullPositions(nowMs, x, y)) {
          const flap = gull.flap * 3;
          ctx.beginPath();
          ctx.moveTo(gull.x - 7, gull.y + flap);
          ctx.quadraticCurveTo(gull.x, gull.y - 2, gull.x, gull.y);
          ctx.quadraticCurveTo(gull.x, gull.y - 2, gull.x + 7, gull.y + flap);
          ctx.stroke();
        }
      }
    }
  }

  function drawRaceScene(game, zoom, camX, camY, nowMs = 0, lights = null) {
    // No billboards here: the race HUD sits over the world, and a billboard would
    // drift under a HUD panel or the minimap as the camera follows the cars.
    // A clash shakes the camera: a brief, capped offset that decays with the shake.
    const sh = game.fx ? game.fx.shake : 0;
    if (sh > 0) {
      camX += Math.sin(nowMs / 13) * sh * 7;
      camY += Math.cos(nowMs / 17) * sh * 7;
    }
    const st = staticsFor();
    const samples = st.track.samples;
    ctx.setTransform(zoom, 0, 0, zoom, VIEW.width / 2 - camX * zoom, VIEW.height / 2 - camY * zoom);
    ctx.drawImage(st.trackCanvas, 0, 0);
    drawWaterShimmer(game, nowMs);
    drawCrowdWave(game, nowMs);
    drawTracksideFans(game, nowMs);
    drawGantryLights(game, lights);
    drawLiveScenery(game, nowMs);
    // Item boxes: glowing crates on the racing line (inactive ones are respawning).
    // HUD panels are opaque and sit over the world: a box whose centre falls under
    // one — or within half a box of its edge — would show as a clipped half-"?" at
    // the panel's edge, so it is not drawn while it is there. The pickup still
    // works; only the chip hides. (Staged action stays clear of the panels.)
    const HUD_RECTS = [
      [14, 12, 172, 86], [14, 108, 122, 146], [384, 8, 192, 140],
      [774, 12, 172, 86], [774, 100, 172, 70], [14, 268, 300, 66],
      [746, 386, 200, 140], [10, 506, 260, 28],
    ];
    const underHud = (wx, wy) => {
      const sx = (wx - camX) * zoom + VIEW.width / 2;
      const sy = (wy - camY) * zoom + VIEW.height / 2;
      return HUD_RECTS.some(([rx, ry, rw, rh]) => sx > rx - 14 && sx < rx + rw + 14 && sy > ry - 14 && sy < ry + rh + 14);
    };
    if (game.systems) {
      for (const box of game.systems.boxes) {
        if (!box.active || underHud(box.x, box.y)) continue;
        const pulse = 0.65 + 0.35 * Math.sin(nowMs / 240 + box.dist);
        ctx.save();
        ctx.translate(box.x, box.y);
        ctx.shadowColor = '#19d3ff';
        ctx.shadowBlur = 14 * pulse;
        ctx.fillStyle = 'rgba(10, 20, 36, 0.9)';
        roundRect(ctx, -13, -13, 26, 26, 5);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#19d3ff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = '800 16px ' + FONT;
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', 0, 1);
        ctx.restore();
      }
      // Oil slicks: dark, rainbow-edged patches on the asphalt.
      for (const slick of game.systems.oilSlicks) {
        ctx.save();
        ctx.translate(slick.x, slick.y);
        ctx.fillStyle = 'rgba(12, 10, 16, 0.92)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 30, 18, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(139, 92, 255, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(25, 211, 255, 0.4)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 22, 12, 0.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    // Puddle sheen: pale reflections on the asphalt while the rain falls. The
    // puddles sit at fixed sample indices (a hash of the index picks them), so they
    // never shimmer or jump between frames.
    if (game.event.type === 'rain' && rainActive(game)) {
      for (let i = 0; i < samples.length; i += 90) {
        if (((i * 2654435761) % 1000) > 480) continue;
        const s = samples[i];
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(Math.atan2(s.ty, s.tx));
        ctx.fillStyle = 'rgba(150, 200, 255, 0.10)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 30, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(190, 220, 255, 0.08)';
        ctx.beginPath();
        ctx.ellipse(-6, -2, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    game.particles.draw(ctx);
    const ordered = [...game.cars].sort((a, b) => (a === game.player ? 1 : 0) - (b === game.player ? 1 : 0));
    for (const car of ordered) {
      // Body roll under lateral load, plus a wobble while a contact slide runs out.
      const tilt = (car.roll || 0) * 0.6 + (car.slideTimer > 0 ? Math.sin(nowMs / 40) * 0.12 * car.slideTimer * 2 : 0);
      drawCar(car.x, car.y, car.angle, 1, LIVERIES[car.liveryIndex], car.boosting, car.braking, car, tilt);
      // A defensive block is telegraphed: a gold chevron over the car while it holds.
      if (car.blockTimer > 0) {
        ctx.save();
        ctx.translate(car.x, car.y - 30);
        ctx.fillStyle = PALETTE.gold;
        ctx.beginPath();
        ctx.moveTo(-7, -4);
        ctx.lineTo(0, 3);
        ctx.lineTo(7, -4);
        ctx.lineTo(7, 0);
        ctx.lineTo(0, 7);
        ctx.lineTo(-7, 0);
        ctx.closePath();
        ctx.fill();
        ctx.font = '800 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('BLOCK', 0, -11);
        ctx.restore();
      }
      // A shield (Aegis or Iron Curtain) reads as a gold ring around the car.
      if (car.shield) {
        ctx.strokeStyle = 'rgba(242, 201, 76, 0.75)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(car.x, car.y, 27, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function drawOverviewBackdrop(game, dim) {
    const st = staticsFor();
    const scale = Math.min(VIEW.width / WORLD.width, VIEW.height / WORLD.height) * 0.96;
    const ox = (VIEW.width - WORLD.width * scale) / 2;
    const oy = (VIEW.height - WORLD.height * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    ctx.drawImage(st.trackCanvas, 0, 0);
    ctx.drawImage(st.billboardCanvas, 0, 0);
    for (const car of game.cars) {
      drawCar(car.x, car.y, car.angle, 1, LIVERIES[car.liveryIndex], false, false);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (dim > 0) {
      ctx.fillStyle = `rgba(5, 10, 20, ${dim})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  /** Dusk light over a race view: indigo from the top, a warm glow along the bottom
   * (stronger and warmer at Sunset Quay, cooler violet in Volt District). */
  function drawDuskOverlay(game) {
    const venue = game.venue.id;
    const topColor = venue === 'sunset' ? 'rgba(58, 28, 92, 0.22)' : venue === 'volt' ? 'rgba(10, 8, 30, 0.24)' : 'rgba(24, 16, 64, 0.20)';
    const bottomColor = venue === 'sunset' ? 'rgba(255, 122, 60, 0.12)' : venue === 'volt' ? 'rgba(139, 92, 255, 0.08)' : 'rgba(255, 122, 0, 0.07)';
    const top = ctx.createLinearGradient(0, 0, 0, 140);
    top.addColorStop(0, topColor);
    top.addColorStop(1, 'rgba(24, 16, 64, 0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, VIEW.width, 140);
    const bottom = ctx.createLinearGradient(0, VIEW.height - 110, 0, VIEW.height);
    bottom.addColorStop(0, 'rgba(255, 122, 0, 0)');
    bottom.addColorStop(1, bottomColor);
    ctx.fillStyle = bottom;
    ctx.fillRect(0, VIEW.height - 110, VIEW.width, 110);
  }

  /**
   * The ritual chips: the drift-score popup, the overtake callout and the sector
   * split — drawn centred under the clock in the top-down HUD (y 156..196) or just
   * above the dashboard in the chase view (y ~398..414). Each shows only while its
   * race-clock expiry holds.
   */
  function drawRitualChips(game, cx, y0, lineGap) {
    const clock = game.race.clockMs;
    const r = game.rituals;
    let y = y0;
    if (r.overtake && r.overtake.untilMs > clock) {
      text(ctx, `OVERTAKE — P${r.overtake.to}`, cx, y, '800 15px ' + FONT, PALETTE.gold, 'center');
      y += lineGap;
    }
    if (r.drift.popupUntilMs > clock && r.drift.popupText) {
      text(ctx, r.drift.popupText, cx, y, '800 15px ' + FONT, PALETTE.cyan, 'center');
      y += lineGap;
    }
    // Contact chips: a clash callout, a near-miss popup with its combo, and the
    // RIVAL flag while a named rival is immediately ahead or behind the player.
    if (r.clash && r.clash.untilMs > clock) {
      text(ctx, r.clash.text, cx, y, '800 15px ' + FONT, '#ff5a3c', 'center');
      y += lineGap;
    }
    if (r.nearMiss && r.nearMiss.untilMs > clock) {
      text(ctx, r.nearMiss.text, cx, y, '800 15px ' + FONT, PALETTE.cyan, 'center');
      y += lineGap;
    }
    if (r.rival && r.rival.untilMs > clock) {
      text(ctx, `RIVAL — ${r.rival.short} ${r.rival.dir}`, cx, y, '800 15px ' + FONT, '#ff2e88', 'center');
      y += lineGap;
    }
    if (r.sectors.lastSplit && r.sectors.lastSplit.untilMs > clock) {
      const split = r.sectors.lastSplit;
      const delta = split.hasBest ? `  ${formatSectorDelta(split.deltaMs)}` : '';
      const color = split.hasBest ? (split.deltaMs <= 0 ? '#a6ff00' : '#ff7a00') : '#e8e6da';
      text(ctx, `${split.sector}${delta}`, cx, y, '800 15px ' + FONT, color, 'center');
    }
  }

  /** Race-variable weather, drawn in screen space over the race view: a wet sheen
   * and rain streaks for Harbour Rain, sideways streaks for a Quay Wind gust. */
  function drawWeatherOverlay(game, nowMs) {
    if (game.event.type === 'rain' && rainActive(game)) {
      const sheen = ctx.createLinearGradient(0, 0, 0, VIEW.height);
      sheen.addColorStop(0, 'rgba(120, 170, 255, 0.07)');
      sheen.addColorStop(1, 'rgba(120, 170, 255, 0.03)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.strokeStyle = 'rgba(180, 210, 255, 0.45)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 60; i += 1) {
        const x = (i * 97 + nowMs * 0.35) % 1000;
        const y = (i * 53 + nowMs * 0.9) % 580;
        ctx.beginPath();
        ctx.moveTo(x, y - 40);
        ctx.lineTo(x - 6, y - 22);
        ctx.stroke();
      }
    } else if (game.event.type === 'wind' && Math.abs(windGust(game)) > 0.35) {
      ctx.strokeStyle = 'rgba(220, 230, 255, 0.28)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 10; i += 1) {
        const y = (i * 53 + 40) % 540;
        const x = (i * 211 + nowMs * 0.9) % 1100 - 70;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 46, y + 3);
        ctx.stroke();
      }
    }
  }

  /** A rear-view car sprite for the chase view: rear wing, taillight bar, number
   * plate, exhausts and wheels, drawn at (x, y) = the ground centre under the car.
   * `scale` is the perspective scale; the player's car uses ~2.1, a rival ahead far less. */
  function drawRearCar(x, y, scale, livery, boosting, braking, tilt = 0, wear = 0) {
    const w = 46 * scale;
    const h = 30 * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    // Shadow under the car.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 2 * scale, w * 0.55, 4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    // Boost flame at the exhausts, behind the car.
    if (boosting) {
      ctx.fillStyle = '#ff9a2e';
      ctx.beginPath();
      ctx.moveTo(-8 * scale, 2 * scale);
      ctx.lineTo(-14 * scale - Math.random() * 4 * scale, 2 * scale);
      ctx.lineTo(-8 * scale, 7 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(8 * scale, 2 * scale);
      ctx.lineTo(14 * scale + Math.random() * 4 * scale, 2 * scale);
      ctx.lineTo(8 * scale, 7 * scale);
      ctx.closePath();
      ctx.fill();
    }
    // Wheels.
    ctx.fillStyle = '#101216';
    ctx.fillRect(-w / 2 - 1, -6 * scale, 5 * scale, 12 * scale);
    ctx.fillRect(w / 2 - 4 * scale, -6 * scale, 5 * scale, 12 * scale);
    // Body: wide at the bottom, narrower at the rear wing, livery gradient.
    const body = ctx.createLinearGradient(0, -h, 0, 2 * scale);
    body.addColorStop(0, shade(livery.color, 1.2));
    body.addColorStop(0.6, livery.color);
    body.addColorStop(1, shade(livery.color, 0.6));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-w * 0.32, -h);
    ctx.lineTo(w * 0.32, -h);
    ctx.lineTo(w * 0.5, 0);
    ctx.lineTo(-w * 0.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = shade(livery.color, 0.5);
    ctx.lineWidth = Math.max(1, 1.2 * scale);
    ctx.stroke();
    // Rear wing with endplates.
    ctx.fillStyle = '#141821';
    ctx.fillRect(-w * 0.52, -h - 4 * scale, w * 1.04, 4 * scale);
    ctx.fillRect(-w * 0.52, -h - 8 * scale, 3 * scale, 8 * scale);
    ctx.fillRect(w * 0.52 - 3 * scale, -h - 8 * scale, 3 * scale, 8 * scale);
    // Rear window and roof line.
    ctx.fillStyle = '#16202e';
    ctx.fillRect(-w * 0.26, -h + 2 * scale, w * 0.52, 8 * scale);
    ctx.fillStyle = 'rgba(159, 216, 255, 0.5)';
    ctx.fillRect(-w * 0.26, -h + 2 * scale, w * 0.52, 2.5 * scale);
    // Taillight bar: glowing red, flaring while braking.
    if (braking) {
      ctx.fillStyle = 'rgba(255, 43, 43, 0.4)';
      ctx.beginPath();
      ctx.arc(-w * 0.34, -h + 14 * scale, 9 * scale, 0, Math.PI * 2);
      ctx.arc(w * 0.34, -h + 14 * scale, 9 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = braking ? '#ff3b3b' : '#c22e2e';
    ctx.fillRect(-w * 0.42, -h + 12 * scale, w * 0.84, 3.5 * scale);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(-w * 0.42, -h + 12 * scale, 3 * scale, 3.5 * scale);
    ctx.fillRect(w * 0.42 - 3 * scale, -h + 12 * scale, 3 * scale, 3.5 * scale);
    // Number plate.
    ctx.fillStyle = '#f5f2e8';
    ctx.fillRect(-w * 0.14, -h + 19 * scale, w * 0.28, 7 * scale);
    ctx.fillStyle = '#101827';
    ctx.font = `800 ${Math.max(6, 7 * scale)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(livery.number, 0, -h + 22.5 * scale);
    // Visible wear: scratch marks across the rear wing from notable hits.
    if (wear > 0) {
      const idx = Math.max(0, LIVERIES.indexOf(livery));
      ctx.strokeStyle = 'rgba(20, 22, 28, 0.6)';
      ctx.lineWidth = Math.max(1, 1.2 * scale);
      const n = Math.min(3, wear);
      for (let k = 0; k < n; k += 1) {
        const sx = -w * 0.3 + ((idx * 7 + k * 11) % 12) * scale;
        const sy = -h + (8 + k * 6) * scale;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 9 * scale, sy + 2 * scale);
        ctx.stroke();
      }
    }
    // Exhausts.
    ctx.fillStyle = '#3a3f4a';
    ctx.beginPath();
    ctx.arc(-w * 0.2, 0, 2.2 * scale, 0, Math.PI * 2);
    ctx.arc(w * 0.2, 0, 2.2 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** One roadside object in the chase view, placed by the track dressing data.
   * `nowMs` drives the crowd wave; `lights` is the gantry's start-light state. */
  function drawChaseObject(o, nowMs = 0, lights = null) {
    const { proj } = o;
    // Capped as well as floored: a roadside object passed at arm's length would
    // otherwise blow up to thousands of px wide for a frame (a grandstand filling
    // the screen, a billboard flashing past) as its projection scale explodes.
    const s = Math.min(2.2, Math.max(0.08, proj.scale));
    if (o.kind === 'gantry') {
      const halfW = (TRACK_WIDTH / 2) * s;
      ctx.fillStyle = '#141821';
      ctx.fillRect(proj.sx - halfW - 4 * s, proj.sy - 64 * s, 5 * s, 64 * s);
      ctx.fillRect(proj.sx + halfW - 1 * s, proj.sy - 64 * s, 5 * s, 64 * s);
      ctx.fillStyle = '#f2c94c';
      ctx.fillRect(proj.sx - halfW - 4 * s, proj.sy - 64 * s, halfW * 2 + 8 * s, 6 * s);
      // Start lights on the beam: three reds side by side, then the green — the
      // countdown lights them 3-2-1, and the green comes on at GO.
      const states = [
        { color: '#ff2b2b', lit: lights ? lights.reds > 0 : true },
        { color: '#ff2b2b', lit: lights ? lights.reds > 1 : true },
        { color: '#ff2b2b', lit: lights ? lights.reds > 2 : true },
        { color: '#37e08b', lit: lights ? lights.green : true },
      ];
      states.forEach((st, i) => {
        const lx = proj.sx + (i - 1.5) * 13 * s;
        ctx.fillStyle = st.lit ? st.color : shade(st.color, 0.35);
        ctx.beginPath();
        ctx.arc(lx, proj.sy - 58 * s, 3.5 * s, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (o.kind === 'floodlight') {
      ctx.strokeStyle = '#39415a';
      ctx.lineWidth = Math.max(1, 3 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx, proj.sy);
      ctx.lineTo(proj.sx, proj.sy - 66 * s);
      ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy - 68 * s, 4 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(190, 225, 255, 0.10)';
      ctx.beginPath();
      ctx.moveTo(proj.sx - 4 * s, proj.sy - 66 * s);
      ctx.lineTo(proj.sx + 30 * s, proj.sy);
      ctx.lineTo(proj.sx - 30 * s, proj.sy);
      ctx.closePath();
      ctx.fill();
    } else if (o.kind === 'billboard') {
      if (s < 0.16) return;
      const bw = 130 * s;
      const bh = 24 * s;
      // Support posts down to the ground: a board with no legs reads as a
      // floating UI chip instead of a roadside sign.
      ctx.strokeStyle = '#3a3f4a';
      ctx.lineWidth = Math.max(1, 2.5 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx - bw * 0.32, proj.sy - 28 * s);
      ctx.lineTo(proj.sx - bw * 0.32, proj.sy);
      ctx.moveTo(proj.sx + bw * 0.32, proj.sy - 28 * s);
      ctx.lineTo(proj.sx + bw * 0.32, proj.sy);
      ctx.stroke();
      ctx.save();
      ctx.shadowColor = o.color;
      ctx.shadowBlur = 12 * s;
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(proj.sx - bw / 2, proj.sy - 52 * s, bw, bh);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = o.color;
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.strokeRect(proj.sx - bw / 2, proj.sy - 52 * s, bw, bh);
      ctx.font = `800 ${Math.max(5, 12 * s)}px ${FONT}`;
      ctx.fillStyle = o.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.label, proj.sx, proj.sy - 40 * s);
      ctx.restore();
    } else if (o.kind === 'crane') {
      ctx.strokeStyle = PALETTE.crane;
      ctx.lineWidth = Math.max(1, 3 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx, proj.sy);
      ctx.lineTo(proj.sx, proj.sy - 90 * s);
      ctx.moveTo(proj.sx, proj.sy - 90 * s);
      ctx.lineTo(proj.sx + 56 * s, proj.sy - 112 * s);
      ctx.moveTo(proj.sx, proj.sy - 90 * s);
      ctx.lineTo(proj.sx - 26 * s, proj.sy - 106 * s);
      ctx.stroke();
      ctx.fillStyle = '#ff2b2b';
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy - 94 * s, 2.5 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.kind === 'grandstand') {
      const bw = 150 * s;
      const bh = 26 * s;
      ctx.fillStyle = PALETTE.grandstand;
      ctx.fillRect(proj.sx - bw / 2, proj.sy - bh, bw, bh);
      ctx.fillStyle = '#4a5470';
      ctx.fillRect(proj.sx - bw / 2, proj.sy - bh, bw, 5 * s);
      // The crowd doing the wave: coloured dots rippling by column.
      const colors = ['#f2c94c', '#ff2e88', '#19d3ff', '#eef1f5', '#a6ff00', '#ff7a00'];
      for (let c = 0; c < 12; c += 1) {
        const wave = waveOffset(nowMs, c, 0, (o.frac || 0) * 9);
        ctx.fillStyle = colors[c % colors.length];
        ctx.beginPath();
        ctx.arc(proj.sx - bw / 2 + 10 * s + c * (bw - 20 * s) / 12, proj.sy - bh + 14 * s + wave * s, 2.5 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      // Flags on the roof: team colours, waving.
      for (let f = 0; f < 3; f += 1) {
        const fx = proj.sx - bw / 2 + (20 + f * 55) * s;
        const wave = Math.sin(nowMs / 200 + f * 2) * 3 * s;
        ctx.strokeStyle = '#3a3f4a';
        ctx.lineWidth = Math.max(1, 1.2 * s);
        ctx.beginPath();
        ctx.moveTo(fx, proj.sy - bh);
        ctx.lineTo(fx, proj.sy - bh - 12 * s);
        ctx.stroke();
        ctx.fillStyle = colors[(f * 2 + 1) % colors.length];
        ctx.fillRect(fx, proj.sy - bh - 12 * s + wave, 9 * s, 5 * s);
      }
    } else if (o.kind === 'fans') {
      // Trackside fans: a line of small figures, arms waving, some with flags.
      const colors = ['#f2c94c', '#ff2e88', '#19d3ff', '#eef1f5', '#a6ff00', '#ff7a00'];
      const n = Math.min(8, o.count || 8);
      for (let i = 0; i < n; i += 1) {
        const fx = proj.sx + (i - n / 2) * 7 * s;
        const wave = Math.sin(nowMs / 130 + i * 1.7 + (o.frac || 0) * 13) * 3 * s;
        ctx.fillStyle = colors[(i * 2) % colors.length];
        ctx.beginPath();
        ctx.arc(fx, proj.sy - 4 * s + wave * 0.4, 2.2 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(fx - 1.2 * s, proj.sy - 2 * s, 2.4 * s, 5 * s);
        if (i % 3 === 0) {
          ctx.fillStyle = colors[(i + 1) % colors.length];
          ctx.fillRect(fx + 2 * s, proj.sy - 12 * s + wave, 6 * s, 4 * s);
        }
      }
    } else if (o.kind === 'lighthouse') {
      ctx.fillStyle = '#e8e6da';
      ctx.fillRect(proj.sx - 5 * s, proj.sy - 78 * s, 10 * s, 78 * s);
      ctx.fillStyle = '#c94f43';
      ctx.fillRect(proj.sx - 5 * s, proj.sy - 60 * s, 10 * s, 10 * s);
      ctx.fillRect(proj.sx - 5 * s, proj.sy - 34 * s, 10 * s, 10 * s);
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy - 80 * s, 4 * s, 0, Math.PI * 2);
      ctx.fill();
      // The beam sweeps, rotating slowly with the wall clock.
      const a = beamAngle(nowMs);
      const bx = Math.cos(a) * 60 * s;
      const by = Math.sin(a) * 16 * s;
      ctx.fillStyle = 'rgba(255, 233, 168, 0.12)';
      ctx.beginPath();
      ctx.moveTo(proj.sx, proj.sy - 80 * s);
      ctx.lineTo(proj.sx + bx - 8 * s, proj.sy - 80 * s + by - 6 * s);
      ctx.lineTo(proj.sx + bx + 8 * s, proj.sy - 80 * s + by + 6 * s);
      ctx.closePath();
      ctx.fill();
    } else if (o.kind === 'palms') {
      for (let k = 0; k < 3; k += 1) {
        const px = proj.sx + (k - 1) * 16 * s;
        ctx.strokeStyle = '#4a3524';
        ctx.lineWidth = Math.max(1, 2.5 * s);
        ctx.beginPath();
        ctx.moveTo(px, proj.sy);
        ctx.quadraticCurveTo(px + 3 * s, proj.sy - 22 * s, px + 8 * s, proj.sy - 34 * s);
        ctx.stroke();
        ctx.strokeStyle = '#2c5a3c';
        ctx.lineWidth = Math.max(1, 2 * s);
        for (let f = 0; f < 4; f += 1) {
          const a = -Math.PI / 2 + (f - 1.5) * 0.55;
          ctx.beginPath();
          ctx.moveTo(px + 8 * s, proj.sy - 34 * s);
          ctx.quadraticCurveTo(px + 8 * s + Math.cos(a) * 12 * s, proj.sy - 34 * s + Math.sin(a) * 8 * s, px + 8 * s + Math.cos(a) * 20 * s, proj.sy - 34 * s + Math.sin(a) * 14 * s);
          ctx.stroke();
        }
      }
    } else if (o.kind === 'tower' || o.kind === 'building') {
      const th = (o.kind === 'tower' ? 110 : 60) * s;
      const tw = 60 * s;
      ctx.fillStyle = '#1b1e33';
      ctx.fillRect(proj.sx - tw / 2, proj.sy - th, tw, th);
      ctx.fillStyle = 'rgba(242, 201, 76, 0.8)';
      for (let wy = proj.sy - th + 8 * s; wy < proj.sy - 6 * s; wy += 12 * s) {
        for (let wx = proj.sx - tw / 2 + 6 * s; wx < proj.sx + tw / 2 - 4 * s; wx += 11 * s) {
          if (((wx * 7 + wy * 13) % 10) < 5) ctx.fillRect(wx, wy, 4 * s, 5 * s);
        }
      }
      ctx.fillStyle = '#ff2b2b';
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy - th - 3 * s, 2 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.kind === 'market') {
      ctx.fillStyle = '#ff2e88';
      ctx.beginPath();
      ctx.moveTo(proj.sx - 16 * s, proj.sy - 10 * s);
      ctx.lineTo(proj.sx + 16 * s, proj.sy - 10 * s);
      ctx.lineTo(proj.sx + 12 * s, proj.sy - 20 * s);
      ctx.lineTo(proj.sx - 12 * s, proj.sy - 20 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 233, 168, 0.85)';
      ctx.fillRect(proj.sx - 12 * s, proj.sy - 8 * s, 24 * s, 8 * s);
    } else if (o.kind === 'rail') {
      ctx.strokeStyle = '#39415a';
      ctx.lineWidth = Math.max(1, 3 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx - 90 * s, proj.sy - 46 * s);
      ctx.lineTo(proj.sx + 90 * s, proj.sy - 46 * s);
      ctx.stroke();
      // The train slides along the line, looping every few seconds.
      const trainColors = ['#19d3ff', '#ff2e88', '#f2c94c'];
      const centre = (trainPhase(nowMs) - 0.5) * 120 * s;
      for (let c = 0; c < 3; c += 1) {
        ctx.fillStyle = trainColors[c];
        ctx.fillRect(proj.sx + centre - 40 * s + c * 26 * s, proj.sy - 58 * s, 22 * s, 12 * s);
      }
    } else if (o.kind === 'pier') {
      ctx.fillStyle = '#5a4632';
      ctx.fillRect(proj.sx - 30 * s, proj.sy - 6 * s, 60 * s, 12 * s);
    } else if (o.kind === 'containers') {
      const colors = ['#c94f43', '#3f7fb5', '#4d9b57'];
      for (let k = 0; k < 3; k += 1) {
        ctx.fillStyle = colors[k % colors.length];
        ctx.fillRect(proj.sx - 30 * s + k * 20 * s, proj.sy - 14 * s - (k === 2 ? 12 * s : 0), 18 * s, 12 * s);
      }
    } else if (o.kind === 'vending') {
      ctx.save();
      ctx.shadowColor = '#19d3ff';
      ctx.shadowBlur = 10 * s;
      ctx.fillStyle = '#141821';
      ctx.fillRect(proj.sx - 9 * s, proj.sy - 26 * s, 18 * s, 26 * s);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(25, 211, 255, 0.8)';
      ctx.fillRect(proj.sx - 6 * s, proj.sy - 22 * s, 12 * s, 14 * s);
      ctx.restore();
    } else if (o.kind === 'tyres') {
      for (let k = 0; k < 3; k += 1) {
        ctx.fillStyle = '#15181f';
        ctx.beginPath();
        ctx.arc(proj.sx + (k - 1) * 10 * s, proj.sy - 5 * s, 6 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = k % 2 === 0 ? '#e5484d' : '#f5f2e8';
        ctx.lineWidth = Math.max(1, 1.5 * s);
        ctx.stroke();
      }
    } else if (o.kind === 'cones') {
      for (let k = 0; k < 4; k += 1) {
        const cx = proj.sx + (k - 1.5) * 12 * s;
        ctx.fillStyle = '#ff7a00';
        ctx.beginPath();
        ctx.moveTo(cx, proj.sy - 10 * s);
        ctx.lineTo(cx + 4 * s, proj.sy);
        ctx.lineTo(cx - 4 * s, proj.sy);
        ctx.closePath();
        ctx.fill();
      }
    } else if (o.kind === 'stringlights') {
      ctx.strokeStyle = '#3a2f22';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx - 40 * s, proj.sy);
      ctx.lineTo(proj.sx - 40 * s, proj.sy - 26 * s);
      ctx.moveTo(proj.sx + 40 * s, proj.sy);
      ctx.lineTo(proj.sx + 40 * s, proj.sy - 26 * s);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(242, 201, 76, 0.6)';
      ctx.beginPath();
      ctx.moveTo(proj.sx - 40 * s, proj.sy - 26 * s);
      ctx.quadraticCurveTo(proj.sx, proj.sy - 10 * s, proj.sx + 40 * s, proj.sy - 26 * s);
      ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      for (let k = 0; k <= 6; k += 1) {
        const t = k / 6;
        ctx.beginPath();
        ctx.arc(proj.sx - 40 * s + t * 80 * s, proj.sy - 26 * s + Math.sin(t * Math.PI) * 16 * s, 2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (o.kind === 'boat') {
      ctx.fillStyle = '#e8e6da';
      ctx.beginPath();
      ctx.moveTo(proj.sx - 22 * s, proj.sy - 4 * s);
      ctx.lineTo(proj.sx + 22 * s, proj.sy - 4 * s);
      ctx.lineTo(proj.sx + 14 * s, proj.sy + 6 * s);
      ctx.lineTo(proj.sx - 14 * s, proj.sy + 6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3f7fb5';
      ctx.fillRect(proj.sx - 8 * s, proj.sy - 12 * s, 16 * s, 8 * s);
      ctx.strokeStyle = '#3a2f22';
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx, proj.sy - 12 * s);
      ctx.lineTo(proj.sx, proj.sy - 26 * s);
      ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy - 28 * s, 2.5 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.kind === 'warehouse') {
      ctx.fillStyle = '#232838';
      ctx.fillRect(proj.sx - 34 * s, proj.sy - 30 * s, 68 * s, 30 * s);
      ctx.fillStyle = '#d8a03c';
      ctx.fillRect(proj.sx - 34 * s, proj.sy - 30 * s, 68 * s, 5 * s);
      ctx.fillStyle = '#141821';
      ctx.fillRect(proj.sx - 12 * s, proj.sy - 18 * s, 24 * s, 18 * s);
    } else if (o.kind === 'umbrella') {
      ctx.strokeStyle = '#5a4632';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx, proj.sy);
      ctx.lineTo(proj.sx, proj.sy - 20 * s);
      ctx.stroke();
      ctx.fillStyle = '#ff2e88';
      ctx.beginPath();
      ctx.moveTo(proj.sx - 16 * s, proj.sy - 18 * s);
      ctx.quadraticCurveTo(proj.sx, proj.sy - 32 * s, proj.sx + 16 * s, proj.sy - 18 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f5f2e8';
      ctx.beginPath();
      ctx.moveTo(proj.sx - 5 * s, proj.sy - 18 * s);
      ctx.quadraticCurveTo(proj.sx, proj.sy - 29 * s, proj.sx + 5 * s, proj.sy - 18 * s);
      ctx.closePath();
      ctx.fill();
    } else if (o.kind === 'hut') {
      ctx.fillStyle = '#8a6f52';
      ctx.fillRect(proj.sx - 13 * s, proj.sy - 12 * s, 26 * s, 12 * s);
      ctx.fillStyle = '#c9a86a';
      ctx.beginPath();
      ctx.moveTo(proj.sx - 17 * s, proj.sy - 11 * s);
      ctx.lineTo(proj.sx, proj.sy - 24 * s);
      ctx.lineTo(proj.sx + 17 * s, proj.sy - 11 * s);
      ctx.closePath();
      ctx.fill();
    } else if (o.kind === 'boardwalk') {
      ctx.fillStyle = '#5a4632';
      ctx.fillRect(proj.sx - 44 * s, proj.sy - 8 * s, 88 * s, 12 * s);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1;
      for (let px = -44; px < 44; px += 11) {
        ctx.beginPath();
        ctx.moveTo(proj.sx + px * s, proj.sy - 8 * s);
        ctx.lineTo(proj.sx + px * s, proj.sy + 4 * s);
        ctx.stroke();
      }
    } else if (o.kind === 'icecream') {
      ctx.fillStyle = '#ff9ecf';
      ctx.beginPath();
      ctx.moveTo(proj.sx - 18 * s, proj.sy - 8 * s);
      ctx.lineTo(proj.sx + 18 * s, proj.sy - 8 * s);
      ctx.lineTo(proj.sx + 13 * s, proj.sy - 18 * s);
      ctx.lineTo(proj.sx - 13 * s, proj.sy - 18 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#141821';
      ctx.fillRect(proj.sx - 16 * s, proj.sy - 8 * s, 32 * s, 8 * s);
    } else if (o.kind === 'beachflag') {
      ctx.strokeStyle = '#3a2f22';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx, proj.sy);
      ctx.lineTo(proj.sx, proj.sy - 28 * s);
      ctx.stroke();
      ctx.fillStyle = '#f2c94c';
      ctx.beginPath();
      ctx.moveTo(proj.sx, proj.sy - 28 * s);
      ctx.lineTo(proj.sx + 14 * s, proj.sy - 23 * s);
      ctx.lineTo(proj.sx, proj.sy - 18 * s);
      ctx.closePath();
      ctx.fill();
    } else if (o.kind === 'gulls') {
      // Gulls drift across the sky above the road, wings flapping.
      ctx.strokeStyle = 'rgba(20, 24, 33, 0.8)';
      ctx.lineWidth = Math.max(1, 1.5 * s);
      for (let k = 0; k < 3; k += 1) {
        const gx = proj.sx + (k - 1) * 34 * s + Math.sin(nowMs / 900 + k * 2.1) * 10 * s;
        const gy = proj.sy - 96 * s - k * 14 * s + Math.sin(nowMs / 700 + k) * 4 * s;
        const flap = Math.sin(nowMs / 160 + k * 2.4) * 2.5 * s;
        ctx.beginPath();
        ctx.moveTo(gx - 6 * s, gy + flap);
        ctx.quadraticCurveTo(gx, gy - 2 * s, gx, gy);
        ctx.quadraticCurveTo(gx, gy - 2 * s, gx + 6 * s, gy + flap);
        ctx.stroke();
      }
    } else if (o.kind === 'shopfront') {
      ctx.fillStyle = '#1b1e33';
      ctx.fillRect(proj.sx - 26 * s, proj.sy - 34 * s, 52 * s, 34 * s);
      ctx.save();
      ctx.shadowColor = o.color || '#ff2e88';
      ctx.shadowBlur = 8 * s;
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(proj.sx - 22 * s, proj.sy - 32 * s, 44 * s, 9 * s);
      ctx.shadowBlur = 0;
      ctx.restore();
      ctx.fillStyle = o.color || '#ff2e88';
      ctx.font = `800 ${Math.max(5, 7 * s)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SHOP', proj.sx, proj.sy - 27.5 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx - 24 * s, proj.sy - 14 * s);
      ctx.lineTo(proj.sx + 24 * s, proj.sy - 14 * s);
      ctx.lineTo(proj.sx + 19 * s, proj.sy - 21 * s);
      ctx.lineTo(proj.sx - 19 * s, proj.sy - 21 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 233, 168, 0.85)';
      ctx.fillRect(proj.sx - 21 * s, proj.sy - 12 * s, 42 * s, 12 * s);
    } else if (o.kind === 'stall') {
      ctx.fillStyle = o.color || '#ff7a00';
      ctx.beginPath();
      ctx.moveTo(proj.sx - 16 * s, proj.sy - 10 * s);
      ctx.lineTo(proj.sx + 16 * s, proj.sy - 10 * s);
      ctx.lineTo(proj.sx + 12 * s, proj.sy - 20 * s);
      ctx.lineTo(proj.sx - 12 * s, proj.sy - 20 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 233, 168, 0.85)';
      ctx.fillRect(proj.sx - 12 * s, proj.sy - 8 * s, 24 * s, 8 * s);
    } else if (o.kind === 'crosswalk') {
      // Stripes painted across the road: horizontal bars stacked in depth.
      const halfW = (TRACK_WIDTH / 2) * s;
      ctx.fillStyle = 'rgba(245, 242, 232, 0.55)';
      for (let k = -2; k <= 2; k += 1) {
        ctx.fillRect(proj.sx - halfW, proj.sy + k * 9 * s - 2 * s, halfW * 2, 4 * s);
      }
    } else if (o.kind === 'trafficlight') {
      ctx.strokeStyle = '#39415a';
      ctx.lineWidth = Math.max(1, 3 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx, proj.sy);
      ctx.lineTo(proj.sx, proj.sy - 52 * s);
      ctx.stroke();
      ctx.fillStyle = '#141821';
      ctx.fillRect(proj.sx - 6 * s, proj.sy - 78 * s, 12 * s, 28 * s);
      const state = trafficLightState(nowMs);
      ctx.fillStyle = trafficLightColor(state);
      const dy = state === 'red' ? -71 : state === 'amber' ? -62 : -53;
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy + dy * s, 3.5 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.kind === 'banner') {
      const halfW = (TRACK_WIDTH / 2) * s;
      ctx.fillStyle = o.color || '#ff2e88';
      ctx.fillRect(proj.sx - halfW - 6 * s, proj.sy - 52 * s, halfW * 2 + 12 * s, 10 * s);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = `800 ${Math.max(5, 7 * s)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NEON COAST LEAGUE', proj.sx, proj.sy - 47 * s);
    } else if (o.kind === 'fountain') {
      ctx.fillStyle = '#39415a';
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy - 6 * s, 22 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(25, 211, 255, 0.8)';
      ctx.beginPath();
      ctx.arc(proj.sx, proj.sy - 6 * s, 17 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(190, 225, 255, 0.7)';
      ctx.lineWidth = Math.max(1, 1.2 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx, proj.sy - 6 * s);
      ctx.quadraticCurveTo(proj.sx + 8 * s, proj.sy - 22 * s, proj.sx + 14 * s, proj.sy - 10 * s);
      ctx.stroke();
    } else if (o.kind === 'marker') {
      ctx.strokeStyle = '#3a3f4a';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.beginPath();
      ctx.moveTo(proj.sx, proj.sy);
      ctx.lineTo(proj.sx, proj.sy - 22 * s);
      ctx.stroke();
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(proj.sx - 14 * s, proj.sy - 36 * s, 28 * s, 14 * s);
      ctx.strokeStyle = '#f2c94c';
      ctx.lineWidth = Math.max(1, 1.2 * s);
      ctx.strokeRect(proj.sx - 14 * s, proj.sy - 36 * s, 28 * s, 14 * s);
      ctx.fillStyle = '#f5f2e8';
      ctx.font = `800 ${Math.max(5, 8 * s)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(o.label || '', proj.sx, proj.sy - 29 * s);
    } else if (o.kind === 'barrier') {
      for (let k = 0; k < 3; k += 1) {
        ctx.fillStyle = k % 2 === 0 ? (o.color || '#f2c94c') : '#f5f2e8';
        ctx.fillRect(proj.sx - 26 * s + k * 18 * s, proj.sy - 8 * s, 16 * s, 8 * s);
      }
    }
  }

  /** The chase view: the venue's own sky and skyline, the road ahead in pseudo-3D,
   * rivals as rear-view sprites, the player's car large at the bottom centre, and
   * the racing dashboard. */
  function drawChaseView(game, nowMs, lights = null) {
    const player = game.player;
    const dash = dashboardValues(game);
    const track = game.track;
    const st = staticsFor();
    const venue = game.venue;
    // The focal length widens with speed (and a touch more under boost), so the
    // road opens up as the car goes faster — the chase view's FOV kick.
    const focal = chaseFocalFor(dash.speedRatio, player.boosting);
    // Sky: the venue's gradient, stars, its skyline and neon signs — and the low
    // sun at Sunset Quay.
    const sky = ctx.createLinearGradient(0, 0, 0, CHASE_HORIZON + 70);
    for (const [stop, color] of venue.sky.stops) sky.addColorStop(stop, color);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, CHASE_HORIZON + 70);
    if (venue.sky.sun) {
      const sun = venue.sky.sun;
      const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, sun.r * 2.4);
      glow.addColorStop(0, 'rgba(255, 217, 138, 0.55)');
      glow.addColorStop(1, 'rgba(255, 217, 138, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, sun.r * 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sun.color;
      ctx.beginPath();
      ctx.arc(sun.x, sun.y, sun.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      for (let i = 0; i < 40; i += 1) {
        const sx = (i * 173) % 960;
        const sy = (i * 61) % 120;
        ctx.globalAlpha = 0.25 + 0.45 * ((i * 7) % 10) / 10;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#0b1020';
    for (const [bx, by, bw, bh] of venue.sky.skyline) ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = 'rgba(242, 201, 76, 0.75)';
    for (let i = 0; i < 60; i += 1) {
      ctx.fillRect((i * 137) % 940 + 8, 140 + (i * 29) % 46, 3, 2);
    }
    for (const sg of venue.sky.signs) {
      ctx.save();
      ctx.shadowColor = sg.color;
      ctx.shadowBlur = 10;
      text(ctx, sg.label, sg.x, sg.y, '800 13px ' + FONT, sg.color, 'center');
      ctx.restore();
    }
    // Ground below the horizon.
    ctx.fillStyle = venue.palette.ground || '#1d2230';
    ctx.fillRect(0, CHASE_HORIZON, VIEW.width, VIEW.height - CHASE_HORIZON);
    // A clash shakes the world, not the cockpit: the road, the roadside and the
    // rivals all jump a few px while the dashboard stays put.
    const chaseShake = game.fx ? game.fx.shake : 0;
    ctx.save();
    if (chaseShake > 0) ctx.translate(Math.sin(nowMs / 13) * chaseShake * 6, Math.cos(nowMs / 17) * chaseShake * 6);
    // Road strips, far to near (painter's order). The venue's asphalt, lightened
    // for the chase camera, so the sunset road reads warm against its ground.
    const strips = chaseStrips(track, player, CHASE_DRAW_DIST, CHASE_STEP, focal);
    const roadA = shade(venue.palette.asphalt, 1.25);
    const roadB = shade(venue.palette.asphalt, 1.55);
    for (let i = strips.length - 1; i >= 0; i -= 1) {
      const st = strips[i];
      ctx.fillStyle = i % 2 === 0 ? roadA : roadB;
      ctx.beginPath();
      ctx.moveTo(st.left0, st.y0);
      ctx.lineTo(st.right0, st.y0);
      ctx.lineTo(st.right1, st.y1);
      ctx.lineTo(st.left1, st.y1);
      ctx.closePath();
      ctx.fill();
      // Kerb blocks on both edges, red/white alternating by strip.
      ctx.fillStyle = i % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.beginPath();
      ctx.moveTo(st.left0 - 5 * st.scale0, st.y0);
      ctx.lineTo(st.left0, st.y0);
      ctx.lineTo(st.left1, st.y1);
      ctx.lineTo(st.left1 - 5 * st.scale1, st.y1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(st.right0, st.y0);
      ctx.lineTo(st.right0 + 5 * st.scale0, st.y0);
      ctx.lineTo(st.right1 + 5 * st.scale1, st.y1);
      ctx.lineTo(st.right1, st.y1);
      ctx.closePath();
      ctx.fill();
      // Centre dashed line.
      if (i % 3 === 0) {
        ctx.fillStyle = 'rgba(232, 230, 218, 0.55)';
        const cw = 2 * st.scale0;
        const ch = (st.y0 - st.y1) * 0.55;
        ctx.fillRect(st.x0 - cw, st.y1 + (st.y0 - st.y1) * 0.2, cw * 2, Math.max(1, ch));
      }
      // Puddle sheen in the rain.
      if (game.event.type === 'rain' && rainActive(game) && i % 5 === 0) {
        ctx.fillStyle = 'rgba(150, 200, 255, 0.10)';
        ctx.fillRect(st.left0 + (st.right0 - st.left0) * 0.2, st.y1 + (st.y0 - st.y1) * 0.3, (st.right0 - st.left0) * 0.5, Math.max(1, (st.y0 - st.y1) * 0.35));
      }
    }
    // Roadside objects, far to near.
    const L = track.totalLength;
    const objs = [];
    for (const o of st.roadside) {
      const gap = (((o.dist - player.progress) % L) + L) % L;
      if (gap <= 0 || gap > CHASE_DRAW_DIST) continue;
      const p = pointAt(track, o.dist);
      const proj = projectChase(player, p.x + p.nx * o.lateral, p.y + p.ny * o.lateral, focal);
      if (!proj) continue;
      objs.push({ ...o, gap, proj });
    }
    objs.sort((a, b) => b.gap - a.gap);
    for (const o of objs) drawChaseObject(o, nowMs, lights);
    // Item boxes and oil slicks ahead. Their scale is capped: driving through a
    // box with a full item slot (or over a slick) would otherwise flash a giant
    // "?" or a screen-wide slick as the projection scale explodes at arm's length.
    for (const { proj } of chaseBoxesAhead(game, CHASE_DRAW_DIST, focal)) {
      const s = Math.min(1.8, Math.max(0.1, proj.scale));
      ctx.save();
      ctx.translate(proj.sx, proj.sy - 10 * s);
      ctx.shadowColor = '#19d3ff';
      ctx.shadowBlur = 12 * s;
      ctx.fillStyle = 'rgba(10, 20, 36, 0.9)';
      ctx.fillRect(-13 * s, -13 * s, 26 * s, 26 * s);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#19d3ff';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.strokeRect(-13 * s, -13 * s, 26 * s, 26 * s);
      ctx.font = `800 ${Math.max(6, 15 * s)}px ${FONT}`;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 1);
      ctx.restore();
    }
    for (const { proj } of chaseSlicksAhead(game, CHASE_DRAW_DIST, focal)) {
      const s = Math.min(1.8, Math.max(0.1, proj.scale));
      ctx.fillStyle = 'rgba(12, 10, 16, 0.92)';
      ctx.beginPath();
      ctx.ellipse(proj.sx, proj.sy, 30 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(139, 92, 255, 0.7)';
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.stroke();
    }
    // Rival cars ahead, far to near, as rear-view sprites — leaning with their
    // body roll, and carrying their wear from the race so far.
    const carsAhead = chaseCarsAhead(game, CHASE_DRAW_DIST, focal);
    for (const { car, proj } of carsAhead) {
      drawRearCar(proj.sx, proj.sy, Math.max(0.12, proj.scale * 0.55), LIVERIES[car.liveryIndex], car.boosting, car.braking, (car.roll || 0) * 0.8, car.wear || 0);
    }
    // Speed sensation: edge streaks at high speed and under boost — short lines
    // near the frame's left and right edges, jumping on a 60 ms tick so they read
    // as motion, not as a static overlay.
    if (dash.speedRatio > 0.7 || player.boosting) {
      const tick = Math.floor(nowMs / 60);
      const strength = player.boosting ? 1 : (dash.speedRatio - 0.7) / 0.3;
      const count = player.boosting ? 16 : 10;
      ctx.strokeStyle = '#ffffff';
      for (let i = 0; i < count; i += 1) {
        const seed = (i * 127.1 + tick * 311.7) % 100;
        const left = i % 2 === 0;
        const x = left ? 8 + (seed % 60) : VIEW.width - 8 - (seed % 60);
        const y = 200 + ((i * 53 + tick * 29) % 200);
        const len = 30 + (seed % 50) * strength;
        ctx.globalAlpha = 0.08 + 0.16 * strength;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (left ? -14 : 14) * strength, y + len);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // A live clash reads in the chase view too: a spark burst at the car the
    // clash chip is anchored on — or just above the player's car when he is in it
    // and the rival is out of frame.
    const clash = game.rituals.clash;
    if (clash && clash.untilMs > game.race.clockMs) {
      let bx = CHASE_CENTER_X;
      let by = 396;
      const anchor = carsAhead.find(({ car }) => car.liveryIndex === clash.anchor);
      if (anchor) {
        bx = anchor.proj.sx;
        by = anchor.proj.sy - 8 * anchor.proj.scale;
      }
      const burstTick = (nowMs / 90) % 1;
      for (let k = 0; k < 10; k += 1) {
        const a = k * 0.628 + burstTick * 0.5;
        const len = 12 + ((k * 37) % 16);
        ctx.strokeStyle = k % 2 === 0 ? '#ffe14d' : '#ffffff';
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a) * len, by + Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // Weather in perspective: rain streaks converging on the vanishing point, or
    // sideways streaks when a quay-wind gust blows.
    if (game.event.type === 'rain' && rainActive(game)) {
      ctx.strokeStyle = 'rgba(180, 210, 255, 0.5)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 50; i += 1) {
        const x = ((i * 97 + nowMs * 0.02) % 1000) - 20;
        const y = (i * 53 + nowMs * 0.55) % 420;
        const lean = (x - CHASE_CENTER_X) * 0.02;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4 + lean, y + 22);
        ctx.stroke();
      }
    } else if (game.event.type === 'wind' && Math.abs(windGust(game)) > 0.35) {
      ctx.strokeStyle = 'rgba(220, 230, 255, 0.3)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 10; i += 1) {
        const y = (i * 53 + 40) % 420;
        const x = ((i * 211 + nowMs * 0.9) % 1100) - 70;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 46, y + 3);
        ctx.stroke();
      }
    }
    // The shake transform ends here: the ritual chips, the dashboard and the
    // player's car are cockpit-stable, never shaken.
    ctx.restore();
    // The ritual chips sit at the top of the chase view, clear of the player's car
    // and the dashboard, then the dashboard along the bottom, then the player's car
    // large at the bottom centre, in front of it.
    drawRitualChips(game, VIEW.width / 2, 26, 18);
    drawDashboard(game, dash);
    drawRearCar(CHASE_CENTER_X, 430, 2.1, LIVERIES[0], player.boosting, player.braking, (player.drifting ? 0.08 : 0) + (player.roll || 0) * 0.8, player.wear || 0);
  }

  /** The racing dashboard: speedometer dial with needle, boost gauge, gear/RPM,
   * lap + position readouts, lap times, skill cooldown, item slot, event chip and a
   * mini position tower — a dark cockpit panel with neon accents. */
  function drawDashboard(game, dash) {
    const dx = 8;
    const dy = 424;
    const dw = 944;
    const dh = 116;
    // Fully opaque: a rival car projected just ahead of the player sits behind
    // this panel, and even a 6% bleed-through let its number plate ("27") show
    // through, clipped at the frame's bottom edge.
    ctx.fillStyle = '#080c16';
    roundRect(ctx, dx, dy, dw, dh, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(25, 211, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(25, 211, 255, 0.35)';
    ctx.fillRect(dx + 10, dy, dw - 20, 2);
    // Speedometer dial: 0..280 km/h over a 270-degree sweep.
    const cx = 92;
    const cy = 482;
    const r = 42;
    const a0 = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 5, a0, a0 + sweep);
    ctx.stroke();
    if (dash.boost > 0.02) {
      ctx.strokeStyle = dash.boost > 0.25 ? PALETTE.cyan : '#5a6a80';
      ctx.beginPath();
      ctx.arc(cx, cy, r + 5, a0, a0 + dash.boost * sweep);
      ctx.stroke();
    }
    ctx.fillStyle = '#0d1526';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let s = 0; s <= 280; s += 40) {
      const a = a0 + (s / 280) * sweep;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    const na = a0 + dash.speedRatio * sweep;
    ctx.strokeStyle = dash.boosting ? '#ff9a2e' : '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(na) * (r - 8), cy + Math.sin(na) * (r - 8));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, String(dash.speedKmh), cx, cy + 20, '800 20px ' + FONT, '#ffffff', 'center');
    text(ctx, 'km/h', cx, cy + 34, '600 9px ' + FONT, PALETTE.muted, 'center');
    // Rev bar and gear.
    text(ctx, 'REV', 168, 448, '600 10px ' + FONT, PALETTE.muted);
    const revSegs = 12;
    for (let i = 0; i < revSegs; i += 1) {
      const lit = i < Math.round(dash.rpm * revSegs);
      ctx.fillStyle = lit ? (i >= 10 ? '#ff2b2b' : i >= 8 ? '#f2c94c' : '#a6ff00') : 'rgba(255,255,255,0.12)';
      ctx.fillRect(168 + i * 17, 454, 14, 12);
    }
    text(ctx, 'GEAR', 388, 448, '600 10px ' + FONT, PALETTE.muted);
    text(ctx, dash.gear, 404, 482, '800 30px ' + FONT, '#ffffff', 'center');
    // Boost gauge.
    text(ctx, 'BOOST  [SHIFT]', 168, 490, '600 10px ' + FONT, PALETTE.muted);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(ctx, 168, 496, 200, 12, 6);
    ctx.fill();
    const boostW = 200 * dash.boost;
    ctx.fillStyle = dash.boost > 0.25 ? PALETTE.cyan : '#5a6a80';
    if (boostW > 2) {
      roundRect(ctx, 168, 496, boostW, 12, 6);
      ctx.fill();
    }
    // Lap, position, clock and lap times.
    text(ctx, `LAP ${dash.lap}/${dash.lapsTotal}`, 452, 466, '800 18px ' + FONT, '#ffffff');
    text(ctx, `P${dash.position}/${dash.cars}`, 548, 466, '800 18px ' + FONT, PALETTE.gold);
    text(ctx, `RACE ${formatClock(game.race.clockMs)}`, 452, 490, '600 12px ' + FONT, PALETTE.muted);
    text(ctx, `LAP ${formatTime(dash.lapMs)}`, 452, 512, '600 12px ' + FONT, '#e8e6da');
    text(ctx, `LAST ${formatTime(dash.lastLapMs)}   BEST ${formatTime(dash.bestLapMs)}`, 452, 530, '600 11px ' + FONT, PALETTE.muted);
    // Skill icon with its cooldown sweep, and the item slot.
    const skill = skillOf(0);
    const scx = 672;
    const scy = 478;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.78)';
    ctx.beginPath();
    ctx.arc(scx, scy, 19, 0, Math.PI * 2);
    ctx.fill();
    if (dash.skillActive) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(scx, scy, 19, 0, Math.PI * 2);
      ctx.stroke();
    } else if (!dash.skillReady) {
      const frac = 1 - dash.skillCd / skill.cooldown;
      ctx.strokeStyle = 'rgba(25, 211, 255, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(scx, scy, 19, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = PALETTE.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(scx, scy, 19, 0, Math.PI * 2);
      ctx.stroke();
    }
    text(ctx, skill.icon, scx, scy + 1, '800 15px ' + FONT, dash.skillReady ? '#ffffff' : PALETTE.muted, 'center', 'middle');
    text(ctx, 'SKILL [F]', scx, scy + 32, '600 10px ' + FONT, PALETTE.muted, 'center');
    const icx = 716;
    const icy = 459;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.78)';
    roundRect(ctx, icx, icy, 38, 38, 6);
    ctx.fill();
    if (dash.item) {
      const item = ITEMS[dash.item];
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      text(ctx, item.icon, icx + 19, icy + 20, '800 17px ' + FONT, '#ffffff', 'center', 'middle');
    } else {
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, '–', icx + 19, icy + 20, '700 14px ' + FONT, PALETTE.muted, 'center', 'middle');
    }
    text(ctx, 'ITEM [E]', icx + 19, scy + 32, '600 10px ' + FONT, PALETTE.muted, 'center');
    text(ctx, 'C — TOP-DOWN VIEW', 672, 528, '600 9px ' + FONT, PALETTE.muted, 'center');
    // Event chip.
    const eventColor = game.event.type === 'rain' ? PALETTE.cyan : game.event.type === 'wind' ? PALETTE.gold : '#a6ff00';
    ctx.fillStyle = 'rgba(8, 14, 26, 0.78)';
    roundRect(ctx, 772, 440, 172, 20, 9);
    ctx.fill();
    ctx.strokeStyle = eventColor;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = eventColor;
    ctx.beginPath();
    ctx.arc(784, 450, 3.5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, game.event.name, 858, 450, '800 10px ' + FONT, eventColor, 'center', 'middle');
    // Mini position tower: running order 1-8, the player highlighted. Eight rows in
    // the panel's remaining height: no header, 9 px pitch, 9 px type.
    dash.order.forEach((car, i) => {
      const y = 470 + i * 9;
      if (car === game.player) {
        ctx.fillStyle = 'rgba(25, 211, 255, 0.16)';
        roundRect(ctx, 770, y - 8, 174, 10, 3);
        ctx.fill();
      }
      text(ctx, String(i + 1), 778, y, '800 9px ' + FONT, i < 3 ? PALETTE.gold : PALETTE.muted);
      ctx.fillStyle = LIVERIES[car.liveryIndex].color;
      ctx.beginPath();
      ctx.arc(792, y - 3, 3.5, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, DRIVERS[car.liveryIndex].short, 800, y, '700 9px ' + FONT, car === game.player ? PALETTE.cyan : '#e8e6da');
      text(ctx, car.finished ? 'FIN' : `L${Math.min(car.lapsDone + 1, TOTAL_LAPS)}`, 940, y, '600 9px ' + FONT, PALETTE.muted, 'right');
    });
  }

  /** A portrait cut-in at the screen's right edge: the driver's current expression
   * and signature line, sliding in on the wall clock, expiring on the race clock. */
  function drawCutin(game) {
    const cutin = activeCutin(game.cutins, game.race.clockMs);
    if (!cutin) return;
    const slide = cutinSlideIn(cutin);
    const ease = 1 - Math.pow(1 - slide, 3);
    const w = 300;
    const h = 104;
    const x = VIEW.width - w + (1 - ease) * (w + 20);
    const y = 148;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.88)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (cutin.portraitKind === 'driver') {
      drawDriverPortrait(ctx, DRIVERS[cutin.index], LIVERIES[cutin.index], x + 6, y + 4, 0.52, 0, cutin.expression);
    } else if (cutin.portraitKind === 'queen') {
      drawQueenPortrait(ctx, QUEENS[cutin.index], x + 6, y + 4, 0.52, 0, cutin.expression);
    } else {
      drawDirectorPortrait(ctx, DIRECTOR, x + 6, y + 4, 0.52, 0, cutin.expression);
    }
    text(ctx, cutin.title, x + 76, y + 26, '800 15px ' + FONT, '#ffffff');
    text(ctx, cutin.sub, x + 76, y + 42, '600 10px ' + FONT, PALETTE.gold);
    ctx.font = '600 12px ' + FONT;
    wrapText(ctx, `"${cutin.line}"`, 214).slice(0, 3).forEach((line, li) => {
      text(ctx, line, x + 76, y + 62 + li * 15, '600 12px ' + FONT, '#e8e6da');
    });
  }

  /** Riko Tachibana's LIVE commentary panel: her portrait in the expression of the
   * moment and the line she just called. It sits below the position tower on the
   * left in both views — clear of the dashboard, the road and the cut-ins — and
   * only shows while a line is live on the race clock. */
  function drawCommentaryPanel(game, nowMs) {
    const shown = activeCommentary(game.commentary, game.race.clockMs);
    if (!shown) return;
    const x = 14;
    const y = 268;
    const w = 300;
    const h = 66;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.88)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = '#c22e6e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawCommentatorPortrait(ctx, COMMENTATOR, x + 6, y + 5, 0.35, nowMs, shown.painterExpression);
    // A small LIVE tag at the panel's top right.
    ctx.fillStyle = '#c22e2e';
    roundRect(ctx, x + w - 52, y + 7, 44, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 9px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('● LIVE', x + w - 30, y + 14.5);
    text(ctx, 'RIKO TACHIBANA', x + 52, y + 20, '800 11px ' + FONT, '#ffffff');
    ctx.font = '600 11px ' + FONT;
    wrapText(ctx, `"${shown.line}"`, w - 62).slice(0, 2).forEach((line, li) => {
      text(ctx, line, x + 52, y + 38 + li * 14, '600 11px ' + FONT, '#e8e6da');
    });
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
  }

  /** The HUD, in clean zones: left = position tower with trait icons; top-centre =
   * clock, lap time and the race-variable chip; right = speed, boost, the skill icon
   * with its cooldown radial and the item slot; bottom = lap times and minimap. */
  function drawHud(game) {
    const player = game.player;
    const race = game.race;
    // Top-left: position and lap.
    panel(14, 12, 172, 86);
    text(ctx, ordinal(player.position), 28, 52, '800 36px ' + FONT, '#ffffff');
    text(ctx, `/ ${game.cars.length}`, 28 + ctx.measureText(ordinal(player.position)).width + 8, 52, '600 18px ' + FONT, PALETTE.muted);
    text(ctx, player.finished ? 'FINISH' : `LAP ${Math.min(player.lapsDone + 1, TOTAL_LAPS)}/${TOTAL_LAPS}`, 28, 82, '700 17px ' + FONT, PALETTE.gold);
    // Left edge: position tower — running order 1-8 with team colours and trait icons.
    const order = [...game.cars].sort((a, b) => a.position - b.position);
    panel(14, 108, 122, 8 * 17 + 10);
    order.forEach((car, i) => {
      const y = 108 + 10 + i * 17;
      if (car === player) {
        ctx.fillStyle = 'rgba(25, 211, 255, 0.16)';
        roundRect(ctx, 17, y - 11, 116, 16, 4);
        ctx.fill();
      }
      text(ctx, String(i + 1), 24, y + 2, '800 11px ' + FONT, i < 3 ? PALETTE.gold : PALETTE.muted);
      ctx.fillStyle = LIVERIES[car.liveryIndex].color;
      ctx.beginPath();
      ctx.arc(44, y - 3, 4.5, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, DRIVERS[car.liveryIndex].short, 54, y + 2, '700 11px ' + FONT, car === player ? PALETTE.cyan : '#e8e6da');
      // Trait icon: a small gold-ringed letter at the row's right end.
      const trait = traitOf(car.liveryIndex);
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(126, y - 3, 6.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '800 8px ' + FONT;
      ctx.fillStyle = PALETTE.gold;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(trait.icon, 126, y - 2.5);
    });
    // Top-centre: race clock, current lap, and the race-variable chip.
    const lapMs = race.started ? race.clockMs - player.lapStartMs : 0;
    text(ctx, formatClock(race.clockMs), VIEW.width / 2, 40, '700 26px ' + FONT, '#ffffff', 'center');
    text(ctx, race.started ? `LAP TIME ${formatTime(lapMs)}` : 'READY', VIEW.width / 2, 64, '600 13px ' + FONT, PALETTE.muted, 'center');
    const eventColor = game.event.type === 'rain' ? PALETTE.cyan : game.event.type === 'wind' ? PALETTE.gold : '#a6ff00';
    const eventLabel = game.event.type === 'rain' && !rainActive(game) ? 'HARBOUR RAIN · FROM LAP 2' : game.event.name;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.78)';
    roundRect(ctx, VIEW.width / 2 - 96, 70, 192, 18, 9);
    ctx.fill();
    ctx.strokeStyle = eventColor;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = eventColor;
    ctx.beginPath();
    ctx.arc(VIEW.width / 2 - 84, 79, 3.5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, eventLabel, VIEW.width / 2 + 4, 79, '800 10px ' + FONT, eventColor, 'center', 'middle');
    // Skill and item toasts under the clock.
    if (game.systems) {
      if (game.systems.skillBanner && race.clockMs < game.systems.skillBanner.untilMs) {
        text(ctx, game.systems.skillBanner.text, VIEW.width / 2, 112, '800 16px ' + FONT, PALETTE.gold, 'center');
      }
      if (game.systems.itemToast && race.clockMs < game.systems.itemToast.untilMs) {
        text(ctx, game.systems.itemToast.text, VIEW.width / 2, 132, '700 13px ' + FONT, PALETTE.cyan, 'center');
      }
    }
    // Top-right: a compact racing dashboard — an analogue speedometer dial with a
    // boost arc around it, a gear readout and a rev bar (the full dashboard runs
    // along the bottom of the chase view).
    panel(VIEW.width - 186, 12, 172, 86);
    const dash = dashboardValues(game);
    const dialX = VIEW.width - 142;
    const dialY = 55;
    const dialR = 30;
    const a0 = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(dialX, dialY, dialR + 4, a0, a0 + sweep);
    ctx.stroke();
    if (dash.boost > 0.02) {
      ctx.strokeStyle = dash.boost > 0.25 ? PALETTE.cyan : '#5a6a80';
      ctx.beginPath();
      ctx.arc(dialX, dialY, dialR + 4, a0, a0 + dash.boost * sweep);
      ctx.stroke();
    }
    ctx.fillStyle = '#0d1526';
    ctx.beginPath();
    ctx.arc(dialX, dialY, dialR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let s = 0; s <= 280; s += 70) {
      const a = a0 + (s / 280) * sweep;
      ctx.beginPath();
      ctx.moveTo(dialX + Math.cos(a) * (dialR - 5), dialY + Math.sin(a) * (dialR - 5));
      ctx.lineTo(dialX + Math.cos(a) * dialR, dialY + Math.sin(a) * dialR);
      ctx.stroke();
    }
    const na = a0 + dash.speedRatio * sweep;
    ctx.strokeStyle = dash.boosting ? '#ff9a2e' : '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(dialX, dialY);
    ctx.lineTo(dialX + Math.cos(na) * (dialR - 6), dialY + Math.sin(na) * (dialR - 6));
    ctx.stroke();
    text(ctx, String(dash.speedKmh), dialX, dialY + 12, '800 15px ' + FONT, '#ffffff', 'center');
    // Gear and rev bar on the panel's right side.
    text(ctx, 'GEAR', VIEW.width - 62, 34, '600 10px ' + FONT, PALETTE.muted, 'center');
    text(ctx, dash.gear, VIEW.width - 62, 62, '800 26px ' + FONT, '#ffffff', 'center');
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(ctx, VIEW.width - 92, 70, 60, 7, 3);
    ctx.fill();
    const revW = 60 * dash.rpm;
    ctx.fillStyle = dash.rpm > 0.85 ? '#ff2b2b' : dash.rpm > 0.6 ? '#f2c94c' : '#a6ff00';
    if (revW > 2) {
      roundRect(ctx, VIEW.width - 92, 70, revW, 7, 3);
      ctx.fill();
    }
    text(ctx, 'BOOST  [SHIFT]', VIEW.width - 100, 92, '600 11px ' + FONT, PALETTE.muted, 'center');
    // Top-right, below the speed panel: the skill icon with its cooldown radial,
    // and the item slot.
    const skill = skillOf(0);
    const scx = VIEW.width - 160;
    const scy = 128;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.78)';
    ctx.beginPath();
    ctx.arc(scx, scy, 17, 0, Math.PI * 2);
    ctx.fill();
    if (player.skillActive > 0) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(scx, scy, 17, 0, Math.PI * 2);
      ctx.stroke();
    } else if (player.skillCd > 0) {
      const frac = 1 - player.skillCd / skill.cooldown;
      ctx.strokeStyle = 'rgba(25, 211, 255, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(scx, scy, 17, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(scx, scy, 17, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = PALETTE.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(scx, scy, 17, 0, Math.PI * 2);
      ctx.stroke();
    }
    text(ctx, skill.icon, scx, scy + 1, '800 14px ' + FONT, player.skillCd > 0 ? PALETTE.muted : '#ffffff', 'center', 'middle');
    // A dark halo keeps the label readable when a rain streak passes behind the S.
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 4;
    text(ctx, 'SKILL [F]', scx, scy + 30, '600 10px ' + FONT, PALETTE.muted, 'center');
    ctx.restore();
    // Item slot: the held item's icon in its colour, or an empty dashed slot.
    const icx = VIEW.width - 93;
    const icy = 111;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.78)';
    roundRect(ctx, icx, icy, 34, 34, 6);
    ctx.fill();
    if (player.item) {
      const item = ITEMS[player.item];
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      text(ctx, item.icon, icx + 17, icy + 18, '800 16px ' + FONT, '#ffffff', 'center', 'middle');
    } else {
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, '–', icx + 17, icy + 18, '700 14px ' + FONT, PALETTE.muted, 'center', 'middle');
    }
    text(ctx, 'ITEM [E]', icx + 17, scy + 30, '600 10px ' + FONT, PALETTE.muted, 'center');
    // The ritual chips: overtake, drift score and sector splits, under the clock.
    drawRitualChips(game, VIEW.width / 2, 156, 20);
    // Bottom-left: last and best lap, on a SOLID chip — baked scenery (a crane
    // on the harbour sweep) sits behind this corner, and the readout must stay
    // legible over it. The translucent panel() would let the crane show through.
    const last = player.lapTimesMs.length > 0 ? player.lapTimesMs[player.lapTimesMs.length - 1] : 0;
    const best = player.bestLapMs || game.bestLapMs;
    const lapText = `LAST ${formatTime(last)}    BEST ${formatTime(best)}`;
    ctx.font = '600 14px ' + FONT;
    const lapW = ctx.measureText(lapText).width;
    ctx.fillStyle = PALETTE.panelSolid;
    roundRect(ctx, 10, VIEW.height - 34, lapW + 20, 28, 8);
    ctx.fill();
    text(ctx, lapText, 20, VIEW.height - 16, '600 14px ' + FONT, '#e8e6da');
    // Bottom-right: minimap with car dots.
    const st = staticsFor();
    ctx.drawImage(st.miniCanvas, VIEW.width - 214, VIEW.height - 154);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(VIEW.width - 214.5, VIEW.height - 154.5, 200, 140);
    for (const car of game.cars) {
      const [mx, my] = st.toMini(car.x, car.y);
      ctx.fillStyle = car === player ? '#ffffff' : LIVERIES[car.liveryIndex].color;
      ctx.beginPath();
      ctx.arc(VIEW.width - 214 + mx, VIEW.height - 154 + my, car === player ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (car === player) {
        ctx.strokeStyle = '#19d3ff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    // The chase camera is one key away, and the hint says so.
    text(ctx, 'C — CHASE VIEW', VIEW.width / 2, VIEW.height - 16, '600 11px ' + FONT, PALETTE.muted, 'center');
  }

  function drawTitle(game, nowMs) {
    drawOverviewBackdrop(game, 0.55);
    // A bottom scrim behind the footer lines: the track's billboards and kerbs
    // ghost through the dim behind "PRESS ENTER" and the control lines — the
    // gradient grounds the footer without dulling the hero car or Aria above it.
    const footerScrim = ctx.createLinearGradient(0, 430, 0, VIEW.height);
    footerScrim.addColorStop(0, 'rgba(5, 10, 20, 0)');
    footerScrim.addColorStop(1, 'rgba(5, 10, 20, 0.72)');
    ctx.fillStyle = footerScrim;
    ctx.fillRect(0, 430, VIEW.width, VIEW.height - 430);
    ctx.save();
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 26;
    text(ctx, GAME_TITLE, VIEW.width / 2, 100, '800 64px ' + FONT, '#ffffff', 'center');
    ctx.restore();
    text(ctx, 'THREE VENUES  •  3 LAPS  •  8 CARS  •  ONE COAST', VIEW.width / 2, 138, '600 15px ' + FONT, PALETTE.gold, 'center');
    // The hero car, and beside it the Harbour Lights captain presenting the event.
    drawCar(365, 295, -0.12, 3.2, LIVERIES[0], false, false);
    drawQueenPortrait(ctx, QUEENS[0], 640, 178, 1.35, nowMs);
    drawQueenPlate(ctx, QUEENS[0], 721, 428, 186);
    text(ctx, 'DRIFT TO FILL BOOST  •  SHIFT TO SPEND IT', 365, 388, '600 15px ' + FONT, '#e8e6da', 'center');
    const pulse = 0.75 + 0.25 * Math.sin(nowMs / 450);
    ctx.globalAlpha = pulse;
    text(ctx, 'PRESS ENTER OR CLICK TO RACE', 430, 448, '800 22px ' + FONT, PALETTE.cyan, 'center');
    ctx.globalAlpha = 1;
    const best = game.bestLapMs;
    text(ctx, best ? `BEST LAP  ${formatTime(best)}` : 'NO LAP SET YET — BE THE FIRST', VIEW.width / 2, 472, '600 14px ' + FONT, PALETTE.muted, 'center');
    text(ctx, 'SEASON 3 · NEW ON THE GRID — SERA KATSURAGI & ODETTE MARCHAND', VIEW.width / 2, 492, '700 13px ' + FONT, PALETTE.gold, 'center');
    text(ctx, 'ARROWS / WASD DRIVE  •  SPACE HANDBRAKE  •  SHIFT BOOST  •  F SKILL  •  E ITEM  •  C CHASE VIEW  •  P PAUSE', VIEW.width / 2, 512, '600 12px ' + FONT, PALETTE.muted, 'center');
    text(ctx, 'PRESS C — PADDOCK CODEX  •  TEAMS, DRIVERS & THE HARBOUR LIGHTS', VIEW.width / 2, 530, '600 12px ' + FONT, PALETTE.gold, 'center');
  }

  function drawOverview(game) {
    drawOverviewBackdrop(game, 0);
    const venue = game.venue;
    panel(20, 16, 480, 128);
    text(ctx, venue.name.toUpperCase(), 38, 52, '800 30px ' + FONT, '#ffffff');
    text(ctx, `${GAME_TITLE}  •  ${venue.lengthKm} KM  •  ${TOTAL_LAPS} LAPS  •  8 CARS`, 38, 80, '600 13px ' + FONT, PALETTE.gold);
    text(ctx, venue.tagline.toUpperCase(), 38, 102, '600 12px ' + FONT, PALETTE.muted);
    text(ctx, `${LEAGUE.name.toUpperCase()}  •  ${LEAGUE.season.toUpperCase()} — ${venue.zones.join('  →  ').toUpperCase()}`, 38, 124, '600 12px ' + FONT, PALETTE.cyan);
    panel(VIEW.width - 300, VIEW.height - 92, 280, 72);
    const best = game.bestLapMs;
    text(ctx, best ? `BEST LAP  ${formatTime(best)}` : 'BEST LAP  —', VIEW.width - 160, VIEW.height - 58, '700 16px ' + FONT, '#ffffff', 'center');
    text(ctx, 'PRESS ENTER — SEE THE GRID', VIEW.width - 160, VIEW.height - 32, '700 14px ' + FONT, PALETTE.cyan, 'center');
  }

  /** The stored best lap for a venue, for the track-select cards (0 = none set). */
  function readBestLapFor(venueId) {
    try {
      return Number.parseInt(window.localStorage.getItem(bestLapKeyFor(venueId)) ?? '0', 10) || 0;
    } catch {
      return 0;
    }
  }

  /** The track select: three venue cards with a whole-circuit preview, name, length,
   * lap record and one-line character — the screen that reads like a game cover. */
  function drawTrackSelect(game, selectedIndex, nowMs) {
    drawOverviewBackdrop(game, 0.66);
    // A scrim behind the header: the overview's neon billboards ghost through the
    // dim behind the title and muddy it — the band keeps the header clean.
    const headerScrim = ctx.createLinearGradient(0, 0, 0, 112);
    headerScrim.addColorStop(0, 'rgba(5, 10, 20, 0.62)');
    headerScrim.addColorStop(1, 'rgba(5, 10, 20, 0)');
    ctx.fillStyle = headerScrim;
    ctx.fillRect(0, 0, VIEW.width, 112);
    text(ctx, 'CHOOSE YOUR VENUE', VIEW.width / 2, 64, '800 36px ' + FONT, '#ffffff', 'center');
    text(ctx, `${LEAGUE.name.toUpperCase()}  •  ${LEAGUE.season.toUpperCase()}  •  THREE CIRCUITS, ONE COAST`, VIEW.width / 2, 92, '600 13px ' + FONT, PALETTE.gold, 'center');
    VENUES.forEach((venue, i) => {
      const cx = 36 + i * 302;
      const cy = 116;
      const cw = 280;
      const ch = 372;
      const selected = i === selectedIndex;
      // The selected card is nearly opaque: the old 0.10 gold wash let the
      // overview's billboards ghost through the card interior and muddy the text.
      ctx.fillStyle = selected ? 'rgba(46, 38, 18, 0.97)' : 'rgba(13, 21, 38, 0.88)';
      roundRect(ctx, cx, cy, cw, ch, 12);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.save();
        ctx.shadowColor = PALETTE.gold;
        ctx.shadowBlur = 18;
        ctx.strokeStyle = 'rgba(242, 201, 76, 0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      } else {
        // Each card carries its venue's accent: a coloured border and a soft glow,
        // so the three cards read as three different places at a glance.
        ctx.save();
        ctx.shadowColor = venue.accent;
        ctx.shadowBlur = 14;
        ctx.strokeStyle = venue.accent;
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // Whole-circuit preview: the venue's minimap — gradient backdrop, zone
      // colours, landmark dots — scaled up, on a dark card.
      const st = staticsByVenue.get(venue.id);
      ctx.fillStyle = '#081627';
      roundRect(ctx, cx + 14, cy + 14, cw - 28, 168, 8);
      ctx.fill();
      if (st) {
        const scale = Math.min((cw - 28) / 200, 168 / 140);
        const dw = 200 * scale;
        const dh = 140 * scale;
        const ox = cx + 14 + (cw - 28 - dw) / 2;
        const oy = cy + 14 + (168 - dh) / 2;
        ctx.drawImage(st.miniCanvas, ox, oy, dw, dh);
        // Landmark labels beside their dots, in the dot's colour with a dark halo.
        // Clamped inside the map: a label that would run past the map's right edge
        // flips to the dot's left, and one too close to the top drops below its dot
        // — no label may kiss a card edge (HAIRPIN and SIGN CANYON used to).
        ctx.font = '800 8px ' + FONT;
        for (const landmark of venue.landmarks) {
          const p = pointAt(st.track, st.track.totalLength * landmark.frac);
          const [mx, my] = st.toMini(p.x, p.y);
          const lx = ox + mx * scale;
          const ly = oy + my * scale;
          const labelW = ctx.measureText(landmark.label).width;
          const mapRight = ox + dw - 4;
          const mapTop = oy + 4;
          let labelX = lx + 6;
          let align = 'left';
          if (labelX + labelW > mapRight) {
            labelX = lx - 6;
            align = 'right';
          }
          if (labelX - (align === 'right' ? labelW : 0) < ox + 4) {
            labelX = ox + 4;
            align = 'left';
          }
          let labelY = ly - 4;
          if (labelY - 7 < mapTop) labelY = ly + 11;
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
          ctx.shadowBlur = 3;
          text(ctx, landmark.label, labelX, labelY, '800 8px ' + FONT, landmark.color, align);
          ctx.restore();
        }
      }
      text(ctx, venue.name.toUpperCase(), cx + cw / 2, cy + 214, '800 20px ' + FONT, '#ffffff', 'center');
      text(ctx, `${venue.lengthKm} KM  •  ${TOTAL_LAPS} LAPS`, cx + cw / 2, cy + 238, '700 13px ' + FONT, PALETTE.gold, 'center');
      const best = readBestLapFor(venue.id);
      text(ctx, best ? `LAP RECORD  ${formatTime(best)}` : 'LAP RECORD  —', cx + cw / 2, cy + 260, '600 12px ' + FONT, PALETTE.muted, 'center');
      ctx.font = '600 13px ' + FONT;
      wrapText(ctx, venue.character, cw - 36).forEach((line, li) => {
        text(ctx, line, cx + cw / 2, cy + 288 + li * 17, '600 13px ' + FONT, '#e8e6da', 'center');
      });
      ctx.font = '600 11px ' + FONT;
      wrapText(ctx, venue.zones.join('  →  '), cw - 36).forEach((line, li) => {
        text(ctx, line, cx + cw / 2, cy + 330 + li * 14, '600 11px ' + FONT, PALETTE.cyan, 'center');
      });
      if (selected) {
        // The badge rides the card's top edge as a gold pill, clear of the zones
        // list — it used to sit under the zones and crowd their last line.
        const badge = '◀  SELECTED  ▶';
        ctx.font = '800 12px ' + FONT;
        const badgeW = ctx.measureText(badge).width + 30;
        ctx.fillStyle = PALETTE.gold;
        roundRect(ctx, cx + cw / 2 - badgeW / 2, cy - 11, badgeW, 22, 11);
        ctx.fill();
        text(ctx, badge, cx + cw / 2, cy + 4, '800 12px ' + FONT, '#101827', 'center');
      }
    });
    text(ctx, '← → CHOOSE VENUE  •  ENTER — RACE HERE  •  ESC — BACK TO TITLE', VIEW.width / 2, 520, '600 13px ' + FONT, PALETTE.muted, 'center');
    void nowMs;
  }

  /** The pre-race grid: the 8 cars on their slots, the four Harbour Lights lining
   * the grid with name plates, and the start lights waiting overhead. The camera
   * centres on the venue's own start line, and the queens stand on the kerb edge
   * beside the grid, whatever the venue. */
  function drawGrid(game, nowMs) {
    const st = staticsFor();
    const start = pointAt(game.track, -80);
    const camX = start.x;
    // The camera sits a little up-track so the queens' portraits clear the header.
    const camY = start.y - 120;
    const zoom = 0.72;
    ctx.setTransform(zoom, 0, 0, zoom, VIEW.width / 2 - camX * zoom, VIEW.height / 2 - camY * zoom);
    ctx.drawImage(st.trackCanvas, 0, 0);
    ctx.drawImage(st.billboardCanvas, 0, 0);
    drawWaterShimmer(game, nowMs);
    drawCrowdWave(game, nowMs);
    drawTracksideFans(game, nowMs);
    const ordered = [...game.cars].sort((a, b) => (a === game.player ? 1 : 0) - (b === game.player ? 1 : 0));
    for (const car of ordered) {
      drawCar(car.x, car.y, car.angle, 1, LIVERIES[car.liveryIndex], false, false);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // The Harbour Lights stand in a ceremony row in screen space, feet on the
    // kerb edge above the grid. Screen space, not world space: the approach to
    // the line curves, so world-space spots put the outer queens at different
    // heights and clip the row — a fixed row keeps every portrait and plate clear.
    const queenXs = [250, 410, 570, 730];
    const queenFeetY = 270;
    queenXs.forEach((sx, i) => {
      drawQueenPortrait(ctx, QUEENS[i], sx - 60, queenFeetY - 174, 1.0, nowMs);
    });
    queenXs.forEach((sx, i) => {
      drawQueenPlate(ctx, QUEENS[i], sx, queenFeetY + 8, 140);
    });
    // Header; the start lights live on the countdown screen, so the grid stays clean.
    panel(VIEW.width / 2 - 210, 8, 420, 60);
    text(ctx, 'THE GRID', VIEW.width / 2, 36, '800 26px ' + FONT, '#ffffff', 'center');
    text(ctx, `${game.venue.name.toUpperCase()}  •  8 CARS  •  3 LAPS`, VIEW.width / 2, 60, '600 13px ' + FONT, PALETTE.gold, 'center');
    // Captain Aria's ceremony line in a speech bubble, below the queens and clear of
    // their name plates.
    ctx.fillStyle = 'rgba(8, 14, 26, 0.82)';
    roundRect(ctx, 20, 326, 300, 46, 10);
    ctx.fill();
    ctx.strokeStyle = QUEENS[0].outfit;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, 'ARIA — CAPTAIN', 34, 344, '800 10px ' + FONT, PALETTE.gold);
    ctx.font = '600 12px ' + FONT;
    wrapText(ctx, `"${lineFor('queen', 0, 'ceremony')}"`, 272).slice(0, 2).forEach((line, li) => {
      text(ctx, line, 34, 360 + li * 13, '600 12px ' + FONT, '#e8e6da');
    });
    // Riko Tachibana's broadcast intro, mirroring Aria's bubble on the right: her
    // portrait, the welcome line and tonight's venue + race-variable call.
    ctx.fillStyle = 'rgba(8, 14, 26, 0.82)';
    roundRect(ctx, 600, 320, 340, 68, 10);
    ctx.fill();
    ctx.strokeStyle = COMMENTATOR.outfit;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawCommentatorPortrait(ctx, COMMENTATOR, 608, 324, 0.32, nowMs, 'confident');
    text(ctx, 'RIKO TACHIBANA  ·  LIVE FROM THE BOOTH', 652, 338, '800 10px ' + FONT, '#ff7ab8');
    ctx.font = '600 11px ' + FONT;
    wrapText(ctx, `"${COMMENTATOR_LINES.intro[0]}"`, 278).slice(0, 2).forEach((line, li) => {
      text(ctx, line, 652, 354 + li * 13, '600 11px ' + FONT, '#e8e6da');
    });
    text(ctx, `${game.venue.name.toUpperCase()}  ·  ${game.event.name}`, 652, 381, '700 10px ' + FONT, PALETTE.gold);
    // Grid intro cards: every driver in racing suit with their trait, along the bottom.
    panel(20, 396, 920, 60);
    game.cars.forEach((car, i) => {
      const d = DRIVERS[car.liveryIndex];
      const cx = 20 + i * 115;
      drawDriverPortrait(ctx, d, LIVERIES[car.liveryIndex], cx + 4, 406, 0.18, nowMs);
      text(ctx, `#${d.number} ${d.short}`, cx + 30, 418, '800 11px ' + FONT, car === game.player ? PALETTE.cyan : '#ffffff');
      text(ctx, traitOf(car.liveryIndex).name.toUpperCase(), cx + 30, 433, '700 8px ' + FONT, PALETTE.gold);
      text(ctx, skillOf(car.liveryIndex).name.toUpperCase(), cx + 30, 447, '600 8px ' + FONT, PALETTE.muted);
    });
    // Footer band: a solid strip for the two caption lines. The world-space
    // crowd at the start straight and a billboard sit behind this corner — the
    // crowd dots used to strike through the captions, and the billboard was
    // clipped off the frame's right edge. The band hides both; the captions
    // sit on it, and the clipped billboard never shows.
    ctx.fillStyle = '#0a0f1e';
    ctx.fillRect(0, 462, VIEW.width, VIEW.height - 462);
    ctx.fillStyle = 'rgba(242, 201, 76, 0.35)';
    ctx.fillRect(0, 462, VIEW.width, 2);
    text(ctx, 'HARBOUR LIGHTS PRESENT THE GRID', VIEW.width / 2, 492, '600 13px ' + FONT, PALETTE.muted, 'center');
    text(ctx, 'PRESS ENTER — LIGHTS OUT', VIEW.width / 2, 520, '800 20px ' + FONT, PALETTE.cyan, 'center');
  }

  /** The paddock codex: tabs for teams & drivers, the race queens, the team
   * presentation, the traits/skills/items compendium, and the circuit. */
  function drawCodex(game, tab, nowMs) {
    drawOverviewBackdrop(game, 0.62);
    panel(20, 14, 920, 60);
    text(ctx, 'PADDOCK — CODEX', 40, 52, '800 26px ' + FONT, '#ffffff');
    text(ctx, `${LEAGUE.name.toUpperCase()}  •  ${LEAGUE.season.toUpperCase()}  •  SHOWCASE NIGHT ROUND`, 920, 52, '600 13px ' + FONT, PALETTE.gold, 'right');
    const tabW = 920 / CODEX_TABS.length;
    CODEX_TABS.forEach((label, i) => {
      const tx = 20 + i * tabW;
      ctx.fillStyle = i === tab ? 'rgba(242, 201, 76, 0.18)' : PALETTE.panel;
      roundRect(ctx, tx, 88, tabW - 8, 36, 8);
      ctx.fill();
      if (i === tab) {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      text(ctx, `${i + 1} · ${label}`, tx + tabW / 2, 112, '700 12px ' + FONT, i === tab ? PALETTE.gold : '#e8e6da', 'center');
    });
    panel(20, 136, 920, 380);
    if (tab === 0) {
      // Four team cards, 2x2, each driver with a bust portrait, trait and bio.
      TEAMS.forEach((team, ti) => {
        const cx = 36 + (ti % 2) * 456;
        const cy = 150 + Math.floor(ti / 2) * 182;
        ctx.fillStyle = '#101827';
        roundRect(ctx, cx, cy, 440, 180, 10);
        ctx.fill();
        ctx.fillStyle = team.color;
        ctx.fillRect(cx, cy, 6, 180);
        text(ctx, team.name.toUpperCase(), cx + 20, cy + 26, '800 18px ' + FONT, '#ffffff');
        ctx.font = '600 12px ' + FONT;
        wrapText(ctx, team.identity, 400).forEach((line, li) => {
          text(ctx, line, cx + 20, cy + 42 + li * 15, '600 12px ' + FONT, PALETTE.muted);
        });
        team.drivers.forEach((di, k) => {
          const d = DRIVERS[di];
          const dy = cy + 86 + k * 52;
          drawDriverPortrait(ctx, d, LIVERIES[di], cx + 8, dy - 24, 0.17, nowMs);
          text(ctx, `#${d.number}  ${d.name.toUpperCase()}`, cx + 36, dy, '700 12px ' + FONT, '#e8e6da');
          text(ctx, `— ${d.epithet}`, cx + 36 + ctx.measureText(`#${d.number}  ${d.name.toUpperCase()}`).width + 6, dy, '600 11px ' + FONT, PALETTE.gold);
          const trait = traitOf(di);
          const rival = DRIVERS[d.rival];
          text(ctx, `TRAIT · ${trait.name.toUpperCase()}  ·  RIVAL ${rival.short} #${rival.number}`, cx + 36, dy + 14, '700 11px ' + FONT, PALETTE.cyan);
          ctx.font = '600 11px ' + FONT;
          wrapText(ctx, d.bio, 386).slice(0, 2).forEach((line, li) => {
            text(ctx, line, cx + 36, dy + 27 + li * 11, '600 11px ' + FONT, PALETTE.muted);
          });
        });
      });
    } else if (tab === 1) {
      // Four queen profile cards in a row.
      QUEENS.forEach((queen, qi) => {
        const cx = 36 + qi * 226;
        const cy = 148;
        ctx.fillStyle = '#101827';
        roundRect(ctx, cx, cy, 215, 340, 10);
        ctx.fill();
        drawQueenPortrait(ctx, queen, cx + 50, cy + 8, 0.95, nowMs);
        text(ctx, queen.name.toUpperCase(), cx + 107, cy + 196, '800 15px ' + FONT, '#ffffff', 'center');
        text(ctx, queen.role.toUpperCase(), cx + 107, cy + 216, '700 11px ' + FONT, PALETTE.gold, 'center');
        ctx.font = '600 11px ' + FONT;
        const plines = wrapText(ctx, queen.personality, 185);
        plines.forEach((line, li) => {
          text(ctx, line, cx + 107, cy + 238 + li * 14, '600 11px ' + FONT, '#e8e6da', 'center');
        });
        const blines = wrapText(ctx, queen.bio, 185);
        blines.forEach((line, li) => {
          text(ctx, line, cx + 107, cy + 238 + plines.length * 14 + 8 + li * 14, '600 11px ' + FONT, PALETTE.muted, 'center');
        });
      });
      text(ctx, 'SEE THE QUEENS IN THEIR TEAM RACING SUITS — TEAM PRESENTATION TAB →', VIEW.width / 2, 500, '700 11px ' + FONT, PALETTE.gold, 'center');
    } else if (tab === 2) {
      // Team presentation: each queen in her racing suit presenting her team.
      QUEENS.forEach((queen, qi) => {
        const team = TEAMS.find((t) => t.id === queen.team);
        const cx = 36 + qi * 226;
        drawQueenRacingPortrait(ctx, queen, cx + 64, 148, 0.72, nowMs);
        text(ctx, team.name.toUpperCase(), cx + 107, 292, '800 15px ' + FONT, team.color, 'center');
        ctx.font = '600 11px ' + FONT;
        const ilines = wrapText(ctx, team.identity, 195);
        ilines.forEach((line, li) => {
          text(ctx, line, cx + 107, 310 + li * 14, '600 11px ' + FONT, '#e8e6da', 'center');
        });
        team.drivers.forEach((di, k) => {
          const d = DRIVERS[di];
          const trait = traitOf(di);
          text(ctx, `#${d.number} ${d.short} — ${trait.name.toUpperCase()}`, cx + 107, 310 + ilines.length * 14 + 10 + k * 16, '700 11px ' + FONT, '#ffffff', 'center');
        });
      });
      // Bottom band: the new drivers and the race director.
      ctx.fillStyle = '#101827';
      roundRect(ctx, 28, 384, 904, 104, 10);
      ctx.fill();
      const band = [
        { portrait: 'sera', x: 44, tx: 112, title: 'NEW — SERA KATSURAGI #44', sub: 'LATE BRAKER · DIVE BOMB [F]', bio: 'Brakes later than anyone dares — half of the league\u2019s headline duel.' },
        { portrait: 'odette', x: 340, tx: 408, title: 'NEW — ODETTE MARCHAND #55', sub: 'MIRROR LINE · IRON CURTAIN [F]', bio: 'A defensive wall on wheels — the duel\u2019s other half.' },
        { portrait: 'director', x: 636, tx: 704, title: 'RACE DIRECTOR — YUKO AMAMIYA', sub: 'RACE CONTROL · ANNOUNCES THE VARIABLE', bio: 'Former champion, now the voice of race control.' },
      ];
      band.forEach((b) => {
        if (b.portrait === 'sera') drawDriverPortrait(ctx, DRIVERS[4], LIVERIES[4], b.x, 394, 0.5, nowMs);
        else if (b.portrait === 'odette') drawDriverPortrait(ctx, DRIVERS[6], LIVERIES[6], b.x, 394, 0.5, nowMs);
        else drawDirectorPortrait(ctx, DIRECTOR, b.x, 394, 0.5, nowMs);
        text(ctx, b.title, b.tx, 408, '800 12px ' + FONT, '#ffffff');
        text(ctx, b.sub, b.tx, 424, '700 10px ' + FONT, PALETTE.gold);
        ctx.font = '600 11px ' + FONT;
        wrapText(ctx, b.bio, 208).slice(0, 3).forEach((line, li) => {
          text(ctx, line, b.tx, 442 + li * 13, '600 11px ' + FONT, PALETTE.muted);
        });
      });
    } else if (tab === 3) {
      // Traits, skills, items and race variables: the racing compendium.
      text(ctx, 'DRIVER TRAITS & SKILLS  —  F FIRES YOUR SKILL', 40, 168, '800 15px ' + FONT, '#ffffff');
      DRIVERS.forEach((d, i) => {
        const y = 196 + i * 36;
        const trait = traitOf(i);
        const skill = skillOf(i);
        ctx.fillStyle = LIVERIES[i].color;
        ctx.beginPath();
        ctx.arc(52, y - 4, 9, 0, Math.PI * 2);
        ctx.fill();
        text(ctx, trait.icon, 52, y - 3, '800 10px ' + FONT, '#101827', 'center', 'middle');
        text(ctx, `${d.short} · ${trait.name.toUpperCase()}`, 70, y, '700 12px ' + FONT, '#ffffff');
        ctx.font = '600 11px ' + FONT;
        text(ctx, truncate(ctx, `SKILL — ${skill.name.toUpperCase()} [F] · ${skill.short}`, 420), 70, y + 14, '600 11px ' + FONT, PALETTE.gold);
      });
      text(ctx, 'ITEM BOXES  —  DRIVE THROUGH, PRESS E', 500, 168, '800 15px ' + FONT, '#ffffff');
      Object.values(ITEMS).forEach((item, i) => {
        const y = 196 + i * 26;
        ctx.fillStyle = item.color;
        roundRect(ctx, 500, y - 12, 18, 18, 4);
        ctx.fill();
        text(ctx, item.icon, 509, y - 2, '800 11px ' + FONT, '#101827', 'center', 'middle');
        ctx.font = '600 11px ' + FONT;
        text(ctx, truncate(ctx, `${item.name} — ${item.short}`, 396), 526, y + 1, '600 11px ' + FONT, '#e8e6da');
      });
      text(ctx, 'RACE VARIABLES  —  ONE PER RACE, CALLED BY THE DIRECTOR', 500, 340, '800 15px ' + FONT, '#ffffff');
      Object.values(RACE_EVENTS).forEach((event, i) => {
        const y = 368 + i * 26;
        ctx.fillStyle = event.id === 'rain' ? PALETTE.cyan : event.id === 'wind' ? PALETTE.gold : '#a6ff00';
        ctx.beginPath();
        ctx.arc(509, y - 3, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '600 11px ' + FONT;
        text(ctx, truncate(ctx, `${event.name} — ${event.short}`, 396), 526, y + 1, '600 11px ' + FONT, '#e8e6da');
      });
      text(ctx, 'RESERVE DRIVERS', 500, 452, '800 15px ' + FONT, '#ffffff');
      RESERVE_DRIVERS.forEach((d, i) => {
        const y = 476 + i * 18;
        text(ctx, `#${d.number} ${d.name.toUpperCase()} — ${d.epithet}`, 500, y, '700 11px ' + FONT, PALETTE.muted);
      });
    } else if (tab === 5) {
      // Every character's signature lines, collected in one place: the drivers' skill
      // lines, the queens' ceremony lines and the director's calls.
      text(ctx, 'SIGNATURE LINES  —  WHAT THEY SAY WHEN IT MATTERS', 40, 168, '800 15px ' + FONT, '#ffffff');
      DRIVERS.forEach((d, i) => {
        const y = 196 + i * 36;
        ctx.fillStyle = LIVERIES[i].color;
        ctx.beginPath();
        ctx.arc(52, y - 4, 9, 0, Math.PI * 2);
        ctx.fill();
        text(ctx, d.short.slice(0, 2), 52, y - 3, '800 8px ' + FONT, '#101827', 'center', 'middle');
        text(ctx, d.name.toUpperCase(), 70, y, '700 12px ' + FONT, '#ffffff');
        ctx.font = '600 11px ' + FONT;
        text(ctx, truncate(ctx, `“${lineFor('driver', i, 'skill')}”`, 380), 70, y + 14, '600 11px ' + FONT, PALETTE.gold);
      });
      text(ctx, 'RACE QUEENS  —  CEREMONY LINES', 500, 168, '800 15px ' + FONT, '#ffffff');
      QUEENS.forEach((q, i) => {
        const y = 196 + i * 52;
        text(ctx, q.name.toUpperCase(), 500, y, '700 12px ' + FONT, q.outfit);
        ctx.font = '600 11px ' + FONT;
        wrapText(ctx, `“${lineFor('queen', i, 'ceremony')}”`, 400).forEach((line, li) => {
          text(ctx, line, 500, y + 16 + li * 13, '600 11px ' + FONT, '#e8e6da');
        });
      });
      text(ctx, 'RACE DIRECTOR — YUKO AMAMIYA', 500, 420, '800 15px ' + FONT, '#ffffff');
      ctx.font = '600 11px ' + FONT;
      wrapText(ctx, `“${lineFor('director', 0, 'clear')}”`, 400).forEach((line, li) => {
        text(ctx, line, 500, 440 + li * 13, '600 11px ' + FONT, '#e8e6da');
      });
      text(ctx, 'HEAR THEM IN THE RACE: SKILLS, OVERTAKES AND ITEM HITS FIRE CUT-INS.', 500, 486, '700 11px ' + FONT, PALETTE.gold);
    } else if (tab === 6) {
      // Live commentary: Riko Tachibana's profile, her catchphrases and a sample of
      // the calls she makes from the booth, by race moment.
      text(ctx, 'LIVE COMMENTARY — RIKO TACHIBANA', 40, 168, '800 18px ' + FONT, '#ffffff');
      drawCommentatorPortrait(ctx, COMMENTATOR, 44, 184, 1.0, nowMs, 'excited');
      text(ctx, COMMENTATOR.name.toUpperCase(), 180, 210, '800 18px ' + FONT, '#ffffff');
      text(ctx, `${COMMENTATOR.role.toUpperCase()}  ·  AGE ${COMMENTATOR.age}  ·  "THE VOICE OF THE NEON COAST LEAGUE"`, 180, 230, '700 11px ' + FONT, '#ff7ab8');
      ctx.font = '600 13px ' + FONT;
      wrapText(ctx, COMMENTATOR.bio, 300).forEach((line, li) => {
        text(ctx, line, 180, 254 + li * 17, '600 13px ' + FONT, '#e8e6da');
      });
      text(ctx, 'CATCHPHRASES', 180, 330, '800 13px ' + FONT, '#ffffff');
      COMMENTATOR.catchphrases.forEach((phrase, i) => {
        ctx.font = '600 12px ' + FONT;
        wrapText(ctx, `“${phrase}”`, 300).forEach((line, li) => {
          text(ctx, line, 180, 350 + (i * 2 + li) * 15, '600 12px ' + FONT, PALETTE.gold);
        });
      });
      text(ctx, 'FROM THE BOOTH — WHAT SHE CALLS, AND WHEN', 500, 168, '800 15px ' + FONT, '#ffffff');
      const calls = [
        ['RACE START', 'start'],
        ['OVERTAKE', 'overtake'],
        ['DRIFT CHAIN', 'drift'],
        ['ITEM PICKUP', 'itemPickup'],
        ['SKILL FIRES', 'skill'],
        ['SPIN / INCIDENT', 'incident'],
        ['SECTOR BEST', 'sectorBest'],
        ['FINAL LAP', 'finalLap'],
        ['AT THE FLAG', 'finish'],
      ];
      calls.forEach(([label, type], i) => {
        const y = 196 + i * 34;
        text(ctx, label, 500, y, '700 12px ' + FONT, '#ff7ab8');
        ctx.font = '600 12px ' + FONT;
        text(ctx, truncate(ctx, `“${COMMENTATOR_LINES[type][0]}”`, 400), 500, y + 15, '600 12px ' + FONT, '#e8e6da');
      });
      text(ctx, 'SHE CALLS EVERY RACE LIVE — HER EXPRESSION FOLLOWS THE MOMENT.', 500, 500, '700 11px ' + FONT, PALETTE.gold);
    } else {
      // The circuit: the selected venue's history on the left, its corners on the
      // right, and the other two venues below.
      const venue = game.venue;
      text(ctx, `THE CIRCUIT — ${venue.name.toUpperCase()}`, 40, 168, '800 18px ' + FONT, '#ffffff');
      ctx.font = '600 13px ' + FONT;
      let ly = 192;
      for (const para of venue.history) {
        for (const line of wrapText(ctx, para, 500)) {
          text(ctx, line, 40, ly, '600 13px ' + FONT, '#e8e6da');
          ly += 18;
        }
        ly += 10;
      }
      text(ctx, `${venue.name.toUpperCase()}  •  ${venue.lengthKm} KM  •  ${TOTAL_LAPS} LAPS  •  8 CARS`, 40, ly + 8, '700 13px ' + FONT, PALETTE.gold);
      text(ctx, venue.tagline.toUpperCase(), 40, ly + 30, '600 12px ' + FONT, PALETTE.muted);
      // This venue's race-variable names: the compendium lists the three events by
      // their base names, so the circuit page records what they are called here —
      // a Sea Shower at the Quay, Neon Rain in the District, Golden Hour at sunset.
      // Two deliberate lines: one wrapped line orphaned "NIGHT" on its own.
      text(ctx, `RACE VARIABLES HERE — RAIN: ${venue.events.rain.name}  ·  WIND: ${venue.events.wind.name}`, 40, ly + 52, '700 12px ' + FONT, PALETTE.gold);
      text(ctx, `CLEAR: ${venue.events.clear.name}`, 40, ly + 68, '700 12px ' + FONT, PALETTE.gold);
      // The other venues on the calendar.
      let oy = ly + 96;
      text(ctx, 'ALSO ON THE CALENDAR', 40, oy, '800 13px ' + FONT, '#ffffff');
      oy += 20;
      for (const other of VENUES) {
        if (other.id === venue.id) continue;
        const best = readBestLapFor(other.id);
        text(ctx, `${other.name.toUpperCase()}  •  ${other.lengthKm} KM`, 40, oy, '700 12px ' + FONT, PALETTE.cyan);
        text(ctx, best ? `LAP RECORD ${formatTime(best)}` : 'NO LAP SET', 40, oy + 14, '600 11px ' + FONT, PALETTE.muted);
        oy += 34;
      }
      text(ctx, 'CORNERS', 580, 168, '800 18px ' + FONT, '#ffffff');
      let cy = 192;
      for (const corner of venue.corners) {
        text(ctx, corner.name.toUpperCase(), 580, cy, '700 14px ' + FONT, PALETTE.cyan);
        cy += 17;
        ctx.font = '600 12px ' + FONT;
        for (const line of wrapText(ctx, corner.note, 340)) {
          text(ctx, line, 580, cy, '600 12px ' + FONT, '#e8e6da');
          cy += 15;
        }
        cy += 12;
      }
      ctx.font = '600 12px ' + FONT;
      wrapText(ctx, LEAGUE.tagline, 340).forEach((line, li) => {
        text(ctx, line, 580, 452 + li * 15, '600 12px ' + FONT, PALETTE.muted);
      });
    }
    text(ctx, '← → SWITCH TAB  •  ENTER — BACK TO TITLE', VIEW.width / 2, 522, '600 13px ' + FONT, PALETTE.muted, 'center');
  }

  /** The podium: the top 3 on their tiers, the Harbour Lights presenting wreath and
   * trophy, and the full standings below. */
  function drawResults(game) {
    const results = game.race.results || [];
    drawRaceScene(game, 0.5, game.player.x, game.player.y, 0);
    ctx.fillStyle = 'rgba(5, 10, 20, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const playerPos = game.player.position;
    // A photo finish is a gap under 1.5 s at the flag — the trophy bearer reacts to it.
    const photoFinish = results.length > 1 && (results[1].timeMs - results[0].timeMs) < 1500;
    panel(180, 36, 600, 468);
    text(ctx, 'RACE COMPLETE', 480, 86, '800 34px ' + FONT, '#ffffff', 'center');
    text(ctx, playerPos === 1 ? `YOU WIN ${game.venue.name.toUpperCase()}!` : `YOU FINISHED ${ordinal(playerPos).toUpperCase()} OF ${game.cars.length}`, 480, 118, '700 16px ' + FONT, playerPos === 1 ? PALETTE.gold : PALETTE.cyan, 'center');
    // The player's own line on the night: victory from the winner, defeat from the rest.
    const podiumLine = playerPos === 1
      ? lineFor('driver', game.player.liveryIndex, 'victory')
      : lineFor('driver', game.player.liveryIndex, 'defeat');
    text(ctx, `"${podiumLine}" — ${DRIVERS[game.player.liveryIndex].short}`, 480, 142, '600 14px ' + FONT, PALETTE.gold, 'center');
    if (photoFinish) {
      text(ctx, 'PHOTO FINISH — DECIDED AT THE LINE', 480, 164, '800 12px ' + FONT, PALETTE.cyan, 'center');
    }
    // Chequered flags flank the title, clear of the queens below (their portraits
    // start at y 148) and of the recap line above.
    drawMiniFlag(ctx, 300, 66, 5);
    drawMiniFlag(ctx, 630, 66, 5);
    // Podium tiers: 2nd, 1st, 3rd.
    const tiers = [
      { x: 370, top: 232, color: '#c8ccd6', label: '2', rank: 1 },
      { x: 480, top: 204, color: '#f2c94c', label: '1', rank: 0 },
      { x: 590, top: 246, color: '#c98a4b', label: '3', rank: 2 },
    ];
    tiers.forEach(({ x, top, color }) => {
      ctx.fillStyle = '#141a28';
      ctx.fillRect(x, top, 110, 288 - top);
      ctx.fillStyle = color;
      ctx.fillRect(x, top, 110, 8);
    });
    // The top-3 cars parked on their tiers. The laurel is drawn first so it sits
    // behind the winner's car, framing it instead of covering it.
    const winner = results[0];
    if (winner) drawLaurel(ctx, 535, 197, 25);
    tiers.forEach(({ x, top, rank }) => {
      const row = results[rank];
      if (!row) return;
      drawCar(x + 55, top - 8, -0.12, 0.85, LIVERIES[row.car.liveryIndex], false, false);
      text(ctx, ordinal(rank + 1), x + 55, top + 26, '800 15px ' + FONT, '#ffffff', 'center');
      text(ctx, DRIVERS[row.car.liveryIndex].short, x + 55, top + 44, '700 11px ' + FONT, '#e8e6da', 'center');
    });
    // The Harbour Lights present the podium: captain with the flag, trophy bearer.
    // At a photo finish the trophy bearer is surprised; otherwise she is confident.
    drawQueenPortrait(ctx, QUEENS[0], 196, 148, 0.8, 0);
    drawQueenPortrait(ctx, QUEENS[1], 684, 148, 0.8, 0, photoFinish ? 'surprised' : 'confident');
    // Riko Tachibana presents the results from the booth, clear of the panel on the
    // right: celebrating expression, name plate and her closing line.
    drawCommentatorPortrait(ctx, COMMENTATOR, 806, 170, 1.0, 0, 'celebrating');
    drawQueenPlate(ctx, COMMENTATOR, 866, 352, 140);
    ctx.font = '600 12px ' + FONT;
    wrapText(ctx, `"${COMMENTATOR_LINES.podium[0]}"`, 140).forEach((line, li) => {
      text(ctx, line, 866, 400 + li * 15, '600 12px ' + FONT, '#e8e6da', 'center');
    });
    // The night's race variable, as the director called it — a kicker above the
    // title, the only band on this screen that touches nothing (the queens'
    // portraits start at y 148, the title glyphs at y 62).
    const event = game.event;
    text(ctx, `${event.name} — ANNOUNCED BY RACE DIRECTOR YUKO AMAMIYA`, 480, 54, '700 12px ' + FONT, PALETTE.gold, 'center');
    let y = 300;
    for (const row of results) {
      const isPlayer = row.car === game.player;
      if (isPlayer) {
        ctx.fillStyle = 'rgba(25, 211, 255, 0.14)';
        roundRect(ctx, 200, y - 14, 560, 30, 6);
        ctx.fill();
      }
      const driver = DRIVERS[row.car.liveryIndex];
      const trait = traitOf(row.car.liveryIndex);
      const skill = skillOf(row.car.liveryIndex);
      ctx.fillStyle = LIVERIES[row.car.liveryIndex].color;
      ctx.beginPath();
      ctx.arc(228, y - 5, 7, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, ordinal(row.car.position), 252, y, '800 13px ' + FONT, '#ffffff');
      text(ctx, LIVERIES[row.car.liveryIndex].name + (isPlayer ? '  (YOU)' : ''), 306, y, '700 13px ' + FONT, isPlayer ? PALETTE.cyan : '#e8e6da');
      text(ctx, `· ${trait.name.toUpperCase()}`, 306 + ctx.measureText(LIVERIES[row.car.liveryIndex].name + (isPlayer ? '  (YOU)' : '')).width + 8, y, '600 11px ' + FONT, PALETTE.gold);
      text(ctx, (row.projected ? '~ ' : '') + formatTime(row.timeMs), 740, y, '700 13px ' + FONT, '#ffffff', 'right');
      text(ctx, `SKILL · ${skill.name.toUpperCase()}`, 306, y + 12, '600 10px ' + FONT, PALETTE.cyan);
      text(ctx, `BEST ${formatTime(row.car.bestLapMs)}`, 560, y + 12, '600 11px ' + FONT, PALETTE.muted);
      y += 24;
    }
    text(ctx, 'PRESS ENTER — BACK TO TITLE', 480, 500, '800 14px ' + FONT, PALETTE.cyan, 'center');
    // The podium crowd in front of the ceremony stage: a cheering front row with
    // flags, under the panel.
    const crowdColors = ['#f2c94c', '#ff2e88', '#19d3ff', '#eef1f5', '#a6ff00', '#ff7a00'];
    for (let i = 0; i < 48; i += 1) {
      const cx = 200 + i * 12;
      const wave = Math.sin(performance.now() / 300 + i * 0.8) * 2;
      ctx.fillStyle = crowdColors[i % crowdColors.length];
      ctx.beginPath();
      ctx.arc(cx, 522 + wave, 3, 0, Math.PI * 2);
      ctx.fill();
      if (i % 6 === 0) {
        ctx.fillStyle = crowdColors[(i + 2) % crowdColors.length];
        ctx.fillRect(cx + 3, 508 + wave, 8, 5);
      }
    }
  }

  return {
    draw(view) {
      const { game, screen, nowMs } = view;
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = PALETTE.waterDeep;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      if (screen === SCREEN_TITLE) {
        drawTitle(game, nowMs);
      } else if (screen === SCREEN_TRACKS) {
        drawTrackSelect(game, view.trackSelectIndex ?? 0, nowMs);
      } else if (screen === SCREEN_OVERVIEW) {
        drawOverview(game);
      } else if (screen === SCREEN_GRID) {
        drawGrid(game, nowMs);
      } else if (screen === SCREEN_CODEX) {
        drawCodex(game, view.codexTab ?? 0, nowMs);
      } else if (screen === SCREEN_RESULTS) {
        drawResults(game);
      } else {
        // Countdown, race and pause all show the live race scene. `view.zoom` is set by
        // staged screenshots only; live play uses the camera's speed-based zoom. The
        // chase view renders the same race from behind the car, with its own dashboard.
        // The gantry lights come from the screen and the countdown label.
        const lights = startLightsFor(screen, view.countdownText || '');
        if (game.view === VIEW_CHASE) {
          drawChaseView(game, nowMs, lights);
        } else {
          const cam = game.camera;
          drawRaceScene(game, view.zoom || cam.zoom || 0.85, cam.x, cam.y, nowMs, lights);
          drawWeatherOverlay(game, nowMs);
          drawDuskOverlay(game);
          drawHud(game);
        }
        drawCutin(game);
        drawCommentaryPanel(game, nowMs);
        if (screen === SCREEN_COUNTDOWN && view.countdownText) {
          const pop = 1 + 0.25 * Math.max(0, 1 - (view.countdownAgeMs ?? 0) / 300);
          ctx.save();
          ctx.translate(VIEW.width / 2, VIEW.height / 2 - 20);
          ctx.scale(pop, pop);
          ctx.shadowColor = view.countdownText === 'GO!' ? PALETTE.gold : PALETTE.cyan;
          ctx.shadowBlur = 30;
          text(ctx, view.countdownText, 0, 0, '800 110px ' + FONT, '#ffffff', 'center', 'middle');
          ctx.restore();
        }
        if (view.bannerText && nowMs < view.bannerUntilMs) {
          // A proper announcement panel, centred low over the road: the old
          // floating text at y 84-164 sat in the same band as the skill/item
          // toasts (y 112/132) and the ritual chips (y 156+), so at lights-out
          // the director's call, a skill banner, an item toast and a clash chip
          // piled into one unreadable stack. The panel sits at y 326-388 — clear
          // of the chips above, of Riko's panel (its quote ends at y 323), of the
          // minimap (x 746+) and of the chase car's roof (y 398+) — in both views.
          ctx.save();
          ctx.globalAlpha = 0.94;
          ctx.fillStyle = 'rgba(8, 14, 26, 0.92)';
          roundRect(ctx, 250, 326, 460, 62, 10);
          ctx.fill();
          ctx.strokeStyle = PALETTE.gold;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          if (view.bannerDirector) {
            // The race director announces the variable with her portrait chip, focused face.
            drawDirectorPortrait(ctx, DIRECTOR, 262, 334, 0.26, nowMs, 'focused');
            text(ctx, view.bannerText, 500, 358, '800 22px ' + FONT, PALETTE.gold, 'center');
            text(ctx, 'RACE CONTROL · DIR. YUKO AMAMIYA', 500, 378, '700 11px ' + FONT, PALETTE.muted, 'center');
          } else {
            drawMiniFlag(ctx, 280, 348, 7, 12, 2);
            text(ctx, view.bannerText, 510, 360, '800 24px ' + FONT, PALETTE.gold, 'center');
          }
          ctx.restore();
        }
        if (screen === SCREEN_RACE && game.player.wrongWayTime > 0.7) {
          const blink = Math.sin(nowMs / 120) > 0;
          if (blink) {
            ctx.fillStyle = 'rgba(229, 72, 77, 0.9)';
            roundRect(ctx, VIEW.width / 2 - 150, 150, 300, 52, 10);
            ctx.fill();
            text(ctx, 'WRONG WAY — TURN AROUND', VIEW.width / 2, 184, '800 20px ' + FONT, '#ffffff', 'center');
          }
        }
        if (screen === SCREEN_PAUSED) {
          ctx.fillStyle = 'rgba(5, 10, 20, 0.66)';
          ctx.fillRect(0, 0, VIEW.width, VIEW.height);
          text(ctx, 'PAUSED', VIEW.width / 2, 240, '800 52px ' + FONT, '#ffffff', 'center');
          text(ctx, 'P — RESUME      ENTER — QUIT TO TITLE', VIEW.width / 2, 286, '600 15px ' + FONT, PALETTE.muted, 'center');
        }
      }
    },
  };
}
