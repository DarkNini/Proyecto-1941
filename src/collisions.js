/**
 * Detección de colisiones AABB (hitboxes rectangulares).
 *
 * Las hitboxes son menores que los sprites para colisiones justas.
 * Procesa: balas del jugador vs enemigos, balas enemigas vs jugadores,
 * y cuerpo enemigo vs jugadores.
 */

/** ¿Se solapan dos rectángulos centrados en (ax,ay) y (bx,by)? */
function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return Math.abs(ax - bx) < (aw + bw) / 2 &&
         Math.abs(ay - by) < (ah + bh) / 2;
}

/**
 * @param {object} o  Objeto con { playerBullets, enemyBullets, enemies, players, particles, onEnemyKill, onPlayerHit }
 */
export function resolveCollisions({
  playerBullets, enemyBullets, enemies, players, particles,
  onEnemyKill, onPlayerHit,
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
        break;   // una bala solo puede impactar a un enemigo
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

  // ── Cuerpo enemigo vs jugadores (colisión kamikaze) ──
  for (const e of enemies.active()) {
    for (const p of players) {
      if (!p.alive || p.invuln > 0) continue;
      if (overlap(e.x, e.y, e.hitW, e.hitH, p.x, p.y, p.hitW, p.hitH)) {
        onPlayerHit(p, 1);
        // El enemigo también recibe daño
        if (enemies.hit(e, 2)) {
          onEnemyKill(e);
        }
        break;
      }
    }
  }
}
