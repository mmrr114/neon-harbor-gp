// Code-drawn portraits for the Harbour Lights race queens. One parametric painter in
// the cel-shaded style family of premium 2D game portraits: facial planes, layered hair
// strands, gradient eyes with catchlights, and a signature accessory per queen. Every
// portrait is ceremony wear — glamorous racing-team dresses and jackets, fully covering
// and elegant — and every queen is an adult (see world.js). Portraits are drawn in a
// 120x175 local box, scaled by the caller; (x, y) is the top-left of the box.

import { FONT } from './config.js';

const SKIN = '#f6d7bd';
const SKIN_SHADOW = '#dfb08a';
const SKIN_LIGHT = '#fdeeda';
const LINE = '#2a2118';

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function strand(ctx, points, color) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** A laurel wreath arc (used on Noa's portrait and over the podium winner). */
export function drawLaurel(ctx, x, y, r, color = '#4d9b57') {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  for (let i = 0; i <= 10; i += 1) {
    const a = Math.PI + (i / 10) * Math.PI;
    const lx = Math.cos(a) * r;
    const ly = Math.sin(a) * r * 0.8;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(a + Math.PI / 3);
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** One eye: white, gradient iris, pupil, catchlight, upper lash and brow. */
function drawEye(ctx, queen, x, y, flip) {
  // White.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(x, y, 7.5, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Iris with a vertical gradient and a darker rim.
  const g = ctx.createLinearGradient(x, y - 6, x, y + 6);
  g.addColorStop(0, queen.eye);
  g.addColorStop(1, '#1a2030');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y + 0.5, 5.2, 0, Math.PI * 2);
  ctx.fill();
  // Pupil and catchlights.
  ctx.fillStyle = '#101018';
  ctx.beginPath();
  ctx.arc(x, y + 0.5, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x - 1.8, y - 2.4, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 2, y + 2.4, 0.9, 0, Math.PI * 2);
  ctx.fill();
  // Upper lash: a thick dark arc with a flick at the outer corner.
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(x, y - 0.5, 8, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + (flip ? 7 : -7), y - 5);
  ctx.lineTo(x + (flip ? 11 : -11), y - 7.5);
  ctx.stroke();
  // Brow.
  ctx.strokeStyle = queen.hairDark;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 13);
  ctx.quadraticCurveTo(x, y - 16.5, x + 7, y - 12.5);
  ctx.stroke();
}

function drawAccessory(ctx, queen) {
  if (queen.accessory === 'flag') {
    // A small chequered flag on a pole, held up at the queen's right.
    ctx.strokeStyle = '#3a2f22';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(104, 128);
    ctx.lineTo(104, 22);
    ctx.stroke();
    ctx.fillStyle = '#f2c94c';
    ctx.beginPath();
    ctx.arc(104, 20, 3, 0, Math.PI * 2);
    ctx.fill();
    const cols = 4;
    const rows = 3;
    const cw = 9;
    const ch = 7;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#14161c' : '#f5f2e8';
        ctx.fillRect(104 + c * cw, 26 + r * ch, cw, ch);
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(104, 26, cols * cw, rows * ch);
  } else if (queen.accessory === 'trophy') {
    // A small gold trophy cup held at the queen's right side.
    const tx = 102;
    const ty = 118;
    ctx.fillStyle = '#f2c94c';
    ctx.strokeStyle = '#8a6d1d';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tx - 11, ty - 14);
    ctx.quadraticCurveTo(tx - 11, ty + 2, tx, ty + 4);
    ctx.quadraticCurveTo(tx + 11, ty + 2, tx + 11, ty - 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe98a';
    ctx.fillRect(tx - 8, ty - 13, 4, 12);
    ctx.strokeStyle = '#8a6d1d';
    ctx.beginPath();
    ctx.arc(tx - 12, ty - 8, 5, Math.PI * 0.4, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx + 12, ty - 8, 5, Math.PI * -0.5, Math.PI * 0.6);
    ctx.stroke();
    ctx.fillStyle = '#f2c94c';
    ctx.fillRect(tx - 2, ty + 4, 4, 8);
    ctx.fillRect(tx - 9, ty + 12, 18, 4);
  } else if (queen.accessory === 'wreath') {
    drawLaurel(ctx, 60, 34, 26);
  } else if (queen.accessory === 'parasol') {
    // A lace parasol held up at the queen's right: scalloped canopy, ribs, slim handle.
    const px = 100;
    const py = 52;
    ctx.strokeStyle = '#3a2f22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - 4, 132);
    ctx.lineTo(px + 2, py - 26);
    ctx.stroke();
    ctx.fillStyle = '#fdf6ee';
    ctx.beginPath();
    ctx.moveTo(px - 34, py);
    ctx.quadraticCurveTo(px, py - 40, px + 34, py);
    for (let i = 0; i < 5; i += 1) {
      const ax = px + 34 - i * 13.6;
      ctx.quadraticCurveTo(ax - 4, py + 7, ax - 13.6, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = queen.outfitDark;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90,60,120,0.5)';
    ctx.lineWidth = 1;
    for (const dx of [-22, -11, 0, 11, 22]) {
      ctx.beginPath();
      ctx.moveTo(px, py - 30);
      ctx.lineTo(px + dx, py - 1);
      ctx.stroke();
    }
    ctx.fillStyle = queen.outfit;
    ctx.beginPath();
    ctx.arc(px, py - 30, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBackHair(ctx, queen) {
  const { hair, hairDark, hairStyle } = queen;
  ctx.fillStyle = hair;
  if (hairStyle === 'bob') {
    // Chin-length bob with a slight outward flip.
    ctx.beginPath();
    ctx.moveTo(60, 4);
    ctx.bezierCurveTo(28, 4, 20, 30, 22, 62);
    ctx.bezierCurveTo(23, 88, 26, 100, 30, 106);
    ctx.lineTo(38, 100);
    ctx.bezierCurveTo(34, 84, 34, 60, 36, 44);
    ctx.lineTo(84, 44);
    ctx.bezierCurveTo(86, 60, 86, 84, 82, 100);
    ctx.lineTo(90, 106);
    ctx.bezierCurveTo(94, 100, 97, 88, 98, 62);
    ctx.bezierCurveTo(100, 30, 92, 4, 60, 4);
    ctx.closePath();
    ctx.fill();
  } else if (hairStyle === 'curls') {
    // Rings of curls falling to the shoulders.
    ctx.beginPath();
    ctx.moveTo(60, 4);
    ctx.bezierCurveTo(26, 4, 18, 34, 20, 70);
    ctx.lineTo(100, 70);
    ctx.bezierCurveTo(102, 34, 94, 4, 60, 4);
    ctx.closePath();
    ctx.fill();
    for (const [cx, cy, r] of [[26, 78, 12], [40, 92, 12], [58, 100, 12], [76, 98, 12], [92, 84, 12], [30, 108, 10], [88, 112, 10]]) {
      ctx.fillStyle = (cx + cy) % 2 === 0 ? hair : hairDark;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Long or wavy: a full fall past the shoulders, wavy edge for 'wavy'.
    ctx.beginPath();
    ctx.moveTo(60, 4);
    ctx.bezierCurveTo(26, 4, 18, 32, 20, 66);
    if (hairStyle === 'wavy') {
      ctx.bezierCurveTo(16, 96, 26, 118, 20, 142);
      ctx.bezierCurveTo(18, 156, 26, 164, 34, 168);
      ctx.lineTo(86, 168);
      ctx.bezierCurveTo(94, 164, 102, 156, 100, 142);
      ctx.bezierCurveTo(94, 118, 104, 96, 100, 66);
    } else {
      ctx.bezierCurveTo(22, 110, 22, 140, 28, 166);
      ctx.lineTo(92, 166);
      ctx.bezierCurveTo(98, 140, 98, 110, 100, 66);
    }
    ctx.bezierCurveTo(102, 32, 94, 4, 60, 4);
    ctx.closePath();
    ctx.fill();
    // A darker under-layer strand on each side for depth.
    ctx.fillStyle = hairDark;
    ctx.globalAlpha = 0.45;
    strand(ctx, [[24, 60], [30, 60], [30, 160], [22, 158]], hairDark);
    strand(ctx, [[96, 60], [90, 60], [90, 160], [98, 158]], hairDark);
    ctx.globalAlpha = 1;
  }
  // Rim light on the hair's outer edge.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(28, 22);
  ctx.quadraticCurveTo(40, 8, 60, 6);
  ctx.stroke();
}

/** Draw one queen's portrait. (x, y) is the top-left of the 120x175 box; scale scales it. */
export function drawQueenPortrait(ctx, queen, x, y, scale = 1, timeMs = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // A whisper of sway so a live screen breathes; staged shots move by a pixel at most.
  const sway = Math.sin(timeMs / 900 + queen.name.length) * 1.2;
  ctx.translate(sway, 0);

  drawBackHair(ctx, queen);

  // Neck and shoulders: ceremony dress/jacket in the event colours, white collar,
  // gold trim and a gem brooch — fully covering, elegant.
  ctx.fillStyle = SKIN;
  ctx.fillRect(52, 74, 16, 30);
  ctx.fillStyle = SKIN_SHADOW;
  ctx.fillRect(52, 74, 16, 6);
  ctx.fillStyle = queen.outfitDark;
  ctx.beginPath();
  ctx.moveTo(60, 96);
  ctx.bezierCurveTo(30, 100, 12, 116, 6, 148);
  ctx.lineTo(2, 175);
  ctx.lineTo(118, 175);
  ctx.lineTo(114, 148);
  ctx.bezierCurveTo(108, 116, 90, 100, 60, 96);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = queen.outfit;
  ctx.beginPath();
  ctx.moveTo(60, 98);
  ctx.bezierCurveTo(34, 102, 18, 118, 12, 146);
  ctx.lineTo(9, 175);
  ctx.lineTo(111, 175);
  ctx.lineTo(108, 146);
  ctx.bezierCurveTo(102, 118, 86, 102, 60, 98);
  ctx.closePath();
  ctx.fill();
  // Gold trim down the centre and a gem brooch at the collar.
  ctx.strokeStyle = '#f2c94c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 108);
  ctx.lineTo(60, 175);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(48, 100);
  ctx.lineTo(60, 110);
  ctx.lineTo(72, 100);
  ctx.lineTo(60, 94);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = queen.outfitDark;
  ctx.beginPath();
  ctx.moveTo(60, 104);
  ctx.lineTo(66, 110);
  ctx.lineTo(60, 116);
  ctx.lineTo(54, 110);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(58.5, 108.5, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Face: tapered jaw, cheek planes, a light plane down the centre.
  const face = ctx.createLinearGradient(36, 20, 84, 20);
  face.addColorStop(0, SKIN_SHADOW);
  face.addColorStop(0.22, SKIN);
  face.addColorStop(0.75, SKIN);
  face.addColorStop(1, SKIN_SHADOW);
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.moveTo(60, 14);
  ctx.bezierCurveTo(38, 14, 34, 34, 36, 52);
  ctx.bezierCurveTo(38, 70, 48, 82, 60, 84);
  ctx.bezierCurveTo(72, 82, 82, 70, 84, 52);
  ctx.bezierCurveTo(86, 34, 82, 14, 60, 14);
  ctx.closePath();
  ctx.fill();
  // Cel cheek planes and blush.
  ctx.fillStyle = 'rgba(224, 150, 110, 0.35)';
  ctx.beginPath();
  ctx.moveTo(38, 56);
  ctx.quadraticCurveTo(44, 66, 50, 64);
  ctx.quadraticCurveTo(44, 60, 38, 56);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(82, 56);
  ctx.quadraticCurveTo(76, 66, 70, 64);
  ctx.quadraticCurveTo(76, 60, 82, 56);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = SKIN_LIGHT;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(58, 22);
  ctx.lineTo(62, 22);
  ctx.lineTo(61, 58);
  ctx.lineTo(59, 58);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Bangs: layered strands across the forehead, style by hairStyle.
  ctx.fillStyle = queen.hair;
  if (queen.hairStyle === 'bob') {
    ctx.beginPath();
    ctx.moveTo(35, 46);
    ctx.quadraticCurveTo(36, 16, 60, 13);
    ctx.quadraticCurveTo(84, 16, 85, 46);
    ctx.lineTo(78, 40);
    ctx.lineTo(70, 47);
    ctx.lineTo(60, 39);
    ctx.lineTo(50, 47);
    ctx.lineTo(42, 40);
    ctx.closePath();
    ctx.fill();
  } else if (queen.hairStyle === 'curls') {
    for (const [cx, cy, r] of [[40, 34, 9], [52, 28, 10], [66, 28, 10], [78, 34, 9]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Centre-parted sweep: two long side sweeps and a middle strand.
    ctx.beginPath();
    ctx.moveTo(35, 50);
    ctx.quadraticCurveTo(34, 16, 58, 13);
    ctx.quadraticCurveTo(62, 22, 60, 40);
    ctx.quadraticCurveTo(52, 46, 44, 52);
    ctx.quadraticCurveTo(38, 52, 35, 50);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(85, 50);
    ctx.quadraticCurveTo(86, 16, 62, 13);
    ctx.quadraticCurveTo(58, 22, 60, 40);
    ctx.quadraticCurveTo(68, 46, 76, 52);
    ctx.quadraticCurveTo(82, 52, 85, 50);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(60, 14);
    ctx.quadraticCurveTo(66, 26, 62, 42);
    ctx.quadraticCurveTo(60, 46, 58, 42);
    ctx.quadraticCurveTo(55, 26, 60, 14);
    ctx.closePath();
    ctx.fill();
  }
  // Side strands framing the face, in front of the shoulders.
  ctx.fillStyle = queen.hair;
  strand(ctx, [[34, 40], [42, 40], [40, 96], [32, 92]], queen.hair);
  strand(ctx, [[86, 40], [78, 40], [80, 96], [88, 92]], queen.hair);
  if (queen.hairStyle === 'long' || queen.hairStyle === 'wavy') {
    strand(ctx, [[38, 96], [44, 96], [46, 140], [38, 138]], queen.hairDark);
    strand(ctx, [[82, 96], [76, 96], [74, 140], [82, 138]], queen.hairDark);
  }

  // Features.
  drawEye(ctx, queen, 46, 54, false);
  drawEye(ctx, queen, 74, 54, true);
  // Nose: a single soft shadow stroke.
  ctx.strokeStyle = 'rgba(180,120,80,0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(60, 58);
  ctx.quadraticCurveTo(62, 64, 59, 66);
  ctx.stroke();
  // Lips: a small composed smile.
  ctx.fillStyle = '#c65a6a';
  ctx.beginPath();
  ctx.moveTo(52, 71);
  ctx.quadraticCurveTo(60, 77, 68, 71);
  ctx.quadraticCurveTo(60, 74, 52, 71);
  ctx.closePath();
  ctx.fill();

  drawAccessory(ctx, queen);
  ctx.restore();
}

/** A name plate under a portrait: dark chip, name in white, role in gold. */
export function drawQueenPlate(ctx, queen, x, y, w, align = 'center') {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 26, 0.82)';
  const h = 34;
  const px = align === 'center' ? x - w / 2 : x;
  const r = 6;
  ctx.beginPath();
  ctx.moveTo(px + r, y);
  ctx.arcTo(px + w, y, px + w, y + h, r);
  ctx.arcTo(px + w, y + h, px, y + h, r);
  ctx.arcTo(px, y + h, px, y, r);
  ctx.arcTo(px, y, px + w, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = queen.outfit;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 13px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(queen.name.toUpperCase(), px + w / 2, y + 12);
  ctx.font = `600 10px ${FONT}`;
  ctx.fillStyle = '#f2c94c';
  ctx.fillText(queen.role.toUpperCase(), px + w / 2, y + 25);
  ctx.restore();
}
