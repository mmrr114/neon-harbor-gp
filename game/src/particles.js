// Particles: drift smoke, boost flames, off-track dust and sparks. One fixed pool, allocated
// once at boot — no per-frame allocation in the hot loop. Drawn in world coordinates.

const POOL_SIZE = 160;

export const KIND_SMOKE = 0;
export const KIND_FLAME = 1;
export const KIND_DUST = 2;
export const KIND_SPARK = 3;
export const KIND_CONFETTI = 4;
export const KIND_DEBRIS = 5;

export function createParticles(random) {
  const pool = [];
  for (let i = 0; i < POOL_SIZE; i += 1) {
    pool.push({ life: 0, maxLife: 1, x: 0, y: 0, vx: 0, vy: 0, size: 4, kind: KIND_SMOKE, color: '#f2c94c' });
  }
  let cursor = 0;
  return {
    pool,
    random,
    spawn(kind, x, y, vx, vy, size, life, color) {
      // Ring buffer: the oldest particle is reused, so the count is capped by construction.
      const p = pool[cursor];
      cursor = (cursor + 1) % POOL_SIZE;
      p.kind = kind;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.size = size;
      p.life = life;
      p.maxLife = life;
      if (color) p.color = color;
    },
    update(dt) {
      for (let i = 0; i < POOL_SIZE; i += 1) {
        const p = pool[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - 1.6 * dt;
        p.vy *= 1 - 1.6 * dt;
        if (p.kind === KIND_SMOKE || p.kind === KIND_DUST) p.size += 14 * dt;
      }
    },
    draw(ctx) {
      for (let i = 0; i < POOL_SIZE; i += 1) {
        const p = pool[i];
        if (p.life <= 0) continue;
        const t = p.life / p.maxLife;
        if (p.kind === KIND_SMOKE) {
          ctx.globalAlpha = 0.34 * t;
          ctx.fillStyle = '#c8ccd6';
        } else if (p.kind === KIND_FLAME) {
          ctx.globalAlpha = 0.85 * t;
          ctx.fillStyle = '#ff9a2e';
        } else if (p.kind === KIND_DUST) {
          ctx.globalAlpha = 0.4 * t;
          ctx.fillStyle = '#a08b62';
        } else if (p.kind === KIND_CONFETTI) {
          ctx.globalAlpha = Math.min(1, t * 1.4);
          ctx.fillStyle = p.color || '#f2c94c';
        } else if (p.kind === KIND_DEBRIS) {
          ctx.globalAlpha = 0.8 * t;
          ctx.fillStyle = '#9aa3b5';
        } else {
          ctx.globalAlpha = 0.9 * t;
          ctx.fillStyle = '#ffe14d';
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * (p.kind === KIND_SMOKE || p.kind === KIND_DUST ? 1 : t)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}

/** Smoke puffs from a drifting car's rear wheels. Heavy (high speed, or sliding
 * out of a contact) lays down a thicker cloud: three puffs a wheel, not one. */
export function spawnDriftSmoke(particles, car, heavy = false) {
  const backX = car.x - Math.cos(car.angle) * 14;
  const backY = car.y - Math.sin(car.angle) * 14;
  const r = particles.random;
  const puffs = heavy ? 3 : 1;
  for (let w = -1; w <= 1; w += 2) {
    const wx = backX + -Math.sin(car.angle) * w * 8;
    const wy = backY + Math.cos(car.angle) * w * 8;
    for (let k = 0; k < puffs; k += 1) {
      particles.spawn(KIND_SMOKE, wx, wy, -car.vx * 0.12 + (r() - 0.5) * 40, -car.vy * 0.12 + (r() - 0.5) * 40, 5 + r() * 4, 0.55 + r() * 0.35);
    }
  }
}

/** Boost flame from the exhaust. */
export function spawnBoostFlame(particles, car) {
  const backX = car.x - Math.cos(car.angle) * 20;
  const backY = car.y - Math.sin(car.angle) * 20;
  const r = particles.random;
  particles.spawn(KIND_FLAME, backX, backY, -Math.cos(car.angle) * 120 + (r() - 0.5) * 30, -Math.sin(car.angle) * 120 + (r() - 0.5) * 30, 6 + r() * 3, 0.22 + r() * 0.12);
}

/** Dust kicked up off the asphalt. */
export function spawnOffTrackDust(particles, car) {
  const r = particles.random;
  particles.spawn(KIND_DUST, car.x + (r() - 0.5) * 20, car.y + (r() - 0.5) * 20, (r() - 0.5) * 50, (r() - 0.5) * 50, 4 + r() * 3, 0.5 + r() * 0.3);
}

/** Confetti sparkles: a capped burst of coloured flecks above a cheering crowd.
 * The pool caps the count by construction, so a whole grandstand going off at
 * once can never flood the frame. */
export function spawnConfetti(particles, x, y, colors) {
  const r = particles.random;
  for (let i = 0; i < 8; i += 1) {
    particles.spawn(KIND_CONFETTI, x + (r() - 0.5) * 60, y + (r() - 0.5) * 10,
      (r() - 0.5) * 90, -40 - r() * 70, 2.5 + r() * 2, 0.7 + r() * 0.5,
      colors[Math.floor(r() * colors.length)]);
  }
}
export function spawnKerbSparks(particles, car, side) {
  const r = particles.random;
  const bx = car.x - Math.cos(car.angle) * 8 + -Math.sin(car.angle) * side * 10;
  const by = car.y - Math.sin(car.angle) * 8 + Math.cos(car.angle) * side * 10;
  for (let i = 0; i < 2; i += 1) {
    particles.spawn(KIND_SPARK, bx, by, -car.vx * 0.1 + (r() - 0.5) * 160, -car.vy * 0.1 + (r() - 0.5) * 160, 2 + r() * 2, 0.18 + r() * 0.14);
  }
}

/** Collision sparks + tiny debris at the contact point, scaled by impact force:
 * a soft nudge is a tick of sparks, a hard shunt is a burst with grey flecks.
 * The burst fans out along the impact normal, so the hit reads directionally. */
export function spawnCollisionSparks(particles, x, y, nx, ny, force) {
  const r = particles.random;
  const count = Math.min(14, 4 + Math.floor(force / 60));
  const baseAngle = Math.atan2(ny, nx);
  const speedScale = Math.min(1, force / 300);
  for (let i = 0; i < count; i += 1) {
    const a = baseAngle + (r() - 0.5) * 2.2;
    const sp = 120 + r() * 260 * speedScale;
    particles.spawn(KIND_SPARK, x, y, Math.cos(a) * sp, Math.sin(a) * sp, 2 + r() * 2.5, 0.25 + r() * 0.25);
  }
  const debris = Math.min(4, 1 + Math.floor(force / 200));
  for (let i = 0; i < debris; i += 1) {
    particles.spawn(KIND_DEBRIS, x + (r() - 0.5) * 10, y + (r() - 0.5) * 10,
      (r() - 0.5) * 140, (r() - 0.5) * 140, 2.5 + r() * 2, 0.4 + r() * 0.3);
  }
}
