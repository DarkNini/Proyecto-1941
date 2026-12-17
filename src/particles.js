/**
 * Sistema de partículas con pooling para explosiones e impactos.
 *
 * Cada partícula: (x, y, vx, vy, life, maxLife, size, color, active).
 * Se genera un grupo de partículas con spawnExplosion() o spawnHit().
 */
import { PARTICLE } from './config.js';
import { drawText } from './ui.js';

// Colores constantes: sin crear cadenas por partícula y fotograma
const YELLOW = '#ffdc32', ORANGE = '#ff8c1e', RED = '#ff3c14', FLASH = '#fffff0', SPARK = '#ffffc8';

function makeParticle() {
  return { x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0, size: 2, color: YELLOW, active: false };
}

export class ParticlePool {
  constructor(size = PARTICLE.poolSize) {
    this.pool = Array.from({ length: size }, makeParticle);
  }

  _spawn(x, y, vx, vy, life, size, color) {
    for (const p of this.pool) {
      if (p.active) continue;
      p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.life = life; p.maxLife = life;
      p.size = size; p.color = color;
      p.active = true;
      return p;
    }
    return null;
  }

  /** Explosión: anillo de partículas naranjas/rojas/amarillas. */
  spawnExplosion(x, y, intensity = 1) {
    const n = Math.floor(12 * intensity);
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.6;
      const spd = 40 + Math.random() * 100 * intensity;
      const life = 0.25 + Math.random() * 0.35;
      const size = 2 + Math.floor(Math.random() * 3);
      const t = Math.random();
      const color = t < 0.33 ? YELLOW : t < 0.66 ? ORANGE : RED;
      this._spawn(x, y, Math.cos(a) * spd, Math.sin(a) * spd, life, size, color);
    }
    // Destello blanco central
    this._spawn(x, y, 0, 0, 0.12, 6 * intensity, FLASH);
  }

  /** Impacto pequeño: chispas. */
  spawnHit(x, y) {
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 60;
      this._spawn(x, y, Math.cos(a) * spd, Math.sin(a) * spd,
        0.12 + Math.random() * 0.15, 2, SPARK);
    }
  }

  /** Puntuación flotante (se usa como "partícula" de texto en game.js). */
  spawnScore(x, y, value) {
    // Guardamos el valor en el campo 'size' como truco; lo dibujamos distinto
    this._spawn(x, y, 0, -50, 0.7, -(value), YELLOW);
  }

  update(dt) {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }
  }

  draw(ctx) {
    for (const p of this.pool) {
      if (!p.active) continue;
      const f = p.life / p.maxLife;   // 1 → 0

      if (p.size < 0) {
        // Puntuación flotante (size es -valor)
        ctx.globalAlpha = Math.min(1, f * 2.5);
        drawText(ctx, String(-p.size), p.x, p.y, { color: '#ffff64', align: 'center' });
        continue;
      }

      ctx.globalAlpha = f;
      ctx.fillStyle = p.color;
      const s = Math.round(p.size * (0.5 + 0.5 * f));
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
    }
    ctx.globalAlpha = 1;
  }

  clear() { for (const p of this.pool) p.active = false; }
}
