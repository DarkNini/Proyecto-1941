/**
 * Pruebas finales automatizadas de 1941 (Fase 9).
 * Herramienta de desarrollo: el juego no depende de ella.
 *
 *   npm i -D playwright && npx playwright install chromium     (una vez)
 *   node tests/e2e.mjs                    → todas las suites
 *   node tests/e2e.mjs teclado tactil     → solo las indicadas
 *
 * Variables: PLAYWRIGHT (ruta del módulo si no está en node_modules), BROWSER (chromium|firefox|webkit),
 * E2E_OUT (carpeta de capturas, por defecto <tmp>/talon-e2e), E2E_PORT (por defecto 8790).
 *
 * Levanta su propio servidor estático (y lo apaga para la prueba sin conexión).
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, normalize, extname, dirname, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.E2E_PORT || 8790);
const BASE = `http://localhost:${PORT}`;
const OUT = process.env.E2E_OUT || join(tmpdir(), 'talon-e2e');
const BROWSER = process.env.BROWSER || 'chromium';
const pw = await import(process.env.PLAYWRIGHT || 'playwright');
const engine = (pw[BROWSER] || pw.default[BROWSER]);
const isChromium = BROWSER === 'chromium';

/* ═══════════════════════ Servidor estático ═══════════════════════ */

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png' };
let server = null;
function startServer() {
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, BASE).pathname)).replace(/^([/\\])+/, '');
    const file = join(ROOT, path || 'index.html');
    if (!file.startsWith(ROOT + sep) && file !== ROOT) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file.endsWith(sep) ? join(file, 'index.html') : file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(body);
    } catch { res.writeHead(404).end(); }
  });
  return new Promise((r) => server.listen(PORT, r));
}
function stopServer() {
  return new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); });
}

/* ═══════════════════════ Utilidades ═══════════════════════ */

const results = [];
let suite = '';
function check(name, ok, detail = '') {
  results.push({ suite, name, ok: !!ok, detail });
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail !== '' ? `  — ${detail}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let browser;
async function open(opts = {}, url = '/?debug') {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 640 }, ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  if (url) await go(page, url);
  return { ctx, page, errors };
}
async function go(page, url) {
  await page.goto(BASE + url);
  if (url.includes('debug')) await page.waitForFunction(() => !!window.__game);
  await sleep(300);
}
const G = (page, fn, arg) => page.evaluate(fn, arg);
const top = (page) => G(page, () => {
  const t = window.__game.menu.top;
  return t ? (t.opts?.title || (t.opts?.logo ? 'MAIN' : t.constructor.name)) : 'none';
});
const labels = (page) => G(page, () => window.__game.menu.top?.visible?.().map((i) => i.label) || []);
async function press(page, key, wait = 90) { await page.keyboard.press(key); await sleep(wait); }
async function selectItem(page, label) {
  const items = await labels(page);
  const idx = items.indexOf(label);
  if (idx < 0) throw new Error(`"${label}" no está en el menú: ${items}`);
  const sel = await G(page, () => window.__game.menu.top.sel);
  for (let i = sel; i < idx; i++) await press(page, 'ArrowDown');
  for (let i = sel; i > idx; i--) await press(page, 'ArrowUp');
  await press(page, 'Enter', 250);
}
const toClient = (page, x, y) => G(page, ([x, y]) => {
  const r = document.getElementById('game').getBoundingClientRect();
  const s = window.__game.renderer.scale;
  return { x: r.left + x * s, y: r.top + y * s };
}, [x, y]);
/**
 * ¿Puede este navegador reproducir audio en esta máquina? Firefox no arranca ningún AudioContext
 * sin dispositivo de salida (p. ej. contenedores), ni siquiera con autoplay permitido.
 */
async function canPlayAudio() {
  if (BROWSER !== 'firefox') return true;
  const b = await engine.launch({ firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 } });
  const p = await b.newPage();
  const state = await p.evaluate(async () => {
    const c = new AudioContext();
    await Promise.race([c.resume(), new Promise((r) => setTimeout(r, 1000))]);
    return c.state;
  });
  await b.close();
  return state === 'running';
}
const noErrors = (errors) => check('sin errores ni avisos en consola', errors.length === 0, errors.slice(0, 3).join(' | '));

/* ═══════════════════════ Suites ═══════════════════════ */

const SUITES = {
  async carga() {
    const { ctx, page, errors } = await open({}, '/?debug');
    check('arranca en la pantalla de título', await G(page, () => window.__game.state) === 'title');
    const c = await G(page, () => { const e = document.getElementById('game'); return [e.width, e.height]; });
    check('resolución interna 480x640', c[0] === 480 && c[1] === 640, c.join('x'));
    const head = await G(page, () => ({
      manifest: !!document.querySelector('link[rel=manifest]'),
      apple: !!document.querySelector('link[rel=apple-touch-icon]'),
      viewport: document.querySelector('meta[name=viewport]').content,
    }));
    check('manifest e icono de iOS enlazados', head.manifest && head.apple);
    check('viewport con viewport-fit=cover y sin zoom', /viewport-fit=cover/.test(head.viewport) && /user-scalable=no/.test(head.viewport));
    const mres = await page.request.get(BASE + '/manifest.json');
    const m = await mres.json();
    check('manifest válido (standalone, iconos 192/512/maskable)',
      m.display === 'standalone' && ['192x192', '512x512'].every((s) => m.icons.some((i) => i.sizes === s)) && m.icons.some((i) => i.purpose === 'maskable'));
    for (const i of m.icons) {
      const r = await page.request.get(`${BASE}/${i.src}`);
      check(`icono ${i.src} disponible`, r.ok() && r.headers()['content-type'] === 'image/png');
    }
    await sleep(1500);
    noErrors(errors);
    await ctx.close();
  },

  async resoluciones() {
    const MATRIX = [
      ['iPhone SE', 320, 568, 2, true], ['Android 360x640', 360, 640, 3, true], ['iPhone 14', 390, 844, 3, true],
      ['Pixel 7', 412, 915, 2.625, true], ['iPad vertical', 768, 1024, 2, true], ['iPad horizontal', 1024, 768, 2, true],
      ['Móvil horizontal', 844, 390, 3, true], ['Ventana 640x480', 640, 480, 1, false], ['Portátil 1366x768', 1366, 768, 1, false],
      ['Full HD', 1920, 1080, 1, false], ['QHD 2560x1440', 2560, 1440, 1, false], ['Ultrapanorámico 3440x1440', 3440, 1440, 1, false],
    ];
    await mkdir(OUT, { recursive: true });
    for (const [name, w, h, dpr, touch] of MATRIX) {
      const opts = { viewport: { width: w, height: h }, deviceScaleFactor: dpr };
      if (touch && isChromium) Object.assign(opts, { hasTouch: true, isMobile: true });
      const { ctx, page, errors } = await open(opts, touch ? '/?debug&touch=1' : '/?debug');
      const m = await G(page, () => {
        const r = document.getElementById('game').getBoundingClientRect();
        return { cw: r.width, ch: r.height, left: r.left, top: r.top, vw: innerWidth, vh: innerHeight, scale: window.__game.renderer.scale };
      });
      // Precisión del mapeo de toques: puntero en el centro del juego (240, 320)
      const p = await toClient(page, 240, 320);
      const tap = await G(page, ([x, y]) => {
        const c = document.getElementById('game');
        c.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, bubbles: true, pointerId: 99 }));
        const t = window.__game.pointer.taps.at(-1);
        c.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y, bubbles: true, pointerId: 99 }));
        return t;
      }, [p.x, p.y]);
      const aspectOk = Math.abs(m.cw / m.ch - 0.75) < 0.005;
      const fits = m.cw <= m.vw + 0.5 && m.ch <= m.vh + 0.5;
      const fills = m.cw >= m.vw - 2 || m.ch >= m.vh - 2;
      const centered = Math.abs(m.left - (m.vw - m.cw) / 2) <= 1 && Math.abs(m.top - (m.vh - m.ch) / 2) <= 1;
      const tapErr = Math.hypot(tap.x - 240, tap.y - 320);
      const ok = aspectOk && fits && fills && centered && tapErr < 1 && errors.length === 0;
      check(`${name} ${w}x${h} @${dpr}x`, ok,
        `${m.cw.toFixed(0)}x${m.ch.toFixed(0)} css, escala ${m.scale.toFixed(2)}, texto HUD ${(14 * m.scale).toFixed(1)} px` +
        (ok ? '' : ` [3:4 ${aspectOk} cabe ${fits} llena ${fills} centrado ${centered} toque ±${tapErr.toFixed(2)} errores ${errors.length}]`));
      if (['iPhone SE', 'iPad horizontal', 'Full HD', 'Ultrapanorámico 3440x1440'].includes(name)) {
        await page.screenshot({ path: join(OUT, `res_${name.replace(/\W+/g, '_')}.png`) });
      }
      await ctx.close();
    }
  },

  async teclado() {
    const { ctx, page, errors } = await open({}, '/?debug');
    await press(page, 'Enter', 250);
    check('PRESS START abre el menú principal', await top(page) === 'MAIN');
    await selectItem(page, '1 JUGADOR');
    await sleep(700);
    let st = await G(page, () => window.__game.players.map((p) => p.state));
    check('1 JUGADOR: P1 entra con el rayo, P2 ausente', st[0] === 'alive' && st[1] === 'absent', st.join('/'));
    await press(page, 'ArrowUp', 700);
    st = await G(page, () => window.__game.players.map((p) => p.state));
    check('P2 se une en mitad de la partida (drop-in)', st[1] === 'alive', st.join('/'));

    await G(page, () => { for (const p of window.__game.players) p.invuln = 1e9; });
    const x0 = await G(page, () => window.__game.players.map((p) => p.x));
    await page.keyboard.down('KeyD'); await page.keyboard.down('ArrowLeft');
    await sleep(400);
    await page.keyboard.up('KeyD'); await page.keyboard.up('ArrowLeft');
    const x1 = await G(page, () => window.__game.players.map((p) => p.x));
    check('P1 (WASD) y P2 (flechas) se mueven a la vez', x1[0] > x0[0] + 40 && x1[1] < x0[1] - 40,
      `P1 ${x0[0].toFixed(0)}→${x1[0].toFixed(0)}, P2 ${x0[1].toFixed(0)}→${x1[1].toFixed(0)}`);

    await page.keyboard.down('Space'); await page.keyboard.down('Numpad0');
    await sleep(250);
    const fired = await G(page, () => window.__game.playerBullets.count);
    check('disparo de ambos jugadores (Espacio / Numpad0)', fired >= 4, `${fired} balas`);
    await sleep(800);
    const charging = await G(page, () => window.__game.players.map((p) => p.charging));
    check('mantener disparo carga el Charge Shot', charging[0] && charging[1]);
    await page.keyboard.up('Space'); await page.keyboard.up('Numpad0');
    await sleep(30);
    const charged = await G(page, () => window.__game.playerBullets.pool.filter((b) => b.active && b.w >= 10).length);
    check('soltar ejecuta el disparo cargado', charged >= 6, `${charged} proyectiles cargados`);

    const loops0 = await G(page, () => window.__game.players.map((p) => p.loopCharges));
    await page.keyboard.press('ShiftLeft'); await page.keyboard.press('ShiftRight');
    await sleep(60);
    const lp = await G(page, () => window.__game.players.map((p) => [p.looping, p.loopCharges]));
    check('Loop con Shift izq. / der. (descuenta carga)', lp[0][0] && lp[1][0] && lp[0][1] === loops0[0] - 1 && lp[1][1] === loops0[1] - 1);

    await press(page, 'KeyM', 120);
    check('M silencia y lo guarda', await G(page, () => JSON.parse(localStorage.getItem('talonSquadron.v1')).settings.muted) === true);
    await press(page, 'KeyM', 120);

    await press(page, 'Escape', 150);
    check('Esc pausa (menú de pausa)', await top(page) === 'PAUSA');
    await press(page, 'Escape', 150);
    check('Esc en pausa inicia la cuenta atrás', await top(page) === 'CountdownScreen');
    await sleep(2000);
    check('la partida se reanuda tras 3-2-1', await top(page) === 'none');

    await page.keyboard.down('KeyD');
    await sleep(100);
    await G(page, () => window.dispatchEvent(new Event('blur')));
    await sleep(50);
    check('perder el foco suelta las teclas (sin teclas pegadas)', await G(page, () => window.__game.input.down.size) === 0);
    await page.keyboard.up('KeyD');
    noErrors(errors);
    await ctx.close();
  },

  async tactil() {
    if (!isChromium) { check('multitáctil vía CDP (solo Chromium)', true, 'omitida'); return; }
    const { ctx, page, errors } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }, '/?debug&touch=1');
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const pt = async (id, gx, gy) => ({ id, ...(await toClient(page, gx, gy)) });

    check('2 JUGADORES oculto sin mando en solo táctil', !(await (async () => {
      const s = await pt(1, 240, 400); await touch('touchStart', [s]); await touch('touchEnd', []); await sleep(250);
      return (await labels(page)).includes('2 JUGADORES');
    })()));
    const first = await G(page, () => { const L = window.__game.menu.top.layout(); return L.rowsY + 13; });
    const s1 = await pt(1, 240, first);
    await touch('touchStart', [s1]); await touch('touchEnd', []);
    await sleep(800);
    check('tocar "1 JUGADOR" empieza la partida', await G(page, () => window.__game.state) === 'play');
    await G(page, () => { window.__game.players[0].invuln = 1e9; });

    const x0 = await G(page, () => window.__game.players[0].x);
    const stick = await pt(1, 90, 540), fire = await pt(2, 404, 530);
    await touch('touchStart', [stick]);
    await touch('touchStart', [stick, fire]);
    const moved = await pt(1, 140, 540);
    await touch('touchMove', [moved, fire]);
    await sleep(450);
    const s = await G(page, () => { const g = window.__game; return { x: g.players[0].x, fire: g.touch.fireDown, stick: g.touch.stickX, bullets: g.playerBullets.count }; });
    check('joystick + FIRE a la vez (2 dedos)', s.x > x0 + 30 && s.fire && s.stick > 0.5 && s.bullets > 0,
      `x ${x0.toFixed(0)}→${s.x.toFixed(0)}, stick ${s.stick.toFixed(2)}, balas ${s.bullets}`);
    const loop = await pt(3, 330, 560);
    await touch('touchStart', [moved, fire, loop]);
    await sleep(60);
    check('tercer dedo en LOOP mientras se mueve y dispara', await G(page, () => window.__game.players[0].looping));
    // En Chromium, touchEnd levanta exactamente los puntos indicados (comprobado con pointerup)
    await touch('touchEnd', [loop]);
    await sleep(1300);   // la carga no avanza durante el Loop (0,55 s)
    const ch = await G(page, () => ({ loop: window.__game.touch.loopDown, fire: window.__game.touch.fireDown, charging: window.__game.players[0].charging }));
    check('levantar el dedo de LOOP no suelta FIRE; mantener FIRE carga', !ch.loop && ch.fire && ch.charging, JSON.stringify(ch));
    await touch('touchEnd', []);
    await sleep(50);
    const rel = await G(page, () => { const t = window.__game.touch; return { fire: t.fireDown, loop: t.loopDown, sx: t.stickX, sy: t.stickY }; });
    check('al levantar los dedos no queda nada activo', !rel.fire && !rel.loop && rel.sx === 0 && rel.sy === 0);

    await touch('touchStart', [fire]);
    await sleep(50);
    await touch('touchCancel', []);
    await sleep(50);
    check('touchcancel suelta FIRE (sin disparo pegado)', !(await G(page, () => window.__game.touch.fireDown)));

    const pause = await pt(4, 452, 28);
    await touch('touchStart', [pause]); await touch('touchEnd', []);
    await sleep(200);
    check('botón táctil de pausa', await top(page) === 'PAUSA');
    check('controles suspendidos con el menú abierto', await G(page, () => window.__game.touch.suspended));
    noErrors(errors);
    await ctx.close();
  },

  async mando() {
    const mock = () => {
      const mk = (i) => ({ id: `Mando de prueba ${i}`, index: i, connected: true, mapping: 'standard', timestamp: 0,
        axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) });
      window.__pads = [mk(0), mk(1)];
      window.__padCount = 1;
      navigator.getGamepads = () => [0, 1].map((i) => (i < window.__padCount ? window.__pads[i] : null));
      window.__btn = (pad, b, on) => { window.__pads[pad].buttons[b].pressed = on; window.__pads[pad].buttons[b].value = on ? 1 : 0; };
    };
    const tapBtn = async (page, pad, b) => { await G(page, ([p, b]) => window.__btn(p, b, true), [pad, b]); await sleep(80); await G(page, ([p, b]) => window.__btn(p, b, false), [pad, b]); await sleep(80); };

    // PC: mando 1 → P1, mando 2 → P2
    {
      const ctx = await browser.newContext({ viewport: { width: 480, height: 640 } });
      await ctx.addInitScript(mock);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await go(page, '/?debug');
      await tapBtn(page, 0, 0);
      check('A en el título abre el menú', await top(page) === 'MAIN');
      await tapBtn(page, 0, 13);
      check('cruceta abajo mueve la selección', await G(page, () => window.__game.menu.top.sel) === 1);
      await tapBtn(page, 0, 1);
      check('B vuelve atrás', await top(page) === 'TitleScreen');
      await tapBtn(page, 0, 0);
      await tapBtn(page, 0, 0);
      await sleep(700);
      check('A elige "1 JUGADOR" y empieza', await G(page, () => window.__game.state) === 'play');
      await G(page, () => { window.__game.players[0].invuln = 1e9; });
      const x0 = await G(page, () => window.__game.players[0].x);
      await G(page, () => { window.__pads[0].axes[0] = 1; window.__btn(0, 0, true); });
      await sleep(400);
      const s = await G(page, () => ({ x: window.__game.players[0].x, b: window.__game.playerBullets.count, ch: window.__game.players[0].charging }));
      check('stick mueve y A dispara (y carga al mantener)', s.x > x0 + 40 && s.b > 0 && s.ch, `x ${x0.toFixed(0)}→${s.x.toFixed(0)}`);
      await G(page, () => { window.__pads[0].axes[0] = 0.1; window.__btn(0, 0, false); });
      await sleep(80);
      const x2 = await G(page, () => window.__game.players[0].x);
      await sleep(200);
      check('zona muerta del stick (0.1 no mueve)', Math.abs(await G(page, () => window.__game.players[0].x) - x2) < 1);
      await tapBtn(page, 0, 1);
      check('B ejecuta el Loop', await G(page, () => window.__game.players[0].loopCharges) === 2);
      await G(page, () => { window.__padCount = 2; window.dispatchEvent(new Event('gamepadconnected')); });
      await sleep(100);
      check('HUD pide "BOTÓN A" al 2P con mando', await G(page, () => !!window.__game.input.pads[1]));
      await tapBtn(page, 1, 0);
      await sleep(700);
      check('mando 2 une al P2', await G(page, () => window.__game.players[1].state) === 'alive');
      await tapBtn(page, 0, 9);
      check('Start pausa', await top(page) === 'PAUSA');
      await G(page, () => { window.__padCount = 1; window.dispatchEvent(new Event('gamepaddisconnected')); });
      check('desconectar un mando muestra aviso', await G(page, () => window.__game.hud.toastText) === 'MANDO DESCONECTADO');
      check('sin errores en consola (PC)', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
    // Solo táctil: el primer mando es el P2
    if (isChromium) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      await ctx.addInitScript(mock);
      const page = await ctx.newPage();
      await go(page, '/?debug&touch=1');
      await tapBtn(page, 0, 0);
      check('móvil + mando: aparece "2 JUGADORES"', (await labels(page)).includes('2 JUGADORES'));
      await selectItem(page, '2 JUGADORES');
      await sleep(700);
      const st = await G(page, () => window.__game.players.map((p) => p.state));
      check('móvil + mando: P1 táctil y P2 con mando juegan juntos', st[0] === 'alive' && st[1] === 'alive', st.join('/'));
      const x0 = await G(page, () => window.__game.players[1].x);
      await G(page, () => { window.__game.players[1].invuln = 1e9; window.__pads[0].axes[0] = -1; });
      await sleep(300);
      check('el mando 1 controla al P2 en móvil', await G(page, () => window.__game.players[1].x) < x0 - 30);
      await ctx.close();
    }
  },

  async tv() {
    // Xiaomi Mi TV (Google TV / Android TV): user agent típico de su navegador
    const UA = 'Mozilla/5.0 (Linux; Android 11; MiTV-AFKR0 Build/RTT2.220118.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Safari/537.36';
    const { ctx, page, errors } = await open({ viewport: { width: 960, height: 540 }, userAgent: UA }, '/?debug');
    const g = (fn, a) => G(page, fn, a);
    check('detecta la TV y activa el modo mando a distancia', await g(() => window.__game.remoteMode && window.__game.input.remote));
    await press(page, 'Escape', 200);
    check('Atrás en el título no empieza la partida', await top(page) === 'TitleScreen');
    await press(page, 'Enter', 250);
    check('OK abre el menú; sin "2 JUGADORES" (el P2 necesita mando)', await top(page) === 'MAIN' && !(await labels(page)).includes('2 JUGADORES'));
    await selectItem(page, 'OPCIONES');
    const opt = await g(() => window.__game.menu.top.visible().find((i) => i.label === 'MANDO A DISTANCIA'));
    check('Opciones muestra "MANDO A DISTANCIA: SÍ"', !!opt && await g(() => window.__game.menu.top.visible().find((i) => i.label === 'MANDO A DISTANCIA').get()));
    await press(page, 'Escape', 200);
    await selectItem(page, '1 JUGADOR');
    await sleep(800);
    await g(() => { window.__game.players[0].invuln = 1e9; });
    const b0 = await g(() => window.__game.playerBullets.count);
    check('disparo automático sin pulsar nada', b0 > 0, `${b0} balas`);
    check('aviso de controles al empezar', /LOOP/.test(await g(() => window.__game.hud.toastText)));

    const x0 = await g(() => window.__game.players[0].x);
    await page.keyboard.down('ArrowRight'); await sleep(400); await page.keyboard.up('ArrowRight');
    await press(page, 'ArrowUp', 600);
    const s = await g(() => ({ x: window.__game.players[0].x, p2: window.__game.players[1].state }));
    check('la cruceta mueve al 1P y no hace entrar al 2P', s.x > x0 + 40 && s.p2 === 'absent', `x ${x0.toFixed(0)}→${s.x.toFixed(0)}, 2P ${s.p2}`);

    await page.keyboard.down('Enter'); await sleep(1000);
    const ch = await g(() => window.__game.players[0].charging);
    await page.keyboard.up('Enter'); await sleep(30);
    const charged = await g(() => window.__game.playerBullets.pool.filter((b) => b.active && b.w >= 10).length);
    check('mantener OK carga y soltar dispara el Charge Shot', ch && charged >= 3, `${charged} proyectiles cargados`);

    await sleep(400);
    const l0 = await g(() => window.__game.players[0].loopCharges);
    // Autorrepetición (pulsaciones instantáneas cada 50 ms): no debe hacer Loop
    await g(async () => {
      const ev = (t) => window.dispatchEvent(new KeyboardEvent(t, { code: 'Enter', key: 'Enter' }));
      for (let i = 0; i < 6; i++) { ev('keydown'); ev('keyup'); await new Promise((r) => setTimeout(r, 50)); }
    });
    await sleep(100);
    check('la autorrepetición de OK no provoca Loops', await g(() => window.__game.players[0].loopCharges) === l0);
    await page.keyboard.down('Enter'); await sleep(90); await page.keyboard.up('Enter');
    await sleep(140);
    await page.keyboard.down('Enter'); await sleep(40);
    const lp = await g(() => [window.__game.players[0].looping, window.__game.players[0].loopCharges]);
    await page.keyboard.up('Enter');
    check('OK dos veces hace el Loop', lp[0] && lp[1] === l0 - 1, `cargas ${l0}→${lp[1]}`);

    await sleep(700);
    await g(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'GoBack', code: '' })));
    await sleep(150);
    check('tecla Atrás del mando (GoBack) pausa', await top(page) === 'PAUSA');
    await press(page, 'Enter', 150);
    await sleep(2000);
    await g(() => history.back());
    await sleep(400);
    check('Atrás del sistema (historial) pausa en vez de salir', await top(page) === 'PAUSA' && page.url().startsWith(BASE));
    await press(page, 'Escape', 150); await sleep(2000);

    await g(() => window.__game.setSetting('remote', 'off'));
    await press(page, 'ArrowUp', 700);
    check('desactivar el modo: las flechas vuelven a ser del 2P', await g(() => window.__game.players[1].state) === 'alive');
    noErrors(errors);
    await ctx.close();
  },

  async partida() {
    const { ctx, page, errors } = await open({}, '/?debug&players=1');
    const cdp = isChromium ? await ctx.newCDPSession(page) : null;
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576; };
    await page.keyboard.down('Space');
    // Bot de prueba: P1 invulnerable sigue en horizontal al objetivo más cercano; dispara con el teclado real
    await G(page, () => {
      const g = window.__game;
      g.players[0].invuln = 1e9;
      window.__bot = setInterval(() => {
        const p = g.players[0];
        let tx = g.boss.active ? g.boss.x : null, best = Infinity;
        if (tx === null) for (const e of g.enemies.active()) { const d = Math.abs(e.y - 200); if (e.y > 0 && d < best) { best = d; tx = e.x; } }
        if (tx !== null) p.x += Math.max(-12, Math.min(12, tx - p.x));
        p.invuln = 1e9;
      }, 50);
    });
    await sleep(5000);
    const h0 = cdp ? await heap() : 0;
    const t0 = Date.now();
    let cleared = false;
    while (Date.now() - t0 < 150000) {
      const s = await G(page, () => window.__game.stage.state);
      if (s === 'clear') { cleared = true; break; }
      await sleep(1000);
    }
    const r = await G(page, () => ({ bosses: window.__game.run.bosses, kills: window.__game.run.kills, score: window.__game.players[0].score }));
    check('stage 1 completo: oleadas → WARNING → jefe derribado a tiros', cleared && r.bosses === 1,
      `${((Date.now() - t0) / 1000 + 5).toFixed(0)} s, ${r.kills} derribos, ${r.score} puntos`);
    await page.waitForFunction(() => window.__game.stage.stageNum === 2, null, { timeout: 10000 }).catch(() => {});
    check('pasa al stage 2', await G(page, () => window.__game.stage.stageNum) === 2);
    if (cdp) {
      await sleep(15000);
      const h1 = await heap();
      check('memoria estable tras ~40 s de combate (sin fugas)', h1 - h0 < 3, `${h0.toFixed(1)} → ${h1.toFixed(1)} MB tras GC`);
    }
    await page.keyboard.up('Space');
    await G(page, () => { clearInterval(window.__bot); const p = window.__game.players[0]; p.invuln = 0; });
    await press(page, 'Digit1', 300);
    check('derribo del P1 en solitario → Game Over', await G(page, () => window.__game.state) === 'over');
    const score = await G(page, () => window.__game.players[0].score);
    await sleep(2800);
    check('récord: pide las iniciales', await top(page) === 'NameEntryScreen');
    await press(page, 'ArrowUp'); await press(page, 'Enter'); await press(page, 'ArrowUp'); await press(page, 'ArrowUp');
    await press(page, 'Enter'); await press(page, 'Enter', 300);
    check('resumen de Game Over', await top(page) === 'GAME OVER');
    await go(page, '/?debug');
    const saved = await G(page, () => JSON.parse(localStorage.getItem('talonSquadron.v1')));
    const entry = saved.scores.find((e) => e.score === score);
    check('el récord persiste tras recargar', !!entry && entry.name === 'BCA' && entry.stage === 2, entry ? JSON.stringify(entry) : 'no encontrado');
    check('estadísticas acumuladas', saved.stats.games >= 1 && saved.stats.bosses >= 1 && saved.stats.kills > 0, JSON.stringify(saved.stats));
    noErrors(errors);
    await ctx.close();
  },

  async almacenamiento() {
    {
      const ctx = await browser.newContext();
      await ctx.addInitScript(() => {
        if (!sessionStorage.getItem('seeded')) {
          sessionStorage.setItem('seeded', '1');
          localStorage.setItem('talonSquadron.v1', '{"settings":{"master":"x","music":9,"lastName":["<b>",5]},"scores":[null,7,{"name":"zz","score":-1}],"stats":"x"}');
        }
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await go(page, '/?debug');
      const s = await G(page, async () => { const m = await import('/src/storage.js'); return { set: m.store.settings, n: m.store.scores.length, top: m.store.hiScore }; });
      check('datos corruptos → valores válidos por defecto', s.set.master === 0.8 && s.set.music === 1 && s.set.lastName[0] === 'BAA' && s.n === 10 && s.top === 50000,
        JSON.stringify({ master: s.set.master, music: s.set.music, name: s.set.lastName, n: s.n }));
      check('sin errores con datos corruptos', errors.length === 0, errors.join(' | '));
      await ctx.close();
    }
    {
      const ctx = await browser.newContext();
      await ctx.addInitScript(() => {
        Storage.prototype.getItem = () => { throw new Error('SecurityError'); };
        Storage.prototype.setItem = () => { throw new Error('QuotaExceededError'); };
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await go(page, '/?debug&players=1');
      await G(page, () => { const g = window.__game; g.setSetting('music', 0.3); g.players[0].score = 999999; g._killPlayer(0); });
      await sleep(2800);
      await press(page, 'Enter'); await press(page, 'Enter'); await press(page, 'Enter', 300);
      check('LocalStorage bloqueado (modo privado): el juego sigue y guarda en memoria',
        errors.length === 0 && await G(page, async () => (await import('/src/storage.js')).store.hiScore) === 999999, errors.join(' | '));
      await ctx.close();
    }
  },

  async audio() {
    const ctx = await browser.newContext({ viewport: { width: 480, height: 640 } });
    await ctx.addInitScript(() => {
      window.__acs = [];
      const Orig = window.AudioContext || window.webkitAudioContext;
      window.AudioContext = class extends Orig { constructor(...a) { super(...a); window.__acs.push(this); } };
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await go(page, '/?debug');
    await sleep(500);
    check('no se crea AudioContext antes de un gesto', await G(page, () => window.__acs.length) === 0);
    await press(page, 'Enter', 400);
    const a = await G(page, () => window.__acs.map((c) => c.state));
    if (await canPlayAudio()) {
      check('PRESS START crea y arranca el AudioContext', a.length === 1 && a[0] === 'running', a.join(','));
    } else {
      check('PRESS START crea el AudioContext (sin dispositivo de audio aquí: no puede pasar a "running")', a.length === 1, a.join(','));
    }
    await selectItem(page, '1 JUGADOR');
    await page.keyboard.down('Space'); await sleep(1500); await page.keyboard.up('Space');
    await press(page, 'Escape'); await press(page, 'Escape'); await sleep(2000);
    check('un único AudioContext durante toda la partida', await G(page, () => window.__acs.length) === 1);
    check('sin avisos de autoplay en consola', errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
  },

  async offline() {
    const { ctx, page, errors } = await open({}, '/');
    const sw = await G(page, async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
      const k = await caches.keys();
      return { cache: k[0], n: (await (await caches.open(k[0])).keys()).length };
    });
    check('Service Worker activo y juego precacheado', sw.n >= 30, `${sw.cache}: ${sw.n} entradas`);
    await stopServer();
    let ok = false, detail = '';
    try {
      const res = await page.goto(BASE + '/?players=1&debug');
      await page.waitForFunction(() => window.__game?.state === 'play', null, { timeout: 5000 });
      await page.keyboard.down('Space'); await sleep(600); await page.keyboard.up('Space');
      ok = res.status() === 200 && await G(page, () => window.__game.players[0].state === 'alive');
      detail = `servidor apagado, HTTP ${res.status()} desde el SW`;
    } catch (e) { detail = e.message.split('\n')[0]; }
    await startServer();
    check('sin conexión: carga y se juega', ok, detail);
    noErrors(errors);
    await ctx.close();
  },

  async rendimiento() {
    if (!isChromium) { check('limitación de CPU (solo Chromium)', true, 'omitida'); return; }
    const { ctx, page, errors } = await open({}, '/?players=2&debug');
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const r = await G(page, async () => {
      const g = window.__game;
      g.stage.stage = 7; g.stage._buildStage(); g.stage.state = 'waves'; g.stage.waveIndex = 0; g.stage.waveTimer = 0.5;
      for (const w of g.stage.waves) w.delay = 0.6;
      for (const p of g.players) { p.invuln = 1e9; p.weaponLevel = 4; }
      g.input.down.add('Space'); g.input.down.add('Enter');
      const fr = []; let last = performance.now();
      await new Promise((done) => {
        const t0 = last;
        const tick = (now) => { fr.push(now - last); last = now; if (now - t0 < 12000) requestAnimationFrame(tick); else done(); };
        requestAnimationFrame(tick);
      });
      const f = fr.slice(10).sort((a, b) => a - b);
      return { avg: f.reduce((a, b) => a + b, 0) / f.length, p99: f[Math.floor(f.length * 0.99)], slow: f.filter((x) => x > 20).length, n: f.length, ms: g._ms };
    });
    check('60 FPS con CPU x4 (stage 7, 2 jugadores)', 1000 / r.avg > 58 && r.slow / r.n < 0.02,
      `${(1000 / r.avg).toFixed(1)} FPS, p99 ${r.p99.toFixed(1)} ms, lentos ${r.slow}/${r.n}, update ${r.ms.update.toFixed(2)} ms, render ${r.ms.render.toFixed(2)} ms`);
    noErrors(errors);
    await ctx.close();
  },
};

/* ═══════════════════════ Ejecución ═══════════════════════ */

const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SUITES);
await startServer();
browser = await engine.launch();
console.log(`1941 · pruebas e2e · ${BROWSER} ${browser.version()} · ${BASE}`);
for (const name of wanted) {
  if (!SUITES[name]) { console.log(`Suite desconocida: ${name}`); continue; }
  suite = name;
  console.log(`\n▶ ${name}`);
  try { await SUITES[name](); }
  catch (e) { check('la suite terminó sin excepciones', false, e.message.split('\n')[0]); }
}
await browser.close();
await stopServer();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} comprobaciones superadas` +
  (failed.length ? `\nFallos:\n${failed.map((f) => `  [${f.suite}] ${f.name} ${f.detail}`).join('\n')}` : ''));
console.log(`Capturas: ${OUT}`);
process.exit(failed.length ? 1 : 0);
