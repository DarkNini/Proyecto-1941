# 1941 — Arcade Shooter vertical (PC + móvil + TV + PWA)

Juego original (inspirado en el género, sin recursos de terceros; el nombre es solo "1941": no se usan
"Counter Attack" ni logotipos de Capcom). HTML5 Canvas 2D, JS ES6+ puro,
Web Audio, LocalStorage. **Sin frameworks, sin librerías, sin archivos de imagen/audio**: todo
el arte es procedural y todo el sonido se sintetiza.

## Comandos
- Servir en local (los módulos ES **no funcionan con file://**):
  `python3 -m http.server 8765` en la raíz y abrir `http://localhost:8765/`.
- Atajos de desarrollo por URL: `?players=1|2` salta el menú y empieza la partida; `?debug` muestra
  FPS, ms de update/render y estado, y expone `window.__game`; `?touch=1` simula un dispositivo solo
  táctil; `?nosw` elimina el Service Worker y sus cachés.
- `node tools/check-sw.mjs`: verifica que `ASSETS` del Service Worker incluye todos los archivos.
- `node tools/gen-icons.mjs`: regenera los iconos PNG de `assets/icons/` (procedurales, sin dependencias).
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

## Pantallas pequeñas (`game.compact`)
Si el área de juego mide menos de ~550 px CSS de ancho (`renderer.scale < 1.15`, móviles en vertical),
HUD y menús usan **escala 2 como mínimo** (≥ 9 px CSS en un iPhone SE): etiqueta y valor en la misma línea
("1P 0012340", "HI 0050000"), L y W en una sola fila, bloques de vitalidad/loops más grandes y ayudas
abreviadas. En PC/tablet se mantiene la distribución normal. Con controles táctiles el bloque del P2 se
aparta del botón de pausa.

## Smart TV: modo mando a distancia (`input.remote`)
- Se activa solo si el user agent parece una TV (Android/Google TV, Mi TV, Fire TV, Tizen, webOS…) o si no hay
  puntero ni pantalla táctil; se puede forzar en Opciones → "MANDO A DISTANCIA" (`settings.remote`: auto/on/off).
- Cruceta + OK manejan al **P1** (no al P2): disparo automático, mantener OK = carga, **OK dos veces = Loop**
  (filtro anti-autorrepetición: pulsación ≥ 40 ms y hueco 70-350 ms), Atrás = pausa/volver.
- Atrás del sistema: se añade una entrada al historial y `popstate` se convierte en Esc (no cierra el juego).
- El P2 solo entra con un mando Bluetooth; mando 1 → P1, mando 2 → P2.
- No probado en un televisor real (sí con el user agent de Mi TV en la suite `tv`).

## Mandos (Gamepad API, Fase 9)
- Mapeo estándar: stick izq./cruceta mover, A/X/RT disparo (mantener = carga), B/Y/LT Loop, Start pausa.
  En menús: dirección, A aceptar, B volver.
- Asignación: mando 1 → P1, mando 2 → P2. En **solo táctil** el mando 1 es el **P2** (el P1 usa la
  pantalla) y entonces aparece "2 JUGADORES". Zona muerta radial 0,25.
- `input.pollGamepads()` al inicio de cada fotograma publica los flancos como códigos virtuales
  (`Pad1A`, `Pad2Up`…) en `pressedNow`; menús, drop-in y pausa los usan como teclas.
- Desconectar un mando en plena partida pausa el juego.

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

## PWA (Fase 8)
- `manifest.json`: standalone (con `display_override` fullscreen), vertical, iconos 192/512 + maskable.
  `index.html` añade apple-touch-icon y metas de iOS (pantalla completa desde el icono de inicio).
- `service-worker.js` precarga todo (`ASSETS`) en `talon-squadron-<VERSION>`:
  **cache-first** en producción, **network-first** en localhost/127.0.0.1 (en desarrollo se ve el código
  nuevo y offline sigue funcionando). `skipWaiting` + `clients.claim`; borra cachés viejas al activar.
- **Al publicar cambios: subir `VERSION`** en `service-worker.js`. Al añadir un archivo: añadirlo a
  `ASSETS` y ejecutar `node tools/check-sw.mjs`. Con una versión nueva el juego avisa "NUEVA VERSIÓN: REINICIA".
- Requiere HTTPS (o localhost) para el Service Worker; las rutas son relativas (sirve en subcarpetas, p. ej. GitHub Pages).
- Instalación (`pwa.js`): Chromium → "INSTALAR APP" en el menú abre el diálogo nativo (`beforeinstallprompt`);
  iOS Safari → pantalla con instrucciones (Compartir → Añadir a pantalla de inicio); ya instalada → no aparece.
- Móvil: Wake Lock durante la partida, pausa automática + aviso al girar a horizontal,
  menú contextual bloqueado en el canvas (mantener FIRE).

## Persistencia (storage.js)
Clave `talonSquadron.v1` (nombre interno antiguo: se conserva para no perder récords ni ajustes; igual que
el prefijo de caché `talon-squadron-`): ajustes, top 10 `{name, score, stage}` e iniciales usadas por jugador,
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
| `input.js` | Entrada unificada: teclado P1/P2 + táctil (P1) + mandos. Flancos, estado continuo. |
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
| `pwa.js` | Registro del Service Worker, instalación por plataforma, Wake Lock. |
| `main.js` | Arranque, detección de touchOnly, desbloqueo de audio, registro del SW, cableado. |

Raíz: `manifest.json`, `service-worker.js`, `assets/icons/` (generados por `tools/gen-icons.mjs`).

## Reglas del proyecto
- Resolución interna fija 480x640; solo cambia el tamaño CSS. `image-rendering: pixelated`.
- Sprites y glifos pre-renderizados en offscreen; por fotograma solo `drawImage` con
  coordenadas y escalas enteras. Nada de `setInterval` como motor.
- Lógica independiente de la frecuencia de refresco (delta time, tope `MAX_DT`).
- Pooling para proyectiles, enemigos, partículas y power-ups. Hitboxes menores que el sprite.
- Sin cadenas ni objetos nuevos por entidad y fotograma (colores constantes, atlas de fuente cacheado).
- Evitar `preventDefault` en atajos con Ctrl/Meta/Alt.
- Los únicos archivos de imagen son los iconos de la PWA, generados por código (`tools/gen-icons.mjs`).

## Pruebas (tests/e2e.mjs, herramienta de desarrollo)
```
npm i -D playwright && npx playwright install chromium   # una vez
node tests/e2e.mjs                    # todas las suites
node tests/e2e.mjs teclado tactil     # solo algunas
```
Variables: `PLAYWRIGHT` (ruta del módulo), `BROWSER` (chromium|firefox|webkit), `E2E_OUT` (capturas), `E2E_PORT`.
Levanta su propio servidor (y lo apaga para la prueba sin conexión). Suites: `carga`, `resoluciones`
(12 tamaños de 320x568 a 3440x1440), `teclado`, `tactil` (multitáctil real por CDP), `mando` (Gamepad
simulado), `tv` (mando a distancia con user agent de Mi TV), `partida` (stage completo con bot → jefe → récord persistido + memoria), `almacenamiento`,
`audio`, `offline`, `rendimiento`. Con CDP, `touchEnd` levanta exactamente los puntos indicados.

Resultado (Fase 9): **Chromium 158: 95/95 · WebKit 26.6: 81/81 · Firefox 155: 81/81** (WebKit y Firefox
omiten lo que necesita CDP: multitáctil y limitación de CPU). Firefox no arranca audio sin dispositivo
de salida (contenedores): la suite lo detecta y solo exige que se cree el AudioContext.
Para WebKit/Firefox: `node <playwright>/cli.js install-deps webkit firefox && node <playwright>/cli.js install webkit firefox`
(el entorno en la nube "Proyecto-1941" lo hace en su script de inicio).

Pendiente en dispositivos reales (no automatizable aquí): Safari iOS/iPadOS (audio tras el toque,
"Añadir a inicio", zona segura del notch), Android Chrome (instalación, Wake Lock, rendimiento real)
y un mando físico.

## Rendimiento medido (Chromium, CPU x4 simulando Android de gama media, stage 7, 2 jugadores)
update ≈ 0,3 ms, render ≈ 2,7 ms de media (máx. 7 ms) sobre 16,7 ms → 60 FPS sin fotogramas lentos.

## Limitaciones conocidas
- El escalado es fraccional (ajustado a píxeles físicos); a ciertos tamaños algunos píxeles
  de arte pueden verse 1 px más anchos que otros. Es inherente a escalar sin cambiar la resolución interna.
- Alabeo visual por estrechamiento del sprite (no hay fotogramas de alabeo dedicados).
- La música usa un secuenciador con `setTimeout` (no el motor del juego); en pestañas en segundo
  plano el navegador lo ralentiza, pero el juego se pausa igualmente.
- Pantalla completa no disponible en iPhone (Safari solo la permite en vídeo); la opción se oculta si no hay
  soporte. Instalada en el inicio de iOS, la app sí se abre a pantalla completa.
- En horizontal el área 3:4 queda pequeña (los controles táctiles se dibujan dentro del canvas); se pausa y
  se pide girar el móvil. No hay distribución horizontal dedicada.
- Wake Lock solo existe en navegadores recientes (Chrome/Android, Safari 16.4+); sin él no pasa nada.
- iOS no tiene diálogo de instalación ni `beforeinstallprompt`: solo instrucciones.
- Pruebas automatizadas en Chromium, WebKit y Firefox de escritorio (Playwright, con emulación táctil y
  de móvil); los mandos se probaron simulando la Gamepad API. Dispositivos reales: ver "Pruebas".
- Smart TV: no probado en un televisor real. Necesita un navegador instalado (Google TV no trae uno);
  el mando Bluetooth depende de que ese navegador exponga la Gamepad API. En la TV no se instala como app.
