/** Punto de entrada: crea renderer, entrada, controles táctiles y juego, y arranca el bucle. */
import { Renderer } from './renderer.js';
import { Input, detectTV } from './input.js';
import { TouchControls } from './touchControls.js';
import { PointerUI } from './ui.js';
import { Game } from './game.js';
import { unlock } from './audio.js';
import { registerServiceWorker } from './pwa.js';

const params = new URLSearchParams(location.search);

const canvas = document.getElementById('game');
const host = document.getElementById('app');

const renderer = new Renderer(canvas, host);
const input = new Input();
const pointer = new PointerUI(canvas, renderer);

// Detectar dispositivo solo táctil (sin ratón ni teclado físico)
const touchOnly = params.has('touch') ||
  (matchMedia('(any-pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);

// Controles táctiles: se crean siempre pero solo se activan en modo táctil
const touch = new TouchControls(canvas, renderer);
touch.enabled = touchOnly;
input.setTouch(touch);
input.firstPadPlayer = touchOnly ? 1 : 0;     // en móvil el primer mando es el jugador 2

// El AudioContext solo puede crearse/reanudarse dentro de un gesto del usuario
// (obligatorio en iOS/Android). Se mantiene escuchando por si el sistema lo suspende.
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown']) {
  window.addEventListener(ev, unlock, { capture: true, passive: true });
}

const game = new Game({ renderer, input, pointer, touch, debug: params.has('debug'), touchOnly, tv: detectTV() });
game.start();

// PWA: caché sin conexión. ?nosw desactiva el Service Worker y borra sus cachés (depuración).
registerServiceWorker({
  disabled: params.has('nosw'),
  onUpdate: () => game.hud.toast('NUEVA VERSIÓN: REINICIA', 4),
});

// Atajo de desarrollo: ?players=1|2 salta el menú y empieza directamente
if (params.has('players')) game.startRun(params.get('players') === '2' ? 2 : 1);

if (params.has('debug')) window.__game = game;        // solo para pruebas
