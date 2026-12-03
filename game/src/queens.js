// Code-drawn portraits for the Harbour Lights race queens, the eight drivers, the
// race director and the live commentator. One parametric painter in the cel-shaded
// style family of premium 2D game portraits: facial planes, layered hair strands
// with shine bands, three-tone gradient eyes with twin catchlights and lashes, lip
// gradient, collarbone and neck shading, rim light. Every portrait is ceremony wear,
// racing gear, race-control uniform or broadcast wear — glamorous motorsport/event
// wear, fully covering and elegant — and every person is an adult (see world.js).
// Portraits are drawn in a 120x175 local box, scaled by the caller; (x, y) is the
// top-left of the box.
//
// `spec` is { name, hair, hairDark, hairStyle, eye, outfit, outfitDark, accessory }.
// `opts.outfit` picks the torso: 'ceremony' (dress/jacket), 'racing' (full-coverage
// team overalls + cap), 'control' (race-control blazer + headset), 'broadcast'
// (commentator jacket + stand mic).

import { FONT } from './config.js';

const SKIN = '#f6d7bd';
const SKIN_SHADOW = '#dfb08a';
const SKIN_LIGHT = '#fdeeda';
const LINE = '#2a2118';

function shade(hex, f) {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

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

/** One eye: white, three-tone gradient iris, pupil, twin catchlights, lashes, brow.
 * `expression` moves the brow and the eye: focused lowers the brow, frustrated angles
 * it down toward the nose, surprised raises it and widens the eye, excited widens it
 * further, and celebrating closes it into a happy arc. */
function drawEye(ctx, spec, x, y, flip, expression = 'confident') {
  if (expression === 'celebrating') {
    // Happy closed eyes: a thick upward arc, brows raised high.
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(x, y + 2, 7, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.strokeStyle = spec.hairDark;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 17);
    ctx.quadraticCurveTo(x, y - 20, x + 7, y - 16.5);
    ctx.stroke();
    return;
  }
  // White — taller when surprised or excited.
  const eyeRy = (expression === 'surprised' || expression === 'excited') ? 10 : 8.5;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(x, y, 7.5, eyeRy, 0, 0, Math.PI * 2);
  ctx.fill();
  // Iris: light at the top, the eye colour mid-way, dark at the rim.
  const g = ctx.createLinearGradient(x, y - 6, x, y + 6);
  g.addColorStop(0, shade(spec.eye, 1.55));
  g.addColorStop(0.55, spec.eye);
  g.addColorStop(1, '#1a2030');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y + 0.5, 5.2, 0, Math.PI * 2);
  ctx.fill();
  // Pupil and twin catchlights.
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
  // Upper lash: a thick dark arc with a flick at the outer corner; a fine lower lash.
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
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(42, 33, 24, 0.55)';
  ctx.beginPath();
  ctx.arc(x, y + 1, 7.5, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  // Brow: a gentle arc when confident; lowered and straight when focused; angled
  // down toward the nose when frustrated; raised high when surprised. The inner end
  // is the side toward the nose: +x for the left eye, -x for the right eye.
  ctx.strokeStyle = spec.hairDark;
  ctx.lineWidth = 2.2;
  const innerX = flip ? x - 7 : x + 7;
  const outerX = flip ? x + 7 : x - 7;
  if (expression === 'frustrated') {
    ctx.beginPath();
    ctx.moveTo(outerX, y - 12);
    ctx.lineTo(innerX, y - 8.5);
    ctx.stroke();
  } else if (expression === 'focused') {
    ctx.beginPath();
    ctx.moveTo(outerX, y - 12.5);
    ctx.lineTo(innerX, y - 11.5);
    ctx.stroke();
  } else if (expression === 'surprised' || expression === 'excited') {
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 17);
    ctx.quadraticCurveTo(x, y - 20, x + 7, y - 16.5);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 13);
    ctx.quadraticCurveTo(x, y - 16.5, x + 7, y - 12.5);
    ctx.stroke();
  }
}

function drawAccessory(ctx, spec) {
  if (spec.accessory === 'flag') {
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
  } else if (spec.accessory === 'trophy') {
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
  } else if (spec.accessory === 'wreath') {
    drawLaurel(ctx, 60, 34, 26);
  } else if (spec.accessory === 'parasol') {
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
    ctx.strokeStyle = spec.outfitDark;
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
    ctx.fillStyle = spec.outfit;
    ctx.beginPath();
    ctx.arc(px, py - 30, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (spec.accessory === 'helmet') {
    // A race helmet carried under the arm, at the portrait's right side.
    const hx = 97;
    const hy = 150;
    ctx.fillStyle = spec.outfit;
    ctx.beginPath();
    ctx.arc(hx, hy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(spec.outfit, 0.55);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#16202e';
    ctx.beginPath();
    ctx.moveTo(hx - 11, hy - 4);
    ctx.quadraticCurveTo(hx + 2, hy - 8, hx + 12, hy - 2);
    ctx.lineTo(hx + 12, hy + 4);
    ctx.quadraticCurveTo(hx, hy, hx - 11, hy + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(159, 216, 255, 0.7)';
    ctx.fillRect(hx - 6, hy - 4, 14, 3);
    ctx.strokeStyle = '#f2c94c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hx - 2, hy - 12);
    ctx.quadraticCurveTo(hx + 4, hy, hx - 2, hy + 12);
    ctx.stroke();
  } else if (spec.accessory === 'headset') {
    // A race-control headset: band over the hair, ear cups at both ears.
    ctx.strokeStyle = '#101827';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(60, 40, 26, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = '#101827';
    ellipse(ctx, 35, 56, 5, 7);
    ellipse(ctx, 85, 56, 5, 7);
    ctx.fillStyle = '#f2c94c';
    ctx.beginPath();
    ctx.arc(35, 56, 2, 0, Math.PI * 2);
    ctx.arc(85, 56, 2, 0, Math.PI * 2);
    ctx.fill();
    // Boom mic to the mouth.
    ctx.strokeStyle = '#101827';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(85, 60);
    ctx.quadraticCurveTo(84, 70, 74, 72);
    ctx.stroke();
  } else if (spec.accessory === 'mic') {
    // A broadcast microphone on a slim stand, held up at the commentator's right,
    // with a glowing ON AIR ring — the booth's signature prop.
    ctx.strokeStyle = '#3a2f22';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(104, 132);
    ctx.lineTo(100, 66);
    ctx.stroke();
    ctx.fillStyle = '#14161c';
    ctx.beginPath();
    ctx.arc(99, 54, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c22e6e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(99, 54, 12.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let gy = 46; gy <= 62; gy += 4) {
      ctx.beginPath();
      ctx.moveTo(91, gy);
      ctx.lineTo(107, gy);
      ctx.stroke();
    }
    // A tiny ON AIR flag on the stand.
    ctx.fillStyle = '#c22e2e';
    ctx.fillRect(100, 84, 16, 9);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 6px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ON AIR', 108, 88.5);
  }
}

function drawBackHair(ctx, spec) {
  const { hair, hairDark, hairStyle } = spec;
  ctx.fillStyle = hair;
  if (hairStyle === 'short') {
    // A cropped cut: a cap of hair over the skull, tapering at the nape.
    ctx.beginPath();
    ctx.moveTo(60, 4);
    ctx.bezierCurveTo(32, 4, 26, 24, 30, 48);
    ctx.lineTo(36, 58);
    ctx.bezierCurveTo(36, 44, 38, 34, 40, 28);
    ctx.lineTo(80, 28);
    ctx.bezierCurveTo(82, 34, 84, 44, 84, 58);
    ctx.lineTo(90, 48);
    ctx.bezierCurveTo(94, 24, 88, 4, 60, 4);
    ctx.closePath();
    ctx.fill();
  } else if (hairStyle === 'bob') {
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
  // Rim light on the hair's outer edge and shine bands through the crown.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(28, 22);
  ctx.quadraticCurveTo(40, 8, 60, 6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, 16);
  ctx.quadraticCurveTo(52, 10, 60, 9);
  ctx.stroke();
}

/** The torso: ceremony dress/jacket, racing overalls, or race-control blazer. */
function drawTorso(ctx, spec, outfitKind) {
  if (outfitKind === 'racing') {
    // Full-coverage team racing overalls: high collar, centre zip, team patch,
    // shoulder stripes and cuffed sleeves — proper motorsport gear by design.
    ctx.fillStyle = SKIN;
    ctx.fillRect(52, 74, 16, 22);
    ctx.fillStyle = SKIN_SHADOW;
    ctx.fillRect(52, 74, 16, 5);
    ctx.fillStyle = spec.outfitDark;
    ctx.beginPath();
    ctx.moveTo(60, 92);
    ctx.bezierCurveTo(28, 96, 10, 114, 4, 148);
    ctx.lineTo(0, 175);
    ctx.lineTo(120, 175);
    ctx.lineTo(116, 148);
    ctx.bezierCurveTo(110, 114, 92, 96, 60, 92);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = spec.outfit;
    ctx.beginPath();
    ctx.moveTo(60, 94);
    ctx.bezierCurveTo(34, 98, 18, 116, 12, 146);
    ctx.lineTo(9, 175);
    ctx.lineTo(111, 175);
    ctx.lineTo(108, 146);
    ctx.bezierCurveTo(102, 116, 86, 98, 60, 94);
    ctx.closePath();
    ctx.fill();
    // Shoulder stripes in the team accent.
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(20, 116);
    ctx.lineTo(46, 104);
    ctx.moveTo(100, 116);
    ctx.lineTo(74, 104);
    ctx.stroke();
    // High collar.
    ctx.fillStyle = spec.outfitDark;
    ctx.beginPath();
    ctx.moveTo(48, 92);
    ctx.lineTo(60, 102);
    ctx.lineTo(72, 92);
    ctx.lineTo(72, 86);
    ctx.lineTo(48, 86);
    ctx.closePath();
    ctx.fill();
    // Centre zip with teeth.
    ctx.strokeStyle = '#e8e6da';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(60, 102);
    ctx.lineTo(60, 175);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    for (let zy = 108; zy < 172; zy += 8) {
      ctx.beginPath();
      ctx.moveTo(56, zy);
      ctx.lineTo(64, zy);
      ctx.stroke();
    }
    ctx.fillStyle = '#f2c94c';
    ctx.fillRect(57, 102, 6, 8);
    // Team patch on the chest.
    ctx.fillStyle = '#f5f2e8';
    ctx.beginPath();
    ctx.moveTo(70, 118);
    ctx.lineTo(104, 118);
    ctx.lineTo(104, 136);
    ctx.lineTo(70, 136);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = spec.outfitDark;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = spec.outfitDark;
    ctx.font = `800 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.patch || 'NH', 87, 127.5);
    // Gloved cuffs at the bottom corners.
    ctx.fillStyle = '#14161c';
    ellipse(ctx, 12, 172, 9, 6);
    ellipse(ctx, 108, 172, 9, 6);
    return;
  }
  if (outfitKind === 'control') {
    // Race-control blazer: dark navy, gold trim, white shirt and a gold badge.
    ctx.fillStyle = SKIN;
    ctx.fillRect(52, 74, 16, 30);
    ctx.fillStyle = SKIN_SHADOW;
    ctx.fillRect(52, 74, 16, 6);
    ctx.fillStyle = spec.outfitDark;
    ctx.beginPath();
    ctx.moveTo(60, 96);
    ctx.bezierCurveTo(30, 100, 12, 116, 6, 148);
    ctx.lineTo(2, 175);
    ctx.lineTo(118, 175);
    ctx.lineTo(114, 148);
    ctx.bezierCurveTo(108, 116, 90, 100, 60, 96);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = spec.outfit;
    ctx.beginPath();
    ctx.moveTo(60, 98);
    ctx.bezierCurveTo(34, 102, 18, 118, 12, 146);
    ctx.lineTo(9, 175);
    ctx.lineTo(111, 175);
    ctx.lineTo(108, 146);
    ctx.bezierCurveTo(102, 118, 86, 102, 60, 98);
    ctx.closePath();
    ctx.fill();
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
    ctx.fillStyle = '#f2c94c';
    ctx.beginPath();
    ctx.arc(78, 128, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a6d1d';
    ctx.lineWidth = 1;
    ctx.stroke();
    return;
  }
  if (outfitKind === 'broadcast') {
    // Broadcast jacket: deep magenta, wide lapels, gold piping, white blouse and
    // a small ON AIR badge — glamorous booth wear, fully covering.
    ctx.fillStyle = SKIN;
    ctx.fillRect(52, 74, 16, 30);
    ctx.fillStyle = SKIN_SHADOW;
    ctx.fillRect(52, 74, 16, 6);
    ctx.fillStyle = spec.outfitDark;
    ctx.beginPath();
    ctx.moveTo(60, 96);
    ctx.bezierCurveTo(30, 100, 12, 116, 6, 148);
    ctx.lineTo(2, 175);
    ctx.lineTo(118, 175);
    ctx.lineTo(114, 148);
    ctx.bezierCurveTo(108, 116, 90, 100, 60, 96);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = spec.outfit;
    ctx.beginPath();
    ctx.moveTo(60, 98);
    ctx.bezierCurveTo(34, 102, 18, 118, 12, 146);
    ctx.lineTo(9, 175);
    ctx.lineTo(111, 175);
    ctx.lineTo(108, 146);
    ctx.bezierCurveTo(102, 118, 86, 102, 60, 98);
    ctx.closePath();
    ctx.fill();
    // Gold piping down the front and wide lapels over a white blouse.
    ctx.strokeStyle = '#f2c94c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, 108);
    ctx.lineTo(60, 175);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(44, 100);
    ctx.lineTo(60, 118);
    ctx.lineTo(76, 100);
    ctx.lineTo(60, 94);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = spec.outfitDark;
    ctx.beginPath();
    ctx.moveTo(44, 100);
    ctx.lineTo(60, 118);
    ctx.lineTo(52, 100);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(76, 100);
    ctx.lineTo(60, 118);
    ctx.lineTo(68, 100);
    ctx.closePath();
    ctx.fill();
    // ON AIR badge on the lapel.
    ctx.fillStyle = '#c22e2e';
    ctx.beginPath();
    ctx.moveTo(74, 122);
    ctx.lineTo(94, 122);
    ctx.lineTo(94, 132);
    ctx.lineTo(74, 132);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 7px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ON AIR', 84, 127.5);
    return;
  }
  // Ceremony dress/jacket in the event colours, white collar, gold trim and a gem
  // brooch — fully covering, elegant.
  ctx.fillStyle = SKIN;
  ctx.fillRect(52, 74, 16, 30);
  ctx.fillStyle = SKIN_SHADOW;
  ctx.fillRect(52, 74, 16, 6);
  ctx.fillStyle = spec.outfitDark;
  ctx.beginPath();
  ctx.moveTo(60, 96);
  ctx.bezierCurveTo(30, 100, 12, 116, 6, 148);
  ctx.lineTo(2, 175);
  ctx.lineTo(118, 175);
  ctx.lineTo(114, 148);
  ctx.bezierCurveTo(108, 116, 90, 100, 60, 96);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = spec.outfit;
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
  ctx.fillStyle = spec.outfitDark;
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
}

/** A team cap, worn with the racing suit: dome, brim, gold trim, team patch. */
function drawCap(ctx, spec) {
  ctx.fillStyle = spec.outfit;
  ctx.beginPath();
  ctx.moveTo(36, 34);
  ctx.quadraticCurveTo(38, 6, 60, 5);
  ctx.quadraticCurveTo(82, 6, 84, 34);
  ctx.lineTo(78, 30);
  ctx.lineTo(42, 30);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f2c94c';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(38, 30);
  ctx.lineTo(82, 30);
  ctx.stroke();
  ctx.fillStyle = spec.outfitDark;
  ctx.beginPath();
  ctx.ellipse(60, 33, 27, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5f2e8';
  ctx.beginPath();
  ctx.arc(60, 18, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = spec.outfitDark;
  ctx.font = `800 8px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.patch || 'NH', 60, 18.5);
}

/** The shared face: tapered jaw, cheek planes, sculpted features, rim light.
 * `expression` is one of 'confident' (smile), 'focused' (straight mouth), 'frustrated'
 * (frown, sweat drop), 'surprised' (open mouth), 'excited' (big open smile, wide eyes)
 * or 'celebrating' (happy closed eyes, beaming smile) — the same base, six reads. */
function drawFace(ctx, spec, expression = 'confident') {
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
  // Rim light along the lit cheek and jaw.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(80, 26);
  ctx.quadraticCurveTo(84, 46, 78, 66);
  ctx.stroke();

  // Bangs: layered strands across the forehead, style by hairStyle.
  ctx.fillStyle = spec.hair;
  if (spec.hairStyle === 'short') {
    ctx.beginPath();
    ctx.moveTo(35, 44);
    ctx.quadraticCurveTo(36, 16, 60, 13);
    ctx.quadraticCurveTo(84, 16, 85, 44);
    ctx.lineTo(78, 38);
    ctx.lineTo(70, 45);
    ctx.lineTo(60, 37);
    ctx.lineTo(50, 45);
    ctx.lineTo(42, 38);
    ctx.closePath();
    ctx.fill();
    // Short sideburns.
    strand(ctx, [[34, 40], [41, 40], [40, 68], [33, 64]], spec.hair);
    strand(ctx, [[86, 40], [79, 40], [80, 68], [87, 64]], spec.hair);
  } else if (spec.hairStyle === 'bob') {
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
  } else if (spec.hairStyle === 'curls') {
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
  ctx.fillStyle = spec.hair;
  if (spec.hairStyle !== 'short') {
    strand(ctx, [[34, 40], [42, 40], [40, 96], [32, 92]], spec.hair);
    strand(ctx, [[86, 40], [78, 40], [80, 96], [88, 92]], spec.hair);
    if (spec.hairStyle === 'long' || spec.hairStyle === 'wavy') {
      strand(ctx, [[38, 96], [44, 96], [46, 140], [38, 138]], spec.hairDark);
      strand(ctx, [[82, 96], [76, 96], [74, 140], [82, 138]], spec.hairDark);
    }
  }
  // Shine bands through the fringe.
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(42, 30);
  ctx.quadraticCurveTo(50, 20, 58, 18);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(78, 30);
  ctx.quadraticCurveTo(70, 20, 62, 18);
  ctx.stroke();

  // Features.
  drawEye(ctx, spec, 46, 54, false, expression);
  drawEye(ctx, spec, 74, 54, true, expression);
  // Nose: a single soft shadow stroke.
  ctx.strokeStyle = 'rgba(180,120,80,0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(60, 58);
  ctx.quadraticCurveTo(62, 64, 59, 66);
  ctx.stroke();
  // Mouth, by expression.
  if (expression === 'focused') {
    // A straight, set line: race face.
    ctx.strokeStyle = '#8a3a48';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(53, 73);
    ctx.lineTo(67, 73);
    ctx.stroke();
  } else if (expression === 'frustrated') {
    // A frown, and a sweat drop at the temple.
    ctx.strokeStyle = '#8a3a48';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(52, 75);
    ctx.quadraticCurveTo(60, 68, 68, 75);
    ctx.stroke();
    ctx.fillStyle = '#9fd8ff';
    ctx.beginPath();
    ctx.moveTo(88, 40);
    ctx.quadraticCurveTo(93, 47, 88, 50);
    ctx.quadraticCurveTo(83, 47, 88, 40);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(87, 46, 1.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'surprised') {
    // A small open mouth.
    ctx.fillStyle = '#7a2a38';
    ctx.beginPath();
    ctx.ellipse(60, 73.5, 4.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c25a6a';
    ctx.beginPath();
    ctx.ellipse(60, 76, 2.6, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'excited') {
    // A big open smile: wide mouth, tongue showing.
    ctx.fillStyle = '#7a2a38';
    ctx.beginPath();
    ctx.ellipse(60, 73.5, 7, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(53.5, 70);
    ctx.quadraticCurveTo(60, 73, 66.5, 70);
    ctx.quadraticCurveTo(60, 68.5, 53.5, 70);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c25a6a';
    ctx.beginPath();
    ctx.ellipse(60, 77, 3.6, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expression === 'celebrating') {
    // A beaming open smile to match the closed happy eyes.
    ctx.fillStyle = '#7a2a38';
    ctx.beginPath();
    ctx.ellipse(60, 73.5, 8, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(53, 69.5);
    ctx.quadraticCurveTo(60, 73, 67, 69.5);
    ctx.quadraticCurveTo(60, 67.5, 53, 69.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c25a6a';
    ctx.beginPath();
    ctx.ellipse(60, 77.5, 4, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Lips: a small composed smile with a vertical gradient.
    const lips = ctx.createLinearGradient(52, 70, 68, 76);
    lips.addColorStop(0, '#e0707f');
    lips.addColorStop(1, '#a83a4a');
    ctx.fillStyle = lips;
    ctx.beginPath();
    ctx.moveTo(52, 71);
    ctx.quadraticCurveTo(60, 77, 68, 71);
    ctx.quadraticCurveTo(60, 74, 52, 71);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Draw one portrait from a spec. (x, y) is the top-left of the 120x175 box; scale
 * scales it. `outfit` is 'ceremony' | 'racing' | 'control' | 'broadcast'; racing adds
 * a team cap. `expression` is one of 'confident' | 'focused' | 'frustrated' |
 * 'surprised' | 'excited' | 'celebrating'.
 */
export function drawPersonPortrait(ctx, spec, x, y, scale = 1, timeMs = 0, outfit = 'ceremony', expression = 'confident') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // A whisper of sway so a live screen breathes; staged shots move by a pixel at most.
  const sway = Math.sin(timeMs / 900 + spec.name.length) * 1.2;
  ctx.translate(sway, 0);

  drawBackHair(ctx, spec);
  drawTorso(ctx, spec, outfit);
  // Neck shadow and collarbone shading sit over the torso's top edge.
  ctx.strokeStyle = 'rgba(180,120,80,0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(46, 100);
  ctx.quadraticCurveTo(52, 104, 57, 103);
  ctx.moveTo(74, 100);
  ctx.quadraticCurveTo(68, 104, 63, 103);
  ctx.stroke();

  drawFace(ctx, spec, expression);
  if (outfit === 'racing') drawCap(ctx, spec);
  drawAccessory(ctx, spec);
  ctx.restore();
}

function queenSpec(queen) {
  return {
    name: queen.name,
    hair: queen.hair,
    hairDark: queen.hairDark,
    hairStyle: queen.hairStyle,
    eye: queen.eye,
    outfit: queen.outfit,
    outfitDark: queen.outfitDark,
    accessory: queen.accessory,
    patch: queen.name.slice(0, 1),
  };
}

/** Draw one queen's portrait in ceremony wear. (x, y) is the top-left of the 120x175 box. */
export function drawQueenPortrait(ctx, queen, x, y, scale = 1, timeMs = 0, expression = 'confident') {
  drawPersonPortrait(ctx, queenSpec(queen), x, y, scale, timeMs, 'ceremony', expression);
}

/** Draw one queen's portrait in her team racing suit, with a team cap. */
export function drawQueenRacingPortrait(ctx, queen, x, y, scale = 1, timeMs = 0, expression = 'confident') {
  const spec = queenSpec(queen);
  spec.outfit = queen.suitColor;
  spec.outfitDark = queen.suitDark;
  spec.accessory = 'none';
  spec.patch = queen.teamName.split(' ').map((w) => w[0]).join('');
  drawPersonPortrait(ctx, spec, x, y, scale, timeMs, 'racing', expression);
}

function driverSpec(driver, livery) {
  return {
    name: driver.name,
    hair: driver.look.hair,
    hairDark: driver.look.hairDark,
    hairStyle: driver.look.hairStyle,
    eye: driver.look.eye,
    outfit: livery.color,
    outfitDark: shade(livery.color, 0.5),
    accessory: 'helmet',
    patch: driver.short.slice(0, 2),
  };
}

/** Draw one driver's bust portrait: racing suit, helmet under the arm. */
export function drawDriverPortrait(ctx, driver, livery, x, y, scale = 1, timeMs = 0, expression = 'confident') {
  drawPersonPortrait(ctx, driverSpec(driver, livery), x, y, scale, timeMs, 'racing', expression);
}

/** Draw the race director's portrait: race-control blazer and headset. */
export function drawDirectorPortrait(ctx, director, x, y, scale = 1, timeMs = 0, expression = 'confident') {
  const spec = {
    name: director.name,
    hair: director.look.hair,
    hairDark: director.look.hairDark,
    hairStyle: director.look.hairStyle,
    eye: director.look.eye,
    outfit: director.outfit,
    outfitDark: director.outfitDark,
    accessory: 'headset',
    patch: 'RC',
  };
  drawPersonPortrait(ctx, spec, x, y, scale, timeMs, 'control', expression);
}

/** Draw the live commentator's portrait: broadcast jacket and stand mic. */
export function drawCommentatorPortrait(ctx, commentator, x, y, scale = 1, timeMs = 0, expression = 'confident') {
  const spec = {
    name: commentator.name,
    hair: commentator.look.hair,
    hairDark: commentator.look.hairDark,
    hairStyle: commentator.look.hairStyle,
    eye: commentator.look.eye,
    outfit: commentator.outfit,
    outfitDark: commentator.outfitDark,
    accessory: 'mic',
    patch: 'LIVE',
  };
  drawPersonPortrait(ctx, spec, x, y, scale, timeMs, 'broadcast', expression);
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
