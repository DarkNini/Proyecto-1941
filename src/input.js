/**
 * Entrada unificada: teclado + controles táctiles + mandos (Gamepad API).
 *
 * Mapeo de teclado (event.code, independiente del idioma):
 *   P1: WASD, Espacio (disparo), Shift izq. (Loop)
 *   P2: Flechas, Enter / Numpad0 (disparo), Shift der. / Numpad. (Loop)
 *
 * Mandos (mapeo estándar): stick izq. o cruceta = mover, A/X/RT = disparo (mantener = carga),
 * B/Y/LT = Loop, Start = pausa. En menús: dirección, A = aceptar, B = volver.
 * Asignación: mando 1 → P1 y mando 2 → P2; en dispositivos solo táctiles el mando 1 es el P2
 * (el P1 juega con la pantalla). Los flancos del mando se publican como códigos virtuales
 * ('Pad1A', 'Pad2Up'…) en el mismo conjunto que las teclas.
 *
 * Modo mando a distancia (Smart TV, `remote`): la cruceta y OK manejan al P1 (no al P2),
 * con disparo automático; mantener OK carga, OK dos veces = Loop, Atrás = pausa.
 * El P2 solo puede jugar con un mando.
 *
 * Los controles táctiles se inyectan con setTouch() y solo afectan al P1.
 * M activa/desactiva sonido. Escape pausa/reanuda (y vuelve atrás en los menús).
 */

const KEYMAP = [
  { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
    fire: ['Space'], loop: ['ShiftLeft'] },
  { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
    fire: ['Enter', 'NumpadEnter', 'Numpad0'], loop: ['ShiftRight', 'NumpadDecimal'] },
];

// Mando a distancia: todas las teclas son del P1; ContextMenu (tecla "menú" de algunos mandos) = Loop
const merge = (k) => [...KEYMAP[0][k], ...KEYMAP[1][k]];
const REMOTE_KEYMAP = [
  { up: merge('up'), down: merge('down'), left: merge('left'), right: merge('right'),
    fire: merge('fire'), loop: [...merge('loop'), 'ContextMenu'] },
  { up: [], down: [], left: [], right: [], fire: [], loop: [] },
];

// Códigos virtuales de los mandos, por jugador
const PAD_SIGNALS = ['Up', 'Down', 'Left', 'Right', 'A', 'B', 'Start', 'Fire', 'Loop'];
export const PAD_CODES = [1, 2].map((n) => Object.fromEntries(PAD_SIGNALS.map((s) => [s, `Pad${n}${s}`])));

// Todas las entradas de cada jugador (para detectar "entrada" con cualquier pulsación)
const allCodes = (map) => map.map((m, i) => [...Object.values(m).flat(), ...Object.values(PAD_CODES[i])]);
const ALL_CODES = allCodes(KEYMAP);
const REMOTE_ALL_CODES = allCodes(REMOTE_KEYMAP);

/**
 * Código normalizado de una tecla. Los mandos a distancia de TV envían a veces `code` vacío
 * o teclas propias: Atrás (GoBack/BrowserBack) se trata como Escape y Select como Enter.
 */
function keyCode(e) {
  if (e.key === 'GoBack' || e.key === 'BrowserBack' || e.code === 'BrowserBack') return 'Escape';
  if (e.code) return e.code;
  return e.key === 'Select' || e.key === 'Accept' ? 'Enter' : e.key;
}
const isOk = (code) => code === 'Enter' || code === 'NumpadEnter';

/** ¿Parece un televisor? (user agent de TV, o sin puntero ni pantalla táctil) */
export function detectTV() {
  if (/Android TV|GoogleTV|Google TV|AFT[A-Z]|BRAVIA|MiTV|MIBOX|SmartTV|SMART-TV|Tizen|Web0S|webOS|HbbTV|CrKey|Large Screen/i
    .test(navigator.userAgent)) return true;
  return matchMedia('(any-pointer: none)').matches && navigator.maxTouchPoints === 0;
}

// Doble pulsación de OK: segunda pulsación 70-350 ms después de soltar una pulsación de ≥ 40 ms.
// Así la autorrepetición de algunos mandos (pulsaciones de ~0 ms) no dispara el Loop.
const DOUBLE_MIN_GAP = 70, DOUBLE_MAX_GAP = 350, DOUBLE_MIN_HOLD = 40;

const PAD_FIRE = [0, 2, 7];     // A, X, RT
const PAD_LOOP = [1, 3, 6];     // B, Y, LT
const PAD_DEAD = 0.25;          // zona muerta radial del stick
const PAD_DIR = 0.6;            // umbral para direcciones digitales (menús)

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

    /* ── Mandos ── */
    this.firstPadPlayer = 0;                       // 1 en solo táctil: el primer mando es el P2
    this.pads = [null, null];                      // Gamepad asignado a cada jugador
    this._pad = [this._blank(), this._blank()];
    this._padPrev = [new Uint8Array(PAD_SIGNALS.length), new Uint8Array(PAD_SIGNALS.length)];
    this._padNow = new Uint8Array(PAD_SIGNALS.length);

    /* ── Mando a distancia ── */
    this.remote = false;
    this._okDownAt = 0;
    this._okUpAt = -1e9;
    this._okHeld = 0;
    this._okDouble = false;

    target.addEventListener('keydown', (e) => this._onKeyDown(e));
    target.addEventListener('keyup', (e) => {
      const code = keyCode(e);
      this.down.delete(code);
      if (isOk(code)) { this._okUpAt = performance.now(); this._okHeld = this._okUpAt - this._okDownAt; }
    });
    // Si se pierde el foco no deben quedar teclas "pegadas"
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  /** Conecta los controles táctiles (llamar desde main.js). */
  setTouch(tc) { this.touch = tc; }

  _blank() { return { x: 0, y: 0, fire: false, firePressed: false, loop: false, loopPressed: false, autofire: false }; }

  _onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;     // no romper atajos del navegador
    const code = keyCode(e);
    if (BLOCKED.has(code)) e.preventDefault();
    if (!e.repeat) {
      this.pressedNow.add(code);
      if (isOk(code)) {
        const now = performance.now(), gap = now - this._okUpAt;
        if (gap >= DOUBLE_MIN_GAP && gap <= DOUBLE_MAX_GAP && this._okHeld >= DOUBLE_MIN_HOLD) this._okDouble = true;
        this._okDownAt = now;
      }
    }
    this.down.add(code);
  }

  /** Inyecta una pulsación (p. ej. el botón Atrás del sistema capturado por popstate). */
  inject(code) { this.pressedNow.add(code); }

  releaseAll() { this.down.clear(); this.pressedNow.clear(); this._okDouble = false; }

  /** true si la tecla se pulsó desde el último fotograma (flanco). */
  wasPressed(code) {
    if (this.pressedNow.has(code)) return true;
    // Mapeo de los botones táctiles a teclas virtuales
    if (this.touch) {
      if (code === 'Escape') return this.touch.consumePausePress();
    }
    return false;
  }

  /** Pausa: Esc, botón táctil o Start de cualquier mando. */
  pausePressed() {
    return this.wasPressed('Escape') || this.pressedNow.has(PAD_CODES[0].Start) || this.pressedNow.has(PAD_CODES[1].Start);
  }

  /**
   * Lee los mandos (llamar al principio de cada fotograma): asigna mandos a jugadores,
   * calcula su estado continuo y publica sus flancos como códigos virtuales.
   */
  pollGamepads() {
    this.pads[0] = this.pads[1] = null;
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    let slot = this.firstPadPlayer;
    for (let k = 0; k < list.length && slot < 2; k++) {
      const gp = list[k];
      if (gp && gp.connected) this.pads[slot++] = gp;
    }
    for (let i = 0; i < 2; i++) this._readPad(i);
  }

  _readPad(i) {
    const gp = this.pads[i], st = this._pad[i], prev = this._padPrev[i], now = this._padNow;
    if (!gp) {
      st.x = st.y = 0; st.fire = st.loop = false;
      prev.fill(0);
      return;
    }
    const btn = (n) => gp.buttons[n] !== undefined && gp.buttons[n].pressed;
    const any = (list) => { for (const n of list) if (btn(n)) return true; return false; };

    let x = gp.axes[0] || 0, y = gp.axes[1] || 0;
    const mag = Math.hypot(x, y);
    if (mag < PAD_DEAD) { x = 0; y = 0; }
    else { const f = Math.min(1, (mag - PAD_DEAD) / (1 - PAD_DEAD)) / mag; x *= f; y *= f; }
    const dx = (btn(15) ? 1 : 0) - (btn(14) ? 1 : 0);
    const dy = (btn(13) ? 1 : 0) - (btn(12) ? 1 : 0);
    if (dx || dy) {
      x = dx; y = dy;
      if (dx && dy) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    }
    st.x = x; st.y = y;
    st.fire = any(PAD_FIRE);
    st.loop = any(PAD_LOOP);

    // Señales digitales en el orden de PAD_SIGNALS → flancos
    now[0] = y < -PAD_DIR; now[1] = y > PAD_DIR; now[2] = x < -PAD_DIR; now[3] = x > PAD_DIR;
    now[4] = btn(0); now[5] = btn(1); now[6] = btn(9); now[7] = st.fire; now[8] = st.loop;
    const codes = PAD_CODES[i];
    for (let k = 0; k < PAD_SIGNALS.length; k++) {
      if (now[k] && !prev[k]) this.pressedNow.add(codes[PAD_SIGNALS[k]]);
      prev[k] = now[k];
    }
  }

  /** true si el jugador i pulsó (flanco) cualquiera de sus teclas: entrar / reaparecer. */
  anyPressed(i) {
    for (const c of (this.remote ? REMOTE_ALL_CODES : ALL_CODES)[i]) if (this.pressedNow.has(c)) return true;
    // Táctil: solo P1
    if (i === 0 && this.touch && this.touch.consumeAnyPress()) return true;
    return false;
  }

  /** Llamar al final de cada fotograma. */
  endFrame() {
    if (this.pressedNow.size) this.pressedNow.clear();
    this._okDouble = false;
  }

  _any(codes) { for (const c of codes) if (this.down.has(c)) return true; return false; }

  /**
   * Estado del jugador i: ejes x/y en [-1,1], fire y loop (mantenidos),
   * firePressed y loopPressed (flancos).
   * El objeto se reutiliza para no generar basura.
   */
  getState(i) {
    const m = (this.remote ? REMOTE_KEYMAP : KEYMAP)[i], s = this._states[i];
    let x = (this._any(m.right) ? 1 : 0) - (this._any(m.left) ? 1 : 0);
    let y = (this._any(m.down) ? 1 : 0) - (this._any(m.up) ? 1 : 0);
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }

    let fire = this._any(m.fire);
    let loop = this._any(m.loop);
    let firePressed = false, loopPressed = false;
    for (const c of m.fire) if (this.pressedNow.has(c)) firePressed = true;
    for (const c of m.loop) if (this.pressedNow.has(c)) loopPressed = true;
    // Mando a distancia (P1): disparo automático y OK dos veces = Loop
    const remoteP1 = this.remote && i === 0;
    if (remoteP1 && this._okDouble) loopPressed = true;

    // Mezclar mando asignado a este jugador
    const pad = this._pad[i];
    if (pad.x || pad.y) { x = pad.x; y = pad.y; }
    if (pad.fire) fire = true;
    if (pad.loop) loop = true;
    if (this.pressedNow.has(PAD_CODES[i].Fire)) firePressed = true;
    if (this.pressedNow.has(PAD_CODES[i].Loop)) loopPressed = true;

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
    s.autofire = remoteP1;
    return s;
  }
}
