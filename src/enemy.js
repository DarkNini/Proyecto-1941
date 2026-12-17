/**
 * Sistema de enemigos con pooling.
 *
 * Tipos implementados (Fase 3):
 *   'fighter'    – caza pequeño rápido, baja vida, disparo recto
 *   'formation'  – caza que sigue un patrón de formación (zig-zag / V)
 *   'bomber'     – bombardero mediano, más lento y resistente, disparo en abanico
 *
 * Cada enemigo: { type, x, y, hp, maxHp, w, h, hitW, hitH, speed, score,
 *   fireTimer, fireRate, pattern, patternT, active, flash }
 *
 * Los sprites se pre-renderizan en un atlas compartido (buildEnemySprites).
 */
import { GAME_W, GAME_H, ENEMY, PX } from './config.js';
import { createCanvas, rect } from './utils.js';

/* ════════════════════ Sprites procedurales ════════════════════ */

function outlineSprite(canvas, outColor = '#111') {
  const w = canvas.width, h = canvas.height;
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, w, h);
  const src = img.data;
  const out = new Uint8ClampedArray(src);
  const [or, og, ob] = [
    parseInt(outColor.slice(1, 3), 16),
    parseInt(outColor.slice(3, 5), 16),
    parseInt(outColor.slice(5, 7), 16),
  ];
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 40;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3] <= 40 && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) {
        out[i] = or; out[i + 1] = og; out[i + 2] = ob; out[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(new ImageData(out, w, h), 0, 0);
  return canvas;
}

function scaleUp(src) {
  const { canvas, ctx } = createCanvas(src.width * PX, src.height * PX);
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Caza pequeño: 12×10 rejilla (gris oscuro con insignia roja). */
function drawFighter() {
  const GW = 12, GH = 10, PAD = 1;
  const W = GW + PAD * 2, H = GH + PAD * 2;
  const { canvas, ctx } = createCanvas(W, H);
  const r_ = (c, x, y, w, h) => rect(ctx, c, x + PAD, y + PAD, w, h);
  const sym = (c, x, y, w, h) => { r_(c, x, y, w, h); r_(c, GW - x - w, y, w, h); };
  // Fuselaje
  r_('#4a4f55', 5, 0, 2, 10);
  r_('#5a6066', 4, 1, 4, 8);
  r_('#3a3f44', 5, 8, 2, 2);
  // Alas
  sym('#5a6066', 1, 3, 4, 4);
  sym('#6a7077', 1, 3, 4, 1);
  sym('#3a3f44', 0, 5, 1, 2);
  // Cabina
  r_('#88ccff', 5, 2, 2, 2);
  r_('#aaddff', 5, 2, 1, 1);
  // Insignia
  sym('#cc3333', 2, 4, 2, 2);
  outlineSprite(canvas, '#1a1d22');
  return scaleUp(canvas);
}

/** Bombardero mediano: 18×14 rejilla (verde oscuro, cuerpo ancho). */
function drawBomber() {
  const GW = 18, GH = 14, PAD = 1;
  const W = GW + PAD * 2, H = GH + PAD * 2;
  const { canvas, ctx } = createCanvas(W, H);
  const r_ = (c, x, y, w, h) => rect(ctx, c, x + PAD, y + PAD, w, h);
  const sym = (c, x, y, w, h) => { r_(c, x, y, w, h); r_(c, GW - x - w, y, w, h); };
  // Fuselaje ancho
  r_('#3a5a3a', 7, 0, 4, 14);
  r_('#4a6a4a', 6, 1, 6, 12);
  r_('#2a4a2a', 7, 12, 4, 2);
  // Alas
  sym('#4a6a4a', 1, 4, 6, 5);
  sym('#5a7a5a', 1, 4, 6, 1);
  sym('#2a4a2a', 0, 7, 1, 2);
  // Motores
  sym('#3a3a3a', 3, 3, 2, 4);
  sym('#666', 3, 2, 2, 1);
  // Cabina
  r_('#88ccff', 8, 3, 2, 3);
  r_('#aaddff', 8, 3, 1, 2);
  // Torretas
  sym('#555', 2, 8, 2, 2);
  sym('#888', 2, 8, 1, 1);
  outlineSprite(canvas, '#1a2a1a');
  return scaleUp(canvas);
}

let _sprites = null;

export function buildEnemySprites() {
  if (_sprites) return _sprites;
  _sprites = {
    fighter: drawFighter(),
    bomber: drawBomber(),
  };
  return _sprites;
}

/* ════════════════════ Tipos de enemigo ════════════════════ */

const TYPES = {
  fighter: {
    hp: 1, speed: 160, score: 100, fireRate: 1.2,
    hitW: 20, hitH: 16,
    pattern: 'straight',
    bulletSpeed: 220, bulletSpread: 0,
  },
  formation: {
    hp: 1, speed: 130, score: 150, fireRate: 1.5,
    hitW: 20, hitH: 16,
    pattern: 'zigzag',
    bulletSpeed: 200, bulletSpread: 0,
    zigAmp: 60, zigFreq: 1.8,
  },
  bomber: {
    hp: 4, speed: 70, score: 300, fireRate: 2.0,
    hitW: 28, hitH: 20,
    pattern: 'straight',
    bulletSpeed: 180, bulletSpread: 0.3,   // disparo en abanico
    bulletCount: 3,
  },
};

/* ════════════════════ Pool de enemigos ════════════════════ */

function makeEnemy() {
  return {
    type: '', x: 0, y: 0, hp: 0, maxHp: 0,
    w: 0, h: 0, hitW: 0, hitH: 0,
    speed: 0, score: 0,
    fireTimer: 0, fireRate: 0,
    bulletSpeed: 0, bulletSpread: 0, bulletCount: 1,
    patternT: 0, originX: 0,
    zigAmp: 0, zigFreq: 0,
    flash: 0,       // temporizador de destello al recibir daño
    active: false,
    sprite: null,
  };
}

export class EnemyPool {
  constructor(size = ENEMY.poolSize) {
    this.pool = Array.from({ length: size }, makeEnemy);
    this.sprites = buildEnemySprites();
    this.count = 0;
  }

  /** Genera un enemigo del tipo dado en (x, y). */
  spawn(typeName, x, y) {
    const def = TYPES[typeName];
    if (!def) return null;
    for (const e of this.pool) {
      if (e.active) continue;
      e.type = typeName;
      e.x = x; e.y = y; e.originX = x;
      e.hp = def.hp; e.maxHp = def.hp;
      e.hitW = def.hitW; e.hitH = def.hitH;
      e.speed = def.speed; e.score = def.score;
      e.fireTimer = 0.5 + Math.random() * def.fireRate;   // primer disparo retrasado
      e.fireRate = def.fireRate;
      e.bulletSpeed = def.bulletSpeed;
      e.bulletSpread = def.bulletSpread || 0;
      e.bulletCount = def.bulletCount || 1;
      e.patternT = 0;
      e.zigAmp = def.zigAmp || 0;
      e.zigFreq = def.zigFreq || 0;
      e.flash = 0;
      e.active = true;
      // Seleccionar sprite según tipo
      const sprName = typeName === 'formation' ? 'fighter' : typeName;
      e.sprite = this.sprites[sprName] || this.sprites.fighter;
      e.w = e.sprite.width;
      e.h = e.sprite.height;
      this.count++;
      return e;
    }
    return null;
  }

  /** @param {BulletPool} eBullets pool de balas enemigas */
  update(dt, eBullets, players) {
    let n = 0;
    for (const e of this.pool) {
      if (!e.active) continue;
      e.patternT += dt;
      e.flash = Math.max(0, e.flash - dt);

      // Movimiento según patrón
      e.y += e.speed * dt;
      if (e.zigAmp) {
        e.x = e.originX + Math.sin(e.patternT * e.zigFreq * Math.PI * 2) * e.zigAmp;
      }

      // Fuera de pantalla por abajo → desactivar
      if (e.y > GAME_H + 60) { e.active = false; continue; }

      // Disparar
      if (e.y > 10 && e.y < GAME_H - 40) {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          e.fireTimer = e.fireRate * (0.8 + Math.random() * 0.4);
          this._fire(e, eBullets, players);
        }
      }
      n++;
    }
    this.count = n;
  }

  _fire(e, eBullets, players) {
    // Buscar el jugador vivo más cercano para apuntar
    let tx = e.x, ty = e.y + 200;
    let bestDist = Infinity;
    for (const p of players) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < bestDist) { bestDist = d; tx = p.x; ty = p.y; }
    }

    const count = e.bulletCount;
    const spread = e.bulletSpread;
    const baseAngle = Math.atan2(ty - e.y, tx - e.x);

    for (let i = 0; i < count; i++) {
      const off = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread * 2;
      const angle = baseAngle + off;
      eBullets.fire(e.x, e.y + e.h * 0.3, Math.cos(angle) * e.bulletSpeed, Math.sin(angle) * e.bulletSpeed,
        { w: 6, h: 6, dmg: 1, color: '#ff4444', glow: '#ff8888' });
    }
  }

  draw(ctx) {
    for (const e of this.pool) {
      if (!e.active) continue;
      const ix = Math.round(e.x - e.w / 2);
      const iy = Math.round(e.y - e.h / 2);

      // Rotación 180°: los enemigos vienen de arriba, miran hacia abajo
      ctx.save();
      ctx.translate(Math.round(e.x), Math.round(e.y));
      ctx.scale(1, -1);
      ctx.drawImage(e.sprite, -e.w / 2, -e.h / 2);
      ctx.restore();

      // Destello blanco al recibir daño
      if (e.flash > 0) {
        ctx.globalAlpha = e.flash * 6;
        ctx.globalCompositeOperation = 'lighter';
        ctx.save();
        ctx.translate(Math.round(e.x), Math.round(e.y));
        ctx.scale(1, -1);
        ctx.drawImage(e.sprite, -e.w / 2, -e.h / 2);
        ctx.restore();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
    }
  }

  /** Aplica daño. Devuelve true si el enemigo muere. */
  hit(e, dmg) {
    e.hp -= dmg;
    e.flash = 0.08;
    if (e.hp <= 0) { e.active = false; this.count--; return true; }
    return false;
  }

  kill(e) { if (e.active) { e.active = false; this.count--; } }

  clear() { for (const e of this.pool) e.active = false; this.count = 0; }

  *active() { for (const e of this.pool) if (e.active) yield e; }
}

/* ════════════════════ Generador de oleadas ════════════════════ */

/**
 * Spawner básico (Fase 3): genera oleadas progresivas.
 * Se reemplazará por un sistema de niveles en la Fase 5.
 */
export class WaveSpawner {
  constructor(enemyPool) {
    this.pool = enemyPool;
    this.time = 0;
    this.wave = 0;
    this.nextSpawn = 2;        // s hasta la próxima oleada
    this.difficulty = 1;       // escala con el tiempo
  }

  update(dt) {
    this.time += dt;
    this.difficulty = 1 + this.time / 60;   // +1 cada minuto

    this.nextSpawn -= dt;
    if (this.nextSpawn <= 0) {
      this._spawnWave();
      this.wave++;
      this.nextSpawn = Math.max(1.5, 4 - this.difficulty * 0.3) + Math.random() * 1.5;
    }
  }

  _spawnWave() {
    const r = Math.random();
    const margin = ENEMY.spawnMargin;

    if (r < 0.4) {
      // Línea de cazas
      const count = 3 + Math.floor(this.difficulty * 0.5);
      const gap = GAME_W / (count + 1);
      for (let i = 0; i < count; i++) {
        this.pool.spawn('fighter', gap * (i + 1), -margin - i * 25);
      }
    } else if (r < 0.7) {
      // Formación en V o zig-zag
      const count = 4 + Math.floor(this.difficulty * 0.3);
      const cx = 100 + Math.random() * (GAME_W - 200);
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * 36;
        this.pool.spawn('formation', cx + off, -margin - Math.abs(off) * 0.6);
      }
    } else {
      // Bombardero(s)
      const count = Math.min(2, Math.floor(this.difficulty / 2));
      for (let i = 0; i < Math.max(1, count); i++) {
        const x = 80 + Math.random() * (GAME_W - 160);
        this.pool.spawn('bomber', x, -margin - i * 70);
      }
    }
  }
}
