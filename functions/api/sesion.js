// GET    /api/sesion                       -> { sesion, usuario, csrf, conexiones }
// POST   /api/sesion { usuario, clave }    -> inicia sesión (cookie HttpOnly)
// DELETE /api/sesion                       -> cierra la sesión
import {
  sesion, buscarUsuario, verificarClave, cookieSesion, cookieSalir, tokenCsrf, json, cuerpo,
  intentos, sumarIntento, limpiarIntentos, ipDe, usuarioPublico, normalizarUsuario, hayKV, exigir,
} from '../../lib/panel.js';

const MAX_IP = 8;      // intentos fallidos por IP cada 15 minutos
const MAX_USUARIO = 5; // intentos fallidos por usuario cada 15 minutos

function conexiones(env) {
  return {
    github: !!env.GITHUB_TOKEN,
    sesion: !!env.SESSION_SECRET && env.SESSION_SECRET.length >= 32,
    super: !!env.SUPERADMIN_PASSWORD_HASH,
    kv: hayKV(env),
    r2: !!env.MEDIOS,
    mail: !!env.RESEND_API_KEY,
    turnstile: !!env.TURNSTILE_SECRET,
  };
}

export async function onRequestGet({ request, env }) {
  const u = await sesion(request, env).catch(() => null);
  if (!u) return json({ sesion: false, conexiones: conexiones(env) });
  return json({ sesion: true, usuario: usuarioPublico(u), csrf: await tokenCsrf(env, u.sid), conexiones: conexiones(env) });
}

export async function onRequestPost({ request, env }) {
  const c = conexiones(env);
  if (!c.sesion || !c.super) return json({ error: 'El panel todavía no está configurado: faltan SESSION_SECRET y SUPERADMIN_PASSWORD_HASH en Cloudflare.' }, 503);
  const origen = request.headers.get('Origin');
  if (origen && origen !== new URL(request.url).origin) return json({ error: 'Pedido de otro sitio rechazado.' }, 403);
  let datos;
  try { datos = await cuerpo(request, 10_000); } catch (e) { return json({ error: e.message }, 400); }
  const usuario = normalizarUsuario(datos.usuario);
  const ip = ipDe(request);
  const porIp = await intentos(env, 'ip:' + ip);
  const porUsuario = await intentos(env, 'u:' + usuario);
  if (porIp.n >= MAX_IP || porUsuario.n >= MAX_USUARIO) {
    const min = Math.max(1, Math.ceil((Math.max(porIp.hasta, porUsuario.hasta) - Date.now()) / 60000));
    return json({ error: `Demasiados intentos. Probá de nuevo en ${min} minuto${min === 1 ? '' : 's'}.` }, 429);
  }
  const u = await buscarUsuario(env, usuario);
  const ok = u && (await verificarClave(String(datos.clave || ''), u.hash));
  if (!ok) {
    await sumarIntento(env, 'ip:' + ip);
    if (usuario) await sumarIntento(env, 'u:' + usuario);
    await new Promise((r) => setTimeout(r, 700)); // frena a quien pruebe contraseñas al azar
    return json({ error: 'Usuario o contraseña incorrectos.' }, 401);
  }
  await limpiarIntentos(env, 'u:' + usuario);
  return json({ sesion: true }, 200, { 'Set-Cookie': await cookieSesion(env, u) });
}

export async function onRequestDelete({ request, env }) {
  const { respuesta } = await exigir(request, env);
  if (respuesta && respuesta.status !== 401) return respuesta;
  return json({ sesion: false }, 200, { 'Set-Cookie': cookieSalir });
}
