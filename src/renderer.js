/**
 * Renderer: gestiona el canvas de 480x640 y su escalado proporcional.
 * La resolución interna nunca cambia; solo cambia el tamaño CSS, con
 * image-rendering: pixelated, de modo que los sprites no se deforman.
 */
import { GAME_W, GAME_H } from './config.js';

export class Renderer {
  /** @param {HTMLCanvasElement} canvas  @param {HTMLElement} host contenedor que define el espacio disponible */
  constructor(canvas, host) {
    this.canvas = canvas;
    this.host = host;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;
    this.scale = 1;

    const refit = () => this.fit();
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(refit).observe(host);
    window.addEventListener('resize', refit);
    window.addEventListener('orientationchange', refit);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', refit);
    this.fit();
  }

  /** Calcula el mayor tamaño 3:4 que cabe en el espacio disponible (sin zonas seguras). */
  fit() {
    const cs = getComputedStyle(this.host);
    const availW = this.host.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const availH = this.host.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (availW <= 0 || availH <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    const s = Math.min(availW / GAME_W, availH / GAME_H);
    // Ajusta a píxeles físicos enteros para que no queden bordes difusos
    const cssW = Math.floor(GAME_W * s * dpr) / dpr;
    const cssH = Math.floor(GAME_H * s * dpr) / dpr;
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    this.scale = cssW / GAME_W;
  }

  clear(color = '#000') {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(0, 0, GAME_W, GAME_H);
  }

  /** Texto monoespaciado con contorno (provisional; fuente bitmap propia en Fase 7). */
  text(str, x, y, { size = 12, color = '#fff', align = 'left', outline = '#000' } = {}) {
    const c = this.ctx;
    c.font = `bold ${size}px monospace`;
    c.textAlign = align;
    c.textBaseline = 'top';
    c.lineWidth = 3;
    c.strokeStyle = outline;
    c.lineJoin = 'round';
    c.strokeText(str, x, y);
    c.fillStyle = color;
    c.fillText(str, x, y);
  }
}
