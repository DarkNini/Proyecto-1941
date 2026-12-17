/**
 * Game: bucle principal (requestAnimationFrame + delta time acotado),
 * pausa automática y orquestación de update/render.
 */
import { GAME_W, GAME_H, MAX_DT } from './config.js';
import { Background } from './background.js';
import { Player } from './player.js';
import { buildPlayerSprites } from './sprites.js';

export class Game {
  /** @param {{renderer:import('./renderer.js').Renderer, input:import('./input.js').Input, players?:number, debug?:boolean}} o */
  constructor({ renderer, input, players = 1, debug = false }) {
    this.renderer = renderer;
    this.input = input;
    this.debug = debug;
    this.paused = false;
    this.fps = 60;
    this._last = null;

    this.background = new Background();
    const sprites = buildPlayerSprites();
    this.players = [];
    if (players === 2) {
      this.players.push(new Player(0, sprites[0], GAME_W * 0.33, GAME_H - 110));
      this.players.push(new Player(1, sprites[1], GAME_W * 0.67, GAME_H - 110));
    } else {
      this.players.push(new Player(0, sprites[0], GAME_W / 2, GAME_H - 110));
    }

    // Pausa al ocultar la pestaña/app; la reanudación es manual (Escape)
    document.addEventListener('visibilitychange', () => { if (document.hidden) this._pause(); });
    window.addEventListener('pagehide', () => this._pause());
  }

  start() {
    requestAnimationFrame(this._frame);
  }

  _pause() {
    this.paused = true;
    this._last = null;               // evita un dt enorme al volver
  }

  _frame = (now) => {
    requestAnimationFrame(this._frame);
    if (this._last === null) this._last = now;
    const raw = (now - this._last) / 1000;
    this._last = now;
    const dt = Math.min(raw, MAX_DT);           // límite anti-saltos
    if (raw > 0) this.fps += (1 / raw - this.fps) * 0.05;

    const input = this.input;
    if (input.wasPressed('Escape')) { this.paused = !this.paused; }
    if (input.wasPressed('F3')) this.debug = !this.debug;

    if (!this.paused) this.update(dt);
    this.render();
    input.endFrame();
  };

  update(dt) {
    this.background.update(dt);
    for (const p of this.players) p.update(dt, this.input.getState(p.index));
  }

  render() {
    const r = this.renderer, ctx = r.ctx;
    this.background.drawBack(ctx);
    for (const p of this.players) p.drawShadow(ctx);
    for (const p of this.players) p.draw(ctx);
    this.background.drawFront(ctx);

    if (this.paused) {
      ctx.fillStyle = 'rgba(0,0,12,0.55)';
      ctx.fillRect(0, 0, GAME_W, GAME_H);
      r.text('PAUSA', GAME_W / 2, GAME_H / 2 - 24, { size: 32, align: 'center', color: '#ffd84a' });
      r.text('Esc para reanudar', GAME_W / 2, GAME_H / 2 + 20, { size: 14, align: 'center' });
    }
    if (this.debug) {
      r.text(`${this.fps.toFixed(0)} FPS  x${r.scale.toFixed(2)}`, 6, 6, { size: 11, color: '#7dff7d' });
    }
  }
}
