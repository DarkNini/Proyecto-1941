/**
 * Entrada de teclado (Fase 1/2). El joystick virtual, los botones táctiles
 * y el gamepad se añadirán en touchControls.js y se integrarán aquí.
 *
 * Mapeo (event.code, independiente del idioma del teclado):
 *   P1: WASD, Espacio (disparo), Shift izq. (Loop)
 *   P2: Flechas, Enter / Numpad0 (disparo), Shift der. / Numpad. (Loop)
 */

const KEYMAP = [
  { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
    fire: ['Space'], loop: ['ShiftLeft'] },
  { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
    fire: ['Enter', 'NumpadEnter', 'Numpad0'], loop: ['ShiftRight', 'NumpadDecimal'] },
];

// Teclas del juego cuyo comportamiento por defecto del navegador se bloquea
// Todas las teclas de cada jugador (para detectar "entrada" con cualquier pulsación)
const ALL_CODES = KEYMAP.map((m) => Object.values(m).flat());

const BLOCKED = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Enter', 'NumpadEnter', 'Numpad0', 'NumpadDecimal', 'Escape', 'F3']);

export class Input {
  constructor(target = window) {
    this.down = new Set();           // teclas mantenidas
    this.pressedNow = new Set();     // pulsaciones nuevas desde el último endFrame()
    this._states = [this._blank(), this._blank()];

    target.addEventListener('keydown', (e) => this._onKeyDown(e));
    target.addEventListener('keyup', (e) => this.down.delete(e.code));
    // Si se pierde el foco no deben quedar teclas "pegadas"
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  _blank() { return { x: 0, y: 0, fire: false, loop: false }; }

  _onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;     // no romper atajos del navegador
    if (BLOCKED.has(e.code)) e.preventDefault();
    if (!e.repeat) this.pressedNow.add(e.code);
    this.down.add(e.code);
  }

  releaseAll() { this.down.clear(); this.pressedNow.clear(); }

  /** true si la tecla se pulsó desde el último fotograma (flanco). */
  wasPressed(code) { return this.pressedNow.has(code); }

  /** true si el jugador i pulsó (flanco) cualquiera de sus teclas: entrar / reaparecer. */
  anyPressed(i) {
    for (const c of ALL_CODES[i]) if (this.pressedNow.has(c)) return true;
    return false;
  }

  /** Llamar al final de cada fotograma. */
  endFrame() { if (this.pressedNow.size) this.pressedNow.clear(); }

  _any(codes) { for (const c of codes) if (this.down.has(c)) return true; return false; }

  /**
   * Estado del jugador i: ejes x/y en [-1,1] (diagonales normalizadas a 8 direcciones),
   * fire y loop (mantenidos). El objeto se reutiliza para no generar basura.
   */
  getState(i) {
    const m = KEYMAP[i], s = this._states[i];
    let x = (this._any(m.right) ? 1 : 0) - (this._any(m.left) ? 1 : 0);
    let y = (this._any(m.down) ? 1 : 0) - (this._any(m.up) ? 1 : 0);
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    s.x = x; s.y = y;
    s.fire = this._any(m.fire);
    s.loop = this._any(m.loop);
    return s;
  }
}
