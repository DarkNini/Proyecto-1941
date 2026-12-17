/**
 * Genera los iconos de la PWA de forma procedural (pixel art del avión P1 sobre el océano).
 * Sin dependencias: codificador PNG propio con zlib de Node.
 *
 *   node tools/gen-icons.mjs        → escribe assets/icons/*.png
 *
 * El arte se define en una rejilla de 32x32 celdas y se escala por un entero
 * (nítido, sin suavizado). La variante "maskable" deja margen para la zona segura
 * (círculo del 80%) que recortan los lanzadores de Android.
 */
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'icons');
const ART = 32;

/* ── Arte: avión bimotor de doble fuselaje (vista cenital) ── */
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const C = {
  green: hex('#4f8a3a'), light: hex('#86c95f'), dark: hex('#2f5a22'), cowl: hex('#3b6b2b'),
  canopy: hex('#8fdcff'), glass: hex('#e6f8ff'), prop: hex('#dfe5ea'), roundel: hex('#2a4fa8'),
  white: hex('#ffffff'), outline: hex('#0e1f0c'), gold: hex('#ffd84a'),
};

function buildPlane() {
  const g = Array.from({ length: ART }, () => Array(ART).fill(null));
  const r = (c, x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = c; };
  r(C.green, 2, 12, 28, 4);           // ala
  r(C.light, 2, 12, 28, 1);           // borde de ataque
  r(C.dark, 2, 15, 28, 1);            // borde de salida
  for (const bx of [7, 22]) {         // fuselajes gemelos + motores
    r(C.green, bx, 6, 3, 20);
    r(C.light, bx, 6, 1, 20);
    r(C.cowl, bx, 6, 3, 3);
    r(C.prop, bx - 2, 4, 7, 1);       // hélice girando (disco)
    r(C.prop, bx + 1, 5, 1, 1);
  }
  r(C.green, 15, 9, 2, 1);            // morro de la góndola central
  r(C.green, 14, 10, 4, 9);           // góndola central (termina tras el ala)
  r(C.light, 14, 10, 1, 9);
  r(C.canopy, 15, 11, 2, 4);          // cabina
  r(C.glass, 15, 11, 1, 2);
  r(C.green, 7, 23, 18, 2);           // estabilizador horizontal
  r(C.dark, 7, 24, 18, 1);
  r(C.dark, 7, 25, 3, 1); r(C.dark, 22, 25, 3, 1);
  for (const rx of [3, 26]) {         // escarapelas
    r(C.roundel, rx, 12, 3, 3);
    r(C.white, rx + 1, 13, 1, 1);
  }
  // Contorno automático (4-vecinos)
  const out = g.map((row) => row.slice());
  for (let y = 0; y < ART; y++) for (let x = 0; x < ART; x++) {
    if (g[y][x]) continue;
    const n = (i, j) => i >= 0 && j >= 0 && i < ART && j < ART && g[j][i];
    if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)) out[y][x] = C.outline;
  }
  return out;
}

/* ── Fondo: degradado de océano con crestas de ola deterministas ── */
function oceanAt(u, v) {
  const top = hex('#0a2550'), bot = hex('#1d63ad');
  const c = top.map((t, i) => Math.round(t + (bot[i] - t) * v));
  // Crestas: guiones horizontales finos en una rejilla pseudoaleatoria fija
  const gy = Math.floor(v * 48);
  if (gy % 3 !== 1) return c;
  const gx = Math.floor(u * 12 + (gy % 2) * 0.5);
  const h = Math.imul(gx + 7, 73856093) ^ Math.imul(gy + 3, 19349663);
  return (h >>> 3) % 5 === 0 ? c.map((x) => Math.min(255, x + 34)) : c;
}

/**
 * Renderiza un icono de size px. pad = celdas de margen alrededor del arte
 * (0 normal, 5 para maskable).
 */
function render(size, pad) {
  const grid = ART + pad * 2;
  const k = Math.floor(size / grid);
  const off = Math.floor((size - grid * k) / 2) + pad * k;
  const plane = buildPlane();
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let c = oceanAt(x / size, y / size);
      // Anillo dorado de escuadrón detrás del avión
      const dx = (x - size / 2) / k, dy = (y - size / 2) / k;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 13.2 && d < 14.6) c = C.gold;
      const ax = Math.floor((x - off) / k), ay = Math.floor((y - off) / k);
      const inArt = ax >= 0 && ay >= 0 && ax < ART && ay < ART;
      // Sombra del avión desplazada (2,2) celdas
      const sx = ax - 2, sy = ay - 2;
      if (inArt && sx >= 0 && sy >= 0 && plane[sy][sx] && !(plane[ay] && plane[ay][ax])) c = c.map((v) => Math.round(v * 0.55));
      if (inArt && plane[ay][ax]) c = plane[ay][ax];
      const i = (y * size + x) * 4;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
    }
  }
  return encodePNG(size, size, px);
}

/* ── Codificador PNG mínimo (RGBA 8 bits, filtro 0) ── */
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT, { recursive: true });
const ICONS = [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['icon-maskable-512.png', 512, 5],
  ['apple-touch-icon.png', 180, 2],
  ['favicon-32.png', 32, 0],
];
for (const [name, size, pad] of ICONS) {
  writeFileSync(join(OUT, name), render(size, pad));
  console.log(`assets/icons/${name}  ${size}x${size}`);
}
