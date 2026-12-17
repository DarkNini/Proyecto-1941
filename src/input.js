/**
 * Entrada unificada: teclado + controles táctiles (+ gamepad en el futuro).
 *
 * Mapeo de teclado (event.code, independiente del idioma):
 *   P1: WASD, Espacio (disparo), Shift izq. (Loop)
 *   P2: Flechas, Enter / Numpad0 (disparo), Shift der. / Numpad. (Loop)
 *
 * Los controles táctiles se inyectan con setTouch() y solo afectan al P1.
 * M activa/desactiva sonido (Fase 6). Escape pausa/reanuda.
 */

const KEYMAP = [
  { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
    fire: ['Space'], loop: ['ShiftLeft'] },
  { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
    fire: ['Enter', 'NumpadEnter', 'Numpad0'], loop: ['ShiftRight', 'NumpadDecimal'] },
];

// Todas las teclas de cada jugador (para detectar "entrada" con cualquier pulsación)
const ALL_CODES = KEYMAP.map((m) => Object.values(m).flat());

// Teclas del juego cuyo comportamiento por defecto del navegador se bloquea
const BLOCKED = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Enter', 'NumpadEnter', 'Numpad0', 'NumpadDecimal', 'Escape', 'F3', 'KeyM']);

export class Input {
  constructor(target = window) {
    this.down = new Set();           // teclas mantenidas
    this.pressedNow = new Set();     // pulsaciones nuevas desde el último endFrame()
    this._states = [this._blank(), this._blank()];

    /** @type {import('./touchControls.js').TouchControls|null} */
    this.touch = null;

    target.addEventListener('keydown', (e) => this._onKeyDown(e));
    target.addEventListener('keyup', (e) => this.down.delete(e.code));
    // Si se pierde el foco no deben quedar teclas "pegadas"
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  /** Conecta los controles táctiles (llamar desde main.js). */
  setTouch(tc) { this.touch = tc; }

  _blank() { return { x: 0, y: 0, fire: false, firePressed: false, loop: false, loopPressed: false }; }

  _onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;     // no romper atajos del navegador
    if (BLOCKED.has(e.code)) e.preventDefault();
    if (!e.repeat) this.pressedNow.add(e.code);
    this.down.add(e.code);
  }

  releaseAll() { this.down.clear(); this.pressedNow.clear(); }

  anyActivity() { return this.down.size > 0 || this.pressedNow.size > 0; }

  /** true si la tecla se pulsó desde el último fotograma (flanco). */
  wasPressed(code) {
    if (this.pressedNow.has(code)) return true;
    // Mapeo de los botones táctiles a teclas virtuales
    if (this.touch) {
      if (code === 'Escape') return this.touch.consumePausePress();
    }
    return false;
  }

  /** true si el jugador i pulsó (flanco) cualquiera de sus teclas: entrar / reaparecer. */
  anyPressed(i) {
    for (const c of ALL_CODES[i]) if (this.pressedNow.has(c)) return true;
    // Táctil: solo P1
    if (i === 0 && this.touch && this.touch.consumeAnyPress()) return true;
    return false;
  }

  /** Llamar al final de cada fotograma. */
  endFrame() { if (this.pressedNow.size) this.pressedNow.clear(); }

  _any(codes) { for (const c of codes) if (this.down.has(c)) return true; return false; }

  /**
   * Estado del jugador i: ejes x/y en [-1,1], fire y loop (mantenidos),
   * firePressed y loopPressed (flancos).
   * El objeto se reutiliza para no generar basura.
   */
  getState(i) {
    const m = KEYMAP[i], s = this._states[i];
    let x = (this._any(m.right) ? 1 : 0) - (this._any(m.left) ? 1 : 0);
    let y = (this._any(m.down) ? 1 : 0) - (this._any(m.up) ? 1 : 0);
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }

    let fire = this._any(m.fire);
    let loop = this._any(m.loop);
    let firePressed = false, loopPressed = false;
    for (const c of m.fire) if (this.pressedNow.has(c)) firePressed = true;
    for (const c of m.loop) if (this.pressedNow.has(c)) loopPressed = true;

    // Mezclar entrada táctil (solo P1)
    if (i === 0 && this.touch && this.touch.enabled) {
      const tc = this.touch;
      if (tc.stickX || tc.stickY) { x = tc.stickX; y = tc.stickY; }
      if (tc.fireDown) fire = true;
      if (tc.loopDown) loop = true;
      if (tc.consumeFirePress()) firePressed = true;
      if (tc.consumeLoopPress()) loopPressed = true;
    }

    s.x = x; s.y = y;
    s.fire = fire;
    s.loop = loop;
    s.firePressed = firePressed;
    s.loopPressed = loopPressed;
    return s;
  }
}
