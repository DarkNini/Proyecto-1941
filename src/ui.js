/**
 * Primitivas de interfaz: fuente bitmap procedural 5x7, paneles, logotipo
 * y entrada de puntero (toque/ratón) para los menús.
 *
 * La fuente se dibuja una vez por combinación de colores en un atlas offscreen;
 * por fotograma solo hay drawImage con escala entera (nítido, sin suavizado).
 */
import { createCanvas } from './utils.js';

/* ═══════════════════════ Fuente bitmap ═══════════════════════ */

const GLYPHS = {
  'A': '.###. #...# #...# ##### #...# #...# #...#',
  'B': '####. #...# #...# ####. #...# #...# ####.',
  'C': '.###. #...# #.... #.... #.... #...# .###.',
  'D': '####. #...# #...# #...# #...# #...# ####.',
  'E': '##### #.... #.... ####. #.... #.... #####',
  'F': '##### #.... #.... ####. #.... #.... #....',
  'G': '.###. #...# #.... #.### #...# #...# .####',
  'H': '#...# #...# #...# ##### #...# #...# #...#',
  'I': '.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
  'J': '..### ...#. ...#. ...#. ...#. #..#. .##..',
  'K': '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
  'L': '#.... #.... #.... #.... #.... #.... #####',
  'M': '#...# ##.## #.#.# #.#.# #...# #...# #...#',
  'N': '#...# #...# ##..# #.#.# #..## #...# #...#',
  'O': '.###. #...# #...# #...# #...# #...# .###.',
  'P': '####. #...# #...# ####. #.... #.... #....',
  'Q': '.###. #...# #...# #...# #.#.# #..#. .##.#',
  'R': '####. #...# #...# ####. #.#.. #..#. #...#',
  'S': '.#### #.... #.... .###. ....# ....# ####.',
  'T': '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
  'U': '#...# #...# #...# #...# #...# #...# .###.',
  'V': '#...# #...# #...# #...# #...# .#.#. ..#..',
  'W': '#...# #...# #...# #.#.# #.#.# #.#.# .#.#.',
  'X': '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
  'Y': '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
  'Z': '##### ....# ...#. ..#.. .#... #.... #####',
  // Acentos: 2 filas extra por encima de la altura de mayúscula (signo + hueco)
  'Á': '...#. ..... .###. #...# #...# ##### #...# #...# #...#',
  'É': '...#. ..... ##### #.... #.... ####. #.... #.... #####',
  'Í': '...#. ..... .###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
  'Ó': '...#. ..... .###. #...# #...# #...# #...# #...# .###.',
  'Ú': '...#. ..... #...# #...# #...# #...# #...# #...# .###.',
  'Ñ': '.##.# ..... #...# ##..# #.#.# #..## #...# #...# #...#',
  '0': '.###. #...# #..## #.#.# ##..# #...# .###.',
  '1': '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.',
  '2': '.###. #...# ....# ...#. ..#.. .#... #####',
  '3': '####. ....# ....# .###. ....# ....# ####.',
  '4': '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
  '5': '##### #.... ####. ....# ....# #...# .###.',
  '6': '..##. .#... #.... ####. #...# #...# .###.',
  '7': '##### ....# ...#. ..#.. .#... .#... .#...',
  '8': '.###. #...# #...# .###. #...# #...# .###.',
  '9': '.###. #...# #...# .#### ....# ...#. .##..',
  ' ': '..... ..... ..... ..... ..... ..... .....',
  '.': '..... ..... ..... ..... ..... .##.. .##..',
  ',': '..... ..... ..... ..... .##.. ..#.. .#...',
  '!': '..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..',
  '¡': '..#.. ..... ..#.. ..#.. ..#.. ..#.. ..#..',
  '?': '.###. #...# ....# ...#. ..#.. ..... ..#..',
  '¿': '..#.. ..... ..#.. .#... #.... #...# .###.',
  ':': '..... .##.. .##.. ..... .##.. .##.. .....',
  '-': '..... ..... ..... .###. ..... ..... .....',
  '+': '..... ..#.. ..#.. ##### ..#.. ..#.. .....',
  '/': '....# ....# ...#. ..#.. .#... #.... #....',
  "'": '..#.. ..#.. .#... ..... ..... ..... .....',
  '(': '...#. ..#.. .#... .#... .#... ..#.. ...#.',
  ')': '.#... ..#.. ...#. ...#. ...#. ..#.. .#...',
  '%': '##..# ##..# ...#. ..#.. .#... #..## #..##',
  '#': '.#.#. .#.#. ##### .#.#. ##### .#.#. .#.#.',
  '<': '...#. ..#.. .#... #.... .#... ..#.. ...#.',
  '>': '.#... ..#.. ...#. ....# ...#. ..#.. .#...',
  '=': '..... ..... ##### ..... ##### ..... .....',
  '_': '..... ..... ..... ..... ..... ..... #####',
  '*': '..... #.#.# .###. ##### .###. #.#.# .....',
  '·': '..... ..... ..... .##.. .##.. ..... .....',
  '↑': '..#.. .###. #.#.# ..#.. ..#.. ..#.. ..#..',
  '↓': '..#.. ..#.. ..#.. ..#.. #.#.# .###. ..#..',
  '←': '..... ..#.. .#... ##### .#... ..#.. .....',
  '→': '..... ..#.. ...#. ##### ...#. ..#.. .....',
  '▶': '#.... ##... ###.. ####. ###.. ##... #....',
  '◀': '....# ...## ..### .#### ..### ...## ....#',
  '▲': '..... ..#.. .###. ##### ..... ..... .....',
  '▼': '..... ..... ##### .###. ..#.. ..... .....',
};

const GW = 5, GH = 7;                     // cuerpo del glifo (altura de mayúscula)
const TOP = 2;                            // filas sobre la mayúscula (acentos)
const CELL_W = GW + 2, CELL_H = TOP + GH + 2;   // +1 px de contorno por lado
const ADV = GW + 1;                       // avance horizontal por carácter (escala 1)
const CHARS = Object.keys(GLYPHS);
const INDEX = new Map(CHARS.map((c, i) => [c, i]));
// Máscaras normalizadas a TOP+GH filas (los glifos de 7 filas reciben 2 vacías arriba)
const MASKS = CHARS.map((c) => {
  const m = GLYPHS[c].replace(/ /g, '');
  return m.length === GW * GH ? '.'.repeat(GW * TOP) + m : m;
});

/** true si el píxel (x, y) del glifo está encendido; y=0 es la primera fila del cuerpo. */
function on(mask, x, y) {
  return x >= 0 && y >= -TOP && x < GW && y < GH && mask[(y + TOP) * GW + x] === '#';
}

/**
 * Mapa de clases del atlas (0 vacío, 1 relleno, 2 contorno), calculado una sola vez.
 * Cada color nuevo solo vuelca este mapa a un ImageData: <1 ms incluso en móviles lentos.
 */
const ATLAS_W = CHARS.length * CELL_W;
const CLASSES = new Uint8Array(ATLAS_W * CELL_H);
for (let i = 0; i < CHARS.length; i++) {
  const m = MASKS[i], ox = i * CELL_W + 1, oy = 1 + TOP;
  for (let y = -TOP - 1; y <= GH; y++) {
    for (let x = -1; x <= GW; x++) {
      const k = (oy + y) * ATLAS_W + ox + x;
      if (on(m, x, y)) CLASSES[k] = 1;
      else if (on(m, x - 1, y) || on(m, x + 1, y) || on(m, x, y - 1) || on(m, x, y + 1) ||
        on(m, x - 1, y - 1) || on(m, x + 1, y - 1) || on(m, x - 1, y + 1) || on(m, x + 1, y + 1)) CLASSES[k] = 2;
    }
  }
}

/** Convierte cualquier color CSS a [r, g, b, a] usando la normalización del propio canvas. */
function rgba(ctx, color) {
  ctx.fillStyle = '#000';
  ctx.fillStyle = color;
  const s = ctx.fillStyle;
  if (s[0] === '#') return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16), 255];
  const v = s.match(/[\d.]+/g).map(Number);
  return [v[0], v[1], v[2], Math.round((v[3] === undefined ? 1 : v[3]) * 255)];
}

const atlases = new Map();

function getAtlas(color, outline) {
  const key = color + '|' + (outline || '');
  let cv = atlases.get(key);
  if (cv) return cv;
  const { canvas, ctx } = createCanvas(ATLAS_W, CELL_H);
  const fill = rgba(ctx, color);
  const line = outline ? rgba(ctx, outline) : null;
  const img = ctx.createImageData(ATLAS_W, CELL_H);
  const d = img.data;
  for (let k = 0; k < CLASSES.length; k++) {
    const c = CLASSES[k] === 1 ? fill : CLASSES[k] === 2 ? line : null;
    if (!c) continue;
    d[k * 4] = c[0]; d[k * 4 + 1] = c[1]; d[k * 4 + 2] = c[2]; d[k * 4 + 3] = c[3];
  }
  ctx.putImageData(img, 0, 0);
  cv = canvas;
  atlases.set(key, cv);
  return cv;
}

/** Ancho en píxeles internos de un texto a la escala dada. */
export function measureText(str, scale = 1) {
  const n = String(str).length;
  return n ? (n * ADV - 1) * scale : 0;
}

/** Alto de una línea de texto a la escala dada (sin contorno). */
export function textHeight(scale = 1) { return GH * scale; }

/**
 * Dibuja texto con la fuente bitmap. (x, y) = esquina superior izquierda del
 * texto (o centro/derecha según align). Devuelve el ancho dibujado.
 */
export function drawText(ctx, str, x, y, { scale = 1, color = '#fff', outline = '#000', align = 'left' } = {}) {
  const s = String(str).toUpperCase();
  const w = measureText(s, scale);
  let px = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  px = Math.round(px);
  const py = Math.round(y);
  const atlas = getAtlas(color, outline);
  const cw = CELL_W * scale, ch = CELL_H * scale, adv = ADV * scale;
  for (let i = 0; i < s.length; i++) {
    const gi = INDEX.get(s[i]);
    if (gi !== undefined && s[i] !== ' ') {
      ctx.drawImage(atlas, gi * CELL_W, 0, CELL_W, CELL_H, px + i * adv - scale, py - scale * (TOP + 1), cw, ch);
    }
  }
  return w;
}

/* ═══════════════════════ Paneles ═══════════════════════ */

/** Panel arcade: fondo oscuro translúcido + doble borde pixelado. */
export function drawPanel(ctx, x, y, w, h, { fill = 'rgba(6,10,26,0.88)', border = '#e8c25a', inner = '#7a5a1c' } = {}) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = border;
  ctx.fillRect(x, y, w, 2);
  ctx.fillRect(x, y + h - 2, w, 2);
  ctx.fillRect(x, y, 2, h);
  ctx.fillRect(x + w - 2, y, 2, h);
  ctx.fillStyle = inner;
  ctx.fillRect(x + 4, y + 4, w - 8, 1);
  ctx.fillRect(x + 4, y + h - 5, w - 8, 1);
  ctx.fillRect(x + 4, y + 4, 1, h - 8);
  ctx.fillRect(x + w - 5, y + 4, 1, h - 8);
  // Remaches en las esquinas
  ctx.fillStyle = border;
  for (const [cx, cy] of [[x + 7, y + 7], [x + w - 9, y + 7], [x + 7, y + h - 9], [x + w - 9, y + h - 9]]) {
    ctx.fillRect(cx, cy, 2, 2);
  }
}

/* ═══════════════════════ Logotipo ═══════════════════════ */

const TITLE = '1941';
const SUBTITLE = 'ARCADE SHOOTER';
const TITLE_COLORS = ['#fff6c8', '#ffe27a', '#ffc93c', '#ffa62b', '#f07c1c', '#c8501a', '#8a2f12'];
const SUB_COLORS = ['#eef8ff', '#bfe4ff', '#86c8f4', '#559fdb', '#3574b8', '#24518c', '#183866'];

/** Pinta una palabra en bloques de S px con degradado por fila y contorno grueso. */
function paintWord(c, word, x0, y0, S, colors, outline, pass) {
  const o = S >= 6 ? 3 : 2;   // grosor del contorno, proporcional al tamaño
  for (let i = 0; i < word.length; i++) {
    const gi = INDEX.get(word[i]);
    if (gi === undefined) continue;
    const m = MASKS[gi];
    const gx = x0 + i * ADV * S;
    for (let y = 0; y < GH; y++) {
      for (let x = 0; x < GW; x++) {
        if (!on(m, x, y)) continue;
        const px = gx + x * S, py = y0 + y * S;
        // Sombra: el contorno desplazado (o + 2) px hacia abajo-derecha
        if (pass === 'shadow') { c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(px + 2, py + 2, S + 2 * o, S + 2 * o); }
        else if (pass === 'outline') { c.fillStyle = outline; c.fillRect(px - o, py - o, S + 2 * o, S + 2 * o); }
        else if (pass === 'white') { c.fillStyle = '#fff'; c.fillRect(px, py, S, S); }
        else {
          c.fillStyle = colors[y];
          c.fillRect(px, py, S, S);
          // Bisel: brillo arriba, sombra abajo dentro de cada bloque
          if (!on(m, x, y - 1)) { c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(px, py, S, 1); }
          if (!on(m, x, y + 1)) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(px, py + S - 1, S, 1); }
        }
      }
    }
  }
}

/** Emblema de alas con estrella (procedural). */
function paintWings(c, cx, cy, white) {
  for (let r = 0; r < 5; r++) {
    const len = 74 - r * 13;
    const y = cy - 6 + r * 3;
    c.fillStyle = white ? '#fff' : (r % 2 ? '#9fb3c4' : '#dfe9f1');
    c.fillRect(cx - 12 - len, y, len, 2);
    c.fillRect(cx + 12, y, len, 2);
  }
  c.fillStyle = white ? '#fff' : '#ffd84a';
  c.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + k * Math.PI / 5;
    const rr = k % 2 ? 4 : 10;
    c.lineTo(Math.round(cx + Math.cos(a) * rr), Math.round(cy + Math.sin(a) * rr));
  }
  c.closePath();
  c.fill();
}

/**
 * Construye el logotipo "1941" + subtítulo (una sola vez).
 * Devuelve { img, white } — white es la silueta blanca para el destello.
 */
export function buildLogo() {
  const S1 = 10, S2 = 3;
  const w1 = (TITLE.length * ADV - 1) * S1, w2 = (SUBTITLE.length * ADV - 1) * S2;
  const W = Math.max(w1, w2) + 24, H = 26 + GH * S1 + 12 + GH * S2 + 12;
  const make = (white) => {
    const { canvas: cv, ctx: c } = createCanvas(W, H);
    const x1 = Math.round((W - w1) / 2), y1 = 26;
    const x2 = Math.round((W - w2) / 2), y2 = y1 + GH * S1 + 12;
    paintWings(c, W / 2, 11, white);
    if (white) {
      paintWord(c, TITLE, x1, y1, S1, null, null, 'white');
      paintWord(c, SUBTITLE, x2, y2, S2, null, null, 'white');
    } else {
      for (const pass of ['shadow', 'outline', 'fill']) {
        paintWord(c, TITLE, x1, y1, S1, TITLE_COLORS, '#1a0a06', pass);
        paintWord(c, SUBTITLE, x2, y2, S2, SUB_COLORS, '#050b1a', pass);
      }
    }
    return cv;
  };
  return { img: make(false), white: make(true) };
}

/* ═══════════════════════ Puntero (menús) ═══════════════════════ */

/**
 * Recoge toques/clics sobre el canvas en coordenadas internas para los menús.
 * Los controles táctiles de combate usan su propio manejador (touchControls.js).
 */
export class PointerUI {
  constructor(canvas, renderer) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.taps = [];
    this.hoverX = -1;
    this.hoverY = -1;
    this.moved = false;
    canvas.addEventListener('pointerdown', (e) => {
      if (this.taps.length < 4) this.taps.push(this._toGame(e));
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const p = this._toGame(e);
      this.hoverX = p.x; this.hoverY = p.y; this.moved = true;
    });
  }

  _toGame(e) {
    const r = this.canvas.getBoundingClientRect();
    const s = this.renderer.scale;
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  }

  endFrame() { this.taps.length = 0; this.moved = false; }
}
