/**
 * Sistema de proyectiles con pooling: sin asignaciones durante la partida.
 *
 * Dos pools: uno para los disparos del jugador y otro para los del enemigo.
 * Cada bala tiene (x, y, vx, vy, w, h, dmg, color, active).
 */
import { GAME_W, GAME_H, BULLET } from './config.js';

function makeBullet() {
  return { x: 0, y: 0, vx: 0, vy: 0, w: 4, h: 12, dmg: 1, color: '#fff', glow: '#fff', active: false };
}

export class BulletPool {
  constructor(size = BULLET.poolSize) {
    this.pool = Array.from({ length: size }, makeBullet);
    this.count = 0;   // activos (para debug/HUD)
  }

  /** Dispara una bala desde (x,y) con velocidad (vx,vy). Devuelve la bala o null si el pool está lleno. */
  fire(x, y, vx, vy, { w = 4, h = 12, dmg = 1, color = '#ffe866', glow = '#fff5aa' } = {}) {
    for (const b of this.pool) {
      if (b.active) continue;
      b.x = x; b.y = y; b.vx = vx; b.vy = vy;
      b.w = w; b.h = h; b.dmg = dmg;
      b.color = color; b.glow = glow;
      b.active = true;
      this.count++;
      return b;
    }
    return null;
  }

  update(dt) {
    let n = 0;
    for (const b of this.pool) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      // Fuera de pantalla → reciclar
      if (b.y < -b.h || b.y > GAME_H + b.h || b.x < -b.w || b.x > GAME_W + b.w) {
        b.active = false;
      } else { n++; }
    }
    this.count = n;
  }

  draw(ctx) {
    for (const b of this.pool) {
      if (!b.active) continue;
      const x = Math.round(b.x - b.w / 2);
      const y = Math.round(b.y - b.h / 2);
      // Halo
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = b.glow;
      ctx.fillRect(x - 1, y - 1, b.w + 2, b.h + 2);
      // Cuerpo
      ctx.globalAlpha = 1;
      ctx.fillStyle = b.color;
      ctx.fillRect(x, y, b.w, b.h);
      // Núcleo brillante
      ctx.fillStyle = '#fff';
      ctx.fillRect(x + 1, y + 1, Math.max(1, b.w - 2), Math.max(1, b.h - 3));
    }
    ctx.globalAlpha = 1;
  }

  /** Desactiva una bala (tras colisión). */
  kill(b) { if (b.active) { b.active = false; this.count--; } }

  /** Desactiva todas las balas. */
  clear() { for (const b of this.pool) b.active = false; this.count = 0; }

  /** Iterador de balas activas (para colisiones). */
  *active() { for (const b of this.pool) if (b.active) yield b; }
}
