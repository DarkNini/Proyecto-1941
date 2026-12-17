# TALON SQUADRON — Arcade Shooter vertical (PC + móvil + PWA)

Juego original (inspirado en el género, sin recursos de terceros). HTML5 Canvas 2D, JS ES6+ puro,
Web Audio, LocalStorage. **Sin frameworks, sin librerías, sin archivos de imagen/audio**: todo
el arte es procedural y todo el sonido se sintetiza.

## Comandos
- Servir en local (los módulos ES **no funcionan con file://**):
  `python3 -m http.server 8765` en la raíz y abrir `http://localhost:8765/`.
- Parámetros provisionales de URL: `?players=2` (modo 2P), `?debug` (FPS, expone `window.__game`).
- Teclas de depuración: `F3` alterna el overlay de FPS; con `?debug`, `1`/`2` derriban a P1/P2.
- `?touch=1` simula un dispositivo solo táctil (P2 deshabilitado).

## Mecánica de entrada (drop-in)
- P1 empieza en combate. P2 entra con **cualquier tecla suya** (flechas, Enter, Numpad0…): cae un rayo y aparece el avión en el impacto.
- Un jugador caído (`dead`) reaparece igual, con cualquier tecla propia. La vitalidad de la Fase 3 llamará a `Player.kill()`.
- En dispositivos solo táctiles (`any-pointer: fine` ausente) **solo existe el P1**. La reaparición del P1 por toque se conectará en la Fase 2.
- El sonido del rayo se añade en la Fase 6.

## Arquitectura (src/)
| Módulo | Responsabilidad |
|---|---|
| `config.js` | Constantes (resolución 480x640, MAX_DT, velocidades). Sin lógica. |
| `utils.js` | clamp/lerp, RNG con semilla, canvas offscreen, sombras, ruido de valor. |
| `renderer.js` | Canvas y escalado proporcional 3:4 (`ResizeObserver`), respeta zonas seguras. |
| `sprites.js` | Fábrica de pixel art procedural: rejilla → contorno automático → escala PX. *(añadido; compartido por jugadores y enemigos)* |
| `background.js` | Océano (tile sin costuras), destellos, islas, nubes con paralaje y sombras. |
| `input.js` | Teclado P1/P2 por `event.code`, flancos `wasPressed`, limpieza al perder foco. |
| `player.js` | Ciclo de vida (ausente/vivo/muerto), movimiento, alabeo visual, hélices. |
| `lightning.js` | Rayo de entrada/reaparición de jugador (procedural, reutilizable). |
| `game.js` | Bucle rAF con dt acotado, pausa, update/render. |
| `main.js` | Arranque. |

Pendientes por fase: touchControls, enemy, boss, projectiles, particles, collisions, powerups,
audio, hud, menu, storage, ui; `manifest.json`, `service-worker.js` e iconos (Fase 8).

## Reglas del proyecto
- Resolución interna fija 480x640; solo cambia el tamaño CSS. `image-rendering: pixelated`.
- Sprites pre-renderizados en offscreen al iniciar; por fotograma solo `drawImage` con
  coordenadas enteras. Nada de `setInterval` como motor.
- Lógica independiente de la frecuencia de refresco (delta time, tope `MAX_DT`).
- Pooling para proyectiles y partículas (Fases 3 y 6). Hitboxes menores que el sprite.
- Evitar `preventDefault` en atajos con Ctrl/Meta/Alt.
- No enlazar manifest/SW hasta la Fase 8 (evita 404 en consola).

## Limitaciones conocidas (Fase 1)
- El escalado es fraccional (ajustado a píxeles físicos); a ciertos tamaños algunos píxeles
  de arte pueden verse 1 px más anchos que otros. Es inherente a escalar sin cambiar la resolución interna.
- Alabeo visual por estrechamiento del sprite (no hay fotogramas de alabeo dedicados).
- Sin audio, táctil, enemigos ni menús todavía. Pausa provisional: Esc (reanudación manual).
- Solo probado en Chromium (Playwright). Firefox, Safari/iOS y Android real pendientes de Fase 9.
