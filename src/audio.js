/**
 * Audio: Web Audio API — sonidos sintetizados y música procedural.
 * Sin archivos de audio externos. Se inicializa tras la primera interacción del usuario.
 */

let ctx = null;
let masterGain = null;
let sfxGain = null;
let musicGain = null;
let noiseBuf = null;
let _unlocked = false;
let _settings = { master: 0.8, music: 0.7, sfx: 0.8, musicOn: true, sfxOn: true, muted: false };

const SFX_BASE = 0.6;
const MUSIC_BASE = 0.3;

function ensureCtx() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = ctx.createGain();
    masterGain.connect(ctx.destination);
    sfxGain = ctx.createGain();
    sfxGain.connect(masterGain);
    musicGain = ctx.createGain();
    musicGain.connect(masterGain);
    // Un segundo de ruido blanco compartido: cada efecto reproduce un tramo aleatorio
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    _applyGains();
    return true;
  } catch { return false; }
}

/**
 * Crea/reanuda el AudioContext. Debe llamarse DENTRO de un manejador de gesto
 * del usuario (pointerup, touchend, keydown): iOS Safari solo desbloquea el
 * audio ahí, no desde requestAnimationFrame. Es idempotente.
 */
export function unlock() {
  if (!ensureCtx()) return;
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(() => {});
  if (!_unlocked) {
    _unlocked = true;
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, 22050);
    src.connect(ctx.destination);
    src.start(0);
  }
  _kickMusic();
}

function _applyGains() {
  if (!ctx) return;
  const s = _settings;
  masterGain.gain.value = s.muted ? 0 : s.master;
  sfxGain.gain.value = s.sfxOn ? SFX_BASE * s.sfx : 0;
  musicGain.gain.value = s.musicOn ? MUSIC_BASE * s.music : 0;
}

/** Aplica los ajustes de volumen (storage.settings). */
export function applySettings(s) {
  _settings = s;
  _applyGains();
}

function sfxEnabled() { return ctx !== null && _settings.sfxOn && !_settings.muted; }
function musicEnabled() { return ctx !== null && _settings.musicOn && !_settings.muted; }

function now() { return ctx ? ctx.currentTime : 0; }

function osc(type, freq, start, dur, gainVal, dest) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(gainVal, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  o.connect(g);
  g.connect(dest || sfxGain);
  o.start(start);
  o.stop(start + dur + 0.02);
}

function noiseSource(start, dur) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.start(start, Math.random() * Math.max(0, 1 - dur - 0.03));
  src.stop(start + dur + 0.02);
  return src;
}

function noise(start, dur, gainVal, dest) {
  if (!ctx) return;
  const src = noiseSource(start, dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainVal, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  src.connect(g);
  g.connect(dest || sfxGain);
}

function filteredNoise(start, dur, gainVal, freq, type = 'lowpass', dest) {
  if (!ctx) return;
  const src = noiseSource(start, dur);
  const filt = ctx.createBiquadFilter();
  filt.type = type;
  filt.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainVal, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  src.connect(filt);
  filt.connect(g);
  g.connect(dest || sfxGain);
}

/* ═══════════════════════ SFX ═══════════════════════ */

let _lastChargeT = 0;

export function sfxShoot() {
  if (!sfxEnabled()) return;
  const t = now();
  noise(t, 0.06, 0.15);
  osc('square', 880, t, 0.05, 0.08);
}

export function sfxEnemyShoot() {
  if (!sfxEnabled()) return;
  const t = now();
  osc('sawtooth', 320, t, 0.08, 0.06);
  noise(t, 0.04, 0.06);
}

export function sfxChargeLoop(chargeT, threshold, fullTime) {
  if (!sfxEnabled()) return;
  const t = now();
  if (t - _lastChargeT < 0.07) return;
  _lastChargeT = t;
  const f = Math.min(1, (chargeT - threshold) / (fullTime - threshold));
  osc('sine', 300 + f * 500, t, 0.08, 0.04 + f * 0.06);
}

export function sfxChargeRelease(full) {
  if (!sfxEnabled()) return;
  const t = now();
  osc('sawtooth', full ? 600 : 440, t, 0.15, 0.2);
  osc('sine', full ? 900 : 660, t, 0.1, 0.12);
  noise(t, 0.1, 0.1);
}

export function sfxHit() {
  if (!sfxEnabled()) return;
  const t = now();
  noise(t, 0.05, 0.12);
  osc('square', 220, t, 0.04, 0.08);
}

export function sfxExplosionSmall() {
  if (!sfxEnabled()) return;
  const t = now();
  filteredNoise(t, 0.25, 0.25, 600, 'lowpass');
  osc('sine', 120, t, 0.15, 0.15);
  const o2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  o2.type = 'sine';
  o2.frequency.setValueAtTime(150, t);
  o2.frequency.exponentialRampToValueAtTime(40, t + 0.2);
  g2.gain.setValueAtTime(0.15, t);
  g2.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  o2.connect(g2);
  g2.connect(sfxGain);
  o2.start(t);
  o2.stop(t + 0.3);
}

export function sfxExplosionBig() {
  if (!sfxEnabled()) return;
  const t = now();
  filteredNoise(t, 0.5, 0.35, 400, 'lowpass');
  filteredNoise(t + 0.05, 0.3, 0.2, 800, 'lowpass');
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(200, t);
  o.frequency.exponentialRampToValueAtTime(30, t + 0.5);
  g.gain.setValueAtTime(0.2, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  o.connect(g);
  g.connect(sfxGain);
  o.start(t);
  o.stop(t + 0.55);
}

export function sfxPlayerHit() {
  if (!sfxEnabled()) return;
  const t = now();
  filteredNoise(t, 0.15, 0.2, 1200, 'lowpass');
  osc('square', 180, t, 0.12, 0.12);
  osc('sawtooth', 90, t + 0.05, 0.1, 0.1);
}

export function sfxPlayerDeath() {
  if (!sfxEnabled()) return;
  const t = now();
  filteredNoise(t, 0.6, 0.35, 500, 'lowpass');
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(300, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.6);
  g.gain.setValueAtTime(0.2, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
  o.connect(g);
  g.connect(sfxGain);
  o.start(t);
  o.stop(t + 0.65);
}

export function sfxPowerup() {
  if (!sfxEnabled()) return;
  const t = now();
  osc('sine', 523, t, 0.08, 0.15);
  osc('sine', 659, t + 0.06, 0.08, 0.15);
  osc('sine', 784, t + 0.12, 0.1, 0.15);
  osc('triangle', 1047, t + 0.18, 0.15, 0.1);
}

export function sfxLoop() {
  if (!sfxEnabled()) return;
  const t = now();
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(400, t);
  o.frequency.linearRampToValueAtTime(1200, t + 0.15);
  o.frequency.linearRampToValueAtTime(600, t + 0.35);
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  o.connect(g);
  g.connect(sfxGain);
  o.start(t);
  o.stop(t + 0.45);
  noise(t, 0.2, 0.08);
}

export function sfxLightning() {
  if (!sfxEnabled()) return;
  const t = now();
  filteredNoise(t, 0.08, 0.3, 4000, 'highpass');
  filteredNoise(t + 0.03, 0.4, 0.3, 300, 'lowpass');
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(80, t);
  o.frequency.exponentialRampToValueAtTime(30, t + 0.4);
  g.gain.setValueAtTime(0.15, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  o.connect(g);
  g.connect(sfxGain);
  o.start(t);
  o.stop(t + 0.5);
}

export function sfxBossWarning() {
  if (!sfxEnabled()) return;
  const t = now();
  for (let i = 0; i < 3; i++) {
    osc('square', 440, t + i * 0.3, 0.12, 0.12);
    osc('square', 220, t + i * 0.3, 0.12, 0.08);
  }
}

export function sfxBossDeath() {
  if (!sfxEnabled()) return;
  const t = now();
  for (let i = 0; i < 4; i++) {
    const off = i * 0.15;
    filteredNoise(t + off, 0.5, 0.3, 300 + i * 100, 'lowpass');
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(180 - i * 20, t + off);
    o.frequency.exponentialRampToValueAtTime(25, t + off + 0.5);
    g.gain.setValueAtTime(0.18, t + off);
    g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.5);
    o.connect(g);
    g.connect(sfxGain);
    o.start(t + off);
    o.stop(t + off + 0.55);
  }
}

export function sfxGameOver() {
  if (!sfxEnabled()) return;
  const t = now();
  const notes = [392, 330, 262, 196];
  for (let i = 0; i < notes.length; i++) {
    osc('triangle', notes[i], t + i * 0.25, 0.3, 0.12);
    osc('sawtooth', notes[i] * 0.5, t + i * 0.25, 0.3, 0.06);
  }
}

export function sfxStageClear() {
  if (!sfxEnabled()) return;
  const t = now();
  const notes = [523, 659, 784, 1047];
  for (let i = 0; i < notes.length; i++) {
    osc('triangle', notes[i], t + i * 0.12, 0.2, 0.12);
  }
}

export function sfxBossHit() {
  if (!sfxEnabled()) return;
  const t = now();
  noise(t, 0.06, 0.15);
  osc('square', 150, t, 0.06, 0.1);
}

/** Alarma de vitalidad baja: doble pitido agudo. */
export function sfxLowHp() {
  if (!sfxEnabled()) return;
  const t = now();
  osc('square', 988, t, 0.07, 0.06);
  osc('square', 988, t + 0.12, 0.07, 0.06);
}

export function sfxMenuMove() {
  if (!sfxEnabled()) return;
  const t = now();
  osc('square', 660, t, 0.04, 0.06);
}

export function sfxMenuSelect() {
  if (!sfxEnabled()) return;
  const t = now();
  osc('square', 784, t, 0.06, 0.07);
  osc('square', 1175, t + 0.06, 0.09, 0.07);
}

export function sfxMenuBack() {
  if (!sfxEnabled()) return;
  const t = now();
  osc('square', 523, t, 0.06, 0.06);
  osc('square', 349, t + 0.06, 0.08, 0.06);
}

/** Pitido de la cuenta atrás al reanudar (final = nota más aguda). */
export function sfxCountdown(final) {
  if (!sfxEnabled()) return;
  const t = now();
  osc('triangle', final ? 1047 : 523, t, final ? 0.25 : 0.12, 0.12);
}

/* ═══════════════════════ MUSIC ═══════════════════════ */

let _musicPlaying = false;
let _musicPaused = false;
let _musicTimer = null;
let _musicBeat = 0;

const BASS_NOTES = [
  [65, 65, 82, 82, 73, 73, 87, 87],
  [65, 65, 87, 87, 82, 82, 73, 73],
];
const MELODY_NOTES = [
  [262, 330, 392, 440, 392, 330, 262, 0],
  [294, 370, 440, 494, 440, 370, 294, 0],
  [330, 392, 494, 523, 494, 392, 330, 0],
  [262, 294, 330, 392, 440, 392, 330, 262],
];

function playMusicBeat() {
  if (!ctx || !_musicPlaying) return;
  _musicTimer = setTimeout(playMusicBeat, 150);
  if (!musicEnabled()) { _musicBeat++; return; }
  const t = now();
  const bar = Math.floor(_musicBeat / 8) % BASS_NOTES.length;
  const step = _musicBeat % 8;

  const bassFreq = BASS_NOTES[bar][step];
  osc('sawtooth', bassFreq, t, 0.12, 0.06, musicGain);
  osc('square', bassFreq * 2, t, 0.08, 0.03, musicGain);

  if (step % 2 === 0) {
    const melBar = Math.floor(_musicBeat / 8) % MELODY_NOTES.length;
    const melNote = MELODY_NOTES[melBar][step / 2];
    if (melNote > 0) {
      osc('triangle', melNote, t, 0.18, 0.04, musicGain);
      osc('sine', melNote * 2, t + 0.02, 0.1, 0.02, musicGain);
    }
  }

  if (step === 0 || step === 4) {
    filteredNoise(t, 0.04, 0.05, 8000, 'highpass', musicGain);
  }
  if (step % 2 === 0) {
    filteredNoise(t, 0.03, 0.03, 6000, 'highpass', musicGain);
  }

  _musicBeat++;
}

/** Arranca el secuenciador si procede. Sin AudioContext (aún no hubo gesto) queda en espera. */
function _kickMusic() {
  if (ctx && _musicPlaying && !_musicPaused && _musicTimer === null) playMusicBeat();
}

export function startMusic() {
  if (_musicPlaying) return;
  _musicPlaying = true;
  _musicPaused = false;
  _musicBeat = 0;
  _kickMusic();
}

export function stopMusic() {
  _musicPlaying = false;
  if (_musicTimer !== null) { clearTimeout(_musicTimer); _musicTimer = null; }
}

export function pauseMusic() {
  _musicPaused = true;
  if (_musicTimer !== null) { clearTimeout(_musicTimer); _musicTimer = null; }
}

export function resumeMusic() {
  _musicPaused = false;
  _kickMusic();
}
