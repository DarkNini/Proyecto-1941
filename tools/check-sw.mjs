/**
 * Comprueba que la lista ASSETS del Service Worker coincide con los archivos del juego.
 * Un archivo olvidado rompería el modo sin conexión sin dar error en línea.
 *
 *   node tools/check-sw.mjs
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const sw = readFileSync(join(ROOT, 'service-worker.js'), 'utf8');
const block = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
if (!block) { console.error('No se encontró ASSETS en service-worker.js'); process.exit(1); }
const listed = new Set([...block[1].matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean));

const expected = new Set(['index.html', 'style.css', 'manifest.json']);
for (const f of readdirSync(join(ROOT, 'src'))) if (f.endsWith('.js')) expected.add(`src/${f}`);
for (const f of readdirSync(join(ROOT, 'assets/icons'))) if (f.endsWith('.png')) expected.add(`assets/icons/${f}`);

const missing = [...expected].filter((f) => !listed.has(f));
const stale = [...listed].filter((f) => !existsSync(join(ROOT, f)));
const version = (sw.match(/const VERSION = '([^']+)'/) || [])[1];

if (missing.length) console.error('Faltan en ASSETS:\n  ' + missing.join('\n  '));
if (stale.length) console.error('En ASSETS pero no existen:\n  ' + stale.join('\n  '));
if (missing.length || stale.length) process.exit(1);
console.log(`OK: ${listed.size} archivos precacheados (VERSION ${version}).`);
