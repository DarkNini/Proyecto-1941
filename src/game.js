/**
 * Game: bucle principal (requestAnimationFrame + delta time acotado),
 * pausa automática, ciclo de vida de jugadores y orquestación de update/render.
 *
 * Reglas de muerte y reaparición:
 *   - Jugador solo (el otro absent o gone): muere → Game Over.
 *   - Dos jugadores activos y uno muere: cuenta regresiva de RESPAWN_DELAY segundos;
 *     cuando llega a cero, cualquier tecla del caído invoca el rayo y reaparece.
 *   - Si ambos mueren al mismo tiempo → Game Over.
 */
import { GAME_W, GAME_H, MAX_DT, PLAYER } from './config.js';
import { Background } from './background.js';
import { Player } from './player.js';
import { buildPlayerSprites } from './sprites.js';
import { Lightning } from './lightning.js';

export class Game {
  /** @param {{renderer:import('./renderer.js').Renderer, input:import('./input.js').Input, players?:number, debug?:boolean, touchOnly?:boolean}} o */
  constructor({ renderer, input, touch = null, players = 1, debug = false, touchOnly = false }) {
    this.renderer = renderer;
    this.input = input;
    this.touch = touch;              // TouchControls (puede ser null en PC puro)
    this.debug = debug;
    this.touchOnly = touchOnly;      // móvil/tablet sin teclado: solo existe el P1
    this.paused = false;
    this.gameOver = false;
    this.gameOverT = 0;              // tiempo transcurrido en Game Over (para animación)
    this.fps = 60;
    this._last = null;

    this.background = new Background();
    const sprites = buildPlayerSprites();
    this.players = [
      new Player(0, sprites[0], GAME_W * 0.33, GAME_H - 110),
      new Player(1, sprites[1], GAME_W * 0.67, GAME_H - 110),
    ];
    this.bolts = [new Lightning(), new Lightning()];

    // P1 empieza en combate; P2 entra con un rayo al pulsar cualquiera de sus teclas.
    this.players[0].enter();
    if (players === 2 && this.canJoin(1)) this.players[1].enter();
    if (!this.players[1].alive) this.players[0].homeX = this.players[0].x = GAME_W / 2;   // solo: centrado

    // Pausa al ocultar la pestaña/app; la reanudación es manual (Escape)
    document.addEventListener('visibilitychange', () => { if (document.hidden) this._pause(); });
    window.addEventListener('pagehide', () => this._pause());
  }

  /** El P2 solo existe con teclado (en pantallas táctiles no hay controles para él). */
  canJoin(i) { return i === 0 || !this.touchOnly; }

  /** ¿Hay un compañero vivo que justifique un temporizador de reaparición? */
  _hasLivingPartner(deadIndex) {
    return this.players.some((p, i) => i !== deadIndex && p.alive);
  }

  /** ¿El otro jugador alguna vez entró (no absent)? */
  _partnerEverJoined(index) {
    const other = this.players[1 - index];
    return other && other.state !== 'absent';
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
    if (this.touch) this.touch.update(dt);
    if (input.wasPressed('Escape')) { this.paused = !this.paused; }
    if (input.wasPressed('F3')) this.debug = !this.debug;
    if (this.debug) {                           // depuración: 1 / 2 derriban a P1 / P2
      if (input.wasPressed('Digit1')) this._killPlayer(0);
      if (input.wasPressed('Digit2')) this._killPlayer(1);
    }

    if (!this.paused) this.update(dt);
    this.render();
    input.endFrame();
  };

  update(dt) {
    if (this.gameOver) {
      this.gameOverT += dt;
      this.background.update(dt);
      return;
    }

    this.background.update(dt);
    const input = this.input;

    for (const p of this.players) {
      const bolt = this.bolts[p.index];

      // --- Gestión de muerte ---
      if (p.state === 'dead') {
        if (this._hasLivingPartner(p.index)) {
          // Compañero vivo: cuenta regresiva y luego puede reaparecer
          if (p.deadTimer > 0) {
            p.deadTimer -= dt;
            if (p.deadTimer < 0) p.deadTimer = 0;
          }
          // Tras la cuenta regresiva, cualquier tecla invoca el rayo
          if (p.canRespawn && !bolt.active && this.canJoin(p.index) && input.anyPressed(p.index)) {
            bolt.strike(p.homeX, p.homeY);
          }
        } else {
          // Sin compañero vivo → Game Over
          this._triggerGameOver();
        }
      }

      // --- Entrada inicial del P2 (absent → rayo) ---
      if (p.state === 'absent' && !bolt.active && this.canJoin(p.index) && input.anyPressed(p.index)) {
        bolt.strike(p.homeX, p.homeY);
      }

      if (bolt.update(dt)) p.enter();               // el avión aparece en el impacto
      p.update(dt, input.getState(p.index));
    }

    // Comprobar si todos los jugadores activos están muertos (muerte simultánea)
    const activePlayers = this.players.filter(p => p.state !== 'absent');
    if (activePlayers.length > 0 && activePlayers.every(p => p.state === 'dead' || p.state === 'gone')) {
      this._triggerGameOver();
    }
  }

  /** Mata a un jugador con la lógica de temporizador/Game Over apropiada. */
  _killPlayer(index) {
    const p = this.players[index];
    if (!p.alive) return;
    const delay = this._hasLivingPartner(index) ? PLAYER.respawnDelay : 0;
    p.kill(delay);
  }

  _triggerGameOver() {
    if (this.gameOver) return;
    this.gameOver = true;
    this.gameOverT = 0;
    // Marcar a los muertos como 'gone' (sin posibilidad de reaparecer)
    for (const p of this.players) {
      if (p.state === 'dead') p.state = 'gone';
    }
  }

  render() {
    const r = this.renderer, ctx = r.ctx;
    this.background.drawBack(ctx);
    for (const p of this.players) p.drawShadow(ctx);
    for (const p of this.players) p.draw(ctx);
    this.background.drawFront(ctx);
    for (const b of this.bolts) b.draw(ctx);

    // --- Temporizador de reaparición ---
    for (const p of this.players) {
      if (p.state === 'dead' && p.deadTimer > 0 && this._hasLivingPartner(p.index)) {
        this._drawRespawnTimer(ctx, r, p);
      }
      if (p.state === 'dead' && p.canRespawn && this._hasLivingPartner(p.index)) {
        this._drawRespawnReady(ctx, r, p);
      }
    }

    // --- Game Over ---
    if (this.gameOver) {
      this._drawGameOver(ctx, r);
    }

    if (this.paused && !this.gameOver) {
      ctx.fillStyle = 'rgba(0,0,12,0.55)';
      ctx.fillRect(0, 0, GAME_W, GAME_H);
      r.text('PAUSA', GAME_W / 2, GAME_H / 2 - 24, { size: 32, align: 'center', color: '#ffd84a' });
      r.text('Esc para reanudar', GAME_W / 2, GAME_H / 2 + 20, { size: 14, align: 'center' });
    }
    // Controles táctiles (encima de todo menos debug)
    if (this.touch) this.touch.draw(ctx);

    if (this.debug) {
      r.text(`${this.fps.toFixed(0)} FPS  x${r.scale.toFixed(2)}`, 6, 6, { size: 11, color: '#7dff7d' });
      for (const p of this.players) {
        const lbl = `P${p.index + 1}:${p.state}`;
        r.text(lbl, 6, 20 + p.index * 14, { size: 10, color: '#7dff7d' });
      }
    }
  }

  /** Dibuja la cuenta regresiva centrada en la posición donde murió el jugador. */
  _drawRespawnTimer(ctx, r, p) {
    const secs = Math.ceil(p.deadTimer);
    const label = `P${p.index + 1}`;
    // Fondo semitransparente detrás del número
    const cx = p.homeX, cy = GAME_H / 2 - 40 + p.index * 80;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(cx, cy, 32, 0, Math.PI * 2);
    ctx.fill();
    // Número grande pulsante
    const pulse = 1 + 0.08 * Math.sin(p.deadTimer * 8);
    const sz = Math.round(36 * pulse);
    r.text(String(secs), cx, cy - sz / 2 + 2, { size: sz, align: 'center', color: '#ff4444' });
    r.text(label, cx, cy + 22, { size: 11, align: 'center', color: '#ffcc44' });
  }

  /** Indicador de que el jugador puede reaparecer. */
  _drawRespawnReady(ctx, r, p) {
    const cx = p.homeX, cy = GAME_H / 2 - 40 + p.index * 80;
    const blink = Math.floor(Date.now() / 400) % 2 === 0;
    if (blink) {
      r.text('PRESS START', cx, cy - 6, { size: 13, align: 'center', color: '#44ff88' });
      r.text(`P${p.index + 1}`, cx, cy + 14, { size: 11, align: 'center', color: '#ffcc44' });
    }
  }

  /** Pantalla de Game Over con aparición progresiva. */
  _drawGameOver(ctx, r) {
    const t = this.gameOverT;
    const alpha = Math.min(0.7, t * 1.4);
    ctx.fillStyle = `rgba(10,0,0,${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    if (t > 0.4) {
      const a2 = Math.min(1, (t - 0.4) * 2);
      ctx.globalAlpha = a2;
      r.text('GAME OVER', GAME_W / 2, GAME_H / 2 - 20, { size: 38, align: 'center', color: '#ff3030' });
      ctx.globalAlpha = 1;
    }
  }
}
