/**
 * Controles táctiles para móviles: joystick virtual flotante + botones de acción.
 *
 * Dibuja directamente sobre el canvas del juego (mismas coordenadas internas 480×640).
 * Usa Pointer Events con pointer capture para multitáctil fiable.
 *
 * Disposición:
 *   Izquierda inferior: joystick virtual (8 direcciones, proporcional)
 *   Derecha inferior:   FIRE (disparo, pulsación prolongada = charge shot)
 *                       LOOP (mega crash, muestra cargas disponibles)
 *   Esquina sup-der:    PAUSE
 *
 * Los controles se ocultan automáticamente cuando se detecta teclado/gamepad.
 */
import { GAME_W, GAME_H } from './config.js';
import { clamp } from './utils.js';
import { drawText, textHeight } from './ui.js';

/* ── Configuración visual ──────────────────────────────────────── */

const STICK_ZONE_X = 0;                // zona de captura del joystick: mitad izquierda
const STICK_ZONE_W = GAME_W * 0.48;
const STICK_ZONE_Y = GAME_H * 0.35;    // desde el 35% hasta abajo
const STICK_BASE_R = 52;               // radio de la base
const STICK_KNOB_R = 24;               // radio de la palanca
const STICK_DEAD   = 10;               // zona muerta en px internos
const STICK_MAX    = 48;               // desplazamiento máximo de la palanca

const BTN_R = 34;                      // radio de los botones de acción
const BTN_FIRE_X = GAME_W - 76;
const BTN_FIRE_Y = GAME_H - 110;
const BTN_LOOP_X = GAME_W - 150;
const BTN_LOOP_Y = GAME_H - 80;
const BTN_PAUSE_R = 18;
const BTN_PAUSE_X = GAME_W - 28;
const BTN_PAUSE_Y = 28;

/* ── Clase ─────────────────────────────────────────────────────── */

export class TouchControls {
  /**
   * @param {HTMLCanvasElement} canvas  el canvas del juego
   * @param {import('./renderer.js').Renderer} renderer  para leer la escala
   */
  constructor(canvas, renderer) {
    this.canvas = canvas;
    this.renderer = renderer;

    /** true mientras los controles táctiles deben mostrarse y responder. */
    this.enabled = false;

    /** true mientras hay un menú abierto: los toques van a la interfaz, no al combate. */
    this.suspended = false;

    /** Opacidad de los controles (configurable, 0-1). */
    this.opacity = 0.55;

    /** Escala de los botones (1 = normal, configurable). */
    this.btnScale = 1;

    /* ── Estado del joystick ── */
    this._stickPid = -1;        // pointerId del dedo en el joystick (-1 = libre)
    this._stickBaseX = 0;       // centro de la base (flotante: donde se puso el dedo)
    this._stickBaseY = 0;
    this._stickKnobX = 0;      // posición actual de la palanca
    this._stickKnobY = 0;
    this.stickX = 0;            // salida normalizada [-1, 1]
    this.stickY = 0;

    /* ── Estado de los botones ── */
    this._firePid = -1;
    this.fireDown = false;
    this._fireJustPressed = false;

    this._loopPid = -1;
    this.loopDown = false;
    this._loopJustPressed = false;

    this._pauseJustPressed = false;

    /* ── Auto-ocultar al usar teclado ── */
    this._hideTimer = 0;        // se pone > 0 cuando se detecta teclado
    this._onKey = () => { this._hideTimer = 3; };   // 3s sin toques → ocultar
    window.addEventListener('keydown', this._onKey, { passive: true });

    /* ── Pointer events ── */
    const opt = { passive: false };
    canvas.addEventListener('pointerdown', (e) => this._onDown(e), opt);
    canvas.addEventListener('pointermove', (e) => this._onMove(e), opt);
    canvas.addEventListener('pointerup', (e) => this._onUp(e), opt);
    canvas.addEventListener('pointercancel', (e) => this._onUp(e), opt);
    // Bloquear el comportamiento del navegador (scroll, zoom) sobre el canvas
    canvas.addEventListener('touchstart', (e) => e.preventDefault(), opt);
    canvas.addEventListener('touchmove', (e) => e.preventDefault(), opt);
    // Mantener pulsado FIRE (Charge Shot) no debe abrir el menú contextual del sistema
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /* ── Coordenadas ─────────────────────────────────────────────── */

  /** Convierte coordenadas de evento (CSS) a coordenadas internas del juego (480×640). */
  _toGame(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scale = this.renderer.scale;
    return {
      x: (e.clientX - rect.left) / scale,
      y: (e.clientY - rect.top) / scale,
    };
  }

  _inCircle(px, py, cx, cy, r) {
    const dx = px - cx, dy = py - cy;
    return dx * dx + dy * dy <= r * r;
  }

  /* ── Eventos ─────────────────────────────────────────────────── */

  /** Suelta todo (dedos, botones y flancos pendientes). */
  reset() {
    this._stickPid = this._firePid = this._loopPid = -1;
    this.stickX = this.stickY = 0;
    this.fireDown = this.loopDown = false;
    this._fireJustPressed = this._loopJustPressed = this._pauseJustPressed = false;
  }

  setSuspended(v) {
    if (v && !this.suspended) this.reset();
    this.suspended = v;
  }

  _onDown(e) {
    if (!this.enabled || this.suspended) return;
    e.preventDefault();
    this._hideTimer = 0;

    const { x, y } = this._toGame(e);
    const pid = e.pointerId;
    const sr = BTN_R * this.btnScale;

    // ¿Pausa?
    if (this._inCircle(x, y, BTN_PAUSE_X, BTN_PAUSE_Y, BTN_PAUSE_R * 1.5)) {
      this._pauseJustPressed = true;
      try { this.canvas.setPointerCapture(pid); } catch (_) { /* ok */ }
      return;
    }

    // ¿Fire?
    if (this._firePid < 0 && this._inCircle(x, y, BTN_FIRE_X, BTN_FIRE_Y, sr * 1.4)) {
      this._firePid = pid;
      this.fireDown = true;
      this._fireJustPressed = true;
      try { this.canvas.setPointerCapture(pid); } catch (_) { /* ok */ }
      return;
    }

    // ¿Loop?
    if (this._loopPid < 0 && this._inCircle(x, y, BTN_LOOP_X, BTN_LOOP_Y, sr * 1.4)) {
      this._loopPid = pid;
      this.loopDown = true;
      this._loopJustPressed = true;
      try { this.canvas.setPointerCapture(pid); } catch (_) { /* ok */ }
      return;
    }

    // ¿Joystick? (cualquier toque en la mitad izquierda inferior)
    if (this._stickPid < 0 && x < STICK_ZONE_W && y > STICK_ZONE_Y) {
      this._stickPid = pid;
      this._stickBaseX = x;
      this._stickBaseY = y;
      this._stickKnobX = x;
      this._stickKnobY = y;
      try { this.canvas.setPointerCapture(pid); } catch (_) { /* ok */ }
      return;
    }
  }

  _onMove(e) {
    if (!this.enabled || this.suspended) return;
    e.preventDefault();
    const pid = e.pointerId;
    const { x, y } = this._toGame(e);

    if (pid === this._stickPid) {
      let dx = x - this._stickBaseX;
      let dy = y - this._stickBaseY;
      const dist = Math.hypot(dx, dy);
      if (dist > STICK_MAX) { dx *= STICK_MAX / dist; dy *= STICK_MAX / dist; }
      this._stickKnobX = this._stickBaseX + dx;
      this._stickKnobY = this._stickBaseY + dy;
      // Salida normalizada con zona muerta
      if (dist < STICK_DEAD) { this.stickX = 0; this.stickY = 0; }
      else {
        const f = (dist - STICK_DEAD) / (STICK_MAX - STICK_DEAD);
        this.stickX = clamp((dx / dist) * f, -1, 1);
        this.stickY = clamp((dy / dist) * f, -1, 1);
      }
    }
  }

  _onUp(e) {
    if (!this.enabled) return;
    const pid = e.pointerId;

    if (pid === this._stickPid) {
      this._stickPid = -1;
      this.stickX = 0;
      this.stickY = 0;
    }
    if (pid === this._firePid) {
      this._firePid = -1;
      this.fireDown = false;
    }
    if (pid === this._loopPid) {
      this._loopPid = -1;
      this.loopDown = false;
    }
  }

  /* ── Por fotograma ───────────────────────────────────────────── */

  /** Leer flancos y limpiarlos. Llamado desde Input.getState(). */
  consumeFirePress() { const v = this._fireJustPressed; this._fireJustPressed = false; return v; }
  consumeLoopPress() { const v = this._loopJustPressed; this._loopJustPressed = false; return v; }
  consumePausePress() { const v = this._pauseJustPressed; this._pauseJustPressed = false; return v; }

  /** true si se tocó cualquier botón o joystick este fotograma (para "anyPressed"/respawn). */
  consumeAnyPress() {
    return this._fireJustPressed || this._loopJustPressed || this._stickPid >= 0;
  }

  anyActive() {
    return this.fireDown || this.loopDown || this._stickPid >= 0;
  }

  /** Llamar una vez por fotograma para gestionar el auto-ocultado por teclado. */
  update(dt) {
    if (this._hideTimer > 0) {
      this._hideTimer -= dt;
      if (this._hideTimer <= 0) this._hideTimer = 0;
    }
  }

  get visible() { return this.enabled && !this.suspended && this._hideTimer <= 0; }

  /* ── Dibujo sobre el canvas del juego ────────────────────────── */

  /**
   * @param {number} charge  progreso de carga del P1 (0-1, <0 si no carga)
   * @param {number} loops   cargas de Loop disponibles del P1
   */
  draw(ctx, charge = -1, loops = 0) {
    if (!this.visible) return;
    const a = this.opacity;
    const sc = this.btnScale;

    // ── Joystick ──
    if (this._stickPid >= 0) {
      // Base
      ctx.globalAlpha = a * 0.35;
      ctx.fillStyle = '#8899aa';
      ctx.beginPath();
      ctx.arc(this._stickBaseX, this._stickBaseY, STICK_BASE_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a * 0.5;
      ctx.strokeStyle = '#bbccdd';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Palanca (knob)
      ctx.globalAlpha = a * 0.7;
      ctx.fillStyle = '#ddeeff';
      ctx.beginPath();
      ctx.arc(this._stickKnobX, this._stickKnobY, STICK_KNOB_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      // Indicador estático: "toca aquí para mover"
      const cx = 90, cy = GAME_H - 100;
      ctx.globalAlpha = a * 0.2;
      ctx.fillStyle = '#8899aa';
      ctx.beginPath();
      ctx.arc(cx, cy, STICK_BASE_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#bbccdd';
      ctx.lineWidth = 2;
      ctx.globalAlpha = a * 0.3;
      ctx.stroke();
      // Flechitas de dirección
      ctx.globalAlpha = a * 0.35;
      ctx.fillStyle = '#ddeeff';
      this._arrow(ctx, cx, cy - 30, 0);     // arriba
      this._arrow(ctx, cx, cy + 30, Math.PI);  // abajo
      this._arrow(ctx, cx - 30, cy, -Math.PI / 2);  // izq
      this._arrow(ctx, cx + 30, cy, Math.PI / 2);   // der
    }

    // ── Botón FIRE (+ anillo de progreso del Charge Shot) ──
    const fr = BTN_R * sc;
    this._drawBtn(ctx, BTN_FIRE_X, BTN_FIRE_Y, fr, this.fireDown,
      a, '#ff6644', '#ffaa66', 'FIRE');
    if (charge >= 0) {
      const full = charge >= 1;
      ctx.globalAlpha = full ? 1 : 0.9;
      ctx.strokeStyle = full && Math.floor(performance.now() / 120) % 2 ? '#ffffff' : '#66ddff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(BTN_FIRE_X, BTN_FIRE_Y, fr + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, charge));
      ctx.stroke();
    }

    // ── Botón LOOP (+ cargas disponibles) ──
    const lr = BTN_R * sc * 0.85;
    this._drawBtn(ctx, BTN_LOOP_X, BTN_LOOP_Y, lr, this.loopDown,
      a, '#44aaff', '#88ccff', 'LOOP');
    ctx.globalAlpha = Math.min(1, a + 0.3);
    for (let i = 0; i < loops; i++) {
      const ang = Math.PI * 0.75 + (i - (loops - 1) / 2) * 0.32;
      const px = Math.round(BTN_LOOP_X + Math.cos(ang - Math.PI / 4) * (lr + 8));
      const py = Math.round(BTN_LOOP_Y + Math.sin(ang - Math.PI / 4) * (lr + 8));
      ctx.fillStyle = '#05080f';
      ctx.fillRect(px - 4, py - 4, 8, 8);
      ctx.fillStyle = '#7fc0ff';
      ctx.fillRect(px - 3, py - 3, 6, 6);
    }

    // ── Botón PAUSA ──
    ctx.globalAlpha = a * 0.5;
    ctx.fillStyle = '#667788';
    ctx.beginPath();
    ctx.arc(BTN_PAUSE_X, BTN_PAUSE_Y, BTN_PAUSE_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = a * 0.9;
    ctx.fillStyle = '#ddeeff';
    // Icono de pausa: dos barras
    ctx.fillRect(BTN_PAUSE_X - 6, BTN_PAUSE_Y - 7, 4, 14);
    ctx.fillRect(BTN_PAUSE_X + 2, BTN_PAUSE_Y - 7, 4, 14);

    ctx.globalAlpha = 1;
  }

  _drawBtn(ctx, cx, cy, r, pressed, alpha, color, hiColor, label) {
    // Sombra
    ctx.globalAlpha = alpha * 0.25;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(cx + 2, cy + 2, r, 0, Math.PI * 2);
    ctx.fill();
    // Cuerpo
    ctx.globalAlpha = alpha * (pressed ? 0.85 : 0.55);
    ctx.fillStyle = pressed ? hiColor : color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // Borde
    ctx.strokeStyle = hiColor;
    ctx.lineWidth = 2;
    ctx.globalAlpha = alpha * 0.7;
    ctx.stroke();
    // Texto
    ctx.globalAlpha = Math.min(1, alpha + 0.3);
    const s = r >= 30 ? 2 : 1;
    drawText(ctx, label, cx, cy - textHeight(s) / 2, { scale: s, align: 'center' });
  }

  _arrow(ctx, cx, cy, angle) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 2);
    ctx.lineTo(-6, 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
