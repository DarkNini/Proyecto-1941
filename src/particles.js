/**
 * Sistema de partículas con pooling para explosiones e impactos.
 *
 * Cada partícula: (x, y, vx, vy, life, maxLife, size, color, active).
 * Se genera un grupo de partículas con spawnExplosion() o spawnHit().
 */
import { PARTICLE } from './config.js';

function makeParticle() {
  return { x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0, size: 2, r: 255, g: 200, b: 50, active: false };
}

export class ParticlePool {
  constructor(size = PARTICLE.poolSize) {
    this.pool = Array.from({ length: size }, makeParticle);
  }

  _spawn(x, y, vx, vy, life, size, r, g, b) {
    for (const p of this.pool) {
      if (p.active) continue;
      p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.life = life; p.maxLife = life;
      p.size = size; p.r = r; p.g = g; p.b = b;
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
      // Color: amarillo → naranja → rojo
      const t = Math.random();
      let r, g, b;
      if (t < 0.33) { r = 255; g = 220; b = 50; }       // amarillo
      else if (t < 0.66) { r = 255; g = 140; b = 30; }   // naranja
      else { r = 255; g = 60; b = 20; }                   // rojo
      this._spawn(x, y, Math.cos(a) * spd, Math.sin(a) * spd, life, size, r, g, b);
    }
    // Destello blanco central
    this._spawn(x, y, 0, 0, 0.12, 6 * intensity, 255, 255, 240);
  }

  /** Impacto pequeño: chispas. */
  spawnHit(x, y) {
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 60;
      this._spawn(x, y, Math.cos(a) * spd, Math.sin(a) * spd,
        0.12 + Math.random() * 0.15, 2, 255, 255, 200);
    }
  }

  /** Puntuación flotante (se usa como "partícula" de texto en game.js). */
  spawnScore(x, y, value) {
    // Guardamos el valor en el campo 'size' como truco; lo dibujamos distinto
    this._spawn(x, y, 0, -50, 0.7, -(value), 255, 255, 100);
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
        ctx.fillStyle = `rgb(${p.r},${p.g},${p.b})`;
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(-p.size), Math.round(p.x), Math.round(p.y));
        continue;
      }

      ctx.globalAlpha = f;
      ctx.fillStyle = `rgb(${p.r},${p.g},${p.b})`;
      const s = Math.round(p.size * (0.5 + 0.5 * f));
      ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
    }
    ctx.globalAlpha = 1;
  }

  clear() { for (const p of this.pool) p.active = false; }
}
