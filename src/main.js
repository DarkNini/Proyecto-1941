/** Punto de entrada: crea renderer, entrada y juego, y arranca el bucle. */
import { Renderer } from './renderer.js';
import { Input } from './input.js';
import { Game } from './game.js';

const params = new URLSearchParams(location.search);

const canvas = document.getElementById('game');
const host = document.getElementById('app');

const game = new Game({
  renderer: new Renderer(canvas, host),
  input: new Input(),
  players: params.get('players') === '2' ? 2 : 1,   // provisional hasta el menú (Fase 7)
  debug: params.has('debug'),
  // Sin ratón/teclado (móvil, tablet): solo P1. ?touch=1 fuerza este modo para pruebas.
  touchOnly: params.has('touch') ||
    (matchMedia('(any-pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches),
});
game.start();

if (params.has('debug')) window.__game = game;        // solo para pruebas
