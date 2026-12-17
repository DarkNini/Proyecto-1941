/**
 * Jugador: ciclo de vida, vitalidad, invulnerabilidad, disparo (normal + carga),
 * niveles de arma, loop/barrel roll, dibujo.
 */
import { GAME_W, GAME_H, PLAYER, BULLET, CHARGE, LOOP } from './config.js';
import { clamp } from './utils.js';

export class Player {
  constructor(index, sprite, homeX, homeY) {
    this.index = index;
    this.sprite = sprite;
    this.homeX = homeX;
    this.homeY = homeY;
    this.x = homeX;
    this.y = homeY;
    this.state = 'absent';
    this.bank = 0;
    this.propT = 0;
    this.spawnT = 0;
    this.deadTimer = 0;

    // ── Vitalidad ──
    this.hp = PLAYER.hp;
    this.maxHp = PLAYER.maxHp;
    this.invuln = 0;

    // ── Hitbox ──
    this.hitW = PLAYER.hitW;
    this.hitH = PLAYER.hitH;

    // ── Disparo ──
    this.fireTimer = 0;
    this.score = 0;

    // ── Nivel de arma (1-4) ──
    this.weaponLevel = 1;

    // ── Charge Shot ──
    this.chargeT = 0;         // tiempo acumulado de carga
    this.charging = false;     // está cargando actualmente
    this._wasFiring = false;   // fire en el fotograma anterior
    this._lastChargeFull = false;

    // ── Loop / Barrel Roll ──
    this.loopCharges = LOOP.charges;
    this.loopT = 0;            // temporizador durante el loop (0 = no looping)
    this.loopCooldown = 0;     // pausa post-loop
  }

  get alive() { return this.state === 'alive'; }
  get looping() { return this.loopT > 0; }

  enter() {
    this.state = 'alive';
    this.x = this.homeX;
    this.y = this.homeY;
    this.bank = 0;
    this.spawnT = 0;
    this.hp = PLAYER.hp;
    this.invuln = PLAYER.invulnTime;
    this.fireTimer = 0;
    this.chargeT = 0;
    this.charging = false;
    this._wasFiring = false;
    this.loopT = 0;
    this.loopCooldown = 0;
    if (this.weaponLevel > 1) this.weaponLevel = Math.max(1, this.weaponLevel - 1);
  }

  takeDamage(dmg, respawnDelay = 0) {
    if (this.invuln > 0 || !this.alive || this.looping) return false;
    this.hp -= dmg;
    if (this.hp <= 0) {
      this.hp = 0;
      this.kill(respawnDelay);
      return true;
    }
    this.invuln = PLAYER.invulnTime;
    return false;
  }

  kill(respawnDelay = 0) {
    if (this.state === 'alive') {
      this.state = 'dead';
      this.deadTimer = respawnDelay;
      this.loopT = 0;
      this.chargeT = 0;
      this.charging = false;
    }
  }

  get canRespawn() { return this.state === 'dead' && this.deadTimer <= 0; }

  /**
   * @param {number} dt
   * @param {{x:number, y:number, fire:boolean, loop:boolean, firePressed:boolean, loopPressed:boolean}} st
   * @param {import('./projectiles.js').BulletPool} [bullets]
   */
  update(dt, st, bullets) {
    if (!this.alive) return;
    const m = PLAYER.margin;
    this.x = clamp(this.x + st.x * PLAYER.speed * dt, m, GAME_W - m);
    this.y = clamp(this.y + st.y * PLAYER.speed * dt, m, GAME_H - m);
    this.bank += (st.x - this.bank) * Math.min(1, PLAYER.bankSmooth * dt);
    this.propT += dt;
    this.spawnT += dt;
    if (this.invuln > 0) this.invuln -= dt;

    // ── Loop / Barrel Roll ──
    if (this.loopT > 0) {
      this.loopT -= dt;
      if (this.loopT <= 0) {
        this.loopT = 0;
        this.loopCooldown = LOOP.cooldown;
      }
    }
    if (this.loopCooldown > 0) this.loopCooldown -= dt;

    if (st.loopPressed && !this.looping && this.loopCooldown <= 0 && this.loopCharges > 0) {
      this.loopCharges--;
      this.loopT = LOOP.duration;
      this.invuln = Math.max(this.invuln, LOOP.duration + 0.1);
    }

    // ── Disparo + Charge Shot ──
    this.fireTimer -= dt;
    const fireNow = st.fire;
    const fireReleased = this._wasFiring && !fireNow;
    this._wasFiring = fireNow;

    if (fireNow && !this.looping) {
      this.chargeT += dt;
      // Disparos normales con cadencia reducida durante carga
      const rate = this.chargeT > CHARGE.threshold
        ? PLAYER.fireRate / CHARGE.slowRate
        : PLAYER.fireRate;
      if (this.fireTimer <= 0 && bullets) {
        this.fireTimer = rate;
        this._fireNormal(bullets);
      }
    }

    if (fireReleased && this.chargeT >= CHARGE.threshold && bullets && !this.looping) {
      this._fireCharged(bullets);
    }

    // Disparo automático (mando a distancia): dispara sin mantener el botón; mantenerlo sigue cargando
    if (st.autofire && !fireNow && !this.looping && this.fireTimer <= 0 && bullets) {
      this.fireTimer = PLAYER.fireRate;
      this._fireNormal(bullets);
    }

    if (!fireNow) {
      this.chargeT = 0;
      this.charging = false;
    } else {
      this.charging = this.chargeT >= CHARGE.threshold;
    }
  }

  _fireNormal(bullets) {
    const lvl = this.weaponLevel;
    const spd = -PLAYER.bulletSpeed;
    const opts = { w: BULLET.playerW, h: BULLET.playerH, dmg: BULLET.playerDmg, color: '#ffe866', glow: '#fff5aa' };
    const y0 = this.y - 14;

    if (lvl === 1) {
      bullets.fire(this.x - 8, y0, 0, spd, opts);
      bullets.fire(this.x + 8, y0, 0, spd, opts);
    } else if (lvl === 2) {
      bullets.fire(this.x, y0, 0, spd, opts);
      const ang = 0.12;
      bullets.fire(this.x - 10, y0, Math.sin(-ang) * -spd, Math.cos(ang) * spd, opts);
      bullets.fire(this.x + 10, y0, Math.sin(ang) * -spd, Math.cos(ang) * spd, opts);
    } else if (lvl === 3) {
      bullets.fire(this.x - 6, y0, 0, spd, opts);
      bullets.fire(this.x + 6, y0, 0, spd, opts);
      const ang = 0.18;
      bullets.fire(this.x - 12, y0, Math.sin(-ang) * -spd, Math.cos(ang) * spd, opts);
      bullets.fire(this.x + 12, y0, Math.sin(ang) * -spd, Math.cos(ang) * spd, opts);
    } else {
      bullets.fire(this.x, y0, 0, spd, opts);
      for (const a of [0.1, 0.22]) {
        bullets.fire(this.x - 8, y0, Math.sin(-a) * -spd, Math.cos(a) * spd, opts);
        bullets.fire(this.x + 8, y0, Math.sin(a) * -spd, Math.cos(a) * spd, opts);
      }
    }
  }

  _fireCharged(bullets) {
    const full = this.chargeT >= CHARGE.time;
    this._lastChargeFull = full;
    const dmg = full ? CHARGE.dmgFull : CHARGE.dmgPartial;
    const count = full ? CHARGE.spreadCount : 3;
    const opts = { w: CHARGE.bulletW, h: CHARGE.bulletH, dmg, color: '#66ddff', glow: '#aaeeff' };
    const y0 = this.y - 18;

    for (let i = 0; i < count; i++) {
      const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * CHARGE.spreadAngle * (count - 1);
      const vx = Math.sin(off) * CHARGE.speed;
      const vy = -Math.cos(off) * CHARGE.speed;
      bullets.fire(this.x, y0, vx, vy, opts);
    }
    this.chargeT = 0;
    this.charging = false;
  }

  drawShadow(ctx) {
    if (!this.alive) return;
    const s = this.sprite;
    ctx.drawImage(s.shadow, Math.round(this.x - s.width / 2 + 16), Math.round(this.y - s.height / 2 + 22));
  }

  draw(ctx) {
    if (!this.alive) return;
    if (this.spawnT < 0.35 && Math.floor(this.spawnT * 24) % 2 === 1) return;
    if (this.invuln > 0 && !this.looping && Math.floor(this.invuln * 16) % 2 === 1) return;

    const s = this.sprite;
    const img = s.frames[Math.floor(this.propT * PLAYER.propFps) % s.frames.length];

    // Loop animation: scale oscillation
    if (this.looping) {
      const t = 1 - this.loopT / LOOP.duration;
      const scaleX = Math.cos(t * Math.PI * 2) * 0.6 + 0.4;
      const w = Math.round(s.width * scaleX);
      ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.cos(t * Math.PI * 2));
      ctx.drawImage(img, Math.round(this.x - w / 2), Math.round(this.y - s.height / 2), w, s.height);
      ctx.globalAlpha = 1;
      return;
    }

    const w = Math.round((s.width * (1 - 0.14 * Math.abs(this.bank))) / 2) * 2;
    ctx.drawImage(img, Math.round(this.x - w / 2), Math.round(this.y - s.height / 2), w, s.height);

    // Charge glow
    if (this.charging) {
      const f = Math.min(1, (this.chargeT - CHARGE.threshold) / (CHARGE.time - CHARGE.threshold));
      ctx.globalAlpha = 0.15 + 0.25 * f;
      ctx.fillStyle = f >= 1 ? '#66ddff' : '#aaddff';
      const gr = 14 + 10 * f;
      ctx.beginPath();
      ctx.arc(this.x, this.y, gr, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Smoke at low HP
    if (this.hp <= 1 && this.hp > 0) {
      const t = this.propT * 6;
      ctx.globalAlpha = 0.3 + 0.15 * Math.sin(t);
      ctx.fillStyle = '#444';
      const sx = this.x + Math.sin(t * 1.3) * 3;
      const sy = this.y + 10 + Math.sin(t * 0.9) * 2;
      ctx.fillRect(Math.round(sx - 3), Math.round(sy), 6, 4);
      ctx.fillRect(Math.round(sx - 2), Math.round(sy + 4), 4, 3);
      ctx.globalAlpha = 1;
    }
  }
}
