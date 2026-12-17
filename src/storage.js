/**
 * Persistencia en LocalStorage: ajustes, tabla de récords (top 10 con iniciales)
 * y estadísticas. Los datos leídos se validan (pueden estar corruptos o editados);
 * si LocalStorage no está disponible (modo privado) el juego sigue en memoria.
 */

const KEY = 'talonSquadron.v1';
export const TABLE_SIZE = 10;
export const NAME_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.!-';

const DEFAULT_SCORES = [
  ['TLN', 50000, 5], ['ACE', 40000, 4], ['SKY', 30000, 3], ['RAY', 25000, 3], ['VOX', 20000, 2],
  ['JET', 15000, 2], ['ZAP', 10000, 2], ['OWL', 7500, 1], ['FOX', 5000, 1], ['BIT', 2500, 1],
];

const DEFAULT_SETTINGS = {
  master: 0.8, music: 0.7, sfx: 0.8,
  musicOn: true, sfxOn: true, muted: false,
  touchOpacity: 0.55, btnScale: 1,
  remote: 'auto',            // modo mando a distancia: 'auto' (detectar TV) | 'on' | 'off'
  lastName: ['AAA', 'AAA'],
};

const DEFAULT_STATS = { games: 0, kills: 0, bosses: 0, bestStage: 0, playTime: 0 };

const num = (v, min, max, def) => (typeof v === 'number' && isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
const bool = (v, def) => (typeof v === 'boolean' ? v : def);

export function cleanName(n) {
  const s = String(n || '').toUpperCase().split('').filter((ch) => NAME_CHARS.includes(ch)).join('').slice(0, 3);
  return s.padEnd(3, 'A');
}

function defaultScores() {
  return DEFAULT_SCORES.map(([name, score, stage]) => ({ name, score, stage }));
}

function sanitize(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const s = d.settings || {};
  const settings = {
    master: num(s.master, 0, 1, DEFAULT_SETTINGS.master),
    music: num(s.music, 0, 1, DEFAULT_SETTINGS.music),
    sfx: num(s.sfx, 0, 1, DEFAULT_SETTINGS.sfx),
    musicOn: bool(s.musicOn, true),
    sfxOn: bool(s.sfxOn, true),
    muted: bool(s.muted, false),
    touchOpacity: num(s.touchOpacity, 0.2, 1, DEFAULT_SETTINGS.touchOpacity),
    btnScale: num(s.btnScale, 0.8, 1.2, 1),
    remote: ['auto', 'on', 'off'].includes(s.remote) ? s.remote : 'auto',
    lastName: Array.isArray(s.lastName) ? [cleanName(s.lastName[0]), cleanName(s.lastName[1])] : ['AAA', 'AAA'],
  };

  let scores = Array.isArray(d.scores) ? d.scores
    .filter((e) => e && typeof e === 'object')
    .map((e) => ({ name: cleanName(e.name), score: Math.floor(num(e.score, 0, 99999999, 0)), stage: Math.floor(num(e.stage, 1, 999, 1)) }))
    .filter((e) => e.score > 0)
    : [];
  if (!scores.length) scores = defaultScores();
  scores.sort((a, b) => b.score - a.score);
  scores = scores.slice(0, TABLE_SIZE);

  const st = d.stats || {};
  const stats = {
    games: Math.floor(num(st.games, 0, 1e9, 0)),
    kills: Math.floor(num(st.kills, 0, 1e12, 0)),
    bosses: Math.floor(num(st.bosses, 0, 1e9, 0)),
    bestStage: Math.floor(num(st.bestStage, 0, 999, 0)),
    playTime: num(st.playTime, 0, 1e12, 0),
  };
  return { settings, scores, stats };
}

class Store {
  constructor() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* sin datos o corruptos */ }
    this.data = sanitize(raw);
  }

  get settings() { return this.data.settings; }
  get scores() { return this.data.scores; }
  get stats() { return this.data.stats; }
  get hiScore() { return this.data.scores.length ? this.data.scores[0].score : 0; }

  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* cuota o modo privado */ }
  }

  /** true si la puntuación entra en la tabla. */
  qualifies(score) {
    if (score <= 0) return false;
    const t = this.data.scores;
    return t.length < TABLE_SIZE || score > t[t.length - 1].score;
  }

  /** Inserta un récord y devuelve su posición (0 = primero) o -1. */
  addScore(name, score, stage) {
    if (!this.qualifies(score)) return -1;
    const t = this.data.scores;
    const entry = { name: cleanName(name), score: Math.floor(score), stage: Math.max(1, Math.floor(stage)) };
    let i = t.findIndex((e) => score > e.score);
    if (i < 0) i = t.length;
    t.splice(i, 0, entry);
    if (t.length > TABLE_SIZE) t.length = TABLE_SIZE;
    this.save();
    return i;
  }

  /** Acumula las estadísticas de una partida terminada. */
  recordRun({ kills, bosses, stage, time }) {
    const s = this.data.stats;
    s.games++;
    s.kills += kills;
    s.bosses += bosses;
    s.bestStage = Math.max(s.bestStage, stage);
    s.playTime += time;
    this.save();
  }

  resetRecords() {
    this.data.scores = defaultScores();
    this.data.stats = { ...DEFAULT_STATS };
    this.save();
  }
}

export const store = new Store();
