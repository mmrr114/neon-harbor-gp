// Everything on screen. The static harbour — water, land, asphalt, kerbs, grandstands,
// cranes, floodlights, pit buildings — is painted once to an offscreen canvas; the neon
// billboards live on a second layer of their own (see below), so they can be kept out of
// the race scene where the HUD sits over the world. Each frame draws that canvas through
// the camera transform, then the animated water shimmer and crowd wave, the cars,
// particles and HUD. Screens: title, track overview, pre-race grid, paddock codex,
// countdown, race, pause, results (podium).

import { CAR, GAME_TITLE, LIVERIES, PALETTE, FONT, TRACK_NAME, TOTAL_LAPS, TRACK_WIDTH, VIEW, WORLD } from './config.js';
import { formatClock, formatTime } from './race.js';
import { pointAt } from './track.js';
import { CIRCUIT, DIRECTOR, DRIVERS, ITEMS, LEAGUE, QUEENS, RACE_EVENTS, RESERVE_DRIVERS, TEAMS, skillOf, traitOf } from './world.js';
import { drawDirectorPortrait, drawDriverPortrait, drawLaurel, drawQueenPlate, drawQueenPortrait, drawQueenRacingPortrait } from './queens.js';
import { rainActive, windGust } from './systems.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_OVERVIEW = 'overview';
export const SCREEN_GRID = 'grid';
export const SCREEN_CODEX = 'codex';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

export const CODEX_TABS = ['TEAMS & DRIVERS', 'RACE QUEENS', 'TEAM PRESENTATION', 'TRAITS & ITEMS', 'THE CIRCUIT'];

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

/** A grandstand block: base, roof and rows of crowd dots, drawn at (x, y) rotated `angle`. */
const GRANDSTANDS = [
  { x: 950, y: 1590, w: 700, h: 64, angle: 0 },
  { x: 1350, y: 268, w: 520, h: 56, angle: Math.PI },
  { x: 2360, y: 700, w: 300, h: 56, angle: Math.PI / 2 },
];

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
  ctx.beginPath();
  ctx.moveTo(0, -70);
  ctx.lineTo(64, -96);
  ctx.moveTo(0, -70);
  ctx.lineTo(-30, -88);
  ctx.moveTo(0, -70);
  ctx.lineTo(0, -96);
  ctx.stroke();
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

export function createRenderer(canvas, track, rng) {
  const ctx = canvas.getContext('2d');
  const samples = track.samples;

  // ---- Pre-render the static harbour once -------------------------------------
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

  // Water everywhere, then the landmass, then the harbour basin cut into its west side.
  const water = t.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  water.addColorStop(0, PALETTE.water);
  water.addColorStop(1, PALETTE.waterDeep);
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
  t.fillStyle = PALETTE.land;
  roundRect(t, 140, 140, 2320, 1520, 130);
  t.fill();
  // Harbour basin: water reaching in from the west, the track's west side runs along its quay.
  t.fillStyle = PALETTE.water;
  roundRect(t, 96, 640, 320, 620, 40);
  t.fill();
  t.strokeStyle = '#3d4a68';
  t.lineWidth = 4;
  t.beginPath();
  t.moveTo(416, 650);
  t.lineTo(416, 1250);
  t.stroke();
  // Land speckle.
  t.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 500; i += 1) {
    t.fillRect(150 + rng() * 2300, 150 + rng() * 1500, 3, 3);
  }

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
  t.strokeStyle = PALETTE.runoff;
  t.lineWidth = TRACK_WIDTH + 42;
  t.stroke();
  path();
  t.strokeStyle = PALETTE.asphalt;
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
    t.strokeStyle = PALETTE.edgeLine;
    t.lineWidth = 3;
    t.globalAlpha = 0.75;
    t.stroke();
    t.globalAlpha = 1;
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
      t.strokeStyle = ((i >> 3) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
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
    // Light pod on the beam: red and amber dim, green lit for the race.
    for (const [dy, color, lit] of [[-52, '#ff2b2b', false], [0, '#ffb02e', false], [52, '#37e08b', true]]) {
      t.fillStyle = lit ? color : shade(color, 0.35);
      t.beginPath();
      t.arc(0, dy, 6.5, 0, Math.PI * 2);
      t.fill();
      if (lit) {
        t.strokeStyle = 'rgba(55, 224, 139, 0.5)';
        t.lineWidth = 3;
        t.beginPath();
        t.arc(0, dy, 10, 0, Math.PI * 2);
        t.stroke();
      }
    }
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
        t.strokeStyle = k % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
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
  // Neon billboards: event and team names around the district, on the billboard
  // layer (never drawn in the race scene — see above). The grid screen's camera
  // looks at the start straight, so none of these may sit behind the queens:
  // the event billboard lives in the central infield, NIGHTFORGE on the north-west quay.
  drawBillboard(b, 1650, 1150, 300, 46, 0, 'NEON HARBOR GP', PALETTE.cyan);
  drawBillboard(b, 2430, 700, 260, 44, Math.PI / 2, 'SCARLET UNION', '#ff2e88');
  drawBillboard(b, 900, 240, 260, 44, 0, 'VOLT FORGE', '#a6ff00');
  drawBillboard(b, 250, 500, 260, 44, Math.PI / 2, 'NIGHTFORGE', '#8b5cff');
  drawBillboard(b, 2200, 1480, 300, 44, 0, 'HARBOUR LIGHTS', PALETTE.gold);
  // Grandstands along the start straight and the top straight.
  for (const g of GRANDSTANDS) drawGrandstand(t, rng, g);
  // Cranes and containers on the west quay.
  drawCrane(t, 330, 800, 1.15, 0.35);
  drawCrane(t, 330, 1130, 1.0, -0.3);
  drawContainers(t, 260, 1420, 0.1, rng);
  drawContainers(t, 2380, 1420, -0.15, rng);
  // Pit-lane buildings in the east infield, beside the top straight's run-off.
  // (They used to stand north of the start straight, where their GARAGE labels sat
  // behind the Harbour Lights on the grid screen; the south side is taken by the
  // grandstand and would crowd the title screen's BEST LAP line.)
  {
    const teamColors = ['#19d3ff', '#ff2e88', '#a6ff00', '#8b5cff', '#ff7a00', '#ffd500'];
    for (let b = 0; b < 6; b += 1) {
      const bx = 1212 + b * 138;
      const by = 800;
      t.fillStyle = '#1b2130';
      roundRect(t, bx, by, 122, 46, 6);
      t.fill();
      t.strokeStyle = '#39415a';
      t.lineWidth = 2;
      t.stroke();
      t.fillStyle = teamColors[b];
      t.fillRect(bx, by, 122, 7);
      t.fillStyle = 'rgba(242, 201, 76, 0.75)';
      for (let wx = bx + 10; wx < bx + 112; wx += 20) {
        if (rng() < 0.6) t.fillRect(wx, by + 16, 8, 6);
      }
      t.font = `800 13px ${FONT}`;
      t.fillStyle = '#e8e6da';
      t.textAlign = 'center';
      t.textBaseline = 'middle';
      t.fillText(b === 0 ? 'PIT LANE' : `GARAGE ${b}`, bx + 61, by + 36);
    }
  }
  // Infield buildings with lit windows.
  const buildings = [
    [1050, 700, 180, 110], [1450, 800, 150, 90], [1150, 1050, 220, 120],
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
    let clear = true;
    for (let i = 0; i < samples.length; i += 4) {
      const dx = x - samples[i].x;
      const dy = y - samples[i].y;
      if (dx * dx + dy * dy < 150 * 150) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    placed += 1;
    t.fillStyle = placed % 3 === 0 ? '#2c5a3c' : '#356b46';
    t.beginPath();
    t.arc(x, y, 9 + rng() * 8, 0, Math.PI * 2);
    t.fill();
  }

  // ---- Minimap ---------------------------------------------------------------
  const miniCanvas = document.createElement('canvas');
  miniCanvas.width = 200;
  miniCanvas.height = 140;
  const m = miniCanvas.getContext('2d');
  const minX = 300;
  const minY = 300;
  const miniScale = Math.min(190 / (2350 - 300), 130 / (1500 - 300));
  const miniOX = (200 - (2350 - 300) * miniScale) / 2;
  const miniOY = (140 - (1500 - 300) * miniScale) / 2;
  const toMini = (x, y) => [miniOX + (x - minX) * miniScale, miniOY + (y - minY) * miniScale];
  m.strokeStyle = '#e8e6da';
  m.lineWidth = 3;
  m.lineJoin = 'round';
  m.beginPath();
  samples.forEach((s, i) => {
    const [mx, my] = toMini(s.x, s.y);
    if (i === 0) m.moveTo(mx, my);
    else m.lineTo(mx, my);
  });
  m.closePath();
  m.stroke();
  {
    const [sx, sy] = toMini(samples[0].x, samples[0].y);
    m.fillStyle = PALETTE.gold;
    m.fillRect(sx - 3, sy - 3, 6, 6);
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

  function drawCar(x, y, angle, scale, livery, boosting, braking) {
    const style = BODY_STYLES[Math.max(0, LIVERIES.indexOf(livery)) % 4];
    const nose = style.nose;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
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
    // Wheels.
    ctx.fillStyle = '#101216';
    ctx.fillRect(9, -12, 8, 4);
    ctx.fillRect(9, 8, 8, 4);
    ctx.fillRect(-15, -12, 8, 4);
    ctx.fillRect(-15, 8, 8, 4);
    // Rear wing and front wing.
    ctx.fillStyle = '#141821';
    ctx.fillRect(-20, -style.wing / 2, 4, style.wing);
    ctx.fillRect(15, -10, 3, 20);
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
    // Body: tapered nose, livery colour.
    ctx.beginPath();
    ctx.moveTo(-17, -9);
    ctx.lineTo(8, -9);
    ctx.lineTo(nose, -6);
    ctx.lineTo(nose, 6);
    ctx.lineTo(8, 9);
    ctx.lineTo(-17, 9);
    ctx.closePath();
    ctx.fillStyle = livery.color;
    ctx.fill();
    ctx.strokeStyle = shade(livery.color, 0.55);
    ctx.lineWidth = 1.5;
    ctx.stroke();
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
  function drawWaterShimmer(nowMs) {
    ctx.strokeStyle = 'rgba(140, 190, 255, 0.16)';
    ctx.lineWidth = 2;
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
  function drawCrowdWave(nowMs) {
    const crowd = ['#f2c94c', '#ff2e88', '#19d3ff', '#eef1f5', '#a6ff00', '#ff7a00'];
    for (const g of GRANDSTANDS) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      const cols = Math.floor(g.w / 18);
      const rows = Math.floor((g.h - 16) / 14);
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const wave = Math.sin(nowMs / 320 + c * 0.8 + r * 1.7) * 2;
          ctx.fillStyle = crowd[(c * 3 + r * 7) % crowd.length];
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.arc(-g.w / 2 + 15 + c * 18, -g.h / 2 + 22 + r * 14 + wave, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawRaceScene(game, zoom, camX, camY, nowMs = 0) {
    // No billboards here: the race HUD sits over the world, and a billboard would
    // drift under a HUD panel or the minimap as the camera follows the cars.
    ctx.setTransform(zoom, 0, 0, zoom, VIEW.width / 2 - camX * zoom, VIEW.height / 2 - camY * zoom);
    ctx.drawImage(trackCanvas, 0, 0);
    drawWaterShimmer(nowMs);
    drawCrowdWave(nowMs);
    // Item boxes: glowing crates on the racing line (inactive ones are respawning).
    if (game.systems) {
      for (const box of game.systems.boxes) {
        if (!box.active) continue;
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
    game.particles.draw(ctx);
    const ordered = [...game.cars].sort((a, b) => (a === game.player ? 1 : 0) - (b === game.player ? 1 : 0));
    for (const car of ordered) {
      drawCar(car.x, car.y, car.angle, 1, LIVERIES[car.liveryIndex], car.boosting, car.braking);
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
    const scale = Math.min(VIEW.width / WORLD.width, VIEW.height / WORLD.height) * 0.96;
    const ox = (VIEW.width - WORLD.width * scale) / 2;
    const oy = (VIEW.height - WORLD.height * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    ctx.drawImage(trackCanvas, 0, 0);
    ctx.drawImage(billboardCanvas, 0, 0);
    for (const car of game.cars) {
      drawCar(car.x, car.y, car.angle, 1, LIVERIES[car.liveryIndex], false, false);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (dim > 0) {
      ctx.fillStyle = `rgba(5, 10, 20, ${dim})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  /** Dusk light over a race view: indigo from the top, a warm glow along the bottom. */
  function drawDuskOverlay() {
    const top = ctx.createLinearGradient(0, 0, 0, 140);
    top.addColorStop(0, 'rgba(24, 16, 64, 0.20)');
    top.addColorStop(1, 'rgba(24, 16, 64, 0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, VIEW.width, 140);
    const bottom = ctx.createLinearGradient(0, VIEW.height - 110, 0, VIEW.height);
    bottom.addColorStop(0, 'rgba(255, 122, 0, 0)');
    bottom.addColorStop(1, 'rgba(255, 122, 0, 0.07)');
    ctx.fillStyle = bottom;
    ctx.fillRect(0, VIEW.height - 110, VIEW.width, 110);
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
    // Top-right: speed and boost.
    panel(VIEW.width - 186, 12, 172, 86);
    text(ctx, String(player.speedKmh), VIEW.width - 28, 52, '800 36px ' + FONT, '#ffffff', 'right');
    text(ctx, 'km/h', VIEW.width - 28 - ctx.measureText(String(player.speedKmh)).width - 10, 50, '600 15px ' + FONT, PALETTE.muted, 'right');
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(ctx, VIEW.width - 172, 66, 144, 10, 5);
    ctx.fill();
    const boostW = 144 * player.boost;
    ctx.fillStyle = player.boost > 0.25 ? PALETTE.cyan : '#5a6a80';
    if (boostW > 2) {
      roundRect(ctx, VIEW.width - 172, 66, boostW, 10, 5);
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
    // Bottom-left: last and best lap.
    const last = player.lapTimesMs.length > 0 ? player.lapTimesMs[player.lapTimesMs.length - 1] : 0;
    const best = player.bestLapMs || game.bestLapMs;
    text(ctx, `LAST ${formatTime(last)}    BEST ${formatTime(best)}`, 16, VIEW.height - 16, '600 14px ' + FONT, '#e8e6da');
    // Bottom-right: minimap with car dots.
    ctx.drawImage(miniCanvas, VIEW.width - 214, VIEW.height - 154);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(VIEW.width - 214.5, VIEW.height - 154.5, 200, 140);
    for (const car of game.cars) {
      const [mx, my] = toMini(car.x, car.y);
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
  }

  function drawTitle(game, nowMs) {
    drawOverviewBackdrop(game, 0.55);
    ctx.save();
    ctx.shadowColor = PALETTE.cyan;
    ctx.shadowBlur = 26;
    text(ctx, GAME_TITLE, VIEW.width / 2, 100, '800 64px ' + FONT, '#ffffff', 'center');
    ctx.restore();
    text(ctx, 'A NEON-DUSK HARBOUR CIRCUIT  •  3 LAPS  •  8 CARS', VIEW.width / 2, 138, '600 15px ' + FONT, PALETTE.gold, 'center');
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
    text(ctx, 'ARROWS / WASD DRIVE  •  SPACE HANDBRAKE  •  SHIFT BOOST  •  F SKILL  •  E ITEM  •  P PAUSE', VIEW.width / 2, 512, '600 12px ' + FONT, PALETTE.muted, 'center');
    text(ctx, 'PRESS C — PADDOCK CODEX  •  TEAMS, DRIVERS & THE HARBOUR LIGHTS', VIEW.width / 2, 530, '600 12px ' + FONT, PALETTE.gold, 'center');
  }

  function drawOverview(game) {
    drawOverviewBackdrop(game, 0);
    panel(20, 16, 460, 128);
    text(ctx, TRACK_NAME.toUpperCase(), 38, 52, '800 30px ' + FONT, '#ffffff');
    text(ctx, `${GAME_TITLE}  •  ${(track.totalLength / 1000).toFixed(1)} KM  •  ${TOTAL_LAPS} LAPS  •  8 CARS`, 38, 80, '600 13px ' + FONT, PALETTE.gold);
    text(ctx, 'START ON THE SOUTH QUAY — HAIRPINS EAST AND NORTH-WEST', 38, 102, '600 12px ' + FONT, PALETTE.muted);
    text(ctx, `${LEAGUE.name.toUpperCase()}  •  ${LEAGUE.season.toUpperCase()} — SHOWCASE NIGHT ROUND`, 38, 124, '600 12px ' + FONT, PALETTE.cyan);
    panel(VIEW.width - 300, VIEW.height - 92, 280, 72);
    const best = game.bestLapMs;
    text(ctx, best ? `BEST LAP  ${formatTime(best)}` : 'BEST LAP  —', VIEW.width - 160, VIEW.height - 58, '700 16px ' + FONT, '#ffffff', 'center');
    text(ctx, 'PRESS ENTER — SEE THE GRID', VIEW.width - 160, VIEW.height - 32, '700 14px ' + FONT, PALETTE.cyan, 'center');
  }

  /** The pre-race grid: the 8 cars on their slots, the four Harbour Lights lining
   * the grid with name plates, and the start lights waiting overhead. */
  function drawGrid(game, nowMs) {
    const camX = 800;
    const camY = 1400;
    const zoom = 0.72;
    ctx.setTransform(zoom, 0, 0, zoom, VIEW.width / 2 - camX * zoom, VIEW.height / 2 - camY * zoom);
    ctx.drawImage(trackCanvas, 0, 0);
    ctx.drawImage(billboardCanvas, 0, 0);
    drawWaterShimmer(nowMs);
    const ordered = [...game.cars].sort((a, b) => (a === game.player ? 1 : 0) - (b === game.player ? 1 : 0));
    for (const car of ordered) {
      drawCar(car.x, car.y, car.angle, 1, LIVERIES[car.liveryIndex], false, false);
    }
    // The Harbour Lights stand on the kerb edge north of the grid, feet at y 1330.
    // Spaced 200 px apart so portraits and name plates never overlap.
    const queenX = [560, 760, 960, 1160];
    queenX.forEach((qx, i) => {
      drawQueenPortrait(ctx, QUEENS[i], qx - 69, 1129, 1.15, nowMs);
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Name plates in screen space, projected from the queens' world positions.
    const toScreen = (wx, wy) => [(wx - camX) * zoom + VIEW.width / 2, (wy - camY) * zoom + VIEW.height / 2];
    queenX.forEach((qx, i) => {
      const [sx, sy] = toScreen(qx, 1345);
      drawQueenPlate(ctx, QUEENS[i], sx, sy, 140);
    });
    // Header; the start lights live on the countdown screen, so the grid stays clean.
    panel(VIEW.width / 2 - 210, 8, 420, 60);
    text(ctx, 'THE GRID', VIEW.width / 2, 36, '800 26px ' + FONT, '#ffffff', 'center');
    text(ctx, 'HARBOUR LOOP  •  8 CARS  •  3 LAPS', VIEW.width / 2, 60, '600 13px ' + FONT, PALETTE.gold, 'center');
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
    CODEX_TABS.forEach((label, i) => {
      const tx = 20 + i * 184;
      ctx.fillStyle = i === tab ? 'rgba(242, 201, 76, 0.18)' : PALETTE.panel;
      roundRect(ctx, tx, 88, 176, 36, 8);
      ctx.fill();
      if (i === tab) {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      text(ctx, `${i + 1} · ${label}`, tx + 88, 112, '700 13px ' + FONT, i === tab ? PALETTE.gold : '#e8e6da', 'center');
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
          text(ctx, `TRAIT · ${trait.name.toUpperCase()}`, cx + 36, dy + 14, '700 11px ' + FONT, PALETTE.cyan);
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
    } else {
      // The circuit: history on the left, corners and stats on the right.
      text(ctx, 'THE CIRCUIT', 40, 168, '800 18px ' + FONT, '#ffffff');
      ctx.font = '600 13px ' + FONT;
      let ly = 192;
      for (const para of CIRCUIT.history) {
        for (const line of wrapText(ctx, para, 500)) {
          text(ctx, line, 40, ly, '600 13px ' + FONT, '#e8e6da');
          ly += 18;
        }
        ly += 10;
      }
      text(ctx, `${CIRCUIT.name.toUpperCase()}  •  ${CIRCUIT.lengthKm} KM  •  ${CIRCUIT.laps} LAPS  •  8 CARS`, 40, ly + 8, '700 13px ' + FONT, PALETTE.gold);
      text(ctx, 'CORNERS', 580, 168, '800 18px ' + FONT, '#ffffff');
      let cy = 192;
      for (const corner of CIRCUIT.corners) {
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
    panel(180, 36, 600, 468);
    text(ctx, 'RACE COMPLETE', 480, 86, '800 34px ' + FONT, '#ffffff', 'center');
    text(ctx, playerPos === 1 ? 'YOU WIN THE HARBOUR LOOP!' : `YOU FINISHED ${ordinal(playerPos).toUpperCase()} OF ${game.cars.length}`, 480, 118, '700 16px ' + FONT, playerPos === 1 ? PALETTE.gold : PALETTE.cyan, 'center');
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
    drawQueenPortrait(ctx, QUEENS[0], 196, 148, 0.8, 0);
    drawQueenPortrait(ctx, QUEENS[1], 684, 148, 0.8, 0);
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
  }

  return {
    draw(view) {
      const { game, screen, nowMs } = view;
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = PALETTE.waterDeep;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      if (screen === SCREEN_TITLE) {
        drawTitle(game, nowMs);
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
        // staged screenshots only; live play uses the camera's speed-based zoom.
        const cam = game.camera;
        drawRaceScene(game, view.zoom || cam.zoom || 0.85, cam.x, cam.y, nowMs);
        drawWeatherOverlay(game, nowMs);
        drawDuskOverlay();
        drawHud(game);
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
          ctx.save();
          ctx.globalAlpha = 0.9;
          if (view.bannerDirector) {
            // The race director announces the variable with her portrait chip.
            drawDirectorPortrait(ctx, DIRECTOR, VIEW.width / 2 - 245, 84, 0.26, nowMs);
            text(ctx, view.bannerText, VIEW.width / 2 + 10, 140, '800 28px ' + FONT, PALETTE.gold, 'center');
            text(ctx, 'RACE CONTROL · DIR. YUKO AMAMIYA', VIEW.width / 2 + 10, 164, '700 12px ' + FONT, PALETTE.muted, 'center');
          } else {
            drawMiniFlag(ctx, VIEW.width / 2 - 100, 88, 10, 20, 2);
            text(ctx, view.bannerText, VIEW.width / 2, 140, '800 30px ' + FONT, PALETTE.gold, 'center');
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
