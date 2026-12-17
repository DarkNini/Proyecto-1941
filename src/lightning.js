/**
 * Rayo de entrada: cae desde el cielo hasta la posición del jugador que entra
 * (o reaparece). Dibujado proceduralmente (polilíneas con brillo) + destello de pantalla.
 * Un solo objeto reutilizable por jugador (sin asignaciones por fotograma).
 */
import { GAME_W, GAME_H } from './config.js';

const DURATION = 0.55;   // s totales del efecto
const IMPACT = 0.16;     // s hasta el impacto (momento en que aparece el avión)
const BOLT_VISIBLE = 0.36;

export class Lightning {
  constructor() {
    this.t = -1;
    this.x = 0;
    this.y = 0;
    this.fired = false;
    this.variants = [];    // 3 formas del rayo que alternan para dar chisporroteo
  }

  get active() { return this.t >= 0; }

  /** Inicia un rayo que impacta en (x, y). */
  strike(x, y) {
    this.t = 0;
    this.x = x;
    this.y = y;
    this.fired = false;
    this.variants.length = 0;
    for (let v = 0; v < 3; v++) this.variants.push(this._makeBolt());
  }

  _makeBolt() {
    const main = [];
    const n = Math.max(4, Math.ceil(this.y / 28));
    const startX = this.x + (Math.random() - 0.5) * 90;
    for (let k = 0; k <= n; k++) {
      const f = k / n;
      const amp = 26 * (1 - f) + 4;
      const px = k === n ? this.x : startX + (this.x - startX) * f + (Math.random() - 0.5) * 2 * amp;
      main.push(px, this.y * f);
    }
    // Dos ramificaciones cortas
    const forks = [];
    for (let b = 0; b < 2; b++) {
      const k = 1 + Math.floor(Math.random() * (n - 2));
      let px = main[k * 2], py = main[k * 2 + 1];
      const dir = Math.random() < 0.5 ? -1 : 1;
      const fork = [px, py];
      for (let s = 0; s < 3; s++) {
        px += dir * (10 + Math.random() * 14);
        py += 14 + Math.random() * 14;
        fork.push(px, py);
      }
      forks.push(fork);
    }
    return { main, forks };
  }

  /** Avanza el efecto. Devuelve true UNA vez, en el fotograma del impacto. */
  update(dt) {
    if (this.t < 0) return false;
    this.t += dt;
    if (this.t >= DURATION) { this.t = -1; return false; }
    if (!this.fired && this.t >= IMPACT) { this.fired = true; return true; }
    return false;
  }

  _stroke(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
  }

  draw(ctx) {
    if (this.t < 0) return;
    const t = this.t;

    // Destello de pantalla centrado en el impacto
    const flash = 0.5 * Math.max(0, 1 - Math.abs(t - IMPACT) / 0.12);
    if (flash > 0) {
      ctx.fillStyle = `rgba(235,245,255,${flash.toFixed(3)})`;
      ctx.fillRect(0, 0, GAME_W, GAME_H);
    }

    // Rayo (3 pasadas: halo, cuerpo, núcleo)
    if (t < BOLT_VISIBLE) {
      const v = this.variants[Math.floor(t * 30) % this.variants.length];
      const a = t < BOLT_VISIBLE * 0.7 ? 1 : 1 - (t - BOLT_VISIBLE * 0.7) / (BOLT_VISIBLE * 0.3);
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'butt';
      ctx.globalAlpha = 0.3 * a; ctx.strokeStyle = '#6fa8ff'; ctx.lineWidth = 10;
      this._stroke(ctx, v.main);
      ctx.globalAlpha = 0.9 * a; ctx.strokeStyle = '#9fe4ff'; ctx.lineWidth = 4;
      this._stroke(ctx, v.main);
      for (const f of v.forks) this._stroke(ctx, f);
      ctx.globalAlpha = a; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      this._stroke(ctx, v.main);
      ctx.globalAlpha = 1;
    }

    // Onda de choque en el punto de impacto
    if (t >= IMPACT) {
      const k = (t - IMPACT) / (DURATION - IMPACT);
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = '#bfeaff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y, 12 + k * 46, (12 + k * 46) * 0.7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}
