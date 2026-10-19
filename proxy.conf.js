/**
 * proxy.conf.js — Configuración dinámica del proxy para ng serve
 *
 * Lee las variables de entorno del archivo .env.local (NO commiteado en Git).
 * Si .env.local no existe, usa los valores por defecto de .env.example.
 *
 * Cada desarrollador debe crear su propio .env.local copiando .env.example
 * y ajustando los valores a su entorno local.
 *
 * Formato de la URL resultante:
 *   Angular: /backend/productos.php
 *   → XAMPP: {BACKEND_TARGET}{BACKEND_PATH_PREFIX}/productos.php
 *
 * Ejemplo usuario A: http://localhost/Jera/backend/productos.php
 * Ejemplo usuario B: http://localhost/sistema-ventas/backend/productos.php
 */

const fs   = require('fs');
const path = require('path');

// ── Leer .env.local si existe ────────────────────────────────
function loadEnvLocal() {
  const envPath = path.join(__dirname, '.env.local');
  if (!fs.existsSync(envPath)) return {};

  const vars = {};
  fs.readFileSync(envPath, 'utf-8')
    .split('\n')
    .forEach(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) return;
      const key = trimmed.substring(0, eqIdx).trim();
      const val = trimmed.substring(eqIdx + 1).trim();
      vars[key] = val;
    });
  return vars;
}

const env = loadEnvLocal();

// ── Valores con fallback ─────────────────────────────────────
const BACKEND_TARGET      = env.BACKEND_TARGET      || 'http://localhost/Jera';
const BACKEND_PATH_PREFIX = env.BACKEND_PATH_PREFIX !== undefined
  ? env.BACKEND_PATH_PREFIX
  : '/backend';

// ── Construir pathRewrite dinámicamente ──────────────────────
// Si BACKEND_PATH_PREFIX está vacío, se elimina '/backend' de la ruta.
// Si tiene valor (ej: '/backend'), se reemplaza '/backend' por ese valor.
const pathRewrite = { '^/backend': BACKEND_PATH_PREFIX };

// ── Log informativo al arrancar el servidor ──────────────────
console.log('\n╔══════════════════════════════════════════════════╗');
console.log('║           PROXY CONFIG (proxy.conf.js)           ║');
console.log('╠══════════════════════════════════════════════════╣');
console.log(`║  Target : ${BACKEND_TARGET.padEnd(37)}║`);
console.log(`║  Rewrite: ^/backend → ${BACKEND_PATH_PREFIX.padEnd(25)} ║`);
console.log(`║  Fuente : ${(fs.existsSync(path.join(__dirname, '.env.local')) ? '.env.local ✅' : '.env.example (default) ⚠️').padEnd(37)}║`);
console.log('╚══════════════════════════════════════════════════╝\n');

module.exports = [
  {
    context: ['/backend'],
    target: BACKEND_TARGET,
    pathRewrite,
    secure: false,
    changeOrigin: true,
    logLevel: 'info'
  },
  {
    context: ['/api'],
    target: BACKEND_TARGET,
    secure: false,
    changeOrigin: true,
    logLevel: 'info'
  }
];
