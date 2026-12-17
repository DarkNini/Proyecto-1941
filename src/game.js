/**
 * Game: bucle principal, pausa, ciclo de vida de jugadores,
 * sistemas de combate (proyectiles, enemigos, colisiones, partículas).
 */
import { GAME_W, GAME_H, MAX_DT, PLAYER } from './config.js';
import { Background } from './background.js';
import { Player } from './player.js';
import { buildPlayerSprites } from './sprites.js';
import { Lightning } from './lightning.js';
import { BulletPool } from './projectiles.js';
import { EnemyPool, WaveSpawner } from './enemy.js';
import { ParticlePool } from './particles.js';
import { resolveCollisions } from './collisions.js';

export class Game {
  constructor({ renderer, input, touch = null, players = 1, debug = false, touchOnly = false }) {
    this.renderer = renderer;
    this.input = input;
    this.touch = touch;
    this.debug = debug;
    this.touchOnly = touchOnly;
    this.paused = false;
    this.gameOver = false;
    this.gameOverT = 0;
    this.fps = 60;
    this._last = null;

    // ── Escenario ──
    this.background = new Background();

    // ── Jugadores ──
    const sprites = buildPlayerSprites();
    this.players = [
      new Player(0, sprites[0], GAME_W * 0.33, GAME_H - 110),
      new Player(1, sprites[1], GAME_W * 0.67, GAME_H - 110),
    ];
    this.bolts = [new Lightning(), new Lightning()];
    this.players[0].enter();
    if (players === 2 && this.canJoin(1)) this.players[1].enter();
    if (!this.players[1].alive) this.players[0].homeX = this.players[0].x = GAME_W / 2;

    // ── Combate ──
    this.playerBullets = new BulletPool();
    this.enemyBullets = new BulletPool();
    this.enemies = new EnemyPool();
    this.particles = new ParticlePool();
    this.spawner = new WaveSpawner(this.enemies);

    // ── Eventos ──
    document.addEventListener('visibilitychange', () => { if (document.hidden) this._pause(); });
    window.addEventListener('pagehide', () => this._pause());
  }

  canJoin(i) { return i === 0 || !this.touchOnly; }

  _hasLivingPartner(deadIndex) {
    return this.players.some((p, i) => i !== deadIndex && p.alive);
  }

  start() { requestAnimationFrame(this._frame); }

  _pause() { this.paused = true; this._last = null; }

  _frame = (now) => {
    requestAnimationFrame(this._frame);
    if (this._last === null) this._last = now;
    const raw = (now - this._last) / 1000;
    this._last = now;
    const dt = Math.min(raw, MAX_DT);
    if (raw > 0) this.fps += (1 / raw - this.fps) * 0.05;

    const input = this.input;
    if (this.touch) this.touch.update(dt);
    if (input.wasPressed('Escape')) this.paused = !this.paused;
    if (input.wasPressed('F3')) this.debug = !this.debug;
    if (this.debug) {
      if (input.wasPressed('Digit1')) this._killPlayer(0);
      if (input.wasPressed('Digit2')) this._killPlayer(1);
    }

    if (!this.paused) this.update(dt);
    this.render();
    input.endFrame();
  };

  update(dt) {
    if (this.gameOver) { this.gameOverT += dt; this.background.update(dt); return; }

    this.background.update(dt);
    this.spawner.update(dt);

    const input = this.input;
    for (const p of this.players) {
      const bolt = this.bolts[p.index];

      // ── Muerte / reaparición ──
      if (p.state === 'dead') {
        if (this._hasLivingPartner(p.index)) {
          if (p.deadTimer > 0) { p.deadTimer -= dt; if (p.deadTimer < 0) p.deadTimer = 0; }
          if (p.canRespawn && !bolt.active && this.canJoin(p.index) && input.anyPressed(p.index)) {
            bolt.strike(p.homeX, p.homeY);
          }
        } else {
          this._triggerGameOver();
        }
      }
      if (p.state === 'absent' && !bolt.active && this.canJoin(p.index) && input.anyPressed(p.index)) {
        bolt.strike(p.homeX, p.homeY);
      }
      if (bolt.update(dt)) p.enter();
      p.update(dt, input.getState(p.index), this.playerBullets);
    }

    // Muerte simultánea
    const activos = this.players.filter(p => p.state !== 'absent');
    if (activos.length > 0 && activos.every(p => p.state === 'dead' || p.state === 'gone')) {
      this._triggerGameOver();
    }

    // ── Sistemas de combate ──
    this.playerBullets.update(dt);
    this.enemyBullets.update(dt);
    this.enemies.update(dt, this.enemyBullets, this.players);
    this.particles.update(dt);

    resolveCollisions({
      playerBullets: this.playerBullets,
      enemyBullets: this.enemyBullets,
      enemies: this.enemies,
      players: this.players,
      particles: this.particles,
      onEnemyKill: (e) => this._onEnemyKill(e),
      onPlayerHit: (p, dmg) => this._onPlayerHit(p, dmg),
    });
  }

  _onEnemyKill(e) {
    this.particles.spawnExplosion(e.x, e.y, e.maxHp >= 3 ? 1.6 : 1);
    this.particles.spawnScore(e.x, e.y - 16, e.score);
    // Repartir puntuación (al jugador más cercano vivo)
    let best = null, bestD = Infinity;
    for (const p of this.players) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) best.score += e.score;
  }

  _onPlayerHit(p, dmg) {
    this.particles.spawnExplosion(p.x, p.y, 0.6);
    const delay = this._hasLivingPartner(p.index) ? PLAYER.respawnDelay : 0;
    p.takeDamage(dmg, delay);
  }

  _killPlayer(index) {
    const p = this.players[index];
    if (!p.alive) return;
    p.hp = 1;
    const delay = this._hasLivingPartner(index) ? PLAYER.respawnDelay : 0;
    p.takeDamage(1, delay);
  }

  _triggerGameOver() {
    if (this.gameOver) return;
    this.gameOver = true;
    this.gameOverT = 0;
    for (const p of this.players) if (p.state === 'dead') p.state = 'gone';
  }

  /* ═══════════════════════ RENDER ═══════════════════════ */

  render() {
    const r = this.renderer, ctx = r.ctx;

    // ── Fondo ──
    this.background.drawBack(ctx);

    // ── Sombras ──
    for (const p of this.players) p.drawShadow(ctx);

    // ── Entidades (orden de profundidad) ──
    this.enemies.draw(ctx);
    for (const p of this.players) p.draw(ctx);
    this.playerBullets.draw(ctx);
    this.enemyBullets.draw(ctx);
    this.particles.draw(ctx);

    // ── Nubes (delante de todo) ──
    this.background.drawFront(ctx);
    for (const b of this.bolts) b.draw(ctx);

    // ── HUD provisional ──
    this._drawHud(ctx, r);

    // ── Temporizador / Game Over ──
    for (const p of this.players) {
      if (p.state === 'dead' && p.deadTimer > 0 && this._hasLivingPartner(p.index)) this._drawRespawnTimer(ctx, r, p);
      if (p.state === 'dead' && p.canRespawn && this._hasLivingPartner(p.index)) this._drawRespawnReady(ctx, r, p);
    }
    if (this.gameOver) this._drawGameOver(ctx, r);

    // ── Pausa ──
    if (this.paused && !this.gameOver) {
      ctx.fillStyle = 'rgba(0,0,12,0.55)';
      ctx.fillRect(0, 0, GAME_W, GAME_H);
      r.text('PAUSA', GAME_W / 2, GAME_H / 2 - 24, { size: 32, align: 'center', color: '#ffd84a' });
      r.text('Esc para reanudar', GAME_W / 2, GAME_H / 2 + 20, { size: 14, align: 'center' });
    }

    // ── Controles táctiles ──
    if (this.touch) this.touch.draw(ctx);

    // ── Debug ──
    if (this.debug) {
      r.text(`${this.fps.toFixed(0)} FPS  x${r.scale.toFixed(2)}`, 6, 6, { size: 11, color: '#7dff7d' });
      for (const p of this.players) {
        r.text(`P${p.index + 1}:${p.state} hp:${p.hp}`, 6, 20 + p.index * 14, { size: 10, color: '#7dff7d' });
      }
      r.text(`b:${this.playerBullets.count}/${this.enemyBullets.count} e:${this.enemies.count}`, 6, 48, { size: 10, color: '#7dff7d' });
    }
  }

  /** HUD provisional: puntuación y vitalidad (se reemplaza en Fase 7). */
  _drawHud(ctx, r) {
    // Puntuación
    for (const p of this.players) {
      if (p.state === 'absent') continue;
      const lbl = `P${p.index + 1}`;
      const align = p.index === 0 ? 'left' : 'right';
      const x = p.index === 0 ? 10 : GAME_W - 10;
      r.text(lbl, x, 8, { size: 10, align, color: '#aaa' });
      r.text(String(p.score).padStart(7, '0'), x, 20, { size: 13, align, color: '#fff' });

      // Vitalidad: bloques segmentados
      const bx = p.index === 0 ? 10 : GAME_W - 10 - p.maxHp * 11;
      for (let i = 0; i < p.maxHp; i++) {
        const sx = bx + i * 11;
        ctx.fillStyle = i < p.hp ? (p.hp <= 1 ? '#ff4444' : '#44cc44') : '#333';
        ctx.fillRect(sx, 36, 9, 6);
        ctx.strokeStyle = '#888';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx, 36, 9, 6);
      }
    }
  }

  _drawRespawnTimer(ctx, r, p) {
    const secs = Math.ceil(p.deadTimer);
    const cx = p.homeX, cy = GAME_H / 2 - 40 + p.index * 80;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.fill();
    const pulse = 1 + 0.08 * Math.sin(p.deadTimer * 8);
    const sz = Math.round(36 * pulse);
    r.text(String(secs), cx, cy - sz / 2 + 2, { size: sz, align: 'center', color: '#ff4444' });
    r.text(`P${p.index + 1}`, cx, cy + 22, { size: 11, align: 'center', color: '#ffcc44' });
  }

  _drawRespawnReady(ctx, r, p) {
    const cx = p.homeX, cy = GAME_H / 2 - 40 + p.index * 80;
    if (Math.floor(Date.now() / 400) % 2 === 0) {
      r.text('PRESS START', cx, cy - 6, { size: 13, align: 'center', color: '#44ff88' });
      r.text(`P${p.index + 1}`, cx, cy + 14, { size: 11, align: 'center', color: '#ffcc44' });
    }
  }

  _drawGameOver(ctx, r) {
    const t = this.gameOverT;
    const alpha = Math.min(0.7, t * 1.4);
    ctx.fillStyle = `rgba(10,0,0,${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    if (t > 0.4) {
      ctx.globalAlpha = Math.min(1, (t - 0.4) * 2);
      r.text('GAME OVER', GAME_W / 2, GAME_H / 2 - 20, { size: 38, align: 'center', color: '#ff3030' });
      ctx.globalAlpha = 1;
    }
  }
}
