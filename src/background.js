/**
 * Fondo procedural con scroll vertical continuo.
 *
 * Capas (de atrás hacia delante):
 *   1. Océano: tile sin costuras generado con ruido de valor + crestas de ola.
 *   2. Destellos: capa de brillos que se desplaza algo más rápido (movimiento de agua).
 *   3. Islas: sprites pre-renderizados con costa, vegetación, bunkers y pistas.
 *   4. Sombras de nubes (sobre mar e islas).
 *   --- aquí el juego dibuja entidades ---
 *   5. Nubes (paralaje más rápido, semitransparentes para no tapar proyectiles).
 *
 * Todo se pre-renderiza en canvas offscreen al inicio; por fotograma solo hay drawImage.
 * Las transiciones entre escenarios (Fase 5) se apoyarán en setTheme().
 */
import { GAME_W, GAME_H, SCROLL_SPEED } from './config.js';
import { createCanvas, mulberry32, makeShadow, tileNoise, rect } from './utils.js';

const OCEAN_CELL = 8;
const ISLAND_CELL = 4;
const CLOUD_CELL = 6;

const THEMES = {
  day: {
    ocean: ['#0a3566', '#0c3f78', '#104a88', '#145497', '#1a5fa4'],
    crest: ['#2a68a8', '#5aa0d8'],
    glint: '#bfe3f7',
  },
};

/* ------------------------------ Océano ------------------------------ */

function makeOceanTile(rng, theme) {
  const cw = GAME_W / OCEAN_CELL, ch = GAME_H / OCEAN_CELL;
  const n1 = tileNoise(cw, ch, 5, 6, rng);
  const n2 = tileNoise(cw, ch, 11, 14, rng);
  const { canvas, ctx } = createCanvas(GAME_W, GAME_H);
  const shades = theme.ocean;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const v = n1[y * cw + x] * 0.65 + n2[y * cw + x] * 0.35;
      const idx = Math.min(shades.length - 1, Math.floor(v * shades.length));
      rect(ctx, shades[idx], x * OCEAN_CELL, y * OCEAN_CELL, OCEAN_CELL, OCEAN_CELL);
    }
  }
  // Crestas de ola (no cruzan el borde para que el tile repita sin costura)
  for (let i = 0; i < 110; i++) {
    const w = 8 + Math.floor(rng() * 4) * 4;
    const x = Math.floor(rng() * (GAME_W - w));
    const y = 2 + Math.floor(rng() * (GAME_H - 6));
    rect(ctx, theme.crest[0], x, y, w, 2);
    rect(ctx, theme.crest[1], x + 2, y, w - 4, 1);
  }
  return canvas;
}

function makeGlintTile(rng, theme) {
  const { canvas, ctx } = createCanvas(GAME_W, GAME_H);
  ctx.fillStyle = theme.glint;
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(rng() * (GAME_W - 8));
    const y = 2 + Math.floor(rng() * (GAME_H - 8));
    ctx.globalAlpha = 0.25 + rng() * 0.35;
    if (rng() < 0.35) {          // destello en cruz
      ctx.fillRect(x + 2, y, 2, 6);
      ctx.fillRect(x, y + 2, 6, 2);
    } else {
      ctx.fillRect(x, y, 4 + Math.floor(rng() * 2) * 2, 2);
    }
  }
  ctx.globalAlpha = 1;
  return canvas;
}

/* ------------------------------ Islas ------------------------------ */

/** Genera un sprite de isla de cw x ch celdas (ISLAND_CELL px por celda). */
function makeIsland(rng, cw, ch, withMilitary) {
  const nBlobs = 3 + Math.floor(rng() * 3);
  const blobs = [];
  const minDim = Math.min(cw, ch);
  for (let k = 0; k < nBlobs; k++) {
    blobs.push({
      x: cw * (0.36 + 0.28 * rng()), y: ch * (0.36 + 0.28 * rng()),
      r: minDim * (0.17 + 0.15 * rng()),
    });
  }
  const jitter = tileNoise(cw, ch, 4, 4, rng);
  const field = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      let best = -1;
      for (const b of blobs) {
        const d = Math.hypot(x - b.x, (y - b.y) * 1.1) / b.r;
        if (1 - d > best) best = 1 - d;
      }
      let v = best + (jitter[y * cw + x] - 0.5) * 0.38;
      const edge = Math.min(x, y, cw - 1 - x, ch - 1 - y);
      v = Math.min(v, edge / 10 - 0.3);          // garantiza que no se corte en el borde
      field[y * cw + x] = v;
    }
  }
  const F = (x, y) => (x < 0 || y < 0 || x >= cw || y >= ch ? -1 : field[y * cw + x]);

  const { canvas, ctx } = createCanvas(cw * ISLAND_CELL, ch * ISLAND_CELL);
  const cell = (x, y, c) => rect(ctx, c, x * ISLAND_CELL, y * ISLAND_CELL, ISLAND_CELL, ISLAND_CELL);

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const v = field[y * cw + x];
      if (v <= -0.22) continue;
      let c;
      if (v < -0.08) c = '#2a7fae';
      else if (v < 0.0) c = '#3aa5c4';
      else if (v < 0.06) c = ((x * 7 + y * 13) & 3) === 0 ? '#bfe6e8' : '#e4f4f4';   // espuma
      else if (v < 0.16) c = '#dcc27c';
      else if (v < 0.30) c = '#6aa845';
      else if (v < 0.50) c = '#4a8a35';
      else c = '#2f6b2a';
      cell(x, y, c);
    }
  }
  // Luz desde arriba-izquierda: realce y sombra en relieve
  ctx.globalAlpha = 0.16;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const v = field[y * cw + x];
      if (v < 0.06) continue;
      if (F(x - 1, y - 1) < v - 0.07) cell(x, y, '#ffffff');
      else if (F(x + 1, y + 1) < v - 0.07) cell(x, y, '#000000');
    }
  }
  ctx.globalAlpha = 1;

  const landAt = (x, y, min) => F(x, y) >= min;
  const areaFree = (x, y, w, h, min) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!landAt(x + i, y + j, min)) return false;
    return true;
  };

  // Árboles de selva
  const nTrees = Math.floor((cw * ch) / 28);
  for (let i = 0; i < nTrees; i++) {
    const x = 1 + Math.floor(rng() * (cw - 3)), y = 1 + Math.floor(rng() * (ch - 3));
    const v = F(x, y);
    if (v > 0.28 && v < 0.8) {
      cell(x, y, '#1f5a22'); cell(x + 1, y, '#1f5a22'); cell(x, y + 1, '#1f5a22'); cell(x + 1, y + 1, '#174a1b');
      cell(x, y, '#4a9a3a');
    }
  }

  if (withMilitary) {
    // Pista de aterrizaje
    for (let t = 0; t < 16; t++) {
      const vertical = rng() < 0.5;
      const len = 16 + Math.floor(rng() * 8);
      const w = vertical ? 4 : len, h = vertical ? len : 4;
      const x = Math.floor(rng() * (cw - w)), y = Math.floor(rng() * (ch - h));
      if (!areaFree(x - 1, y - 1, w + 2, h + 2, 0.2)) continue;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) cell(x + i, y + j, '#5a5f66');
      const along = vertical ? h : w;
      for (let k = 1; k < along - 1; k += 3) {
        if (vertical) cell(x + 1, y + k, '#e8e8e8'); else cell(x + k, y + 1, '#e8e8e8');
      }
      break;
    }
    // Bunkers, hangares y radares
    const nStruct = 2 + Math.floor((cw * ch) / 500);
    for (let i = 0; i < nStruct; i++) {
      for (let t = 0; t < 12; t++) {
        const kind = rng();
        const w = kind < 0.4 ? 6 : kind < 0.75 ? 8 : 3, h = kind < 0.4 ? 4 : kind < 0.75 ? 4 : 3;
        const x = Math.floor(rng() * (cw - w)), y = Math.floor(rng() * (ch - h));
        if (!areaFree(x, y, w + 1, h + 1, 0.3)) continue;
        // sombra
        ctx.globalAlpha = 0.3;
        for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) cell(x + k + 1, y + j + 1, '#000000');
        ctx.globalAlpha = 1;
        if (kind < 0.4) {                    // bunker
          for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) cell(x + k, y + j, '#8a9099');
          for (let k = 0; k < w; k++) cell(x + k, y, '#b4bbc4');
          cell(x + 2, y + 2, '#2a2f36'); cell(x + 3, y + 2, '#2a2f36');
          cell(x + 2, y + 3, '#2a2f36'); cell(x + 3, y + 3, '#2a2f36');
        } else if (kind < 0.75) {            // hangar con techo a rayas
          for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) cell(x + k, y + j, j % 2 ? '#3f5a3a' : '#51714a');
          for (let j = 0; j < h; j++) cell(x, y + j, '#2c3f29');
        } else {                             // radar
          for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) cell(x + k, y + j, '#a8aeb6');
          cell(x + 1, y + 1, '#d84a3a');
        }
        break;
      }
    }
  }
  return canvas;
}

/* ------------------------------ Nubes ------------------------------ */

function makeCloud(rng, cw, ch) {
  const blobs = [];
  const n = 4 + Math.floor(rng() * 4);
  for (let k = 0; k < n; k++) {
    const rx = ch * (0.28 + 0.25 * rng());
    blobs.push({ x: cw * (0.18 + 0.64 * rng()), y: ch * (0.4 + 0.2 * rng()), rx: rx * 1.5, ry: rx });
  }
  const inside = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      for (const b of blobs) {
        const dx = (x - b.x) / b.rx, dy = (y - b.y) / b.ry;
        if (dx * dx + dy * dy <= 1) { inside[y * cw + x] = 1; break; }
      }
    }
  }
  const I = (x, y) => (x < 0 || y < 0 || x >= cw || y >= ch ? 0 : inside[y * cw + x]);
  const { canvas, ctx } = createCanvas(cw * CLOUD_CELL, ch * CLOUD_CELL);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      if (!inside[y * cw + x]) continue;
      let c = '#f4f8fb';
      if (!I(x, y + 1)) c = '#c5d4e2';
      else if (!I(x, y + 2)) c = '#dfe9f1';
      else if (!I(x - 1, y - 1) || !I(x, y - 1)) c = '#ffffff';
      rect(ctx, c, x * CLOUD_CELL, y * CLOUD_CELL, CLOUD_CELL, CLOUD_CELL);
    }
  }
  return canvas;
}

/* ----------------------------- Background ----------------------------- */

export class Background {
  /** @param {number} seed semilla del escenario */
  constructor(seed = (Date.now() & 0xffff) | 1) {
    this.rng = mulberry32(seed);
    this.theme = THEMES.day;
    this.time = 0;
    this.oceanY = 0;
    this.glintY = 0;
    this.wind = 8;                       // deriva horizontal de nubes (px/s)

    this.ocean = makeOceanTile(this.rng, this.theme);
    this.glint = makeGlintTile(this.rng, this.theme);

    // Variantes de isla (las grandes incluyen instalaciones militares)
    const sizes = [[26, 24, false], [34, 30, false], [46, 40, true], [30, 36, false],
                   [52, 44, true], [40, 34, true], [22, 20, false], [56, 38, true]];
    this.islandSprites = sizes.map(([w, h, mil]) => makeIsland(this.rng, w, h, mil));

    // Variantes de nube + su sombra
    this.cloudSprites = [];
    for (let i = 0; i < 6; i++) {
      const spr = makeCloud(this.rng, 16 + Math.floor(this.rng() * 14), 8 + Math.floor(this.rng() * 6));
      this.cloudSprites.push({ spr, shadow: makeShadow(spr, 0.2) });
    }

    this.islands = [];
    this.clouds = [];
    this.islandAcc = 0;
    this.islandGap = 300;
    this.cloudAcc = 0;
    this.cloudGap = 180;
    this._prefill();
  }

  setTheme(name) {
    if (!THEMES[name]) return;
    this.theme = THEMES[name];
    this.ocean = makeOceanTile(this.rng, this.theme);
    this.glint = makeGlintTile(this.rng, this.theme);
  }

  _prefill() {
    for (let y = -60; y < GAME_H; y += 200 + this.rng() * 150) this._spawnIsland(y);
    for (let y = -40; y < GAME_H; y += 120 + this.rng() * 100) this._spawnCloud(y);
  }

  _spawnIsland(y) {
    const spr = this.islandSprites[Math.floor(this.rng() * this.islandSprites.length)];
    const x = Math.floor(-spr.width * 0.2 + this.rng() * (GAME_W - spr.width * 0.6));
    this.islands.push({ spr, x, y: y === undefined ? -spr.height : y });
  }

  _spawnCloud(y) {
    const c = this.cloudSprites[Math.floor(this.rng() * this.cloudSprites.length)];
    const x = Math.floor(-40 + this.rng() * (GAME_W - 60));
    this.clouds.push({ c, x, y: y === undefined ? -c.spr.height : y, x0: x });
  }

  /** @param {number} dt segundos  @param {number} speed velocidad de scroll (px/s) */
  update(dt, speed = SCROLL_SPEED) {
    this.time += dt;
    const d = speed * dt;
    this.oceanY = (this.oceanY + d) % GAME_H;
    this.glintY = (this.glintY + d * 1.12) % GAME_H;

    // Islas: avanzan a la velocidad del mar
    for (let i = this.islands.length - 1; i >= 0; i--) {
      const it = this.islands[i];
      it.y += d;
      if (it.y > GAME_H) { this.islands[i] = this.islands[this.islands.length - 1]; this.islands.pop(); }
    }
    this.islandAcc += d;
    if (this.islandAcc >= this.islandGap && this.islands.length < 5) {
      this.islandAcc = 0;
      this.islandGap = 280 + this.rng() * 420;
      this._spawnIsland();
    }

    // Nubes: paralaje (más rápidas que el mar) y deriva lateral
    const dc = d * 1.7;
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const it = this.clouds[i];
      it.y += dc;
      it.x += this.wind * dt;
      if (it.y > GAME_H + 80 || it.x > GAME_W + 20) { this.clouds[i] = this.clouds[this.clouds.length - 1]; this.clouds.pop(); }
    }
    this.cloudAcc += dc;
    if (this.cloudAcc >= this.cloudGap && this.clouds.length < 8) {
      this.cloudAcc = 0;
      this.cloudGap = 140 + this.rng() * 260;
      this._spawnCloud();
    }
  }

  /** Capas bajo las entidades: mar, destellos, islas y sombras de nubes. */
  drawBack(ctx) {
    const oy = Math.floor(this.oceanY);
    ctx.drawImage(this.ocean, 0, oy - GAME_H);
    ctx.drawImage(this.ocean, 0, oy);

    const gy = Math.floor(this.glintY);
    const gx = Math.round(Math.sin(this.time * 0.6) * 6);
    ctx.drawImage(this.glint, gx, gy - GAME_H);
    ctx.drawImage(this.glint, gx, gy);

    for (const it of this.islands) ctx.drawImage(it.spr, Math.round(it.x), Math.round(it.y));
    for (const it of this.clouds) ctx.drawImage(it.c.shadow, Math.round(it.x + 36), Math.round(it.y + 56));
  }

  /** Capa sobre las entidades: nubes translúcidas. */
  drawFront(ctx) {
    ctx.globalAlpha = 0.82;
    for (const it of this.clouds) ctx.drawImage(it.c.spr, Math.round(it.x), Math.round(it.y));
    ctx.globalAlpha = 1;
  }
}
