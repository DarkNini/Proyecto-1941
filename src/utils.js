/** Utilidades generales: matemáticas, RNG con semilla y helpers de canvas offscreen. */

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

/** RNG determinista (mulberry32). Devuelve una función () => [0,1). */
export function mulberry32(seed) {
  let s = seed | 0;
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Crea un canvas offscreen con suavizado desactivado (pixel art). */
export function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

/** Rectángulo relleno rápido. */
export function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** Silueta oscura translúcida de un sprite (para sombras sobre el océano). */
export function makeShadow(src, alpha = 0.25) {
  const { canvas, ctx } = createCanvas(src.width, src.height);
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = `rgba(0,0,0,${alpha})`;
  ctx.fillRect(0, 0, src.width, src.height);
  return canvas;
}

/** Ruido de valor bilineal que repite sin costuras en ambos ejes. Devuelve Float32Array cw*ch en [0,1]. */
export function tileNoise(cw, ch, lw, lh, rng) {
  const lat = new Float32Array(lw * lh);
  for (let i = 0; i < lat.length; i++) lat[i] = rng();
  const out = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    const v = (y / ch) * lh;
    const j = Math.floor(v);
    let fv = v - j; fv = fv * fv * (3 - 2 * fv);
    const j0 = j % lh, j1 = (j + 1) % lh;
    for (let x = 0; x < cw; x++) {
      const u = (x / cw) * lw;
      const i = Math.floor(u);
      let fu = u - i; fu = fu * fu * (3 - 2 * fu);
      const i0 = i % lw, i1 = (i + 1) % lw;
      const a = lat[j0 * lw + i0], b = lat[j0 * lw + i1];
      const c = lat[j1 * lw + i0], d = lat[j1 * lw + i1];
      const top = a + (b - a) * fu;
      out[y * cw + x] = top + (c + (d - c) * fu - top) * fv;
    }
  }
  return out;
}
