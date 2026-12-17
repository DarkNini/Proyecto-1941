# TALON SQUADRON — Arcade Shooter vertical (PC + móvil + PWA)

Juego original (inspirado en el género, sin recursos de terceros). HTML5 Canvas 2D, JS ES6+ puro,
Web Audio, LocalStorage. **Sin frameworks, sin librerías, sin archivos de imagen/audio**: todo
el arte es procedural y todo el sonido se sintetiza.

## Comandos
- Servir en local (los módulos ES **no funcionan con file://**):
  `python3 -m http.server 8765` en la raíz y abrir `http://localhost:8765/`.
- Parámetros provisionales de URL: `?players=2` (modo 2P), `?debug` (FPS, expone `window.__game`).
- Teclas de depuración: `F3` alterna el overlay de FPS; con `?debug`, `1`/`2` derriban a P1/P2. `M` silencia/restaura el audio.
- `?touch=1` simula un dispositivo solo táctil (P2 deshabilitado, controles táctiles visibles).

## Mecánica de entrada (drop-in)
- P1 empieza en combate. P2 entra con **cualquier tecla suya** (flechas, Enter, Numpad0…): cae un rayo y aparece el avión en el impacto.
- Un jugador caído (`dead`) con compañero vivo espera 5s de cuenta regresiva antes de poder reaparecer.
- P1 solo y muere → Game Over inmediato. Ambos muertos → Game Over.
- En dispositivos solo táctiles (`any-pointer: fine` ausente) **solo existe el P1**. Reaparición del P1 por toque conectada (cualquier botón o joystick).
- El sonido del rayo se añade en la Fase 6.

## Controles táctiles (Fase 2)
- **Joystick virtual flotante**: toca la mitad izquierda inferior de la pantalla para anclar la base; arrastra para mover. Proporcional con zona muerta. Se muestra un indicador estático con flechas cuando no se toca.
- **FIRE**: botón rojo abajo-derecha. Pulsación prolongada = mantenido (para Charge Shot en Fase 4).
- **LOOP**: botón azul abajo-derecha (junto a FIRE).
- **PAUSE**: botón gris arriba-derecha con icono ‖.
- Los controles se ocultan automáticamente al detectar teclado (3s sin toques).
- Se dibujan sobre el canvas del juego en coordenadas internas (480×640).
- Pointer Events + pointer capture para multitáctil fiable.
- `touch-action: none` y `preventDefault` en touch events para evitar scroll/zoom del navegador.

## Arquitectura (src/)
| Módulo | Responsabilidad |
|---|---|
| `config.js` | Constantes (resolución 480x640, MAX_DT, velocidades, respawnDelay). Sin lógica. |
| `utils.js` | clamp/lerp, RNG con semilla, canvas offscreen, sombras, ruido de valor. |
| `renderer.js` | Canvas y escalado proporcional 3:4 (`ResizeObserver`), respeta zonas seguras. |
| `sprites.js` | Fábrica de pixel art procedural: rejilla → contorno automático → escala PX. |
| `background.js` | Océano (tile sin costuras), destellos, islas, nubes con paralaje y sombras. |
| `input.js` | Entrada unificada: teclado P1/P2 + táctil (P1). Flancos, estado continuo. |
| `touchControls.js` | Joystick virtual flotante + botones FIRE, LOOP, PAUSE. Pointer Events + capture. |
| `player.js` | Ciclo de vida, vitalidad, disparo (normal + carga), niveles de arma, loop/barrel roll. |
| `lightning.js` | Rayo de entrada/reaparición de jugador (procedural, reutilizable). |
| `projectiles.js` | Pool de balas (jugador y enemigos) con drawImage y halo. |
| `enemy.js` | Pool de enemigos (fighter, formation, bomber, ace, turret) + Boss + StageManager. |
| `particles.js` | Pool de partículas: explosiones, chispas de impacto, puntuación flotante. |
| `powerups.js` | Pool de power-ups (POW, BOMB, WING, STAR) con sprites procedurales y drop aleatorio. |
| `collisions.js` | AABB: balas vs enemigos/boss/jugadores, cuerpo, loop blast, recogida de power-ups. |
| `audio.js` | Web Audio API: SFX sintetizados (disparo, explosión, power-up, boss, rayo) + música procedural. |
| `game.js` | Bucle rAF, pausa, Game Over, combate, HUD provisional, integra todos los sistemas. |
| `main.js` | Arranque, detección de touchOnly, cableado. |

Pendientes por fase: hud, menu, storage, ui;
`manifest.json`, `service-worker.js` e iconos (Fase 8).

## Reglas del proyecto
- Resolución interna fija 480x640; solo cambia el tamaño CSS. `image-rendering: pixelated`.
- Sprites pre-renderizados en offscreen al iniciar; por fotograma solo `drawImage` con
  coordenadas enteras. Nada de `setInterval` como motor.
- Lógica independiente de la frecuencia de refresco (delta time, tope `MAX_DT`).
- Pooling para proyectiles y partículas (Fases 3 y 6). Hitboxes menores que el sprite.
- Evitar `preventDefault` en atajos con Ctrl/Meta/Alt.
- No enlazar manifest/SW hasta la Fase 8 (evita 404 en consola).

## Limitaciones conocidas
- El escalado es fraccional (ajustado a píxeles físicos); a ciertos tamaños algunos píxeles
  de arte pueden verse 1 px más anchos que otros. Es inherente a escalar sin cambiar la resolución interna.
- Alabeo visual por estrechamiento del sprite (no hay fotogramas de alabeo dedicados).
- Sin audio, enemigos ni menús todavía. Pausa provisional: Esc o botón táctil.
- Solo probado en Chromium (Playwright). Firefox, Safari/iOS y Android real pendientes de Fase 9.
- Gamepad pendiente (se puede añadir en esta fase si se pide).
