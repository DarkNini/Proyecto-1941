/**
 * Sistema de enemigos con pooling + Boss + StageManager.
 *
 * Tipos:
 *   fighter    – caza pequeño rápido
 *   formation  – caza en zigzag / V
 *   bomber     – bombardero mediano, disparo en abanico
 *   ace        – caza de élite, curva de inmersión, 2 HP
 *   turret     – lento y resistente, disparo rápido apuntado
 */
import { GAME_W, GAME_H, ENEMY, BOSS, PX } from './config.js';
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

function drawFighter() {
  const GW = 12, GH = 10, PAD = 1;
  const W = GW + PAD * 2, H = GH + PAD * 2;
  const { canvas, ctx } = createCanvas(W, H);
  const r_ = (c, x, y, w, h) => rect(ctx, c, x + PAD, y + PAD, w, h);
  const sym = (c, x, y, w, h) => { r_(c, x, y, w, h); r_(c, GW - x - w, y, w, h); };
  r_('#4a4f55', 5, 0, 2, 10);
  r_('#5a6066', 4, 1, 4, 8);
  r_('#3a3f44', 5, 8, 2, 2);
  sym('#5a6066', 1, 3, 4, 4);
  sym('#6a7077', 1, 3, 4, 1);
  sym('#3a3f44', 0, 5, 1, 2);
  r_('#88ccff', 5, 2, 2, 2);
  r_('#aaddff', 5, 2, 1, 1);
  sym('#cc3333', 2, 4, 2, 2);
  outlineSprite(canvas, '#1a1d22');
  return scaleUp(canvas);
}

function drawBomber() {
  const GW = 18, GH = 14, PAD = 1;
  const W = GW + PAD * 2, H = GH + PAD * 2;
  const { canvas, ctx } = createCanvas(W, H);
  const r_ = (c, x, y, w, h) => rect(ctx, c, x + PAD, y + PAD, w, h);
  const sym = (c, x, y, w, h) => { r_(c, x, y, w, h); r_(c, GW - x - w, y, w, h); };
  r_('#3a5a3a', 7, 0, 4, 14);
  r_('#4a6a4a', 6, 1, 6, 12);
  r_('#2a4a2a', 7, 12, 4, 2);
  sym('#4a6a4a', 1, 4, 6, 5);
  sym('#5a7a5a', 1, 4, 6, 1);
  sym('#2a4a2a', 0, 7, 1, 2);
  sym('#3a3a3a', 3, 3, 2, 4);
  sym('#666', 3, 2, 2, 1);
  r_('#88ccff', 8, 3, 2, 3);
  r_('#aaddff', 8, 3, 1, 2);
  sym('#555', 2, 8, 2, 2);
  sym('#888', 2, 8, 1, 1);
  outlineSprite(canvas, '#1a2a1a');
  return scaleUp(canvas);
}

function drawAce() {
  const GW = 14, GH = 12, PAD = 1;
  const W = GW + PAD * 2, H = GH + PAD * 2;
  const { canvas, ctx } = createCanvas(W, H);
  const r_ = (c, x, y, w, h) => rect(ctx, c, x + PAD, y + PAD, w, h);
  const sym = (c, x, y, w, h) => { r_(c, x, y, w, h); r_(c, GW - x - w, y, w, h); };
  // Fuselaje estilizado
  r_('#882222', 6, 0, 2, 12);
  r_('#aa3333', 5, 1, 4, 10);
  r_('#661818', 6, 10, 2, 2);
  // Alas barridas
  sym('#aa3333', 1, 4, 5, 3);
  sym('#cc4444', 1, 4, 5, 1);
  sym('#661818', 0, 6, 2, 1);
  // Canard delantero
  sym('#882222', 3, 1, 3, 2);
  // Cabina
  r_('#88ccff', 6, 3, 2, 2);
  r_('#aaddff', 6, 3, 1, 1);
  // Insignia dorada
  sym('#ddaa22', 3, 5, 2, 2);
  outlineSprite(canvas, '#330a0a');
  return scaleUp(canvas);
}

function drawTurret() {
  const GW = 14, GH = 14, PAD = 1;
  const W = GW + PAD * 2, H = GH + PAD * 2;
  const { canvas, ctx } = createCanvas(W, H);
  const r_ = (c, x, y, w, h) => rect(ctx, c, x + PAD, y + PAD, w, h);
  const sym = (c, x, y, w, h) => { r_(c, x, y, w, h); r_(c, GW - x - w, y, w, h); };
  // Cuerpo hexagonal blindado
  r_('#556677', 4, 0, 6, 14);
  r_('#667788', 3, 1, 8, 12);
  r_('#445566', 2, 3, 10, 8);
  // Blindaje
  sym('#778899', 2, 4, 3, 6);
  sym('#334455', 2, 9, 3, 1);
  // Cañones
  sym('#333', 4, 0, 2, 4);
  sym('#555', 4, 0, 1, 3);
  // Centro
  r_('#88ccff', 6, 5, 2, 3);
  r_('#aaddff', 6, 5, 1, 2);
  // Alerones
  sym('#556677', 0, 5, 2, 4);
  outlineSprite(canvas, '#223344');
  return scaleUp(canvas);
}

function drawBoss() {
  const GW = 36, GH = 24, PAD = 1;
  const W = GW + PAD * 2, H = GH + PAD * 2;
  const { canvas, ctx } = createCanvas(W, H);
  const r_ = (c, x, y, w, h) => rect(ctx, c, x + PAD, y + PAD, w, h);
  const sym = (c, x, y, w, h) => { r_(c, x, y, w, h); r_(c, GW - x - w, y, w, h); };
  // Fuselaje masivo
  r_('#3a3a4a', 14, 0, 8, 24);
  r_('#4a4a5a', 12, 1, 12, 22);
  r_('#2a2a3a', 14, 20, 8, 4);
  // Alas enormes
  sym('#4a4a5a', 2, 7, 14, 6);
  sym('#5a5a6a', 2, 7, 14, 1);
  sym('#2a2a3a', 0, 11, 2, 2);
  sym('#3a3a4a', 0, 8, 3, 5);
  // Góndolas de motor (4)
  sym('#333', 4, 5, 3, 7);
  sym('#555', 4, 5, 3, 1);
  sym('#333', 10, 4, 3, 7);
  sym('#555', 10, 4, 3, 1);
  // Cabina
  r_('#88ccff', 15, 4, 6, 4);
  r_('#dff3ff', 15, 4, 2, 4);
  r_('#3d7fa6', 20, 5, 1, 3);
  // Torretas
  sym('#666', 6, 11, 3, 3);
  sym('#999', 6, 11, 2, 2);
  sym('#666', 14, 14, 3, 3);
  sym('#999', 14, 14, 2, 2);
  // Bombas / carga
  r_('#555', 15, 18, 6, 3);
  r_('#777', 16, 18, 4, 2);
  // Insignia
  sym('#cc3333', 5, 8, 3, 3);
  sym('#ff4444', 5, 8, 2, 2);
  // Cola
  r_('#3a3a4a', 11, 20, 14, 2);
  sym('#4a4a5a', 11, 19, 3, 3);
  outlineSprite(canvas, '#111122');
  return scaleUp(canvas);
}

let _sprites = null;

export function buildEnemySprites() {
  if (_sprites) return _sprites;
  _sprites = {
    fighter: drawFighter(),
    bomber: drawBomber(),
    ace: drawAce(),
    turret: drawTurret(),
    boss: drawBoss(),
  };
  return _sprites;
}

/* ════════════════════ Tipos de enemigo ════════════════════ */

const TYPES = {
  fighter: {
    hp: 1, speed: 160, score: 100, fireRate: 1.2,
    hitW: 20, hitH: 16, pattern: 'straight',
    bulletSpeed: 220, bulletSpread: 0,
  },
  formation: {
    hp: 1, speed: 130, score: 150, fireRate: 1.5,
    hitW: 20, hitH: 16, pattern: 'zigzag',
    bulletSpeed: 200, bulletSpread: 0,
    zigAmp: 60, zigFreq: 1.8,
  },
  bomber: {
    hp: 4, speed: 70, score: 300, fireRate: 2.0,
    hitW: 28, hitH: 20, pattern: 'straight',
    bulletSpeed: 180, bulletSpread: 0.3, bulletCount: 3,
  },
  ace: {
    hp: 2, speed: 200, score: 250, fireRate: 0.9,
    hitW: 22, hitH: 18, pattern: 'dive',
    bulletSpeed: 260, bulletSpread: 0,
    diveAmp: 80, diveFreq: 0.7,
  },
  turret: {
    hp: 5, speed: 55, score: 200, fireRate: 0.6,
    hitW: 24, hitH: 24, pattern: 'straight',
    bulletSpeed: 200, bulletSpread: 0.15, bulletCount: 2,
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
    diveAmp: 0, diveFreq: 0,
    flash: 0,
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
      e.fireTimer = 0.5 + Math.random() * def.fireRate;
      e.fireRate = def.fireRate;
      e.bulletSpeed = def.bulletSpeed;
      e.bulletSpread = def.bulletSpread || 0;
      e.bulletCount = def.bulletCount || 1;
      e.patternT = 0;
      e.zigAmp = def.zigAmp || 0;
      e.zigFreq = def.zigFreq || 0;
      e.diveAmp = def.diveAmp || 0;
      e.diveFreq = def.diveFreq || 0;
      e.flash = 0;
      e.active = true;
      const sprName = typeName === 'formation' ? 'fighter' : typeName;
      e.sprite = this.sprites[sprName] || this.sprites.fighter;
      e.w = e.sprite.width;
      e.h = e.sprite.height;
      this.count++;
      return e;
    }
    return null;
  }

  update(dt, eBullets, players) {
    let n = 0;
    for (const e of this.pool) {
      if (!e.active) continue;
      e.patternT += dt;
      e.flash = Math.max(0, e.flash - dt);

      e.y += e.speed * dt;
      if (e.zigAmp) {
        e.x = e.originX + Math.sin(e.patternT * e.zigFreq * Math.PI * 2) * e.zigAmp;
      }
      if (e.diveAmp) {
        e.x = e.originX + Math.sin(e.patternT * e.diveFreq * Math.PI * 2) * e.diveAmp;
        e.y += Math.sin(e.patternT * e.diveFreq * Math.PI) * e.speed * 0.4 * dt;
      }

      if (e.y > GAME_H + 60) { e.active = false; continue; }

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
      ctx.save();
      ctx.translate(Math.round(e.x), Math.round(e.y));
      ctx.scale(1, -1);
      ctx.drawImage(e.sprite, -e.w / 2, -e.h / 2);
      ctx.restore();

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

/* ════════════════════ Boss ════════════════════ */

export class Boss {
  constructor() {
    this.sprites = buildEnemySprites();
    this.sprite = this.sprites.boss;
    this.w = this.sprite.width;
    this.h = this.sprite.height;
    this.active = false;
    this.x = 0;
    this.y = 0;
    this.hp = 0;
    this.maxHp = 0;
    this.score = 0;
    this.hitW = BOSS.hitW;
    this.hitH = BOSS.hitH;
    this.flash = 0;
    this.phase = 1;
    this.fireTimer = 0;
    this.patternT = 0;
    this.entering = false;
    this.moveT = 0;
  }

  enter(stage) {
    this.active = true;
    this.entering = true;
    this.x = GAME_W / 2;
    this.y = -this.h;
    this.hp = BOSS.hp + (stage - 1) * BOSS.hpPerStage;
    this.maxHp = this.hp;
    this.score = BOSS.score + stage * 1000;
    this.phase = 1;
    this.fireTimer = 1.5;
    this.patternT = 0;
    this.moveT = 0;
    this.flash = 0;
  }

  update(dt, eBullets, players) {
    if (!this.active) return;
    this.patternT += dt;
    this.moveT += dt;
    this.flash = Math.max(0, this.flash - dt);

    // Entering
    if (this.entering) {
      this.y += BOSS.enterSpeed * dt;
      if (this.y >= BOSS.targetY) {
        this.y = BOSS.targetY;
        this.entering = false;
      }
      return;
    }

    // Phase check
    this.phase = this.hp <= this.maxHp * 0.5 ? 2 : 1;

    // Movement: slow lateral oscillation
    const moveAmp = this.phase === 2 ? 100 : 60;
    const moveFreq = this.phase === 2 ? 0.4 : 0.25;
    this.x = GAME_W / 2 + Math.sin(this.moveT * moveFreq * Math.PI * 2) * moveAmp;

    // Fire
    const rate = this.phase === 2 ? BOSS.fireRate2 : BOSS.fireRate1;
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer = rate;
      this._fire(eBullets, players);
    }
  }

  _fire(eBullets, players) {
    let tx = GAME_W / 2, ty = GAME_H;
    let bestDist = Infinity;
    for (const p of players) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d < bestDist) { bestDist = d; tx = p.x; ty = p.y; }
    }
    const baseAngle = Math.atan2(ty - this.y, tx - this.x);
    const spd = BOSS.bulletSpeed;
    const opts = { w: 8, h: 8, dmg: 1, color: '#ff6622', glow: '#ffaa44' };

    // Aimed pair
    eBullets.fire(this.x - 20, this.y + this.h * 0.3, Math.cos(baseAngle) * spd, Math.sin(baseAngle) * spd, opts);
    eBullets.fire(this.x + 20, this.y + this.h * 0.3, Math.cos(baseAngle) * spd, Math.sin(baseAngle) * spd, opts);

    // Fan pattern
    const fanCount = this.phase === 2 ? 7 : 5;
    const fanSpread = this.phase === 2 ? 0.9 : 0.7;
    for (let i = 0; i < fanCount; i++) {
      const off = (i / (fanCount - 1) - 0.5) * fanSpread;
      const a = Math.PI / 2 + off;
      eBullets.fire(this.x, this.y + this.h * 0.4,
        Math.cos(a) * spd * 0.9, Math.sin(a) * spd * 0.9,
        { w: 6, h: 6, dmg: 1, color: '#ff4444', glow: '#ff8888' });
    }

    // Phase 2: extra spiral burst
    if (this.phase === 2) {
      const spiral = this.patternT * 2;
      for (let i = 0; i < 4; i++) {
        const a = spiral + i * Math.PI / 2;
        eBullets.fire(this.x, this.y, Math.cos(a) * spd * 0.7, Math.sin(a) * spd * 0.7,
          { w: 6, h: 6, dmg: 1, color: '#ff22ff', glow: '#ff88ff' });
      }
    }
  }

  hit(dmg) {
    if (!this.active || this.entering) return false;
    this.hp -= dmg;
    this.flash = 0.06;
    if (this.hp <= 0) {
      this.hp = 0;
      this.active = false;
      return true;
    }
    return false;
  }

  draw(ctx) {
    if (!this.active) return;
    ctx.save();
    ctx.translate(Math.round(this.x), Math.round(this.y));
    ctx.scale(1, -1);
    ctx.drawImage(this.sprite, -this.w / 2, -this.h / 2);
    ctx.restore();

    if (this.flash > 0) {
      ctx.globalAlpha = this.flash * 8;
      ctx.globalCompositeOperation = 'lighter';
      ctx.save();
      ctx.translate(Math.round(this.x), Math.round(this.y));
      ctx.scale(1, -1);
      ctx.drawImage(this.sprite, -this.w / 2, -this.h / 2);
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
  }

  drawHpBar(ctx) {
    if (!this.active || this.entering) return;
    const bw = 200, bh = 8;
    const bx = (GAME_W - bw) / 2, by = 62;
    const f = Math.max(0, this.hp / this.maxHp);
    // Background
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    // Fill
    ctx.fillStyle = f > 0.5 ? '#44cc44' : (f > 0.25 ? '#ddaa22' : '#ff3333');
    ctx.fillRect(bx, by, bw * f, bh);
    // Border
    ctx.strokeStyle = '#aaa';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);
  }
}

/* ════════════════════ Stage Manager ════════════════════ */

/**
 * StageManager: controla oleadas scripted → boss → siguiente stage.
 * Reemplaza al WaveSpawner de Fase 3.
 */
export class StageManager {
  constructor(enemyPool, boss) {
    this.pool = enemyPool;
    this.boss = boss;
    this.stage = 1;
    this.time = 0;
    this.waveIndex = 0;
    this.waveTimer = 0;
    this.waves = [];
    this.state = 'banner';    // banner | waves | preBoss | boss | clear
    this.bannerT = 0;
    this.warningT = 0;
    this.clearT = 0;
    this._buildStage();
  }

  get stageNum() { return this.stage; }

  _buildStage() {
    const s = this.stage;
    const d = Math.min(s, 8);
    this.waves = [];
    const margin = ENEMY.spawnMargin;

    // Wave count scales with stage
    const waveCount = 5 + Math.floor(d * 1.5);
    for (let w = 0; w < waveCount; w++) {
      const delay = w === 0 ? 1.5 : (1.5 + Math.random() * 1.5 - d * 0.08);
      const r = Math.random();
      let fn;

      if (w < 2 || r < 0.3) {
        // Fighter line
        const count = 3 + Math.floor(d * 0.4);
        fn = () => {
          const gap = GAME_W / (count + 1);
          for (let i = 0; i < count; i++) this.pool.spawn('fighter', gap * (i + 1), -margin - i * 25);
        };
      } else if (r < 0.5) {
        // Formation V
        const count = 4 + Math.floor(d * 0.3);
        fn = () => {
          const cx = 100 + Math.random() * (GAME_W - 200);
          for (let i = 0; i < count; i++) {
            const off = (i - (count - 1) / 2) * 36;
            this.pool.spawn('formation', cx + off, -margin - Math.abs(off) * 0.6);
          }
        };
      } else if (r < 0.65) {
        // Bombers
        const count = Math.min(3, 1 + Math.floor(d / 2));
        fn = () => {
          for (let i = 0; i < count; i++) {
            this.pool.spawn('bomber', 80 + Math.random() * (GAME_W - 160), -margin - i * 70);
          }
        };
      } else if (r < 0.8 && s >= 2) {
        // Aces
        const count = 2 + Math.floor(d * 0.3);
        fn = () => {
          for (let i = 0; i < count; i++) {
            this.pool.spawn('ace', 60 + Math.random() * (GAME_W - 120), -margin - i * 50);
          }
        };
      } else if (s >= 3) {
        // Turrets + fighters
        fn = () => {
          this.pool.spawn('turret', GAME_W * 0.3, -margin);
          this.pool.spawn('turret', GAME_W * 0.7, -margin - 30);
          for (let i = 0; i < 3; i++) {
            this.pool.spawn('fighter', 60 + Math.random() * (GAME_W - 120), -margin - 60 - i * 30);
          }
        };
      } else {
        // Default: mixed fighters
        fn = () => {
          for (let i = 0; i < 4; i++) {
            this.pool.spawn('fighter', 60 + Math.random() * (GAME_W - 120), -margin - i * 30);
          }
        };
      }

      this.waves.push({ delay: Math.max(1, delay), spawn: fn });
    }
  }

  update(dt) {
    this.time += dt;

    switch (this.state) {
      case 'banner':
        this.bannerT += dt;
        if (this.bannerT >= 2.5) {
          this.state = 'waves';
          this.waveIndex = 0;
          this.waveTimer = this.waves[0] ? this.waves[0].delay : 1;
        }
        break;

      case 'waves':
        this.waveTimer -= dt;
        if (this.waveTimer <= 0 && this.waveIndex < this.waves.length) {
          this.waves[this.waveIndex].spawn();
          this.waveIndex++;
          if (this.waveIndex < this.waves.length) {
            this.waveTimer = this.waves[this.waveIndex].delay;
          } else {
            this.state = 'preBoss';
            this.warningT = 0;
          }
        }
        break;

      case 'preBoss':
        this.warningT += dt;
        if (this.warningT >= 3 && this.pool.count === 0) {
          this.state = 'boss';
          this.boss.enter(this.stage);
        }
        break;

      case 'boss':
        if (!this.boss.active) {
          this.state = 'clear';
          this.clearT = 0;
        }
        break;

      case 'clear':
        this.clearT += dt;
        if (this.clearT >= 3) {
          this.stage++;
          this.bannerT = 0;
          this.state = 'banner';
          this._buildStage();
        }
        break;
    }
  }

  drawBanner(ctx, r) {
    if (this.state === 'banner' && this.bannerT < 2.5) {
      const alpha = this.bannerT < 0.5 ? this.bannerT * 2
        : this.bannerT > 2 ? (2.5 - this.bannerT) * 2
        : 1;
      ctx.globalAlpha = alpha;
      r.text(`STAGE ${this.stage}`, GAME_W / 2, GAME_H / 2 - 20, { size: 32, align: 'center', color: '#ffd84a' });
      ctx.globalAlpha = 1;
    }

    if (this.state === 'preBoss' && this.warningT < 3) {
      const blink = Math.floor(this.warningT * 4) % 2 === 0;
      if (blink) {
        ctx.globalAlpha = 0.9;
        r.text('WARNING', GAME_W / 2, GAME_H / 2 - 20, { size: 28, align: 'center', color: '#ff3333' });
        ctx.globalAlpha = 1;
      }
    }

    if (this.state === 'clear' && this.clearT < 2) {
      const alpha = this.clearT < 0.5 ? this.clearT * 2
        : this.clearT > 1.5 ? (2 - this.clearT) * 2
        : 1;
      ctx.globalAlpha = alpha;
      r.text('STAGE CLEAR!', GAME_W / 2, GAME_H / 2 - 20, { size: 28, align: 'center', color: '#44ff88' });
      ctx.globalAlpha = 1;
    }
  }
}
