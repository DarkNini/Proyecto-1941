/**
 * Game: bucle principal, pausa, ciclo de vida de jugadores,
 * sistemas de combate, power-ups, charge shot, loop/barrel roll,
 * boss, stage progression.
 */
import { GAME_W, GAME_H, MAX_DT, PLAYER, LOOP, POWERUP, CHARGE } from './config.js';
import { Background } from './background.js';
import { Player } from './player.js';
import { buildPlayerSprites } from './sprites.js';
import { Lightning } from './lightning.js';
import { BulletPool } from './projectiles.js';
import { EnemyPool, Boss, StageManager } from './enemy.js';
import { ParticlePool } from './particles.js';
import { PowerupPool, randomPuType } from './powerups.js';
import { resolveCollisions } from './collisions.js';
import * as audio from './audio.js';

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
    this.powerups = new PowerupPool();
    this.boss = new Boss();
    this.stage = new StageManager(this.enemies, this.boss);

    // ── Loop flash ──
    this._loopFlash = 0;

    // ── Audio ──
    this._audioStarted = false;
    this._muted = false;
    this._shootTimers = [0, 0];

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

    if (!this._audioStarted && (input.anyActivity() || (this.touch && this.touch.anyActive()))) {
      audio.initAudio();
      audio.startMusic();
      this._audioStarted = true;
    }

    if (input.wasPressed('Escape')) {
      this.paused = !this.paused;
      if (this.paused) audio.pauseMusic(); else audio.resumeMusic();
    }
    if (input.wasPressed('KeyM')) {
      this._muted = !this._muted;
      audio.setMasterVolume(this._muted ? 0 : 1);
    }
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
    const prevStageState = this.stage.state;
    this.stage.update(dt);
    if (this.stage.state !== prevStageState) {
      if (this.stage.state === 'preBoss') audio.sfxBossWarning();
      if (this.stage.state === 'clear') audio.sfxStageClear();
    }
    this.boss.update(dt, this.enemyBullets, this.players);
    if (this._loopFlash > 0) this._loopFlash -= dt;

    const input = this.input;
    for (const p of this.players) {
      const bolt = this.bolts[p.index];

      if (p.state === 'dead') {
        if (this._hasLivingPartner(p.index)) {
          if (p.deadTimer > 0) { p.deadTimer -= dt; if (p.deadTimer < 0) p.deadTimer = 0; }
          if (p.canRespawn && !bolt.active && this.canJoin(p.index) && input.anyPressed(p.index)) {
            bolt.strike(p.homeX, p.homeY);
            audio.sfxLightning();
          }
        } else {
          this._triggerGameOver();
        }
      }
      if (p.state === 'absent' && !bolt.active && this.canJoin(p.index) && input.anyPressed(p.index)) {
        bolt.strike(p.homeX, p.homeY);
        audio.sfxLightning();
      }
      if (bolt.update(dt)) p.enter();

      const wasLooping = p.loopT > 0;
      const prevBullets = this.playerBullets.count;
      const wasCharging = p.charging;
      p.update(dt, input.getState(p.index), this.playerBullets);
      if (p.looping && !wasLooping) {
        this._loopFlash = 0.15;
        audio.sfxLoop();
      }
      if (this.playerBullets.count > prevBullets && !p.charging) {
        this._shootTimers[p.index] -= dt;
        if (this._shootTimers[p.index] <= 0) {
          audio.sfxShoot();
          this._shootTimers[p.index] = 0.09;
        }
      }
      if (wasCharging && !p.charging) {
        audio.sfxChargeRelease(p._lastChargeFull);
      }
      if (p.charging) {
        audio.sfxChargeLoop(p.chargeT, CHARGE.threshold, CHARGE.time);
      }
    }

    const activos = this.players.filter(p => p.state !== 'absent');
    if (activos.length > 0 && activos.every(p => p.state === 'dead' || p.state === 'gone')) {
      this._triggerGameOver();
    }

    // ── Sistemas de combate ──
    this.playerBullets.update(dt);
    this.enemyBullets.update(dt);
    const prevEnemyB = this.enemyBullets.count;
    this.enemies.update(dt, this.enemyBullets, this.players);
    if (this.enemyBullets.count > prevEnemyB) audio.sfxEnemyShoot();
    this.particles.update(dt);
    this.powerups.update(dt);

    resolveCollisions({
      playerBullets: this.playerBullets,
      enemyBullets: this.enemyBullets,
      enemies: this.enemies,
      players: this.players,
      particles: this.particles,
      powerups: this.powerups,
      boss: this.boss,
      onEnemyKill: (e) => this._onEnemyKill(e),
      onPlayerHit: (p, dmg) => this._onPlayerHit(p, dmg),
      onPowerup: (p, type) => this._onPowerup(p, type),
      onBossKill: () => this._onBossKill(),
    });
  }

  _onEnemyKill(e) {
    this.particles.spawnExplosion(e.x, e.y, e.maxHp >= 3 ? 1.6 : 1);
    this.particles.spawnScore(e.x, e.y - 16, e.score);
    if (e.maxHp >= 3) audio.sfxExplosionBig(); else audio.sfxExplosionSmall();
    let best = null, bestD = Infinity;
    for (const p of this.players) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) best.score += e.score;

    if (Math.random() < POWERUP.dropChance) {
      this.powerups.spawn(randomPuType(), e.x, e.y);
    }
  }

  _onBossKill() {
    const b = this.boss;
    audio.sfxBossDeath();
    for (let i = 0; i < 6; i++) {
      const ox = (Math.random() - 0.5) * 60;
      const oy = (Math.random() - 0.5) * 40;
      this.particles.spawnExplosion(b.x + ox, b.y + oy, 2);
    }
    this.particles.spawnScore(b.x, b.y - 30, b.score);
    // Award score to all alive players
    for (const p of this.players) {
      if (p.alive) p.score += b.score;
    }
    // Drop multiple power-ups
    for (let i = 0; i < 4; i++) {
      const ox = (Math.random() - 0.5) * 80;
      this.powerups.spawn(randomPuType(), b.x + ox, b.y);
    }
    // Clear enemy bullets
    this.enemyBullets.clear();
  }

  _onPlayerHit(p, dmg) {
    this.particles.spawnExplosion(p.x, p.y, 0.6);
    const delay = this._hasLivingPartner(p.index) ? PLAYER.respawnDelay : 0;
    const wasDead = !p.alive;
    p.takeDamage(dmg, delay);
    if (!wasDead && !p.alive) {
      audio.sfxPlayerDeath();
    } else if (!wasDead) {
      audio.sfxPlayerHit();
    }
  }

  _onPowerup(p, type) {
    this.particles.spawnHit(p.x, p.y);
    audio.sfxPowerup();
    switch (type) {
      case 'pow':
        if (p.weaponLevel < 4) p.weaponLevel++;
        else p.score += 500;
        this.particles.spawnScore(p.x, p.y - 16, p.weaponLevel < 4 ? 0 : 500);
        break;
      case 'bomb':
        if (p.loopCharges < LOOP.maxCharges) p.loopCharges++;
        else p.score += 500;
        break;
      case 'wing':
        if (p.hp < p.maxHp) p.hp++;
        else p.score += 300;
        break;
      case 'star':
        p.score += 1000;
        this.particles.spawnScore(p.x, p.y - 16, 1000);
        break;
    }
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
    audio.stopMusic();
    audio.sfxGameOver();
  }

  /* ═══════════════════════ RENDER ═══════════════════════ */

  render() {
    const r = this.renderer, ctx = r.ctx;

    this.background.drawBack(ctx);

    for (const p of this.players) p.drawShadow(ctx);

    this.enemies.draw(ctx);
    this.boss.draw(ctx);
    this.powerups.draw(ctx);
    for (const p of this.players) p.draw(ctx);
    this.playerBullets.draw(ctx);
    this.enemyBullets.draw(ctx);
    this.particles.draw(ctx);

    if (this._loopFlash > 0) {
      ctx.globalAlpha = this._loopFlash * 4;
      ctx.fillStyle = '#aaddff';
      ctx.fillRect(0, 0, GAME_W, GAME_H);
      ctx.globalAlpha = 1;
    }

    for (const p of this.players) {
      if (!p.alive || !p.looping) continue;
      const t = 1 - p.loopT / LOOP.duration;
      ctx.globalAlpha = 0.12 * (1 - t);
      ctx.strokeStyle = '#88ccff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, LOOP.blastRadius * (0.3 + 0.7 * t), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    this.background.drawFront(ctx);
    for (const b of this.bolts) b.draw(ctx);

    // ── HUD ──
    this._drawHud(ctx, r);
    this.boss.drawHpBar(ctx);
    this.stage.drawBanner(ctx, r);

    // ── Stage indicator ──
    r.text(`STAGE ${this.stage.stageNum}`, GAME_W / 2, 8, { size: 10, align: 'center', color: '#8899aa' });

    for (const p of this.players) {
      if (p.state === 'dead' && p.deadTimer > 0 && this._hasLivingPartner(p.index)) this._drawRespawnTimer(ctx, r, p);
      if (p.state === 'dead' && p.canRespawn && this._hasLivingPartner(p.index)) this._drawRespawnReady(ctx, r, p);
    }
    if (this.gameOver) this._drawGameOver(ctx, r);

    if (this.paused && !this.gameOver) {
      ctx.fillStyle = 'rgba(0,0,12,0.55)';
      ctx.fillRect(0, 0, GAME_W, GAME_H);
      r.text('PAUSA', GAME_W / 2, GAME_H / 2 - 24, { size: 32, align: 'center', color: '#ffd84a' });
      r.text('Esc para reanudar', GAME_W / 2, GAME_H / 2 + 20, { size: 14, align: 'center' });
    }

    if (this.touch) this.touch.draw(ctx);

    if (this.debug) {
      r.text(`${this.fps.toFixed(0)} FPS  x${r.scale.toFixed(2)}`, 6, 6, { size: 11, color: '#7dff7d' });
      for (const p of this.players) {
        r.text(`P${p.index + 1}:${p.state} hp:${p.hp} wlv:${p.weaponLevel} lp:${p.loopCharges} ch:${p.chargeT.toFixed(1)}`,
          6, 20 + p.index * 14, { size: 10, color: '#7dff7d' });
      }
      r.text(`b:${this.playerBullets.count}/${this.enemyBullets.count} e:${this.enemies.count} pu:${this.powerups.count}`,
        6, 48, { size: 10, color: '#7dff7d' });
      r.text(`stg:${this.stage.stageNum} st:${this.stage.state} w:${this.stage.waveIndex}/${this.stage.waves.length} boss:${this.boss.active ? this.boss.hp : '-'}`,
        6, 60, { size: 10, color: '#7dff7d' });
    }
  }

  _drawHud(ctx, r) {
    for (const p of this.players) {
      if (p.state === 'absent') continue;
      const align = p.index === 0 ? 'left' : 'right';
      const x = p.index === 0 ? 10 : GAME_W - 10;

      r.text(`P${p.index + 1}`, x, 8, { size: 10, align, color: '#aaa' });
      r.text(String(p.score).padStart(7, '0'), x, 20, { size: 13, align, color: '#fff' });

      const bx = p.index === 0 ? 10 : GAME_W - 10 - p.maxHp * 11;
      for (let i = 0; i < p.maxHp; i++) {
        const sx = bx + i * 11;
        ctx.fillStyle = i < p.hp ? (p.hp <= 1 ? '#ff4444' : '#44cc44') : '#333';
        ctx.fillRect(sx, 36, 9, 6);
        ctx.strokeStyle = '#888';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx, 36, 9, 6);
      }

      const wx = p.index === 0 ? 10 : GAME_W - 10 - 36;
      r.text(`W${p.weaponLevel}`, wx, 48, { size: 9, color: p.weaponLevel >= 4 ? '#ffdd44' : '#88aacc' });

      const lx = p.index === 0 ? 36 : GAME_W - 46;
      for (let i = 0; i < p.loopCharges; i++) {
        ctx.fillStyle = '#4488ff';
        ctx.fillRect(lx + i * 8, 49, 6, 6);
        ctx.strokeStyle = '#6699cc';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx + i * 8, 49, 6, 6);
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
