/**
 * Detección de colisiones AABB (hitboxes rectangulares).
 *
 * Procesa: balas del jugador vs enemigos, balas enemigas vs jugadores,
 * cuerpo enemigo vs jugadores, power-ups vs jugadores,
 * y efecto del loop (limpia balas + daña enemigos cercanos).
 */
import { LOOP, POWERUP } from './config.js';

function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return Math.abs(ax - bx) < (aw + bw) / 2 &&
         Math.abs(ay - by) < (ah + bh) / 2;
}

/**
 * @param {object} o  Sistemas del juego
 */
export function resolveCollisions({
  playerBullets, enemyBullets, enemies, players, particles, powerups,
  onEnemyKill, onPlayerHit, onPowerup,
}) {
  // ── Balas del jugador vs enemigos ──
  for (const b of playerBullets.active()) {
    for (const e of enemies.active()) {
      if (overlap(b.x, b.y, b.w, b.h, e.x, e.y, e.hitW, e.hitH)) {
        playerBullets.kill(b);
        particles.spawnHit(b.x, b.y);
        if (enemies.hit(e, b.dmg)) {
          onEnemyKill(e);
        }
        break;
      }
    }
  }

  // ── Balas enemigas vs jugadores ──
  for (const b of enemyBullets.active()) {
    for (const p of players) {
      if (!p.alive || p.invuln > 0) continue;
      if (overlap(b.x, b.y, b.w, b.h, p.x, p.y, p.hitW, p.hitH)) {
        enemyBullets.kill(b);
        onPlayerHit(p, b.dmg);
        break;
      }
    }
  }

  // ── Cuerpo enemigo vs jugadores ──
  for (const e of enemies.active()) {
    for (const p of players) {
      if (!p.alive || p.invuln > 0) continue;
      if (overlap(e.x, e.y, e.hitW, e.hitH, p.x, p.y, p.hitW, p.hitH)) {
        onPlayerHit(p, 1);
        if (enemies.hit(e, 2)) {
          onEnemyKill(e);
        }
        break;
      }
    }
  }

  // ── Loop: limpia balas cercanas y daña enemigos ──
  for (const p of players) {
    if (!p.alive || !p.looping) continue;
    const r2 = LOOP.blastRadius * LOOP.blastRadius;

    for (const b of enemyBullets.active()) {
      const dx = b.x - p.x, dy = b.y - p.y;
      if (dx * dx + dy * dy < r2) {
        particles.spawnHit(b.x, b.y);
        enemyBullets.kill(b);
      }
    }

    for (const e of enemies.active()) {
      if (overlap(p.x, p.y, LOOP.blastRadius, LOOP.blastRadius, e.x, e.y, e.hitW, e.hitH)) {
        if (enemies.hit(e, LOOP.damage)) {
          onEnemyKill(e);
        }
      }
    }
  }

  // ── Power-ups vs jugadores ──
  if (powerups) {
    const sz = POWERUP.size;
    for (const pu of powerups.active()) {
      for (const p of players) {
        if (!p.alive) continue;
        if (overlap(pu.x, pu.y, sz, sz, p.x, p.y, p.hitW + 12, p.hitH + 12)) {
          powerups.kill(pu);
          onPowerup(p, pu.type);
          break;
        }
      }
    }
  }
}
