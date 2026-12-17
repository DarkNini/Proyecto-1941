/**
 * Power-ups: ítems soltados por enemigos que el jugador recoge al tocar.
 *
 * Tipos:
 *   POW  – sube nivel de arma (+1, máx 4)
 *   BOMB – +1 carga de loop
 *   WING – recupera 1 bloque de HP (hasta maxHp)
 *   STAR – bonus de 1000 puntos
 *
 * Pool con pre-asignación, sin allocations en gameplay.
 */
import { GAME_W, GAME_H, POWERUP, PX } from './config.js';
import { createCanvas, rect } from './utils.js';

/* ════════════════════ Tipos ════════════════════ */

export const PU_TYPES = ['pow', 'bomb', 'wing', 'star'];

const TYPE_WEIGHTS = { pow: 0.35, bomb: 0.25, wing: 0.25, star: 0.15 };

export function randomPuType() {
  const r = Math.random();
  let acc = 0;
  for (const t of PU_TYPES) {
    acc += TYPE_WEIGHTS[t];
    if (r < acc) return t;
  }
  return 'pow';
}

/* ════════════════════ Sprites procedurales ════════════════════ */

let _sprites = null;

function buildPuSprites() {
  if (_sprites) return _sprites;
  _sprites = {};

  const S = 10;   // 10×10 grid
  const PAD = 1;
  const W = S + PAD * 2;

  function make(drawFn) {
    const { canvas, ctx } = createCanvas(W, W);
    ctx.translate(PAD, PAD);
    drawFn(ctx);
    // Outline
    const img = ctx.getImageData(0, 0, W, W);
    const src = img.data;
    const out = new Uint8ClampedArray(src);
    const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < W && src[(y * W + x) * 4 + 3] > 40;
    for (let y = 0; y < W; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (src[i + 3] <= 40 && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) {
          out[i] = 20; out[i + 1] = 20; out[i + 2] = 30; out[i + 3] = 255;
        }
      }
    }
    ctx.putImageData(new ImageData(out, W, W), 0, 0);
    // Scale up
    const { canvas: big, ctx: bctx } = createCanvas(W * PX, W * PX);
    bctx.drawImage(canvas, 0, 0, W * PX, W * PX);
    return big;
  }

  const r_ = (ctx, c, x, y, w, h) => rect(ctx, c, x, y, w, h);

  // POW: caja roja con "P"
  _sprites.pow = make((ctx) => {
    r_(ctx, '#cc2222', 1, 1, 8, 8);
    r_(ctx, '#ff4444', 2, 2, 6, 6);
    r_(ctx, '#ffdd44', 1, 0, 8, 1);
    r_(ctx, '#ffdd44', 1, 9, 8, 1);
    // "P" letter
    r_(ctx, '#fff', 3, 3, 1, 4);
    r_(ctx, '#fff', 4, 3, 2, 1);
    r_(ctx, '#fff', 4, 5, 2, 1);
    r_(ctx, '#fff', 6, 4, 1, 1);
  });

  // BOMB: esfera azul con "B"
  _sprites.bomb = make((ctx) => {
    r_(ctx, '#2244cc', 2, 1, 6, 8);
    r_(ctx, '#1133aa', 1, 2, 8, 6);
    r_(ctx, '#4466ff', 3, 2, 4, 5);
    // "B"
    r_(ctx, '#fff', 3, 3, 1, 4);
    r_(ctx, '#fff', 4, 3, 2, 1);
    r_(ctx, '#fff', 4, 5, 2, 1);
    r_(ctx, '#fff', 4, 7, 2, 1);
    r_(ctx, '#fff', 6, 4, 1, 1);
    r_(ctx, '#fff', 6, 6, 1, 1);
  });

  // WING: cruz verde con "+"
  _sprites.wing = make((ctx) => {
    r_(ctx, '#22aa44', 3, 1, 4, 8);
    r_(ctx, '#22aa44', 1, 3, 8, 4);
    r_(ctx, '#44cc66', 4, 2, 2, 6);
    r_(ctx, '#44cc66', 2, 4, 6, 2);
    // "+"
    r_(ctx, '#fff', 4, 3, 2, 1);
    r_(ctx, '#fff', 4, 6, 2, 1);
    r_(ctx, '#fff', 3, 4, 1, 2);
    r_(ctx, '#fff', 6, 4, 1, 2);
  });

  // STAR: estrella dorada
  _sprites.star = make((ctx) => {
    r_(ctx, '#ddaa22', 4, 0, 2, 2);
    r_(ctx, '#ddaa22', 2, 2, 6, 2);
    r_(ctx, '#ffcc44', 3, 2, 4, 2);
    r_(ctx, '#ddaa22', 0, 3, 10, 3);
    r_(ctx, '#ffcc44', 1, 4, 8, 1);
    r_(ctx, '#ddaa22', 1, 6, 8, 2);
    r_(ctx, '#ffcc44', 2, 6, 6, 1);
    r_(ctx, '#ddaa22', 2, 8, 2, 2);
    r_(ctx, '#ddaa22', 6, 8, 2, 2);
    r_(ctx, '#ffee88', 4, 3, 2, 3);
  });

  return _sprites;
}

/* ════════════════════ Pool ════════════════════ */

function makePu() {
  return { type: '', x: 0, y: 0, life: 0, active: false };
}

export class PowerupPool {
  constructor(size = POWERUP.poolSize) {
    this.pool = Array.from({ length: size }, makePu);
    this.sprites = buildPuSprites();
    this.count = 0;
  }

  spawn(type, x, y) {
    for (const p of this.pool) {
      if (p.active) continue;
      p.type = type;
      p.x = x;
      p.y = y;
      p.life = POWERUP.lifetime;
      p.active = true;
      this.count++;
      return p;
    }
    return null;
  }

  update(dt) {
    let n = 0;
    for (const p of this.pool) {
      if (!p.active) continue;
      p.y += POWERUP.speed * dt;
      p.life -= dt;
      if (p.life <= 0 || p.y > GAME_H + 20) {
        p.active = false;
        continue;
      }
      n++;
    }
    this.count = n;
  }

  draw(ctx) {
    const sz = POWERUP.size;
    for (const p of this.pool) {
      if (!p.active) continue;
      // Blink when about to expire
      if (p.life < POWERUP.blinkTime && Math.floor(p.life * 8) % 2 === 1) continue;

      const spr = this.sprites[p.type];
      if (spr) {
        ctx.drawImage(spr, Math.round(p.x - spr.width / 2), Math.round(p.y - spr.height / 2));
      } else {
        ctx.fillStyle = '#ff0';
        ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
      }

      // Subtle glow
      ctx.globalAlpha = 0.15 + 0.1 * Math.sin(p.life * 6);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, sz * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  kill(p) { if (p.active) { p.active = false; this.count--; } }

  clear() { for (const p of this.pool) p.active = false; this.count = 0; }

  *active() { for (const p of this.pool) if (p.active) yield p; }
}
