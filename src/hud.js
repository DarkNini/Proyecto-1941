/**
 * HUD de combate: puntuaciones, HI-SCORE, vitalidad segmentada, loops,
 * nivel de arma, indicador de carga, barra del jefe, aviso de entrada del P2,
 * cuenta atrás de reaparición y avisos breves (toasts).
 *
 * Distribución (480 px): bloque P1 a la izquierda, HI-SCORE + stage al centro,
 * bloque P2 a la derecha. La franja superior ocupa ~64 px y deja libre la zona
 * de juego; el botón táctil de pausa (arriba-derecha) solo convive con el
 * bloque P2, que no existe en dispositivos solo táctiles.
 */
import { GAME_W, GAME_H, CHARGE } from './config.js';
import { drawText, measureText } from './ui.js';
import { store } from './storage.js';

const P_COLORS = ['#9be36b', '#f0b45a'];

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
    let best = store.hiScore;
    for (const p of players) if (p.score > best) best = p.score;

    // ── Centro: HI-SCORE + stage ──
    drawText(ctx, 'HI-SCORE', GAME_W / 2, 5, { color: '#ff5a4a', align: 'center' });
    drawText(ctx, String(best).padStart(7, '0'), GAME_W / 2, 15, { scale: 2, color: '#ffe066', align: 'center' });
    drawText(ctx, `STAGE ${game.stage.stageNum}`, GAME_W / 2, 33, { color: '#9fb0c2', align: 'center' });

    for (const p of players) this._drawPlayerBlock(ctx, game, p);
    this._drawChargeBars(ctx, players);
    this._drawBossBar(ctx, game.boss);

    for (const p of players) {
      if (p.state !== 'dead' || !game._hasLivingPartner(p.index)) continue;
      if (p.deadTimer > 0) this._drawRespawnTimer(ctx, p);
      else this._drawRespawnReady(ctx, p);
    }
  }

  /** Aviso breve (silencio, récords borrados…). Se dibuja en cualquier estado. */
  drawToast(ctx) {
    if (this.toastT <= 0) return;
    ctx.globalAlpha = Math.min(1, this.toastT * 3);
    drawText(ctx, this.toastText, GAME_W / 2, GAME_H - 34, { scale: 2, color: '#ffffff', align: 'center' });
    ctx.globalAlpha = 1;
  }

  _drawPlayerBlock(ctx, game, p) {
    const left = p.index === 0;
    const align = left ? 'left' : 'right';
    const ax = left ? 8 : GAME_W - 8;
    const col = P_COLORS[p.index];

    if (p.state === 'absent') {
      if (game.state !== 'play' || !game.canJoin(p.index) || game.bolts[p.index].active) return;
      if (this._blink) {
        drawText(ctx, `${p.index + 1}P PULSA`, ax, 8, { color: col, align });
        const key = game.input.pads[p.index] ? 'BOTÓN A' : p.index === 0 ? 'ESPACIO' : 'ENTER';
        drawText(ctx, key, ax, 20, { scale: 2, color: '#ffffff', align });
      }
      return;
    }

    drawText(ctx, `${p.index + 1}P`, ax, 5, { color: col, align });
    drawText(ctx, String(p.score).padStart(7, '0'), ax, 15, { scale: 2, color: '#ffffff', align });
    if (!p.alive) {
      drawText(ctx, p.state === 'gone' ? 'DERRIBADO' : 'CAÍDO', ax, 34, { color: '#ff6a5a', align });
      return;
    }

    // ── Vitalidad: bloques segmentados (parpadean en rojo con 1 bloque) ──
    const bw = 9, bh = 6, gap = 2;
    const total = p.maxHp * (bw + gap) - gap;
    const vx = left ? ax : ax - total;
    const danger = p.hp <= 1;
    for (let i = 0; i < p.maxHp; i++) {
      const x = vx + i * (bw + gap);
      ctx.fillStyle = '#0a0f18';
      ctx.fillRect(x - 1, 33, bw + 2, bh + 2);
      if (i < p.hp) {
        ctx.fillStyle = danger ? (this._blink ? '#ff3b30' : '#7a1410') : '#57d14f';
        ctx.fillRect(x, 34, bw, bh);
        ctx.fillStyle = danger ? '#ff9c94' : '#b9f5a8';
        ctx.fillRect(x, 34, bw, 1);
      } else {
        ctx.fillStyle = '#26323e';
        ctx.fillRect(x, 34, bw, bh);
      }
    }

    // ── Loops (Mega Crash) ──
    const lw = 7, lgap = 2;
    const lTotal = Math.max(1, p.loopCharges) * (lw + lgap) - lgap;
    let lx = left ? ax : ax - lTotal;
    drawText(ctx, 'L', left ? ax : ax - lTotal - 10, 44, { color: '#7fc0ff', align: 'left' });
    if (left) lx += 10;
    for (let i = 0; i < p.loopCharges; i++) {
      const x = lx + i * (lw + lgap);
      ctx.fillStyle = '#0a0f18';
      ctx.fillRect(x - 1, 43, lw + 2, lw + 2);
      ctx.fillStyle = '#3f8cff';
      ctx.fillRect(x, 44, lw, lw);
      ctx.fillStyle = '#cfe6ff';
      ctx.fillRect(x + 2, 46, 3, 3);
    }

    // ── Nivel de arma: 4 pips ──
    const ww = 8, wgap = 2, wTotal = 4 * (ww + wgap) - wgap;
    const labelW = measureText('W', 1) + 3;
    const wx = left ? ax + labelW : ax - wTotal;
    drawText(ctx, 'W', left ? ax : wx - labelW, 55, { color: '#ffd84a', align: 'left' });
    for (let i = 0; i < 4; i++) {
      const x = wx + i * (ww + wgap);
      ctx.fillStyle = '#0a0f18';
      ctx.fillRect(x - 1, 55, ww + 2, 6);
      ctx.fillStyle = i < p.weaponLevel ? (p.weaponLevel === 4 ? '#ffe066' : '#e0a020') : '#2d3440';
      ctx.fillRect(x, 56, ww, 4);
    }
  }

  /** Barra de carga bajo cada avión mientras se mantiene el disparo. */
  _drawChargeBars(ctx, players) {
    for (const p of players) {
      if (!p.alive || !p.charging) continue;
      const f = Math.min(1, (p.chargeT - CHARGE.threshold) / (CHARGE.time - CHARGE.threshold));
      const w = 32, h = 4;
      const x = Math.round(p.x - w / 2), y = Math.round(p.y + 24);
      ctx.fillStyle = '#05080f';
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = f >= 1 ? (this._blink ? '#ffffff' : '#66ddff') : '#3aa8d8';
      ctx.fillRect(x, y, Math.round(w * f), h);
      if (f >= 1) drawText(ctx, 'MAX', p.x, y + 7, { color: '#aef0ff', align: 'center' });
    }
  }

  _drawBossBar(ctx, boss) {
    if (!boss.active || boss.entering) return;
    const bw = 220, bh = 7;
    const bx = Math.round((GAME_W - bw) / 2), by = 48;
    const f = Math.max(0, boss.hp / boss.maxHp);
    drawText(ctx, 'BOSS', bx - 4, by, { color: '#ff5a4a', align: 'right' });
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

  _drawRespawnTimer(ctx, p) {
    const secs = Math.ceil(p.deadTimer);
    const cx = p.homeX, cy = GAME_H / 2 - 40 + p.index * 80;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(p.deadTimer * 8);
    drawText(ctx, String(secs), cx, cy - 16, { scale: 4, color: '#ff4444', align: 'center' });
    ctx.globalAlpha = 1;
    drawText(ctx, `${p.index + 1}P`, cx, cy + 18, { color: '#ffcc44', align: 'center' });
  }

  _drawRespawnReady(ctx, p) {
    if (!this._blink) return;
    const cx = p.homeX, cy = GAME_H / 2 - 40 + p.index * 80;
    drawText(ctx, 'PRESS START', cx, cy - 8, { scale: 2, color: '#44ff88', align: 'center' });
    drawText(ctx, `${p.index + 1}P`, cx, cy + 12, { color: '#ffcc44', align: 'center' });
  }
}
