// Everything on screen. The static harbour — water, land, asphalt, kerbs, grandstands,
// cranes — is painted once to an offscreen canvas; each frame draws that canvas through
// the camera transform, then the cars, particles and HUD. Screens: title, track overview,
// countdown, race, pause, results.

import { CAR, GAME_TITLE, LIVERIES, PALETTE, FONT, TRACK_NAME, TOTAL_LAPS, TRACK_WIDTH, VIEW, WORLD } from './config.js';
import { formatClock, formatTime } from './race.js';
import { pointAt } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_OVERVIEW = 'overview';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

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

/** A grandstand block: base, roof and rows of crowd dots, drawn at (x, y) rotated `angle`. */
function drawGrandstand(ctx, rng, x, y, w, h, angle) {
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

export function createRenderer(canvas, track, rng) {
  const ctx = canvas.getContext('2d');
  const samples = track.samples;

  // ---- Pre-render the static harbour once -------------------------------------
  const trackCanvas = document.createElement('canvas');
  trackCanvas.width = WORLD.width;
  trackCanvas.height = WORLD.height;
  const t = trackCanvas.getContext('2d');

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
    // Start gantry posts with a gold beam across the straight.
    t.save();
    t.translate(s.x, s.y);
    t.rotate(Math.atan2(s.ty, s.tx));
    t.fillStyle = '#141821';
    t.fillRect(-6, -TRACK_WIDTH / 2 - 16, 12, 16);
    t.fillRect(-6, TRACK_WIDTH / 2, 12, 16);
    t.fillStyle = '#f2c94c';
    t.fillRect(-8, -TRACK_WIDTH / 2 - 14, 16, 8);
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
  // Grandstands along the start straight and the top straight.
  drawGrandstand(t, rng, 950, 1590, 700, 64, 0);
  drawGrandstand(t, rng, 1350, 268, 520, 56, Math.PI);
  drawGrandstand(t, rng, 2360, 700, 300, 56, Math.PI / 2);
  // Cranes and containers on the west quay.
  drawCrane(t, 330, 800, 1.15, 0.35);
  drawCrane(t, 330, 1130, 1.0, -0.3);
  drawContainers(t, 260, 1420, 0.1, rng);
  drawContainers(t, 2380, 1420, -0.15, rng);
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
  function drawCar(x, y, angle, scale, livery, boosting) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(1, 3, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#101216';
    ctx.fillRect(9, -12, 8, 4);
    ctx.fillRect(9, 8, 8, 4);
    ctx.fillRect(-15, -12, 8, 4);
    ctx.fillRect(-15, 8, 8, 4);
    // Rear wing and front wing.
    ctx.fillStyle = '#141821';
    ctx.fillRect(-20, -11, 4, 22);
    ctx.fillRect(15, -10, 3, 20);
    // Body: tapered nose, livery colour.
    ctx.beginPath();
    ctx.moveTo(-17, -9);
    ctx.lineTo(8, -9);
    ctx.lineTo(17, -6);
    ctx.lineTo(17, 6);
    ctx.lineTo(8, 9);
    ctx.lineTo(-17, 9);
    ctx.closePath();
    ctx.fillStyle = livery.color;
    ctx.fill();
    ctx.strokeStyle = shade(livery.color, 0.55);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Accent centre stripe.
    ctx.strokeStyle = livery.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(14, 0);
    ctx.stroke();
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
    ctx.arc(16, -5, 1.8, 0, Math.PI * 2);
    ctx.arc(16, 5, 1.8, 0, Math.PI * 2);
    ctx.fill();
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

  function drawRaceScene(game, zoom, camX, camY) {
    ctx.setTransform(zoom, 0, 0, zoom, VIEW.width / 2 - camX * zoom, VIEW.height / 2 - camY * zoom);
    ctx.drawImage(trackCanvas, 0, 0);
    game.particles.draw(ctx);
    const ordered = [...game.cars].sort((a, b) => (a === game.player ? 1 : 0) - (b === game.player ? 1 : 0));
    for (const car of ordered) {
      drawCar(car.x, car.y, car.angle, 1, LIVERIES[car.liveryIndex], car.boosting);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function drawOverviewBackdrop(game, dim) {
    const scale = Math.min(VIEW.width / WORLD.width, VIEW.height / WORLD.height) * 0.96;
    const ox = (VIEW.width - WORLD.width * scale) / 2;
    const oy = (VIEW.height - WORLD.height * scale) / 2;
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    ctx.drawImage(trackCanvas, 0, 0);
    for (const car of game.cars) {
      drawCar(car.x, car.y, car.angle, 1, LIVERIES[car.liveryIndex], false);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (dim > 0) {
      ctx.fillStyle = `rgba(5, 10, 20, ${dim})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
  }

  function drawHud(game) {
    const player = game.player;
    const race = game.race;
    // Top-left: position and lap.
    panel(14, 12, 172, 86);
    text(ctx, ordinal(player.position), 28, 52, '800 36px ' + FONT, '#ffffff');
    text(ctx, `/ ${game.cars.length}`, 28 + ctx.measureText(ordinal(player.position)).width + 8, 52, '600 18px ' + FONT, PALETTE.muted);
    text(ctx, player.finished ? 'FINISH' : `LAP ${Math.min(player.lapsDone + 1, TOTAL_LAPS)}/${TOTAL_LAPS}`, 28, 82, '700 17px ' + FONT, PALETTE.gold);
    // Top-centre: race clock and current lap.
    const lapMs = race.started ? race.clockMs - player.lapStartMs : 0;
    text(ctx, formatClock(race.clockMs), VIEW.width / 2, 40, '700 26px ' + FONT, '#ffffff', 'center');
    text(ctx, race.started ? `LAP TIME ${formatTime(lapMs)}` : 'READY', VIEW.width / 2, 64, '600 13px ' + FONT, PALETTE.muted, 'center');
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
    text(ctx, GAME_TITLE, VIEW.width / 2, 108, '800 64px ' + FONT, '#ffffff', 'center');
    ctx.restore();
    text(ctx, 'A NEON-DUSK HARBOUR CIRCUIT  •  3 LAPS  •  8 CARS', VIEW.width / 2, 146, '600 15px ' + FONT, PALETTE.gold, 'center');
    drawCar(VIEW.width / 2, 300, -0.12, 3.4, LIVERIES[0], false);
    text(ctx, 'DRIFT TO FILL BOOST  •  SHIFT TO SPEND IT', VIEW.width / 2, 386, '600 15px ' + FONT, '#e8e6da', 'center');
    const pulse = 0.75 + 0.25 * Math.sin(nowMs / 450);
    ctx.globalAlpha = pulse;
    text(ctx, 'PRESS ENTER OR CLICK TO RACE', VIEW.width / 2, 436, '800 22px ' + FONT, PALETTE.cyan, 'center');
    ctx.globalAlpha = 1;
    const best = game.bestLapMs;
    text(ctx, best ? `BEST LAP  ${formatTime(best)}` : 'NO LAP SET YET — BE THE FIRST', VIEW.width / 2, 472, '600 14px ' + FONT, PALETTE.muted, 'center');
    text(ctx, 'ARROWS / WASD DRIVE  •  SPACE HANDBRAKE  •  SHIFT BOOST  •  P PAUSE', VIEW.width / 2, 512, '600 12px ' + FONT, PALETTE.muted, 'center');
  }

  function drawOverview(game) {
    drawOverviewBackdrop(game, 0);
    panel(20, 16, 420, 108);
    text(ctx, TRACK_NAME.toUpperCase(), 38, 52, '800 30px ' + FONT, '#ffffff');
    text(ctx, `${GAME_TITLE}  •  ${(track.totalLength / 1000).toFixed(1)} KM  •  ${TOTAL_LAPS} LAPS  •  8 CARS`, 38, 80, '600 13px ' + FONT, PALETTE.gold);
    text(ctx, 'START ON THE SOUTH QUAY — HAIRPINS EAST AND NORTH-WEST', 38, 102, '600 12px ' + FONT, PALETTE.muted);
    panel(VIEW.width - 300, VIEW.height - 92, 280, 72);
    const best = game.bestLapMs;
    text(ctx, best ? `BEST LAP  ${formatTime(best)}` : 'BEST LAP  —', VIEW.width - 160, VIEW.height - 58, '700 16px ' + FONT, '#ffffff', 'center');
    text(ctx, 'PRESS ENTER TO START THE RACE', VIEW.width - 160, VIEW.height - 32, '700 14px ' + FONT, PALETTE.cyan, 'center');
  }

  function drawResults(game) {
    const results = game.race.results || [];
    drawRaceScene(game, 0.5, game.player.x, game.player.y);
    ctx.fillStyle = 'rgba(5, 10, 20, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const playerPos = game.player.position;
    panel(180, 36, 600, 468);
    text(ctx, 'RACE COMPLETE', 480, 86, '800 34px ' + FONT, '#ffffff', 'center');
    text(ctx, playerPos === 1 ? 'YOU WIN THE HARBOUR LOOP!' : `YOU FINISHED ${ordinal(playerPos).toUpperCase()} OF ${game.cars.length}`, 480, 118, '700 16px ' + FONT, playerPos === 1 ? PALETTE.gold : PALETTE.cyan, 'center');
    let y = 152;
    for (const row of results) {
      const isPlayer = row.car === game.player;
      if (isPlayer) {
        ctx.fillStyle = 'rgba(25, 211, 255, 0.14)';
        roundRect(ctx, 200, y - 18, 560, 30, 6);
        ctx.fill();
      }
      ctx.fillStyle = LIVERIES[row.car.liveryIndex].color;
      ctx.beginPath();
      ctx.arc(228, y - 6, 8, 0, Math.PI * 2);
      ctx.fill();
      text(ctx, ordinal(row.car.position), 252, y, '800 16px ' + FONT, '#ffffff');
      text(ctx, LIVERIES[row.car.liveryIndex].name + (isPlayer ? '  (YOU)' : ''), 306, y, '700 16px ' + FONT, isPlayer ? PALETTE.cyan : '#e8e6da');
      text(ctx, `BEST ${formatTime(row.car.bestLapMs)}`, 560, y, '600 14px ' + FONT, PALETTE.muted);
      text(ctx, (row.projected ? '~ ' : '') + formatTime(row.timeMs), 740, y, '700 16px ' + FONT, '#ffffff', 'right');
      y += 34;
    }
    text(ctx, 'PRESS ENTER — BACK TO TITLE', 480, 482, '800 16px ' + FONT, PALETTE.cyan, 'center');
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
      } else if (screen === SCREEN_RESULTS) {
        drawResults(game);
      } else {
        // Countdown, race and pause all show the live race scene. `view.zoom` is set by
        // staged screenshots only; live play always uses 0.85.
        const cam = game.camera;
        drawRaceScene(game, view.zoom || 0.85, cam.x, cam.y);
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
          text(ctx, view.bannerText, VIEW.width / 2, 120, '800 30px ' + FONT, PALETTE.gold, 'center');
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
