// Lógica compartida del servidor del panel (functions/api/*): sesiones, usuarios, permisos,
// límite de intentos, GitHub y Cloudflare KV.
//
// Nada de esto llega al navegador: la llave de GitHub (GITHUB_TOKEN) y el resto de los secrets
// viven en Cloudflare. El navegador solo recibe una cookie de sesión firmada (HttpOnly) y un
// token CSRF que tiene que mandar en cada cambio.
import { puede, esSuper } from './permisos.js';

export const REPO_POR_DEFECTO = 'al2cuadrado/Alcuadradooriginal';
export const repo = (env) => env.GITHUB_REPO || REPO_POR_DEFECTO;
export const rama = (env) => env.GITHUB_BRANCH || 'main';
export const ARCHIVO_SITIO = 'content/sitio.json';

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const deHex = (h) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16)));
const b64url = (s) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64url = (s) => atob(s.replace(/-/g, '+').replace(/_/g, '/'));

export function iguales(a, b) {
  const x = enc.encode(String(a)); const y = enc.encode(String(b));
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}

// ---------- contraseñas: PBKDF2-SHA256 (WebCrypto) ----------
// Formato: pbkdf2$<vueltas>$<sal hex>$<huella hex>. 100000 vueltas es el máximo de Workers.
export async function huella(clave, salHex, vueltas = 100000) {
  const base = await crypto.subtle.importKey('raw', enc.encode(clave), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deHex(salHex), iterations: vueltas }, base, 256);
  return hex(bits);
}
export async function crearHash(clave) {
  const sal = hex(crypto.getRandomValues(new Uint8Array(16)));
  return `pbkdf2$100000$${sal}$${await huella(clave, sal, 100000)}`;
}
export async function verificarClave(clave, guardado) {
  const [alg, vueltas, sal, h] = String(guardado || '').split('$');
  if (alg !== 'pbkdf2' || !sal || !h) return false;
  return iguales(await huella(clave, sal, Number(vueltas)), h);
}
export function claveValida(clave) {
  if (String(clave || '').length < 10) return 'La contraseña tiene que tener al menos 10 caracteres.';
  return '';
}

// ---------- KV ----------
export const hayKV = (env) => !!env.DATOS;
export async function kvLeer(env, clave) {
  if (!env.DATOS) return null;
  return env.DATOS.get(clave, 'json');
}
export async function kvGuardar(env, clave, valor, opciones) {
  if (!env.DATOS) throw new Error('Falta conectar Cloudflare KV (DATOS) al proyecto.');
  await env.DATOS.put(clave, JSON.stringify(valor), opciones);
}
export async function kvBorrar(env, clave) { if (env.DATOS) await env.DATOS.delete(clave); }
export async function kvListar(env, prefijo, limite = 1000) {
  if (!env.DATOS) return [];
  const todas = [];
  let cursor;
  do {
    const r = await env.DATOS.list({ prefix: prefijo, cursor, limit: 1000 });
    todas.push(...r.keys);
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor && todas.length < limite);
  return todas;
}

// ---------- usuarios ----------
export const superUsuario = (env) => String(env.SUPERADMIN_USER || 'admin').toLowerCase();
export const normalizarUsuario = (u) => String(u || '').trim().toLowerCase().replace(/[^a-z0-9._@-]/g, '').slice(0, 60);

export async function buscarUsuario(env, usuario) {
  const u = normalizarUsuario(usuario);
  if (!u) return null;
  if (u === superUsuario(env)) {
    if (!env.SUPERADMIN_PASSWORD_HASH) return null;
    const v = (await kvLeer(env, 'super:version')) || 0;
    return { usuario: u, nombre: env.SUPERADMIN_NOMBRE || 'Super admin', rol: 'super', permisos: [], hash: env.SUPERADMIN_PASSWORD_HASH, version: v, activo: true };
  }
  const x = await kvLeer(env, 'usuario:' + u);
  return x && x.activo !== false ? { ...x, rol: 'editor' } : null;
}
export const usuarioPublico = (u) => u && { usuario: u.usuario, nombre: u.nombre, rol: u.rol, permisos: u.permisos || [], email: u.email || '' };

// ---------- sesión: cookie firmada con HMAC ----------
const COOKIE = 'al2_sesion';
const DURACION = 12 * 60 * 60; // 12 horas

function secreto(env) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) throw new Error('Falta SESSION_SECRET (mínimo 32 caracteres) en Cloudflare.');
  return env.SESSION_SECRET;
}
async function firmar(texto, env, proposito = 'sesion') {
  const key = await crypto.subtle.importKey('raw', enc.encode(proposito + ':' + secreto(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(texto)));
}

export async function cookieSesion(env, usuario) {
  const datos = { u: usuario.usuario, v: usuario.version || 0, exp: Math.floor(Date.now() / 1000) + DURACION, sid: hex(crypto.getRandomValues(new Uint8Array(12))) };
  const cuerpo = b64url(JSON.stringify(datos));
  return `${COOKIE}=${cuerpo}.${await firmar(cuerpo, env)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${DURACION}`;
}
export const cookieSalir = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

async function leerCookie(request, env) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([A-Za-z0-9_-]+)\\.([0-9a-f]{64})`));
  if (!m) return null;
  if (!iguales(m[2], await firmar(m[1], env))) return null;
  let datos;
  try { datos = JSON.parse(deB64url(m[1])); } catch { return null; }
  if (!datos.exp || datos.exp < Date.now() / 1000) return null;
  return datos;
}

/** Usuario de la sesión (o null). Revisa firma, vencimiento y que no se haya cerrado la sesión desde el panel. */
export async function sesion(request, env) {
  let datos;
  try { datos = await leerCookie(request, env); } catch { return null; }
  if (!datos) return null;
  const u = await buscarUsuario(env, datos.u);
  if (!u || Number(u.version || 0) !== Number(datos.v || 0)) return null;
  return { ...u, sid: datos.sid };
}

export const tokenCsrf = (env, sid) => firmar('csrf:' + sid, env, 'csrf');

/**
 * Para toda ruta del panel: exige sesión, y en los cambios (POST/PUT/PATCH/DELETE)
 * además el token CSRF y que el pedido venga de la misma web.
 * Devuelve { usuario } o { respuesta } con el error listo para devolver.
 */
export async function exigir(request, env, permiso) {
  const u = await sesion(request, env);
  if (!u) return { respuesta: json({ error: 'Tu sesión venció. Volvé a entrar.' }, 401) };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const origen = request.headers.get('Origin');
    if (origen && origen !== new URL(request.url).origin) return { respuesta: json({ error: 'Pedido de otro sitio rechazado.' }, 403) };
    const token = request.headers.get('X-CSRF') || '';
    if (!iguales(token, await tokenCsrf(env, u.sid))) return { respuesta: json({ error: 'El pedido no es válido. Recargá el panel.' }, 403) };
  }
  if (permiso === 'super' && !esSuper(u)) return { respuesta: json({ error: 'Solo el super admin puede hacer esto.' }, 403) };
  if (permiso && permiso !== 'super' && !puede(u, permiso)) return { respuesta: json({ error: 'No tenés permiso para hacer esto.' }, 403) };
  return { usuario: u };
}

// ---------- límite de intentos ----------
const memoria = new Map(); // respaldo si todavía no hay KV (vale por instancia)
export async function intentos(env, clave) {
  const k = 'intentos:' + clave;
  const x = env.DATOS ? await kvLeer(env, k) : memoria.get(k);
  if (!x || x.hasta < Date.now()) return { n: 0, hasta: 0 };
  return x;
}
export async function sumarIntento(env, clave, ventanaSeg = 900) {
  const k = 'intentos:' + clave;
  const x = await intentos(env, clave);
  const nuevo = { n: x.n + 1, hasta: x.hasta || Date.now() + ventanaSeg * 1000 };
  if (env.DATOS) await env.DATOS.put(k, JSON.stringify(nuevo), { expirationTtl: Math.max(60, ventanaSeg) });
  else memoria.set(k, nuevo);
  return nuevo;
}
export async function limpiarIntentos(env, clave) {
  const k = 'intentos:' + clave;
  if (env.DATOS) await env.DATOS.delete(k); else memoria.delete(k);
}
export const ipDe = (request) => request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For')?.split(',')[0].trim() || 'local';

// ---------- respuestas ----------
export const json = (datos, status = 200, extra = {}) =>
  new Response(JSON.stringify(datos), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });

export async function cuerpo(request, maximo = 2_000_000) {
  const largo = Number(request.headers.get('Content-Length') || 0);
  if (largo > maximo) throw new Error('El pedido es demasiado grande.');
  const texto = await request.text();
  if (texto.length > maximo) throw new Error('El pedido es demasiado grande.');
  try { return JSON.parse(texto || '{}'); } catch { throw new Error('Datos inválidos.'); }
}

// ---------- GitHub ----------
export async function github(env, ruta, opciones = {}) {
  if (!env.GITHUB_TOKEN) return { ok: false, status: 500, datos: { message: 'Falta GITHUB_TOKEN en Cloudflare.' } };
  const base = env.GITHUB_API || 'https://api.github.com';
  const url = /^https?:/.test(ruta) ? ruta : `${base}/repos/${repo(env)}/${ruta}`;
  const res = await fetch(url, {
    ...opciones,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'al2-panel',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(opciones.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  const datos = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, datos };
}

export function aBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function deBase64(b64) {
  const bin = atob(String(b64).replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** El sitio publicado (lo último que está en GitHub) con su sha. */
export async function leerSitio(env, ref) {
  const r = await github(env, `contents/${ARCHIVO_SITIO}?ref=${encodeURIComponent(ref || rama(env))}`);
  if (!r.ok) throw new Error(`No se pudo leer el contenido de GitHub (${r.status}).`);
  return { sitio: JSON.parse(deBase64(r.datos.content)), sha: r.datos.sha };
}

export async function guardarArchivo(env, ruta, base64, mensaje, sha) {
  return github(env, `contents/${ruta.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'PUT',
    body: JSON.stringify({ message: mensaje, content: base64, branch: rama(env), ...(sha ? { sha } : {}) }),
  });
}

export const hoy = () => new Date().toISOString().slice(0, 10);
