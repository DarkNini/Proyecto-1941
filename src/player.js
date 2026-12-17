/**
 * Jugador: ciclo de vida (ausente → vivo → muerto → reaparece con rayo),
 * vitalidad segmentada, invulnerabilidad temporal, disparo y dibujo.
 */
import { GAME_W, GAME_H, PLAYER, BULLET } from './config.js';
import { clamp } from './utils.js';

export class Player {
  /**
   * @param {number} index 0 = P1 (verde), 1 = P2 (marrón)
   * @param {object} sprite sprite del avión (ver sprites.js)
   * @param {number} homeX posición de entrada
   * @param {number} homeY
   */
  constructor(index, sprite, homeX, homeY) {
    this.index = index;
    this.sprite = sprite;
    this.homeX = homeX;
    this.homeY = homeY;
    this.x = homeX;
    this.y = homeY;
    /** 'absent' (nunca entró), 'alive', 'dead' (esperando reentrada) o 'gone' (sin reaparición posible). */
    this.state = 'absent';
    this.bank = 0;
    this.propT = 0;
    this.spawnT = 0;     // tiempo desde la aparición (parpadeo de materialización)
    this.deadTimer = 0;  // cuenta regresiva antes de poder reaparecer (s)

    // ── Vitalidad ──
    this.hp = PLAYER.hp;
    this.maxHp = PLAYER.maxHp;
    this.invuln = 0;     // s restantes de invulnerabilidad

    // ── Hitbox (menor que el sprite) ──
    this.hitW = PLAYER.hitW;
    this.hitH = PLAYER.hitH;

    // ── Disparo ──
    this.fireTimer = 0;  // cooldown entre disparos
    this.score = 0;
  }

  get alive() { return this.state === 'alive'; }

  /** Aparece en su posición de inicio (tras el impacto del rayo). */
  enter() {
    this.state = 'alive';
    this.x = this.homeX;
    this.y = this.homeY;
    this.bank = 0;
    this.spawnT = 0;
    this.hp = PLAYER.hp;
    this.invuln = PLAYER.invulnTime;   // invulnerable al entrar
    this.fireTimer = 0;
  }

  /**
   * Recibe daño. Devuelve true si muere.
   * @param {number} dmg bloques de daño
   * @param {number} respawnDelay delay antes de poder reaparecer (lo pone game.js)
   */
  takeDamage(dmg, respawnDelay = 0) {
    if (this.invuln > 0 || !this.alive) return false;
    this.hp -= dmg;
    if (this.hp <= 0) {
      this.hp = 0;
      this.kill(respawnDelay);
      return true;
    }
    this.invuln = PLAYER.invulnTime;
    return false;
  }

  /** Queda fuera de combate. */
  kill(respawnDelay = 0) {
    if (this.state === 'alive') {
      this.state = 'dead';
      this.deadTimer = respawnDelay;
    }
  }

  /** true cuando está muerto y la cuenta regresiva ya terminó. */
  get canRespawn() { return this.state === 'dead' && this.deadTimer <= 0; }

  /**
   * @param {number} dt
   * @param {{x:number, y:number, fire:boolean}} st estado de entrada
   * @param {import('./projectiles.js').BulletPool} [bullets] pool de balas del jugador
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

    // ── Disparo ──
    this.fireTimer -= dt;
    if (st.fire && this.fireTimer <= 0 && bullets) {
      this.fireTimer = PLAYER.fireRate;
      // Dos balas (una por motor)
      const off = 8;
      bullets.fire(this.x - off, this.y - 14, 0, -PLAYER.bulletSpeed,
        { w: BULLET.playerW, h: BULLET.playerH, dmg: BULLET.playerDmg, color: '#ffe866', glow: '#fff5aa' });
      bullets.fire(this.x + off, this.y - 14, 0, -PLAYER.bulletSpeed,
        { w: BULLET.playerW, h: BULLET.playerH, dmg: BULLET.playerDmg, color: '#ffe866', glow: '#fff5aa' });
    }
  }

  /** Sombra sobre el océano. */
  drawShadow(ctx) {
    if (!this.alive) return;
    const s = this.sprite;
    ctx.drawImage(s.shadow, Math.round(this.x - s.width / 2 + 16), Math.round(this.y - s.height / 2 + 22));
  }

  draw(ctx) {
    if (!this.alive) return;
    // Parpadeo durante materialización
    if (this.spawnT < 0.35 && Math.floor(this.spawnT * 24) % 2 === 1) return;
    // Parpadeo de invulnerabilidad
    if (this.invuln > 0 && Math.floor(this.invuln * 16) % 2 === 1) return;

    const s = this.sprite;
    const img = s.frames[Math.floor(this.propT * PLAYER.propFps) % s.frames.length];
    const w = Math.round((s.width * (1 - 0.14 * Math.abs(this.bank))) / 2) * 2;
    ctx.drawImage(img, Math.round(this.x - w / 2), Math.round(this.y - s.height / 2), w, s.height);

    // Humo con vitalidad baja (≤1 bloque)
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
