/**
 * Detección de colisiones AABB.
 *
 * Procesa: balas del jugador vs enemigos y boss, balas enemigas vs jugadores,
 * cuerpo enemigo vs jugadores, power-ups, loop blast.
 */
import { LOOP, POWERUP } from './config.js';
import { sfxHit, sfxBossHit } from './audio.js';

function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return Math.abs(ax - bx) < (aw + bw) / 2 &&
         Math.abs(ay - by) < (ah + bh) / 2;
}

export function resolveCollisions({
  playerBullets, enemyBullets, enemies, players, particles, powerups, boss,
  onEnemyKill, onPlayerHit, onPowerup, onBossKill,
}) {
  // ── Balas del jugador vs enemigos ──
  for (const b of playerBullets.active()) {
    let hit = false;

    // vs boss
    if (boss && boss.active && !boss.entering &&
        overlap(b.x, b.y, b.w, b.h, boss.x, boss.y, boss.hitW, boss.hitH)) {
      playerBullets.kill(b);
      particles.spawnHit(b.x, b.y);
      sfxBossHit();
      if (boss.hit(b.dmg)) onBossKill();
      hit = true;
    }

    if (!hit) {
      for (const e of enemies.active()) {
        if (overlap(b.x, b.y, b.w, b.h, e.x, e.y, e.hitW, e.hitH)) {
          playerBullets.kill(b);
          particles.spawnHit(b.x, b.y);
          sfxHit();
          if (enemies.hit(e, b.dmg)) onEnemyKill(e);
          break;
        }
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
        if (enemies.hit(e, 2)) onEnemyKill(e);
        break;
      }
    }
  }

  // ── Boss body vs jugadores ──
  if (boss && boss.active && !boss.entering) {
    for (const p of players) {
      if (!p.alive || p.invuln > 0) continue;
      if (overlap(boss.x, boss.y, boss.hitW, boss.hitH, p.x, p.y, p.hitW, p.hitH)) {
        onPlayerHit(p, 2);
        break;
      }
    }
  }

  // ── Loop: limpia balas + daña enemigos + daña boss ──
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
        if (enemies.hit(e, LOOP.damage)) onEnemyKill(e);
      }
    }

    if (boss && boss.active && !boss.entering) {
      if (overlap(p.x, p.y, LOOP.blastRadius, LOOP.blastRadius, boss.x, boss.y, boss.hitW, boss.hitH)) {
        if (boss.hit(LOOP.damage)) onBossKill();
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
