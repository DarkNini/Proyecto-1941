/** Punto de entrada: crea renderer, entrada, controles táctiles y juego, y arranca el bucle. */
import { Renderer } from './renderer.js';
import { Input } from './input.js';
import { TouchControls } from './touchControls.js';
import { Game } from './game.js';

const params = new URLSearchParams(location.search);

const canvas = document.getElementById('game');
const host = document.getElementById('app');

const renderer = new Renderer(canvas, host);
const input = new Input();

// Detectar dispositivo solo táctil (sin ratón ni teclado físico)
const touchOnly = params.has('touch') ||
  (matchMedia('(any-pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);

// Controles táctiles: se crean siempre pero solo se activan en modo táctil
const touch = new TouchControls(canvas, renderer);
touch.enabled = touchOnly;
input.setTouch(touch);

const game = new Game({
  renderer,
  input,
  touch,
  players: params.get('players') === '2' ? 2 : 1,   // provisional hasta el menú (Fase 7)
  debug: params.has('debug'),
  touchOnly,
});
game.start();

if (params.has('debug')) window.__game = game;        // solo para pruebas
