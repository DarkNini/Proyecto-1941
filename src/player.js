/**
 * Jugador: ciclo de vida (ausente → vivo → muerto → reaparece con rayo),
 * movimiento, alabeo visual, animación de hélices y dibujo.
 */
import { GAME_W, GAME_H, PLAYER } from './config.js';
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
  }

  get alive() { return this.state === 'alive'; }

  /** Aparece en su posición de inicio (tras el impacto del rayo). */
  enter() {
    this.state = 'alive';
    this.x = this.homeX;
    this.y = this.homeY;
    this.bank = 0;
    this.spawnT = 0;
  }

  /**
   * Queda fuera de combate.
   * @param {number} [respawnDelay=0] segundos de espera antes de poder reaparecer.
   *   Game.js pasa PLAYER.respawnDelay cuando el compañero sigue vivo; 0 si no hay compañero
   *   (Game Over inmediato, gestionado por game.js).
   */
  kill(respawnDelay = 0) {
    if (this.state === 'alive') {
      this.state = 'dead';
      this.deadTimer = respawnDelay;
    }
  }

  /** true cuando está muerto y la cuenta regresiva ya terminó. */
  get canRespawn() { return this.state === 'dead' && this.deadTimer <= 0; }

  /** @param {number} dt  @param {{x:number,y:number}} st estado de entrada */
  update(dt, st) {
    if (!this.alive) return;
    const m = PLAYER.margin;
    this.x = clamp(this.x + st.x * PLAYER.speed * dt, m, GAME_W - m);
    this.y = clamp(this.y + st.y * PLAYER.speed * dt, m, GAME_H - m);
    this.bank += (st.x - this.bank) * Math.min(1, PLAYER.bankSmooth * dt);
    this.propT += dt;
    this.spawnT += dt;
  }

  /** Sombra sobre el océano (se dibuja antes que los aviones). */
  drawShadow(ctx) {
    if (!this.alive) return;
    const s = this.sprite;
    ctx.drawImage(s.shadow, Math.round(this.x - s.width / 2 + 16), Math.round(this.y - s.height / 2 + 22));
  }

  draw(ctx) {
    if (!this.alive) return;
    // Parpadeo rápido durante la materialización tras el rayo
    if (this.spawnT < 0.35 && Math.floor(this.spawnT * 24) % 2 === 1) return;
    const s = this.sprite;
    const img = s.frames[Math.floor(this.propT * PLAYER.propFps) % s.frames.length];
    // Alabeo: estrecha el sprite en pasos pares para mantener el pixel art nítido
    const w = Math.round((s.width * (1 - 0.14 * Math.abs(this.bank))) / 2) * 2;
    ctx.drawImage(img, Math.round(this.x - w / 2), Math.round(this.y - s.height / 2), w, s.height);
  }
}
