/**
 * Game: bucle principal y estados de alto nivel.
 *
 *   title → menús sobre el fondo animado (sin combate)
 *   play  → combate; la pausa y la cuenta atrás son pantallas del menú encima
 *   over  → Game Over, iniciales y resumen sobre el campo de batalla congelado
 *
 * Integra jugadores, combate, power-ups, boss, stages, audio, HUD, menús y récords.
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
import { Hud } from './hud.js';
import { Menu } from './menu.js';
import { drawText } from './ui.js';
import { store } from './storage.js';
import * as audio from './audio.js';
import { keepAwake } from './pwa.js';

export class Game {
  constructor({ renderer, input, pointer, touch = null, debug = false, touchOnly = false, tv = false }) {
    this.renderer = renderer;
    this.input = input;
    this.pointer = pointer;
    this.touch = touch;
    this.debug = debug;
    this.touchOnly = touchOnly;
    this.tvDetected = tv;
    this._backTrap = false;
    this.fps = 60;
    this._last = null;

    this.background = new Background();
    this.playerSprites = buildPlayerSprites();
    this.bolts = [new Lightning(), new Lightning()];

    this.playerBullets = new BulletPool();
    this.enemyBullets = new BulletPool();
    this.enemies = new EnemyPool();
    this.particles = new ParticlePool();
    this.powerups = new PowerupPool();
    this.boss = new Boss();

    this.hud = new Hud();
    this.menu = new Menu(this);

    this.state = 'title';
    this.runPlayers = 1;
    this._resetRun();
    this.applySettings();
    this.menu.openTitle();

    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
    window.addEventListener('pagehide', () => this.pause());
    window.addEventListener('gamepadconnected', () => this.hud.toast('MANDO CONECTADO', 2));
    window.addEventListener('gamepaddisconnected', () => { this.hud.toast('MANDO DESCONECTADO', 2); this.pause(); });
    // Botón Atrás del mando de la TV: en vez de salir de la página, actúa como Esc (pausa / volver)
    window.addEventListener('popstate', () => {
      if (!this.input.remote) return;
      history.pushState({ game1941: true }, '');
      this.input.inject('Escape');
    });

    // Móvil girado a horizontal: el área 3:4 queda pequeña → pausa y aviso
    this.landscape = false;
    const onResize = () => {
      const was = this.landscape;
      this.landscape = this.touchOnly && window.innerWidth > window.innerHeight;
      if (this.landscape && !was) this.pause();
    };
    window.addEventListener('resize', onResize);
    onResize();

    this._ms = { update: 0, render: 0 };
  }

  /**
   * Pantalla pequeña (área de juego < ~550 px CSS de ancho, p. ej. móviles en vertical):
   * HUD y menús usan textos de escala 2 como mínimo para que se lean bien.
   */
  get compact() { return this.renderer.scale < 1.15; }

  /** Modo mando a distancia: activado en Opciones, o automático si parece una TV. */
  get remoteMode() {
    const r = store.settings.remote;
    return r === 'on' || (r === 'auto' && this.tvDetected && !this.touchOnly);
  }

  /** El P2 existe con teclado en PC, o con un mando (solo táctil o mando a distancia). */
  canJoin(i) { return i === 0 || (!this.touchOnly && !this.input.remote) || !!this.input.pads[1]; }

  _hasLivingPartner(deadIndex) {
    return this.players.some((p, i) => i !== deadIndex && p.alive);
  }

  /* ═══════════════════════ Ciclo de partida ═══════════════════════ */

  _resetRun() {
    const sp = this.playerSprites;
    this.players = [
      new Player(0, sp[0], GAME_W * 0.33, GAME_H - 110),
      new Player(1, sp[1], GAME_W * 0.67, GAME_H - 110),
    ];
    for (const b of this.bolts) b.t = -1;
    this.playerBullets.clear();
    this.enemyBullets.clear();
    this.enemies.clear();
    this.particles.clear();
    this.powerups.clear();
    this.boss.active = false;
    this.stage = new StageManager(this.enemies, this.boss);
    this._loopFlash = 0;
    this._shootTimers = [0, 0];
    this._alarmT = [0, 0];
    this.run = { kills: 0, bosses: 0, time: 0, recorded: false };
  }

  /** Empieza una partida nueva (1 o 2 jugadores). Los aviones entran con un rayo. */
  startRun(numPlayers) {
    this.runPlayers = numPlayers;
    this._resetRun();
    const solo = !(numPlayers === 2 && this.canJoin(1));
    if (solo) this.players[0].homeX = GAME_W / 2;
    this.bolts[0].strike(this.players[0].homeX, this.players[0].homeY);
    if (!solo) this.bolts[1].strike(this.players[1].homeX, this.players[1].homeY);
    audio.sfxLightning();
    this.state = 'play';
    this.menu.close();
    audio.startMusic();
    audio.resumeMusic();
    keepAwake(true);
    if (this.input.remote) this.hud.toast('OK x2 = LOOP · ATRÁS = PAUSA', 3.5);
  }

  pause() {
    this._last = null;
    if (this.state !== 'play' || (this.menu.isOpen && !this.menu.counting)) return;
    this.menu.openPause();
    audio.pauseMusic();
    keepAwake(false);
  }

  /** Reanudación controlada: cuenta atrás antes de volver al combate. */
  resume() { this.menu.openCountdown(); }

  finishResume() {
    this.menu.close();
    audio.resumeMusic();
    keepAwake(true);
  }

  quitToTitle() {
    keepAwake(false);
    this._recordRun();
    this._resetRun();
    this.state = 'title';
    this.menu.openTitle(true);
    audio.startMusic();
    audio.resumeMusic();
  }

  _recordRun() {
    if (this.run.recorded) return;
    this.run.recorded = true;
    if (this.run.time < 1) return;
    store.recordRun({ kills: this.run.kills, bosses: this.run.bosses, stage: this.stage.stageNum, time: this.run.time });
  }

  _triggerGameOver() {
    if (this.state === 'over') return;
    this.state = 'over';
    for (const p of this.players) if (p.state === 'dead') p.state = 'gone';
    this._recordRun();
    keepAwake(false);
    audio.stopMusic();
    audio.sfxGameOver();
    this.menu.openGameOver();
  }

  /* ═══════════════════════ Ajustes ═══════════════════════ */

  applySettings() {
    const s = store.settings;
    audio.applySettings(s);
    if (this.touch) {
      this.touch.opacity = s.touchOpacity;
      this.touch.btnScale = s.btnScale;
    }
    this.input.remote = this.remoteMode;
    // Una entrada extra en el historial para que Atrás llegue como popstate y no cierre el juego
    if (this.input.remote && !this._backTrap) {
      this._backTrap = true;
      history.pushState({ game1941: true }, '');
    }
  }

  setSetting(key, value) {
    store.settings[key] = value;
    store.save();
    this.applySettings();
  }

  /* ═══════════════════════ Bucle ═══════════════════════ */

  start() { requestAnimationFrame(this._frame); }

  _frame = (now) => {
    requestAnimationFrame(this._frame);
    if (this._last === null) this._last = now;
    const raw = (now - this._last) / 1000;
    this._last = now;
    const dt = Math.min(raw, MAX_DT);
    if (raw > 0) this.fps += (1 / raw - this.fps) * 0.05;

    const input = this.input;
    input.pollGamepads();
    const combat = this.state === 'play' && !this.menu.isOpen;
    if (this.touch) {
      this.touch.setSuspended(!combat);
      this.touch.update(dt);
    }

    if (input.wasPressed('KeyM')) {
      this.setSetting('muted', !store.settings.muted);
      this.hud.toast(store.settings.muted ? 'SONIDO: NO' : 'SONIDO: SÍ');
    }
    if (input.wasPressed('F3')) this.debug = !this.debug;
    this.hud.update(dt);

    if (combat) {
      if (input.pausePressed()) this.pause();
      else {
        if (this.debug) {
          if (input.wasPressed('Digit1')) this._killPlayer(0);
          if (input.wasPressed('Digit2')) this._killPlayer(1);
        }
        const t0 = performance.now();
        this.update(dt);
        this._ms.update += (performance.now() - t0 - this._ms.update) * 0.1;
      }
    } else {
      if (this.state !== 'play') this.background.update(dt);
      if (this.state === 'over') this.particles.update(dt);
      this.menu.update(dt, input, this.pointer);
    }

    const t1 = performance.now();
    this.render();
    this._ms.render += (performance.now() - t1 - this._ms.render) * 0.1;
    input.endFrame();
    this.pointer.endFrame();
  };

  update(dt) {
    this.run.time += dt;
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
          return;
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
      if (wasCharging && !p.charging) audio.sfxChargeRelease(p._lastChargeFull);
      if (p.charging) audio.sfxChargeLoop(p.chargeT, CHARGE.threshold, CHARGE.time);

      // Alarma de vitalidad baja
      if (p.alive && p.hp === 1) {
        this._alarmT[p.index] -= dt;
        if (this._alarmT[p.index] <= 0) { audio.sfxLowHp(); this._alarmT[p.index] = 1.1; }
      } else this._alarmT[p.index] = 0;
    }

    const activos = this.players.filter((p) => p.state !== 'absent');
    if (activos.length > 0 && activos.every((p) => p.state === 'dead' || p.state === 'gone')) {
      this._triggerGameOver();
      return;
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
    this.run.kills++;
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
    this.run.bosses++;
    audio.sfxBossDeath();
    for (let i = 0; i < 6; i++) {
      const ox = (Math.random() - 0.5) * 60;
      const oy = (Math.random() - 0.5) * 40;
      this.particles.spawnExplosion(b.x + ox, b.y + oy, 2);
    }
    this.particles.spawnScore(b.x, b.y - 30, b.score);
    for (const p of this.players) {
      if (p.alive) p.score += b.score;
    }
    for (let i = 0; i < 4; i++) {
      const ox = (Math.random() - 0.5) * 80;
      this.powerups.spawn(randomPuType(), b.x + ox, b.y);
    }
    this.enemyBullets.clear();
  }

  _onPlayerHit(p, dmg) {
    this.particles.spawnExplosion(p.x, p.y, 0.6);
    const delay = this._hasLivingPartner(p.index) ? PLAYER.respawnDelay : 0;
    const wasDead = !p.alive;
    p.takeDamage(dmg, delay);
    if (!wasDead && !p.alive) audio.sfxPlayerDeath();
    else if (!wasDead) audio.sfxPlayerHit();
  }

  _onPowerup(p, type) {
    this.particles.spawnHit(p.x, p.y);
    audio.sfxPowerup();
    switch (type) {
      case 'pow':
        if (p.weaponLevel < 4) p.weaponLevel++;
        else { p.score += 500; this.particles.spawnScore(p.x, p.y - 16, 500); }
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
    p.invuln = 0;
    const delay = this._hasLivingPartner(index) ? PLAYER.respawnDelay : 0;
    p.takeDamage(1, delay);
  }

  /* ═══════════════════════ RENDER ═══════════════════════ */

  render() {
    const r = this.renderer, ctx = r.ctx;

    this.background.drawBack(ctx);

    if (this.state !== 'title') {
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
    }

    this.background.drawFront(ctx);

    if (this.state !== 'title') {
      for (const b of this.bolts) b.draw(ctx);
      this.hud.draw(ctx, this);
      if (this.state === 'play') this.stage.drawBanner(ctx, r);
    }

    if (this.state === 'play' && this.touch) {
      const p = this.players[0];
      const charge = p.alive && p.charging
        ? Math.min(1, (p.chargeT - CHARGE.threshold) / (CHARGE.time - CHARGE.threshold)) : -1;
      this.touch.draw(ctx, charge, p.alive ? p.loopCharges : 0);
    }

    this.menu.draw(ctx);
    this.hud.drawToast(ctx);

    if (this.landscape && this.menu.isOpen) {
      ctx.fillStyle = 'rgba(120,20,10,0.92)';
      ctx.fillRect(0, GAME_H - 64, GAME_W, 30);
      drawText(ctx, 'GIRA EL MÓVIL A VERTICAL', GAME_W / 2, GAME_H - 56, { scale: 2, color: '#ffffff', align: 'center' });
    }

    if (this.debug) {
      const y0 = 72;
      r.text(`${this.fps.toFixed(0)} FPS  UPD ${this._ms.update.toFixed(2)}MS  REN ${this._ms.render.toFixed(2)}MS  X${r.scale.toFixed(2)}  ${this.state}`,
        6, y0, { size: 8, color: '#7dff7d' });
      for (const p of this.players) {
        r.text(`P${p.index + 1}:${p.state} HP:${p.hp} W:${p.weaponLevel} L:${p.loopCharges} CH:${p.chargeT.toFixed(1)}`,
          6, y0 + 10 + p.index * 10, { size: 8, color: '#7dff7d' });
      }
      r.text(`B:${this.playerBullets.count}/${this.enemyBullets.count} E:${this.enemies.count} PU:${this.powerups.count}`,
        6, y0 + 30, { size: 8, color: '#7dff7d' });
      r.text(`STG:${this.stage.stageNum} ${this.stage.state} W:${this.stage.waveIndex}/${this.stage.waves.length} BOSS:${this.boss.active ? this.boss.hp : '-'}`,
        6, y0 + 40, { size: 8, color: '#7dff7d' });
    }
  }
}
