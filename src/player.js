/** Jugador: movimiento, alabeo visual, animación de hélices y dibujo. */
import { GAME_W, GAME_H, PLAYER } from './config.js';
import { clamp } from './utils.js';

export class Player {
  /**
   * @param {number} index 0 = P1 (verde), 1 = P2 (marrón)
   * @param {{frames:HTMLCanvasElement[], shadow:HTMLCanvasElement, width:number, height:number}} sprite
   */
  constructor(index, sprite, x, y) {
    this.index = index;
    this.sprite = sprite;
    this.x = x;
    this.y = y;
    this.bank = 0;       // alabeo suavizado en [-1,1]
    this.propT = 0;
  }

  /** @param {number} dt  @param {{x:number,y:number}} st estado de entrada */
  update(dt, st) {
    const half = PLAYER.margin;
    this.x = clamp(this.x + st.x * PLAYER.speed * dt, half, GAME_W - half);
    this.y = clamp(this.y + st.y * PLAYER.speed * dt, half, GAME_H - half);
    this.bank += (st.x - this.bank) * Math.min(1, PLAYER.bankSmooth * dt);
    this.propT += dt;
  }

  /** Sombra sobre el océano (se dibuja antes que los aviones). */
  drawShadow(ctx) {
    const s = this.sprite;
    ctx.drawImage(s.shadow, Math.round(this.x - s.width / 2 + 16), Math.round(this.y - s.height / 2 + 22));
  }

  draw(ctx) {
    const s = this.sprite;
    const img = s.frames[Math.floor(this.propT * PLAYER.propFps) % s.frames.length];
    // Alabeo: estrecha el sprite en pasos pares para mantener el pixel art nítido
    const w = Math.round((s.width * (1 - 0.14 * Math.abs(this.bank))) / 2) * 2;
    ctx.drawImage(img, Math.round(this.x - w / 2), Math.round(this.y - s.height / 2), w, s.height);
  }
}
