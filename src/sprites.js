/**
 * Fábrica de sprites pixel art procedurales (sin imágenes externas).
 *
 * Cada avión se dibuja en una rejilla de 28x24 "píxeles de arte"; se le añade
 * un contorno automático (1 px) y se escala por PX con vecino más cercano.
 * Se generan 3 fotogramas de hélice por avión, ya compuestos y listos para
 * volcar con un único drawImage.
 */
import { PX } from './config.js';
import { createCanvas, makeShadow } from './utils.js';

const GW = 28;       // ancho de la rejilla de arte
const GH = 24;       // alto
const PAD = 1;       // margen para el contorno

const hexToRgb = (hex) => [
  parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16),
];

/** Rectángulo relleno. */
function r(ctx, c, x, y, w, h) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
/** Rectángulo y su espejo respecto al eje vertical central. */
function sym(ctx, c, x, y, w, h) { r(ctx, c, x, y, w, h); r(ctx, c, GW - x - w, y, w, h); }

/** Dibuja drawFn en la rejilla, añade contorno de 1 px y escala por PX. */
function renderBody(drawFn, outline) {
  const W = GW + PAD * 2, H = GH + PAD * 2;
  const { canvas: small, ctx } = createCanvas(W, H);
  ctx.save();
  ctx.translate(PAD, PAD);
  drawFn(ctx);
  ctx.restore();

  const img = ctx.getImageData(0, 0, W, H);
  const src = img.data;
  const out = new Uint8ClampedArray(src);
  const [or, og, ob] = hexToRgb(outline);
  const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && src[(y * W + x) * 4 + 3] > 40;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (src[i + 3] <= 40 && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) {
        out[i] = or; out[i + 1] = og; out[i + 2] = ob; out[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(new ImageData(out, W, H), 0, 0);

  const { canvas: big, ctx: bctx } = createCanvas(W * PX, H * PX);
  bctx.drawImage(small, 0, 0, W * PX, H * PX);
  return big;
}

/** Dibuja la hélice (sin contorno) en una capa escalada. */
function renderProps(propFn) {
  const W = GW + PAD * 2, H = GH + PAD * 2;
  const { canvas: small, ctx } = createCanvas(W, H);
  ctx.translate(PAD, PAD);
  propFn(ctx);
  const { canvas: big, ctx: bctx } = createCanvas(W * PX, H * PX);
  bctx.drawImage(small, 0, 0, W * PX, H * PX);
  return big;
}

/** Compone cuerpo + cada fotograma de hélice. */
function buildFrames(bodyFn, outline, propFrames) {
  const body = renderBody(bodyFn, outline);
  const frames = propFrames.map((fn) => {
    const { canvas, ctx } = createCanvas(body.width, body.height);
    ctx.drawImage(body, 0, 0);
    ctx.drawImage(renderProps(fn), 0, 0);
    return canvas;
  });
  return { frames, shadow: makeShadow(frames[0], 0.28), width: body.width, height: body.height };
}

/* ------------------------------------------------------------------ */
/* Jugador 1: bimotor de doble fuselaje, verde militar (estilo cazador pesado). */
/* ------------------------------------------------------------------ */
function drawP1(c) {
  const D = '#2f5d2a', M = '#4b8b3b', L = '#82c25a', G = '#5b6770', Y = '#e8c840', CAN = '#8fd4ff';
  // Ala principal con borde de ataque claro y de salida oscuro
  sym(c, M, 2, 9, 12, 4);
  sym(c, M, 0, 10, 2, 3);
  sym(c, L, 2, 9, 12, 1);
  sym(c, D, 0, 12, 14, 1);
  // Insignia
  sym(c, '#eef2f4', 3, 10, 2, 2);
  sym(c, '#2c4a8a', 3, 10, 1, 1);
  // Dos fuselajes (booms) con gondolas de motor
  sym(c, D, 6, 2, 3, 20);
  sym(c, M, 6, 3, 1, 18);
  sym(c, M, 5, 3, 5, 6);
  sym(c, L, 5, 3, 1, 6);
  sym(c, G, 5, 2, 5, 1);
  sym(c, Y, 5, 5, 5, 1);
  // Empenaje: timones verticales y estabilizador horizontal
  sym(c, D, 5, 19, 5, 4);
  r(c, M, 6, 20, 16, 2);
  r(c, D, 6, 21, 16, 1);
  // Góndola central con cabina
  r(c, D, 11, 5, 6, 13);
  r(c, M, 12, 4, 4, 1);
  r(c, M, 11, 6, 1, 10);
  r(c, G, 13, 0, 2, 4);
  r(c, L, 13, 0, 2, 1);
  r(c, CAN, 12, 7, 4, 5);
  r(c, '#dff3ff', 12, 7, 1, 5);
  r(c, '#3d7fa6', 15, 8, 1, 4);
  r(c, M, 12, 17, 4, 2);
  r(c, D, 13, 19, 2, 1);
}
const P1_PROPS = [
  (c) => { sym(c, '#eef3f5', 4, 0, 7, 1); sym(c, '#9aa6ad', 6, 1, 3, 1); },
  (c) => { sym(c, '#eef3f5', 5, 0, 5, 1); sym(c, '#b8c3c9', 4, 1, 7, 1); },
  (c) => { sym(c, 'rgba(235,242,245,0.55)', 3, 0, 9, 2); },
];

/* ------------------------------------------------------------------ */
/* Jugador 2: bimotor de fuselaje único, marrón con camuflaje (estilo bombardero rápido). */
/* ------------------------------------------------------------------ */
function drawP2(c) {
  const B = '#7a5230', D = '#523520', T = '#b98f5a', K = '#5d5a2c', G = '#444b52', CAN = '#8fd4ff';
  // Alas
  sym(c, B, 1, 10, 13, 4);
  sym(c, B, 0, 11, 1, 2);
  sym(c, T, 2, 10, 12, 1);
  sym(c, D, 1, 13, 13, 1);
  // Camuflaje en alas
  sym(c, K, 2, 11, 4, 2);
  sym(c, D, 7, 11, 3, 2);
  sym(c, K, 10, 12, 3, 1);
  // Insignia
  sym(c, '#3a5fb0', 3, 10, 3, 3);
  sym(c, '#d8d8d8', 4, 11, 1, 1);
  // Góndolas de motor largas
  sym(c, B, 5, 5, 4, 11);
  sym(c, T, 5, 6, 1, 9);
  sym(c, D, 8, 6, 1, 9);
  sym(c, G, 5, 5, 4, 1);
  sym(c, '#2b2b2b', 6, 4, 2, 1);
  sym(c, K, 5, 9, 2, 3);
  // Cola
  r(c, B, 9, 19, 10, 2);
  r(c, D, 9, 20, 10, 1);
  sym(c, D, 9, 18, 1, 3);
  // Fuselaje central
  r(c, B, 12, 2, 4, 21);
  r(c, B, 13, 1, 2, 1);
  r(c, T, 12, 3, 1, 19);
  r(c, K, 14, 11, 2, 3);
  r(c, D, 14, 15, 2, 4);
  r(c, K, 12, 17, 3, 2);
  r(c, D, 13, 20, 2, 3);
  // Cabina
  r(c, CAN, 12, 6, 4, 4);
  r(c, '#dff3ff', 12, 6, 1, 4);
  r(c, '#3d7fa6', 15, 7, 1, 3);
}
const P2_PROPS = [
  (c) => { sym(c, '#eaeef0', 3, 3, 7, 1); sym(c, '#9aa0a5', 5, 4, 3, 1); },
  (c) => { sym(c, '#eaeef0', 4, 3, 5, 1); sym(c, '#b5bbc0', 3, 4, 7, 1); },
  (c) => { sym(c, 'rgba(235,240,242,0.55)', 3, 3, 8, 2); },
];

/** Construye (una sola vez) los sprites de ambos jugadores. */
export function buildPlayerSprites() {
  return [
    buildFrames(drawP1, '#10240f', P1_PROPS),
    buildFrames(drawP2, '#2a1a0c', P2_PROPS),
  ];
}
