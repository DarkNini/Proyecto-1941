/**
 * Service Worker de TALON SQUADRON: precarga todo el juego para jugar sin conexión.
 *
 * - Producción: cache-first (arranque instantáneo y offline).
 * - localhost / 127.0.0.1: network-first (en desarrollo se ve siempre el código nuevo;
 *   sin servidor, se usa la caché).
 *
 * IMPORTANTE: al publicar cambios, sube VERSION. Al añadir un archivo, inclúyelo en ASSETS
 * (`node tools/check-sw.mjs` verifica que no falte ninguno).
 */
const VERSION = '1.0.0';
const CACHE = `talon-squadron-${VERSION}`;
const DEV = ['localhost', '127.0.0.1'].includes(self.location.hostname);

const ASSETS = [
  './',
  './index.html',
  './style.css',
  './manifest.json',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon-32.png',
  './src/audio.js',
  './src/background.js',
  './src/collisions.js',
  './src/config.js',
  './src/enemy.js',
  './src/game.js',
  './src/hud.js',
  './src/input.js',
  './src/lightning.js',
  './src/main.js',
  './src/menu.js',
  './src/particles.js',
  './src/player.js',
  './src/powerups.js',
  './src/projectiles.js',
  './src/pwa.js',
  './src/renderer.js',
  './src/sprites.js',
  './src/storage.js',
  './src/touchControls.js',
  './src/ui.js',
  './src/utils.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // cache: 'reload' evita copiar versiones viejas de la caché HTTP del navegador
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      // Los módulos ya cargados siguen en memoria: activar al momento es seguro;
      // la versión nueva completa se usa al recargar.
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k.startsWith('talon-squadron-') && k !== CACHE)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Las navegaciones (con cualquier ?query) se sirven con index.html. */
function cacheKey(request) {
  return request.mode === 'navigate' ? './index.html' : request;
}

async function cacheFirst(request) {
  const hit = await caches.match(cacheKey(request), { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type === 'basic') (await caches.open(CACHE)).put(request, res.clone());
  return res;
}

async function networkFirst(request) {
  try {
    const res = await fetch(request);
    if (res.ok && res.type === 'basic') (await caches.open(CACHE)).put(cacheKey(request), res.clone());
    return res;
  } catch {
    const hit = await caches.match(cacheKey(request), { ignoreSearch: true });
    if (hit) return hit;
    throw new Error('Sin conexión y sin copia en caché');
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(DEV ? networkFirst(request) : cacheFirst(request));
});
