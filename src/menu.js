/**
 * Menús e interfaz fuera del combate: pantalla de título, menú principal,
 * récords, controles, opciones, pausa, cuenta atrás de reanudación,
 * Game Over e introducción de iniciales.
 *
 * Pila de pantallas: solo la pantalla superior recibe entrada y se dibuja.
 * Entrada unificada: teclado (flechas/WASD, Enter/Espacio, Esc), toque y ratón.
 */
import { GAME_W, GAME_H } from './config.js';
import * as audio from './audio.js';
import { store, NAME_CHARS } from './storage.js';
import { drawText, drawPanel, buildLogo } from './ui.js';
import { installMode, promptInstall } from './pwa.js';
import { PAD_CODES } from './input.js';

const pads = (sig) => PAD_CODES.map((c) => c[sig]);
const KEYS = {
  up: ['ArrowUp', 'KeyW', ...pads('Up')], down: ['ArrowDown', 'KeyS', ...pads('Down')],
  left: ['ArrowLeft', 'KeyA', ...pads('Left')], right: ['ArrowRight', 'KeyD', ...pads('Right')],
  ok: ['Enter', 'NumpadEnter', 'Space', 'Numpad0', ...pads('A'), ...pads('Start')],
  back: ['Escape', 'Backspace', ...pads('B')],
};
const NOT_START = new Set(['F3', 'KeyM', 'Escape']);   // Esc/Atrás en el título no empieza

const COL = {
  title: '#ffd84a', item: '#e8eef5', sel: '#ffd84a', dim: '#5d6b7a',
  value: '#7fd4ff', danger: '#ff5a4a', hint: '#8da2b8',
};
const ROW_H = 26;
const P_COLORS = ['#9be36b', '#f0b45a'];

/* ── Pantalla completa (no disponible en iPhone) ── */
const fsSupported = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function toggleFs() {
  const el = document.documentElement;
  try {
    const r = isFs()
      ? (document.exitFullscreen || document.webkitExitFullscreen).call(document)
      : (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
    if (r && r.catch) r.catch(() => {});
  } catch { /* el navegador lo rechazó */ }
}

const inRect = (p, x, y, w, h) => p.x >= x && p.x < x + w && p.y >= y && p.y < y + h;

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)}H ${m % 60}M` : `${m}M ${Math.floor(sec % 60)}S`;
}

/* ═══════════════════════ Base ═══════════════════════ */

class Screen {
  constructor(menu) { this.menu = menu; this.game = menu.game; this.t = 0; }
  enter() {}
  resume() {}
  update(dt) { this.t += dt; }
  draw() {}
  get blink() { return Math.floor(this.t * 3) % 2 === 0; }
  dimBackground(ctx, a) {
    ctx.fillStyle = `rgba(0,0,12,${a})`;
    ctx.fillRect(0, 0, GAME_W, GAME_H);
  }
}

/**
 * Lista de opciones navegable.
 * item: { label, kind: 'action'|'toggle'|'slider', run?, get?, set?, min?, max?, step?,
 *         hidden?: () => bool, confirm?: string }
 */
class ListScreen extends Screen {
  constructor(menu, opts) {
    super(menu);
    this.opts = opts;
    this.items = opts.items;
    this.sel = 0;
    this.confirmItem = null;
  }

  visible() { return this.items.filter((it) => !(it.hidden && it.hidden())); }

  layout() {
    const n = this.visible().length;
    const w = this.opts.w || 400;
    const titleH = this.opts.title ? 50 : 16;
    const c = this.opts.contentH;
    const contentH = typeof c === 'function' ? c() : (c || 0);
    const h = titleH + contentH + n * ROW_H + 14;
    const y = this.opts.y !== undefined ? this.opts.y : Math.round((GAME_H - h) / 2);
    return { x: Math.round((GAME_W - w) / 2), y, w, h, contentY: y + titleH, rowsY: y + titleH + contentH };
  }

  move(d) {
    const n = this.visible().length;
    if (n < 2) return;
    this.sel = (this.sel + d + n) % n;
    this.confirmItem = null;
    audio.sfxMenuMove();
  }

  adjust(it, d) {
    if (it.kind === 'toggle') { it.set(!it.get()); audio.sfxMenuMove(); return; }
    if (it.kind !== 'slider') return;
    const v = Math.min(it.max, Math.max(it.min, Math.round((it.get() + d * it.step) * 100) / 100));
    if (v !== it.get()) { it.set(v); audio.sfxMenuMove(); }
  }

  activate(it) {
    if (it.kind !== 'action') { this.adjust(it, 1); return; }
    if (it.confirm && this.confirmItem !== it) { this.confirmItem = it; audio.sfxMenuMove(); return; }
    this.confirmItem = null;
    audio.sfxMenuSelect();
    it.run();
  }

  back() {
    if (!this.opts.onBack) return;
    audio.sfxMenuBack();
    this.opts.onBack();
  }

  update(dt, c) {
    this.t += dt;
    const vis = this.visible();
    if (this.sel >= vis.length) this.sel = vis.length - 1;
    if (c.up) this.move(-1);
    if (c.down) this.move(1);
    const it = vis[this.sel];
    if (c.left) this.adjust(it, -1);
    if (c.right) this.adjust(it, 1);
    if (c.ok) { this.activate(it); return; }
    if (c.back) { this.back(); return; }

    const L = this.layout();
    if (c.moved) {
      for (let i = 0; i < vis.length; i++) {
        if (inRect({ x: c.hoverX, y: c.hoverY }, L.x, L.rowsY + i * ROW_H, L.w, ROW_H) && this.sel !== i) {
          this.sel = i; this.confirmItem = null;
        }
      }
    }
    for (const tap of c.taps) {
      for (let i = 0; i < vis.length; i++) {
        if (!inRect(tap, L.x, L.rowsY + i * ROW_H, L.w, ROW_H)) continue;
        const target = vis[i];
        if (this.sel !== i) this.confirmItem = null;
        this.sel = i;
        if (target.kind === 'slider') this.adjust(target, tap.x < L.x + L.w - 70 ? -1 : 1);
        else this.activate(target);
        return;
      }
    }
  }

  draw(ctx) {
    this.dimBackground(ctx, this.game.state === 'title' ? 0.3 : 0.62);
    if (this.opts.logo) this.menu.drawLogo(ctx, 28);
    const L = this.layout();
    drawPanel(ctx, L.x, L.y, L.w, L.h);
    if (this.opts.title) {
      drawText(ctx, this.opts.title, GAME_W / 2, L.y + 16, { scale: 3, color: this.opts.titleColor || COL.title, align: 'center' });
    }
    if (this.opts.drawContent) this.opts.drawContent(ctx, L.x, L.contentY, L.w);

    const vis = this.visible();
    for (let i = 0; i < vis.length; i++) {
      const it = vis[i];
      const ry = L.rowsY + i * ROW_H;
      const selected = i === this.sel;
      if (selected) {
        ctx.fillStyle = 'rgba(255,216,74,0.10)';
        ctx.fillRect(L.x + 6, ry + 1, L.w - 12, ROW_H - 2);
        if (this.blink) drawText(ctx, '▶', L.x + 12, ry + 6, { scale: 2, color: COL.sel });
      }
      const confirming = this.confirmItem === it;
      const label = confirming ? it.confirm : it.label;
      drawText(ctx, label, L.x + 32, ry + 6, { scale: 2, color: confirming ? COL.danger : selected ? COL.sel : COL.item });
      this._drawValue(ctx, it, L.x + L.w - 20, ry + 6);
    }

    // En pantallas pequeñas la ayuda va a escala 2, con las palabras justas
    const compact = this.game.compact;
    const parts = [];
    if (vis.length > 1) parts.push(compact ? '↑↓' : '↑↓ ELEGIR');
    if (vis.some((it) => it.kind !== 'action')) parts.push(compact ? '←→' : '←→ AJUSTAR');
    const remote = this.game.input.remote;
    parts.push(remote ? 'OK' : compact ? 'ENTER' : 'ENTER OK');
    if (this.opts.onBack) parts.push(remote ? 'ATRÁS' : compact ? 'ESC' : 'ESC VOLVER');
    const hint = this.game.touchOnly ? 'TOCA UNA OPCIÓN' : parts.join(compact ? ' ' : '  ');
    drawText(ctx, hint, GAME_W / 2, L.y + L.h + 8, { scale: compact ? 2 : 1, color: COL.hint, align: 'center' });
  }

  _drawValue(ctx, it, right, y) {
    if (it.kind === 'toggle') {
      const v = it.get();
      drawText(ctx, v ? 'SÍ' : 'NO', right, y, { scale: 2, color: v ? COL.value : COL.dim, align: 'right' });
    } else if (it.kind === 'slider') {
      const n = Math.round((it.max - it.min) / it.step);
      const f = Math.round((it.get() - it.min) / it.step);
      const segW = 6, gap = 1, barW = n * (segW + gap) - gap;
      const bx = right - 12 - barW;
      drawText(ctx, '<', bx - 16, y, { scale: 2, color: COL.value });
      drawText(ctx, '>', right, y, { scale: 2, color: COL.value, align: 'right' });
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = i < f ? COL.value : '#26323e';
        ctx.fillRect(bx + i * (segW + gap), y + 1, segW, 12);
      }
    }
  }
}

/* ═══════════════════════ Título ═══════════════════════ */

class TitleScreen extends Screen {
  enter() { this.idle = 0; }
  resume() { this.idle = 0; }

  update(dt, c) {
    this.t += dt;
    this.idle += dt;
    if (c.anyKey || c.taps.length) {
      audio.startMusic();
      audio.sfxMenuSelect();
      this.menu.push(mainMenu(this.menu));
      return;
    }
    if (this.idle > 12) this.menu.push(recordsScreen(this.menu, true));
  }

  draw(ctx) {
    const g = this.game;
    const hi = String(store.hiScore).padStart(7, '0');
    if (g.compact) {
      drawText(ctx, `HI-SCORE ${hi}`, GAME_W / 2, 14, { scale: 2, color: '#ffe066', align: 'center' });
    } else {
      drawText(ctx, 'HI-SCORE', GAME_W / 2, 10, { color: '#ff5a4a', align: 'center' });
      drawText(ctx, hi, GAME_W / 2, 21, { scale: 2, color: '#ffe066', align: 'center' });
    }

    this.menu.drawLogo(ctx, 70 + Math.round(Math.sin(this.t * 1.6) * 3));

    // Aviones en formación
    const sp = g.playerSprites;
    const frame = Math.floor(this.t * 30);
    const planes = g.canJoin(1) ? [[0, GAME_W / 2 - 60], [1, GAME_W / 2 + 60]] : [[0, GAME_W / 2]];
    for (const [i, x] of planes) {
      const s = sp[i];
      const bob = Math.round(Math.sin(this.t * 2.2 + i * 1.7) * 4);
      ctx.drawImage(s.shadow, Math.round(x - s.width / 2 + 16), Math.round(318 - s.height / 2 + 26 + bob / 2));
      ctx.drawImage(s.frames[frame % s.frames.length], Math.round(x - s.width / 2), Math.round(318 - s.height / 2 + bob));
    }

    if (Math.floor(this.t * 2.2) % 2 === 0) {
      drawText(ctx, 'PRESS START', GAME_W / 2, 412, { scale: 3, color: '#ffffff', align: 'center' });
    }
    drawText(ctx, g.touchOnly ? 'TOCA LA PANTALLA' : g.input.remote ? 'PULSA OK' : 'PULSA ENTER O ESPACIO', GAME_W / 2, 448, { scale: 2, color: COL.hint, align: 'center' });
    drawText(ctx, 'JUEGO ORIGINAL · HTML5 CANVAS', GAME_W / 2, GAME_H - 30, { scale: g.compact ? 2 : 1, color: '#6d8197', align: 'center' });
  }
}

/* ═══════════════════════ Menú principal y submenús ═══════════════════════ */

function mainMenu(menu) {
  const g = menu.game;
  return new ListScreen(menu, {
    logo: true, y: 196, w: 320,
    items: [
      { label: '1 JUGADOR', kind: 'action', run: () => g.startRun(1) },
      { label: '2 JUGADORES', kind: 'action', run: () => g.startRun(2), hidden: () => !g.canJoin(1) },
      { label: 'RÉCORDS', kind: 'action', run: () => menu.push(recordsScreen(menu, false)) },
      { label: 'CONTROLES', kind: 'action', run: () => menu.push(controlsScreen(menu)) },
      { label: 'OPCIONES', kind: 'action', run: () => menu.push(optionsScreen(menu)) },
      { label: 'INSTALAR APP', kind: 'action', run: () => install(menu), hidden: () => !installMode() },
    ],
    onBack: () => menu.pop(),
  });
}

function install(menu) {
  if (installMode() === 'ios') { menu.push(iosInstallScreen(menu)); return; }
  promptInstall().then((ok) => menu.game.hud.toast(ok ? 'INSTALANDO EL JUEGO' : 'INSTALACIÓN CANCELADA', 2));
}

const IOS_STEPS = [
  ['EN SAFARI:', COL.danger],
  ['1. TOCA EL BOTÓN COMPARTIR', COL.item],
  ['2. AÑADIR A PANTALLA', COL.item],
  ['   DE INICIO', COL.item],
  ['3. PULSA AÑADIR', COL.item],
  ['', COL.item],
  ['SE ABRIRÁ A PANTALLA', COL.value],
  ['COMPLETA Y FUNCIONARÁ', COL.value],
  ['SIN CONEXIÓN.', COL.value],
];

function iosInstallScreen(menu) {
  return new ListScreen(menu, {
    title: 'INSTALAR', w: 400,
    contentH: IOS_STEPS.length * 20 + 8,
    drawContent: (ctx, x, y) => {
      IOS_STEPS.forEach(([line, color], i) => drawText(ctx, line, x + 28, y + i * 20, { scale: 2, color }));
    },
    items: [{ label: 'VOLVER', kind: 'action', run: () => menu.pop() }],
    onBack: () => menu.pop(),
  });
}

function optionsScreen(menu) {
  const g = menu.game;
  const s = () => store.settings;
  const set = (k) => (v) => g.setSetting(k, v);
  const noTouch = () => !g.touchOnly;
  return new ListScreen(menu, {
    title: 'OPCIONES',
    items: [
      { label: 'MÚSICA', kind: 'toggle', get: () => s().musicOn, set: set('musicOn') },
      { label: 'VOL. MÚSICA', kind: 'slider', get: () => s().music, set: set('music'), min: 0, max: 1, step: 0.1 },
      { label: 'EFECTOS', kind: 'toggle', get: () => s().sfxOn, set: set('sfxOn') },
      { label: 'VOL. EFECTOS', kind: 'slider', get: () => s().sfx, set: set('sfx'), min: 0, max: 1, step: 0.1 },
      { label: 'VOL. GENERAL', kind: 'slider', get: () => s().master, set: set('master'), min: 0, max: 1, step: 0.1 },
      { label: 'SILENCIAR', kind: 'toggle', get: () => s().muted, set: set('muted') },
      { label: 'OPACIDAD CTRL.', kind: 'slider', get: () => s().touchOpacity, set: set('touchOpacity'), min: 0.2, max: 1, step: 0.1, hidden: noTouch },
      { label: 'TAMAÑO BOTONES', kind: 'slider', get: () => s().btnScale, set: set('btnScale'), min: 0.8, max: 1.2, step: 0.1, hidden: noTouch },
      { label: 'PANTALLA COMPLETA', kind: 'toggle', get: isFs, set: toggleFs, hidden: () => !fsSupported() },
      { label: 'MANDO A DISTANCIA', kind: 'toggle', get: () => g.remoteMode, set: (v) => g.setSetting('remote', v ? 'on' : 'off'), hidden: () => g.touchOnly },
      {
        label: 'BORRAR RÉCORDS', kind: 'action', confirm: '¿SEGURO? PULSA OTRA VEZ',
        run: () => { store.resetRecords(); g.hud.toast('RÉCORDS BORRADOS'); },
        hidden: () => g.state !== 'title',
      },
      { label: 'VOLVER', kind: 'action', run: () => menu.pop() },
    ],
    onBack: () => menu.pop(),
  });
}

const CONTROLS_KB = [
  ['JUGADOR 1'], ['MOVER', 'W A S D'], ['DISPARO', 'ESPACIO'], ['CARGA', 'MANTÉN Y SUELTA'], ['LOOP', 'SHIFT IZQ.'],
  ['JUGADOR 2'], ['MOVER', 'FLECHAS'], ['DISPARO', 'ENTER / NUM 0'], ['LOOP', 'SHIFT DER. / NUM .'],
  ['GENERAL'], ['PAUSA', 'ESC'], ['SONIDO', 'M'],
  ['MANDO (1 → 1P, 2 → 2P)'], ['MOVER', 'STICK / CRUCETA'], ['DISPARO', 'A / X / RT'], ['LOOP', 'B / Y / LT'],
];
const CONTROLS_TOUCH = [
  ['PANTALLA TÁCTIL'], ['MOVER', 'JOYSTICK IZQ.'], ['DISPARO', 'BOTÓN FIRE'], ['CARGA', 'MANTÉN FIRE'],
  ['LOOP', 'BOTÓN LOOP'], ['PAUSA', 'BOTÓN II'],
  ['MANDO = JUGADOR 2'], ['MOVER', 'STICK / CRUCETA'], ['DISPARO', 'A / X / RT'], ['LOOP', 'B / Y / LT'],
  ['PAUSA', 'START'],
];
const CONTROLS_TV = [
  ['MANDO A DISTANCIA (1P)'], ['MOVER', 'CRUCETA'], ['DISPARO', 'AUTOMÁTICO'], ['CARGA', 'MANTÉN OK'],
  ['LOOP', 'OK DOS VECES'], ['PAUSA', 'ATRÁS'],
  ['MANDO BLUETOOTH'], ['', 'MANDO 1 = 1P, 2 = 2P'], ['MOVER', 'STICK / CRUCETA'], ['DISPARO', 'A / X / RT'],
  ['LOOP', 'B / Y / LT'], ['PAUSA', 'START'],
];
const CTRL_LINE = 19;

function controlsScreen(menu) {
  const g = menu.game;
  const rows = g.touchOnly ? CONTROLS_TOUCH : g.input.remote ? CONTROLS_TV : CONTROLS_KB;
  return new ListScreen(menu, {
    title: 'CONTROLES',
    contentH: rows.length * CTRL_LINE + 10,
    drawContent: (ctx, x, y) => {
      rows.forEach(([a, b], i) => {
        const ry = y + i * CTRL_LINE;
        if (b === undefined) drawText(ctx, a, x + 24, ry, { scale: 2, color: COL.danger });
        else {
          drawText(ctx, a, x + 36, ry, { scale: 2, color: COL.value });
          drawText(ctx, b, x + 160, ry, { scale: 2, color: COL.item });
        }
      });
    },
    items: [{ label: 'VOLVER', kind: 'action', run: () => menu.pop() }],
    onBack: () => menu.pop(),
  });
}

/** Récords. attract = true: se muestra solo desde el título y vuelve automáticamente. */
function recordsScreen(menu, attract) {
  const RANK_COLORS = ['#ffd84a', '#d9e2ea', '#e0975a'];
  const hs = () => (menu.game.compact ? 2 : 1);          // escala de las cabeceras
  const headH = () => 7 * hs() + 7;
  const scr = new ListScreen(menu, {
    title: 'RÉCORDS', y: 40,
    contentH: () => headH() + 10 * 19 + 12 + 3 * 18,
    drawContent: (ctx, x, y) => {
      const s = hs();
      drawText(ctx, 'POS', x + 24, y, { scale: s, color: COL.hint });
      drawText(ctx, 'NOMBRE', x + 80, y, { scale: s, color: COL.hint });
      drawText(ctx, 'PUNTOS', x + 290, y, { scale: s, color: COL.hint, align: 'right' });
      drawText(ctx, 'STAGE', x + 376, y, { scale: s, color: COL.hint, align: 'right' });
      y += headH() - 14;
      store.scores.forEach((e, i) => {
        const ry = y + 14 + i * 19;
        const c = RANK_COLORS[i] || COL.item;
        drawText(ctx, `${i + 1}.`, x + 60, ry, { scale: 2, color: c, align: 'right' });
        drawText(ctx, e.name, x + 80, ry, { scale: 2, color: c });
        drawText(ctx, String(e.score).padStart(7, '0'), x + 290, ry, { scale: 2, color: c, align: 'right' });
        drawText(ctx, String(e.stage), x + 376, ry, { scale: 2, color: c, align: 'right' });
      });
      const st = store.stats;
      const sy = y + 14 + 10 * 19 + 12;
      ctx.fillStyle = '#7a5a1c';
      ctx.fillRect(x + 20, sy - 7, 360, 1);
      drawText(ctx, `PARTIDAS ${st.games}`, x + 24, sy, { scale: 2, color: COL.value });
      drawText(ctx, `JEFES ${st.bosses}`, x + 220, sy, { scale: 2, color: COL.value });
      drawText(ctx, `DERRIBOS ${st.kills}`, x + 24, sy + 18, { scale: 2, color: COL.value });
      drawText(ctx, `MEJOR ST. ${st.bestStage}`, x + 220, sy + 18, { scale: 2, color: COL.value });
      drawText(ctx, `TIEMPO ${fmtTime(st.playTime)}`, x + 24, sy + 36, { scale: 2, color: COL.value });
    },
    items: [{ label: 'VOLVER', kind: 'action', run: () => menu.pop() }],
    onBack: () => menu.pop(),
  });
  if (attract) {
    const base = scr.update.bind(scr);
    scr.update = (dt, c) => {
      if (scr.t > 8 || c.anyKey || c.taps.length) { menu.pop(); return; }
      base(dt, { ...c, ok: false, back: false, taps: [] });
    };
  }
  return scr;
}

/* ═══════════════════════ Pausa y reanudación ═══════════════════════ */

function pauseScreen(menu) {
  const g = menu.game;
  return new ListScreen(menu, {
    title: 'PAUSA', w: 340,
    items: [
      { label: 'CONTINUAR', kind: 'action', run: () => g.resume() },
      { label: 'OPCIONES', kind: 'action', run: () => menu.push(optionsScreen(menu)) },
      { label: 'CONTROLES', kind: 'action', run: () => menu.push(controlsScreen(menu)) },
      { label: 'SALIR AL MENÚ', kind: 'action', confirm: '¿SALIR? OTRA VEZ', run: () => g.quitToTitle() },
    ],
    onBack: () => g.resume(),
  });
}

/** Cuenta atrás 3-2-1 antes de volver al combate (reanudación controlada). */
class CountdownScreen extends Screen {
  static STEP = 0.6;
  enter() { this.last = -1; }
  update(dt) {
    this.t += dt;
    const n = 3 - Math.floor(this.t / CountdownScreen.STEP);
    if (n !== this.last && n > 0) { this.last = n; audio.sfxCountdown(false); }
    if (n <= 0) { audio.sfxCountdown(true); this.game.finishResume(); }
  }
  draw(ctx) {
    this.dimBackground(ctx, 0.3);
    const n = Math.max(1, 3 - Math.floor(this.t / CountdownScreen.STEP));
    const k = (this.t % CountdownScreen.STEP) / CountdownScreen.STEP;
    ctx.globalAlpha = 1 - k * 0.6;
    drawText(ctx, String(n), GAME_W / 2, GAME_H / 2 - 40, { scale: 10, color: '#ffd84a', align: 'center' });
    ctx.globalAlpha = 1;
    drawText(ctx, 'PREPÁRATE', GAME_W / 2, GAME_H / 2 + 50, { scale: 2, color: '#ffffff', align: 'center' });
  }
}

/* ═══════════════════════ Game Over + iniciales ═══════════════════════ */

class GameOverScreen extends ListScreen {
  constructor(menu) {
    const g = menu.game;
    super(menu, {
      title: 'GAME OVER', titleColor: '#ff3030', w: 360,
      contentH: 0,
      drawContent: (ctx, x, y, w) => this._drawSummary(ctx, x, y, w),
      items: [
        { label: 'REINTENTAR', kind: 'action', run: () => g.startRun(g.runPlayers) },
        { label: 'MENÚ PRINCIPAL', kind: 'action', run: () => g.quitToTitle() },
      ],
    });
    this.phase = 'fade';
    this.ranks = [-1, -1];
    this.participants = g.players.filter((p) => p.state !== 'absent');
    this.opts.contentH = 34 + this.participants.length * 22 + 44;
  }

  update(dt, c) {
    if (this.phase === 'fade') {
      this.t += dt;
      if (this.t > 2.6 || (this.t > 0.8 && (c.ok || c.taps.length))) {
        this.phase = 'entries';
        this.queue = [...this.participants].sort((a, b) => b.score - a.score);
      }
      return;
    }
    if (this.phase === 'entries') {
      while (this.queue.length) {
        const p = this.queue.shift();
        if (store.qualifies(p.score)) {
          this.menu.push(new NameEntryScreen(this.menu, p, this.game.stage.stageNum, (rank) => { this.ranks[p.index] = rank; }));
          return;
        }
      }
      this.phase = 'summary';
      return;
    }
    super.update(dt, c);
  }

  draw(ctx) {
    if (this.phase !== 'summary') {
      this.dimBackground(ctx, Math.min(0.7, this.t * 0.5));
      ctx.globalAlpha = Math.min(1, Math.max(0, (this.t - 0.3) * 2));
      drawText(ctx, 'GAME OVER', GAME_W / 2, GAME_H / 2 - 24, { scale: 5, color: '#ff3030', align: 'center' });
      ctx.globalAlpha = 1;
      return;
    }
    super.draw(ctx);
  }

  _drawSummary(ctx, x, y, w) {
    const g = this.game;
    drawText(ctx, `STAGE ${g.stage.stageNum}`, x + w / 2, y, { scale: 2, color: COL.item, align: 'center' });
    let ry = y + 30;
    for (const p of this.participants) {
      drawText(ctx, `${p.index + 1}P`, x + 28, ry, { scale: 2, color: P_COLORS[p.index] });
      drawText(ctx, String(p.score).padStart(7, '0'), x + 150, ry, { scale: 2, color: '#ffffff', align: 'right' });
      const r = this.ranks[p.index];
      if (r === 0) { if (this.blink) drawText(ctx, '¡HI-SCORE!', x + w - 24, ry, { scale: 2, color: '#ffd84a', align: 'right' }); }
      else if (r > 0) drawText(ctx, `PUESTO ${r + 1}`, x + w - 24, ry, { scale: 2, color: '#ffd84a', align: 'right' });
      ry += 22;
    }
    drawText(ctx, `DERRIBOS ${g.run.kills}   JEFES ${g.run.bosses}`, x + w / 2, ry + 8, { scale: 2, color: COL.value, align: 'center' });
  }
}

class NameEntryScreen extends Screen {
  constructor(menu, player, stage, onDone) {
    super(menu);
    this.player = player;
    this.stage = stage;
    this.onDone = onDone;
    const name = store.settings.lastName[player.index] || 'AAA';
    this.letters = name.split('').map((ch) => Math.max(0, NAME_CHARS.indexOf(ch)));
    this.slot = 0;
    this.rank = store.scores.findIndex((e) => player.score > e.score);
    if (this.rank < 0) this.rank = store.scores.length;
  }

  _cycle(d) {
    this.letters[this.slot] = (this.letters[this.slot] + d + NAME_CHARS.length) % NAME_CHARS.length;
    audio.sfxMenuMove();
  }

  _finish() {
    const name = this.letters.map((i) => NAME_CHARS[i]).join('');
    const rank = store.addScore(name, this.player.score, this.stage);
    store.settings.lastName[this.player.index] = name;
    store.save();
    audio.sfxStageClear();
    this.onDone(rank);
    this.menu.pop();
  }

  _slotX(i) { return GAME_W / 2 + (i - 1) * 70; }

  update(dt, c) {
    this.t += dt;
    if (c.up) this._cycle(1);
    if (c.down) this._cycle(-1);
    if (c.left && this.slot > 0) { this.slot--; audio.sfxMenuMove(); }
    if (c.right && this.slot < 2) { this.slot++; audio.sfxMenuMove(); }
    if (c.back && this.slot > 0) { this.slot--; audio.sfxMenuBack(); }
    if (c.ok) {
      if (this.slot < 2) { this.slot++; audio.sfxMenuSelect(); } else this._finish();
      return;
    }
    for (const tap of c.taps) {
      for (let i = 0; i < 3; i++) {
        const sx = this._slotX(i) - 30;
        if (inRect(tap, sx, 250, 60, 40)) { this.slot = i; this._cycle(1); return; }
        if (inRect(tap, sx, 290, 60, 50)) { this.slot = i; audio.sfxMenuMove(); return; }
        if (inRect(tap, sx, 340, 60, 40)) { this.slot = i; this._cycle(-1); return; }
      }
      if (inRect(tap, GAME_W / 2 - 70, 400, 140, 40)) { this._finish(); return; }
    }
  }

  draw(ctx) {
    this.dimBackground(ctx, 0.72);
    drawPanel(ctx, 50, 110, 380, 360);
    if (this.blink) drawText(ctx, '¡NUEVO RÉCORD!', GAME_W / 2, 130, { scale: 3, color: '#ffd84a', align: 'center' });
    const i = this.player.index;
    drawText(ctx, `JUGADOR ${i + 1}`, GAME_W / 2, 172, { scale: 2, color: P_COLORS[i], align: 'center' });
    drawText(ctx, `${String(this.player.score).padStart(7, '0')}  ·  PUESTO ${this.rank + 1}`, GAME_W / 2, 196, { scale: 2, color: '#ffffff', align: 'center' });
    const ts = this.game.compact ? 2 : 1;
    drawText(ctx, 'ESCRIBE TUS INICIALES', GAME_W / 2, 226, { scale: ts, color: COL.hint, align: 'center' });

    for (let s = 0; s < 3; s++) {
      const x = this._slotX(s);
      const active = s === this.slot;
      const col = active ? '#ffd84a' : '#e8eef5';
      drawText(ctx, '▲', x, 258, { scale: 3, color: active ? col : COL.dim, align: 'center' });
      drawText(ctx, NAME_CHARS[this.letters[s]], x, 296, { scale: 5, color: col, align: 'center' });
      drawText(ctx, '▼', x, 346, { scale: 3, color: active ? col : COL.dim, align: 'center' });
      if (active && this.blink) {
        ctx.fillStyle = col;
        ctx.fillRect(x - 16, 336, 32, 3);
      }
    }

    drawPanel(ctx, GAME_W / 2 - 70, 400, 140, 40, { fill: 'rgba(40,30,8,0.9)' });
    drawText(ctx, 'OK', GAME_W / 2, 413, { scale: 2, color: '#ffd84a', align: 'center' });
    const hint = this.game.touchOnly ? 'TOCA ▲▼ PARA CAMBIAR' : '↑↓ LETRA  ←→ MOVER  ENTER OK';
    drawText(ctx, hint, GAME_W / 2, 452, { scale: ts, color: COL.hint, align: 'center' });
  }
}

/* ═══════════════════════ Menu (pila de pantallas) ═══════════════════════ */

export class Menu {
  /** @param {import('./game.js').Game} game */
  constructor(game) {
    this.game = game;
    this.stack = [];
    this.logo = buildLogo();
    this.t = 0;
  }

  get isOpen() { return this.stack.length > 0; }
  get top() { return this.stack[this.stack.length - 1]; }

  push(s) { this.stack.push(s); s.enter(); }
  pop() { this.stack.pop(); if (this.top) this.top.resume(); }
  open(s) { this.stack.length = 0; this.push(s); }
  close() { this.stack.length = 0; }

  /** Título; con withMain se abre ya el menú principal encima (al salir de una partida). */
  openTitle(withMain = false) {
    this.open(new TitleScreen(this));
    if (withMain) this.push(mainMenu(this));
  }

  get counting() { return this.top instanceof CountdownScreen; }
  openPause() { this.open(pauseScreen(this)); }
  openCountdown() { this.open(new CountdownScreen(this)); }
  openGameOver() { this.open(new GameOverScreen(this)); }

  update(dt, input, pointer) {
    this.t += dt;
    const top = this.top;
    if (!top) return;
    const pressed = (k) => KEYS[k].some((code) => input.wasPressed(code));
    let anyKey = false;
    for (const code of input.pressedNow) if (!NOT_START.has(code)) { anyKey = true; break; }
    top.update(dt, {
      up: pressed('up'), down: pressed('down'), left: pressed('left'), right: pressed('right'),
      ok: pressed('ok'), back: pressed('back'), anyKey,
      taps: pointer.taps, hoverX: pointer.hoverX, hoverY: pointer.hoverY, moved: pointer.moved,
    });
  }

  draw(ctx) { if (this.top) this.top.draw(ctx); }

  /** Logotipo centrado con destello diagonal periódico. */
  drawLogo(ctx, y) {
    const { img, white } = this.logo;
    const x = Math.round((GAME_W - img.width) / 2);
    ctx.drawImage(img, x, y);
    const period = 3.2;
    const k = (this.t % period) / 1.1;
    if (k < 1) {
      const bx = x - 60 + k * (img.width + 120);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bx, y); ctx.lineTo(bx + 26, y);
      ctx.lineTo(bx - 34, y + img.height); ctx.lineTo(bx - 60, y + img.height);
      ctx.closePath();
      ctx.clip();
      ctx.globalAlpha = 0.6;
      ctx.drawImage(white, x, y);
      ctx.restore();
    }
  }
}
