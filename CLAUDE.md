# TALON SQUADRON — Arcade Shooter vertical (PC + móvil + PWA)

Juego original (inspirado en el género, sin recursos de terceros). HTML5 Canvas 2D, JS ES6+ puro,
Web Audio, LocalStorage. **Sin frameworks, sin librerías, sin archivos de imagen/audio**: todo
el arte es procedural y todo el sonido se sintetiza.

## Comandos
- Servir en local (los módulos ES **no funcionan con file://**):
  `python3 -m http.server 8765` en la raíz y abrir `http://localhost:8765/`.
- Atajos de desarrollo por URL: `?players=1|2` salta el menú y empieza la partida; `?debug` muestra
  FPS/estado y expone `window.__game`; `?touch=1` simula un dispositivo solo táctil.
- Teclas: `Esc` pausa / vuelve atrás en menús, `M` silencia/restaura, `F3` overlay de depuración;
  con `?debug`, `1`/`2` derriban a P1/P2.

## Flujo de pantallas (menu.js)
Título (logo, PRESS START, HI-SCORE; a los 12 s alterna con la tabla de récords) → menú principal
(1 jugador, 2 jugadores [oculto en solo táctil], récords, controles, opciones) → partida.
- **Pausa** (Esc, botón táctil o al ocultar la pestaña): continuar, opciones, controles, salir (con confirmación).
- **Reanudación controlada**: cuenta atrás 3-2-1 antes de devolver el control.
- **Game Over** → iniciales (3 letras) para cada jugador que entra en el top 10 → resumen
  (stage, puntuaciones, puesto, derribos, jefes) → reintentar / menú principal.
- Todo menú funciona con teclado (flechas/WASD, Enter/Espacio, Esc), toque y ratón.

## Mecánica de entrada (drop-in)
- Al empezar, los aviones elegidos caen con un rayo. En PC el P2 puede unirse en cualquier momento
  con **cualquier tecla suya** (flechas, Enter, Numpad0…); el HUD muestra "2P PULSA ENTER".
- Un jugador caído (`dead`) con compañero vivo espera 5s de cuenta regresiva antes de poder reaparecer.
- P1 solo y muere → Game Over inmediato. Ambos muertos → Game Over.
- En dispositivos solo táctiles (`any-pointer: fine` ausente) **solo existe el P1**.

## Controles táctiles
- **Joystick virtual flotante**: toca la mitad izquierda inferior para anclar la base; arrastra para mover. Proporcional con zona muerta.
- **FIRE** (mantener = Charge Shot, anillo de progreso alrededor del botón), **LOOP** (muestra las cargas), **PAUSE** arriba-derecha.
- Opacidad y tamaño de botones configurables en Opciones (solo táctil).
- Con un menú abierto los controles se **suspenden** (`setSuspended`): se sueltan todos los dedos y los toques van a la interfaz.
- Se ocultan al detectar teclado (3s sin toques). Pointer Events + pointer capture; `touch-action: none`.

## Audio
- El `AudioContext` se crea/reanuda **solo dentro de un gesto** (`pointerdown/pointerup/touchend/keydown`
  en `main.js` → `audio.unlock()`); requisito de iOS/Android. La música pedida antes queda en espera.
- Volumen general, música y efectos por separado (con on/off) y silencio global; se guardan en LocalStorage.
- Un único buffer de ruido compartido (sin asignaciones por disparo). Alarma de vitalidad baja con 1 bloque.

## Persistencia (storage.js)
Clave `talonSquadron.v1`: ajustes, top 10 `{name, score, stage}` e iniciales usadas por jugador,
estadísticas (partidas, derribos, jefes, mejor stage, tiempo). Los datos leídos se **validan**
(tipos, rangos, nombres A-Z/0-9) y, si LocalStorage falla (modo privado), el juego sigue en memoria.

## Arquitectura (src/)
| Módulo | Responsabilidad |
|---|---|
| `config.js` | Constantes (resolución 480x640, MAX_DT, velocidades, respawnDelay). Sin lógica. |
| `utils.js` | clamp/lerp, RNG con semilla, canvas offscreen, sombras, ruido de valor. |
| `renderer.js` | Canvas y escalado proporcional 3:4 (`ResizeObserver`), respeta zonas seguras. `text()` usa la fuente bitmap. |
| `ui.js` | Fuente bitmap 5x7 procedural (atlas por color, acentos ÁÉÍÓÚÑ ¡¿), paneles, logotipo, `PointerUI` (toque/ratón en menús). |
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
| `audio.js` | Web Audio API: SFX sintetizados + música procedural, desbloqueo por gesto, ajustes de volumen. |
| `hud.js` | Puntuaciones P1/P2, HI-SCORE, stage, vitalidad segmentada, loops, nivel de arma, barra de carga, barra del jefe, avisos. |
| `menu.js` | Pila de pantallas: título, menú, récords, controles, opciones, pausa, cuenta atrás, Game Over, iniciales. |
| `storage.js` | LocalStorage validado: ajustes, récords, estadísticas. |
| `game.js` | Bucle rAF, estados `title`/`play`/`over`, ciclo de partida, combate, integra todos los sistemas. |
| `main.js` | Arranque, detección de touchOnly, desbloqueo de audio, cableado. |

Pendiente: `manifest.json`, `service-worker.js` e iconos (Fase 8).

## Reglas del proyecto
- Resolución interna fija 480x640; solo cambia el tamaño CSS. `image-rendering: pixelated`.
- Sprites y glifos pre-renderizados en offscreen; por fotograma solo `drawImage` con
  coordenadas y escalas enteras. Nada de `setInterval` como motor.
- Lógica independiente de la frecuencia de refresco (delta time, tope `MAX_DT`).
- Pooling para proyectiles, enemigos, partículas y power-ups. Hitboxes menores que el sprite.
- Evitar `preventDefault` en atajos con Ctrl/Meta/Alt.
- No enlazar manifest/SW hasta la Fase 8 (evita 404 en consola).

## Limitaciones conocidas
- El escalado es fraccional (ajustado a píxeles físicos); a ciertos tamaños algunos píxeles
  de arte pueden verse 1 px más anchos que otros. Es inherente a escalar sin cambiar la resolución interna.
- Alabeo visual por estrechamiento del sprite (no hay fotogramas de alabeo dedicados).
- La música usa un secuenciador con `setTimeout` (no el motor del juego); en pestañas en segundo
  plano el navegador lo ralentiza, pero el juego se pausa igualmente.
- Pantalla completa no disponible en iPhone (Safari solo la permite en vídeo); la opción se oculta si no hay soporte.
- Solo probado en Chromium (Playwright, también con emulación táctil). Firefox, Safari/iOS y Android real pendientes de Fase 9.
- Gamepad pendiente.
