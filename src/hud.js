/**
 * HUD de combate: puntuaciones, HI-SCORE, vitalidad segmentada, loops,
 * nivel de arma, indicador de carga, barra del jefe, aviso de entrada del P2,
 * cuenta atrás de reaparición y avisos breves (toasts).
 *
 * Dos distribuciones sobre 480 px de ancho:
 *  - normal: etiquetas pequeñas encima de cada valor (tablet, PC);
 *  - compacta (`game.compact`, pantallas pequeñas): ningún texto por debajo de escala 2,
 *    etiqueta y valor en la misma línea y bloques más grandes, para que se lea en el móvil.
 * Con controles táctiles el bloque P2 se aparta del botón de pausa (arriba-derecha).
 */
import { GAME_W, GAME_H, CHARGE, LOOP } from './config.js';
import { drawText, measureText } from './ui.js';
import { store } from './storage.js';

const P_COLORS = ['#9be36b', '#f0b45a'];

/* Geometría de cada distribución (y en px internos) */
const NORMAL = {
  s1: 1, rowA: 15, labelY: 5, rowB: 33, rowC: 44, rowD: 55, stageY: 33,
  hp: { w: 9, h: 6, gap: 2 }, loop: { w: 7, gap: 2 }, weapon: { w: 8, h: 4, gap: 2 }, bossY: 48,
};
const COMPACT = {
  s1: 2, rowA: 4, rowB: 22, rowC: 37, stageY: 22,
  hp: { w: 12, h: 8, gap: 2 }, loop: { w: 10, gap: 2 }, weapon: { w: 10, h: 6, gap: 2 }, bossY: 58,
};

export class Hud {
  constructor() {
    this.t = 0;
    this.toastText = '';
    this.toastT = 0;
  }

  toast(text, secs = 1.4) { this.toastText = text; this.toastT = secs; }

  update(dt) {
    this.t += dt;
    if (this.toastT > 0) this.toastT -= dt;
  }

  get _blink() { return Math.floor(this.t * 4) % 2 === 0; }

  draw(ctx, game) {
    const { players } = game;
    const L = game.compact ? COMPACT : NORMAL;
    let best = store.hiScore;
    for (const p of players) if (p.score > best) best = p.score;
    const hi = String(best).padStart(7, '0');

    // ── Centro: HI-SCORE + stage ──
    if (game.compact) {
      const w = measureText('HI', 2) + 6 + measureText(hi, 2);
      const x = Math.round(GAME_W / 2 - w / 2);
      drawText(ctx, 'HI', x, L.rowA, { scale: 2, color: '#ff5a4a' });
      drawText(ctx, hi, x + measureText('HI', 2) + 6, L.rowA, { scale: 2, color: '#ffe066' });
    } else {
      drawText(ctx, 'HI-SCORE', GAME_W / 2, L.labelY, { color: '#ff5a4a', align: 'center' });
      drawText(ctx, hi, GAME_W / 2, L.rowA, { scale: 2, color: '#ffe066', align: 'center' });
    }
    drawText(ctx, `STAGE ${game.stage.stageNum}`, GAME_W / 2, L.stageY, { scale: L.s1, color: '#9fb0c2', align: 'center' });

    for (const p of players) this._drawPlayerBlock(ctx, game, p, L);
    this._drawChargeBars(ctx, players, L);
    this._drawBossBar(ctx, game.boss, L);

    for (const p of players) {
      if (p.state !== 'dead' || !game._hasLivingPartner(p.index)) continue;
      if (p.deadTimer > 0) this._drawRespawnTimer(ctx, p, L);
      else this._drawRespawnReady(ctx, p, L);
    }
  }

  /** Aviso breve (silencio, récords borrados…). Se dibuja en cualquier estado. */
  drawToast(ctx) {
    if (this.toastT <= 0) return;
    ctx.globalAlpha = Math.min(1, this.toastT * 3);
    drawText(ctx, this.toastText, GAME_W / 2, GAME_H - 34, { scale: 2, color: '#ffffff', align: 'center' });
    ctx.globalAlpha = 1;
  }

  _drawPlayerBlock(ctx, game, p, L) {
    const left = p.index === 0;
    const align = left ? 'left' : 'right';
    const touchPause = game.touch && game.touch.enabled;
    const ax = left ? (game.compact ? 6 : 8) : GAME_W - (touchPause ? 54 : game.compact ? 6 : 8);
    const col = P_COLORS[p.index];
    const tag = `${p.index + 1}P`;

    if (p.state === 'absent') {
      if (game.state !== 'play' || !game.canJoin(p.index) || game.bolts[p.index].active) return;
      if (this._blink) {
        const key = game.input.pads[p.index] ? 'BOTÓN A' : p.index === 0 ? 'ESPACIO' : 'ENTER';
        drawText(ctx, `${tag} PULSA`, ax, game.compact ? L.rowA : 8, { scale: L.s1, color: col, align });
        drawText(ctx, key, ax, game.compact ? L.rowB : 20, { scale: 2, color: '#ffffff', align });
      }
      return;
    }

    // ── Puntuación (+ etiqueta) ──
    const score = String(p.score).padStart(7, '0');
    if (game.compact) {
      const tagW = measureText(tag, 2) + 6;
      drawText(ctx, tag, ax, L.rowA, { scale: 2, color: col, align });
      drawText(ctx, score, left ? ax + tagW : ax - tagW, L.rowA, { scale: 2, color: '#ffffff', align });
    } else {
      drawText(ctx, tag, ax, L.labelY, { color: col, align });
      drawText(ctx, score, ax, L.rowA, { scale: 2, color: '#ffffff', align });
    }
    if (!p.alive) {
      drawText(ctx, p.state === 'gone' ? 'DERRIBADO' : 'CAÍDO', ax, L.rowB, { scale: L.s1, color: '#ff6a5a', align });
      return;
    }

    // ── Vitalidad: bloques segmentados (parpadean en rojo con 1 bloque) ──
    const { w: bw, h: bh, gap } = L.hp;
    const total = p.maxHp * (bw + gap) - gap;
    const vx = left ? ax : ax - total;
    const danger = p.hp <= 1;
    for (let i = 0; i < p.maxHp; i++) {
      const x = vx + i * (bw + gap);
      ctx.fillStyle = '#0a0f18';
      ctx.fillRect(x - 1, L.rowB - 1, bw + 2, bh + 2);
      if (i < p.hp) {
        ctx.fillStyle = danger ? (this._blink ? '#ff3b30' : '#7a1410') : '#57d14f';
        ctx.fillRect(x, L.rowB, bw, bh);
        ctx.fillStyle = danger ? '#ff9c94' : '#b9f5a8';
        ctx.fillRect(x, L.rowB, bw, 1);
      } else {
        ctx.fillStyle = '#26323e';
        ctx.fillRect(x, L.rowB, bw, bh);
      }
    }

    // ── Loops (L) y nivel de arma (W): en filas separadas (normal) o en una sola (compacta) ──
    const s = L.s1;
    const labW = measureText('L', s) + 4;
    const lw = L.loop.w, lgap = L.loop.gap;
    const lTotal = labW + Math.max(0, p.loopCharges * (lw + lgap) - lgap);
    const ww = L.weapon.w, wh = L.weapon.h, wgap = L.weapon.gap;
    const wTotal = labW + 4 * (ww + wgap) - wgap;
    const loopY = L.rowC;
    const wY = game.compact ? L.rowC : L.rowD;
    // x de inicio de cada grupo (anclado al borde del jugador)
    let lx, wx;
    if (game.compact) {
      // Hueco fijo para el máximo de loops: W no se desplaza al ganar o gastar cargas
      const lReserve = labW + LOOP.maxCharges * (lw + lgap) - lgap;
      const span = lReserve + 12 + wTotal;
      lx = left ? ax : ax - span;
      wx = lx + lReserve + 12;
    } else {
      lx = left ? ax : ax - lTotal;
      wx = left ? ax : ax - wTotal;
    }
    const pipY = loopY + Math.round((7 * s - lw) / 2);
    drawText(ctx, 'L', lx, loopY, { scale: s, color: '#7fc0ff' });
    for (let i = 0; i < p.loopCharges; i++) {
      const x = lx + labW + i * (lw + lgap);
      ctx.fillStyle = '#0a0f18';
      ctx.fillRect(x - 1, pipY - 1, lw + 2, lw + 2);
      ctx.fillStyle = '#3f8cff';
      ctx.fillRect(x, pipY, lw, lw);
      ctx.fillStyle = '#cfe6ff';
      const c = Math.max(1, Math.round(lw / 3));
      ctx.fillRect(x + c, pipY + c, lw - 2 * c, lw - 2 * c);
    }
    const wPipY = wY + Math.round((7 * s - wh) / 2);
    drawText(ctx, 'W', wx, wY, { scale: s, color: '#ffd84a' });
    for (let i = 0; i < 4; i++) {
      const x = wx + labW + i * (ww + wgap);
      ctx.fillStyle = '#0a0f18';
      ctx.fillRect(x - 1, wPipY - 1, ww + 2, wh + 2);
      ctx.fillStyle = i < p.weaponLevel ? (p.weaponLevel === 4 ? '#ffe066' : '#e0a020') : '#2d3440';
      ctx.fillRect(x, wPipY, ww, wh);
    }
  }

  /** Barra de carga bajo cada avión mientras se mantiene el disparo. */
  _drawChargeBars(ctx, players, L) {
    for (const p of players) {
      if (!p.alive || !p.charging) continue;
      const f = Math.min(1, (p.chargeT - CHARGE.threshold) / (CHARGE.time - CHARGE.threshold));
      const w = 32, h = L.s1 === 2 ? 6 : 4;
      const x = Math.round(p.x - w / 2), y = Math.round(p.y + 24);
      ctx.fillStyle = '#05080f';
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = f >= 1 ? (this._blink ? '#ffffff' : '#66ddff') : '#3aa8d8';
      ctx.fillRect(x, y, Math.round(w * f), h);
      if (f >= 1) drawText(ctx, 'MAX', p.x, y + h + 3, { scale: L.s1, color: '#aef0ff', align: 'center' });
    }
  }

  _drawBossBar(ctx, boss, L) {
    if (!boss.active || boss.entering) return;
    const bw = 220, bh = L.s1 === 2 ? 9 : 7;
    const bx = Math.round((GAME_W - bw) / 2), by = L.bossY;
    const f = Math.max(0, boss.hp / boss.maxHp);
    drawText(ctx, 'BOSS', bx - 6, by + Math.round((bh - 7 * L.s1) / 2), { scale: L.s1, color: '#ff5a4a', align: 'right' });
    ctx.fillStyle = '#05080f';
    ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    ctx.fillStyle = '#3a1010';
    ctx.fillRect(bx, by, bw, bh);
    const flash = boss.phase === 2 && this._blink;
    ctx.fillStyle = flash ? '#ffffff' : f > 0.5 ? '#ff9b2e' : f > 0.25 ? '#ff5a2a' : '#ff2a2a';
    ctx.fillRect(bx, by, Math.round(bw * f), bh);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(bx, by, Math.round(bw * f), 2);
    // Marcas de segmento cada 10%
    ctx.fillStyle = '#05080f';
    for (let i = 1; i < 10; i++) ctx.fillRect(bx + Math.round((bw * i) / 10), by, 1, bh);
  }

  _drawRespawnTimer(ctx, p, L) {
    const secs = Math.ceil(p.deadTimer);
    const cx = p.homeX, cy = GAME_H / 2 - 40 + p.index * 80;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(p.deadTimer * 8);
    drawText(ctx, String(secs), cx, cy - 18, { scale: 4, color: '#ff4444', align: 'center' });
    ctx.globalAlpha = 1;
    drawText(ctx, `${p.index + 1}P`, cx, cy + 16, { scale: L.s1, color: '#ffcc44', align: 'center' });
  }

  _drawRespawnReady(ctx, p, L) {
    if (!this._blink) return;
    const cx = p.homeX, cy = GAME_H / 2 - 40 + p.index * 80;
    drawText(ctx, 'PRESS START', cx, cy - 8, { scale: 2, color: '#44ff88', align: 'center' });
    drawText(ctx, `${p.index + 1}P`, cx, cy + 12, { scale: L.s1, color: '#ffcc44', align: 'center' });
  }
}
