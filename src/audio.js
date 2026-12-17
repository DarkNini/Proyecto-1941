/**
 * Audio: Web Audio API — sonidos sintetizados y música procedural.
 * Sin archivos de audio externos. Se inicializa tras la primera interacción del usuario.
 */

let ctx = null;
let masterGain = null;
let sfxGain = null;
let musicGain = null;
let _ready = false;

function ensureCtx() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = ctx.createGain();
    masterGain.gain.value = 1;
    masterGain.connect(ctx.destination);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.6;
    sfxGain.connect(masterGain);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.25;
    musicGain.connect(masterGain);
    _ready = true;
    return true;
  } catch { return false; }
}

export function initAudio() {
  if (!ensureCtx()) return;
  if (ctx.state === 'suspended') ctx.resume();
}

export function isReady() { return _ready; }

export function setMasterVolume(v) { if (masterGain) masterGain.gain.value = v; }
export function setSfxVolume(v) { if (sfxGain) sfxGain.gain.value = v; }
export function setMusicVolume(v) { if (musicGain) musicGain.gain.value = v; }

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

function noise(start, dur, gainVal, dest) {
  if (!ctx) return;
  const len = Math.ceil(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainVal, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  src.connect(g);
  g.connect(dest || sfxGain);
  src.start(start);
  src.stop(start + dur + 0.02);
}

function filteredNoise(start, dur, gainVal, freq, type = 'lowpass', dest) {
  if (!ctx) return;
  const len = Math.ceil(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filt = ctx.createBiquadFilter();
  filt.type = type;
  filt.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainVal, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  src.connect(filt);
  filt.connect(g);
  g.connect(dest || sfxGain);
  src.start(start);
  src.stop(start + dur + 0.02);
}

/* ═══════════════════════ SFX ═══════════════════════ */

export function sfxShoot() {
  if (!ctx) return;
  const t = now();
  noise(t, 0.06, 0.15);
  osc('square', 880, t, 0.05, 0.08);
}

export function sfxEnemyShoot() {
  if (!ctx) return;
  const t = now();
  osc('sawtooth', 320, t, 0.08, 0.06);
  noise(t, 0.04, 0.06);
}

export function sfxChargeLoop(chargeT, threshold, fullTime) {
  if (!ctx) return;
  const t = now();
  const f = Math.min(1, (chargeT - threshold) / (fullTime - threshold));
  osc('sine', 300 + f * 500, t, 0.08, 0.04 + f * 0.06);
}

export function sfxChargeRelease(full) {
  if (!ctx) return;
  const t = now();
  osc('sawtooth', full ? 600 : 440, t, 0.15, 0.2);
  osc('sine', full ? 900 : 660, t, 0.1, 0.12);
  noise(t, 0.1, 0.1);
}

export function sfxHit() {
  if (!ctx) return;
  const t = now();
  noise(t, 0.05, 0.12);
  osc('square', 220, t, 0.04, 0.08);
}

export function sfxExplosionSmall() {
  if (!ctx) return;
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
  if (!ctx) return;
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
  if (!ctx) return;
  const t = now();
  filteredNoise(t, 0.15, 0.2, 1200, 'lowpass');
  osc('square', 180, t, 0.12, 0.12);
  osc('sawtooth', 90, t + 0.05, 0.1, 0.1);
}

export function sfxPlayerDeath() {
  if (!ctx) return;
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
  if (!ctx) return;
  const t = now();
  osc('sine', 523, t, 0.08, 0.15);
  osc('sine', 659, t + 0.06, 0.08, 0.15);
  osc('sine', 784, t + 0.12, 0.1, 0.15);
  osc('triangle', 1047, t + 0.18, 0.15, 0.1);
}

export function sfxLoop() {
  if (!ctx) return;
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
  if (!ctx) return;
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
  if (!ctx) return;
  const t = now();
  for (let i = 0; i < 3; i++) {
    osc('square', 440, t + i * 0.3, 0.12, 0.12);
    osc('square', 220, t + i * 0.3, 0.12, 0.08);
  }
}

export function sfxBossDeath() {
  if (!ctx) return;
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
  if (!ctx) return;
  const t = now();
  const notes = [392, 330, 262, 196];
  for (let i = 0; i < notes.length; i++) {
    osc('triangle', notes[i], t + i * 0.25, 0.3, 0.12);
    osc('sawtooth', notes[i] * 0.5, t + i * 0.25, 0.3, 0.06);
  }
}

export function sfxStageClear() {
  if (!ctx) return;
  const t = now();
  const notes = [523, 659, 784, 1047];
  for (let i = 0; i < notes.length; i++) {
    osc('triangle', notes[i], t + i * 0.12, 0.2, 0.12);
  }
}

export function sfxBossHit() {
  if (!ctx) return;
  const t = now();
  noise(t, 0.06, 0.15);
  osc('square', 150, t, 0.06, 0.1);
}

/* ═══════════════════════ MUSIC ═══════════════════════ */

let _musicPlaying = false;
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
  _musicTimer = setTimeout(playMusicBeat, 150);
}

export function startMusic() {
  if (_musicPlaying) return;
  if (!ensureCtx()) return;
  _musicPlaying = true;
  _musicBeat = 0;
  playMusicBeat();
}

export function stopMusic() {
  _musicPlaying = false;
  if (_musicTimer !== null) { clearTimeout(_musicTimer); _musicTimer = null; }
}

export function pauseMusic() {
  if (_musicTimer !== null) { clearTimeout(_musicTimer); _musicTimer = null; }
}

export function resumeMusic() {
  if (_musicPlaying && _musicTimer === null) playMusicBeat();
}
