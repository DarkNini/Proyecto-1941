/**
 * PWA: registro del Service Worker, instalación y bloqueo de pantalla activa.
 *
 * Instalación según plataforma (no es idéntica en todos los navegadores):
 *  - Chromium (Android, escritorio): evento `beforeinstallprompt` → diálogo nativo.
 *  - Safari iOS/iPadOS: no hay API; se muestran instrucciones (Compartir → Añadir a inicio).
 *  - Otros (Firefox…): sin opción en el menú; el navegador ofrece la suya si la tiene.
 */

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });
window.addEventListener('appinstalled', () => { deferredPrompt = null; });

export function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
}

function isIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** 'prompt' (diálogo nativo), 'ios' (instrucciones) o null (ya instalada / no disponible). */
export function installMode() {
  if (isStandalone()) return null;
  if (deferredPrompt) return 'prompt';
  if (isIOS()) return 'ios';
  return null;
}

/** Muestra el diálogo nativo. Debe llamarse poco después de un gesto del usuario. */
export async function promptInstall() {
  const e = deferredPrompt;
  if (!e) return false;
  deferredPrompt = null;
  try {
    await e.prompt();
    const { outcome } = await e.userChoice;
    return outcome === 'accepted';
  } catch { return false; }
}

/**
 * Registra el Service Worker. Con `disabled` (?nosw) lo elimina junto con sus cachés,
 * útil para depurar sin copias guardadas.
 * @param {{disabled: boolean, onUpdate: () => void}} opts
 */
export function registerServiceWorker({ disabled, onUpdate }) {
  if (!('serviceWorker' in navigator)) return;
  if (disabled) {
    navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
    if (window.caches) caches.keys().then((ks) => ks.filter((k) => k.startsWith('talon-squadron-')).forEach((k) => caches.delete(k)));
    return;
  }
  // Solo avisar si ya había una versión controlando la página (no en la primera instalación)
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) onUpdate(); });
  const register = () => navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

/* ── Screen Wake Lock: evita que el móvil apague la pantalla durante la partida ── */
let lock = null;
let wanted = false;
let pending = false;

async function syncLock() {
  if (!('wakeLock' in navigator) || pending) return;
  pending = true;
  const target = wanted;
  try {
    if (target && !lock && !document.hidden) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } else if (!target && lock) {
      const l = lock; lock = null;
      await l.release();
    }
  } catch { lock = null; }
  pending = false;
  if (wanted !== target) syncLock();   // cambió mientras se esperaba
}

export function keepAwake(on) {
  wanted = on;
  syncLock();
}
