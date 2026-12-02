// Usuarios del panel (solo el super admin). Los editores se guardan en Cloudflare KV.
// GET    /api/usuarios                                   -> lista
// POST   /api/usuarios { usuario, nombre, email, clave, permisos } -> crea
// PATCH  /api/usuarios { usuario, nombre?, email?, permisos?, clave?, activo? } -> modifica
// DELETE /api/usuarios?usuario=x                         -> borra
// POST   /api/usuarios { accion: 'mi-clave', actual, nueva } -> cualquier editor cambia su propia contraseña
// POST   /api/usuarios { accion: 'cerrar-sesiones' }      -> el super admin cierra todas las sesiones
import {
  exigir, json, cuerpo, kvLeer, kvGuardar, kvBorrar, kvListar, crearHash, verificarClave, claveValida,
  normalizarUsuario, superUsuario, hayKV, cookieSalir,
} from '../../lib/panel.js';
import { PERMISOS, esSuper } from '../../lib/permisos.js';

const VALIDOS = new Set(PERMISOS.map((p) => p[0]));
const publico = (u) => ({ usuario: u.usuario, nombre: u.nombre, email: u.email || '', permisos: u.permisos || [], activo: u.activo !== false, creado: u.creado });

export async function onRequestGet({ request, env }) {
  const { respuesta } = await exigir(request, env, 'super');
  if (respuesta) return respuesta;
  const claves = await kvListar(env, 'usuario:');
  const lista = [];
  for (const k of claves) { const u = await kvLeer(env, k.name); if (u) lista.push(publico(u)); }
  return json({ usuarios: lista, kv: hayKV(env), superUsuario: superUsuario(env) });
}

export async function onRequestPost({ request, env }) {
  const datos = await cuerpo(request, 20_000).catch(() => ({}));
  if (datos.accion === 'mi-clave') {
    const { usuario, respuesta } = await exigir(request, env);
    if (respuesta) return respuesta;
    if (esSuper(usuario)) return json({ error: 'La contraseña del super admin se cambia en Cloudflare (SUPERADMIN_PASSWORD_HASH). Mirá el README.' }, 400);
    if (!(await verificarClave(String(datos.actual || ''), usuario.hash))) return json({ error: 'La contraseña actual no es correcta.' }, 400);
    const e = claveValida(datos.nueva);
    if (e) return json({ error: e }, 400);
    const guardado = await kvLeer(env, 'usuario:' + usuario.usuario);
    guardado.hash = await crearHash(datos.nueva);
    guardado.version = (guardado.version || 0) + 1; // cierra las otras sesiones
    await kvGuardar(env, 'usuario:' + usuario.usuario, guardado);
    return json({ ok: true, salir: true }, 200, { 'Set-Cookie': cookieSalir });
  }
  const { respuesta } = await exigir(request, env, 'super');
  if (respuesta) return respuesta;
  if (!hayKV(env)) return json({ error: 'Para crear editores falta conectar Cloudflare KV (DATOS).' }, 503);
  if (datos.accion === 'cerrar-sesiones') {
    const v = (await kvLeer(env, 'super:version')) || 0;
    await kvGuardar(env, 'super:version', v + 1);
    for (const k of await kvListar(env, 'usuario:')) {
      const u = await kvLeer(env, k.name);
      if (u) { u.version = (u.version || 0) + 1; await kvGuardar(env, k.name, u); }
    }
    return json({ ok: true });
  }
  const usuario = normalizarUsuario(datos.usuario);
  if (!usuario || usuario.length < 3) return json({ error: 'El usuario tiene que tener al menos 3 letras (sin espacios).' }, 400);
  if (usuario === superUsuario(env)) return json({ error: 'Ese usuario está reservado.' }, 400);
  if (await kvLeer(env, 'usuario:' + usuario)) return json({ error: 'Ya existe un usuario con ese nombre.' }, 400);
  const e = claveValida(datos.clave);
  if (e) return json({ error: e }, 400);
  const nuevo = {
    usuario, nombre: String(datos.nombre || usuario).slice(0, 60), email: String(datos.email || '').slice(0, 120),
    permisos: (datos.permisos || []).filter((p) => VALIDOS.has(p)), hash: await crearHash(datos.clave),
    activo: true, version: 0, creado: new Date().toISOString(),
  };
  await kvGuardar(env, 'usuario:' + usuario, nuevo);
  return json({ usuario: publico(nuevo) });
}

export async function onRequestPatch({ request, env }) {
  const { respuesta } = await exigir(request, env, 'super');
  if (respuesta) return respuesta;
  const datos = await cuerpo(request, 20_000).catch(() => ({}));
  const usuario = normalizarUsuario(datos.usuario);
  const u = await kvLeer(env, 'usuario:' + usuario);
  if (!u) return json({ error: 'No existe ese usuario.' }, 404);
  if (datos.nombre != null) u.nombre = String(datos.nombre).slice(0, 60);
  if (datos.email != null) u.email = String(datos.email).slice(0, 120);
  if (Array.isArray(datos.permisos)) { u.permisos = datos.permisos.filter((p) => VALIDOS.has(p)); u.version = (u.version || 0) + 1; }
  if (datos.activo != null) { u.activo = !!datos.activo; u.version = (u.version || 0) + 1; }
  if (datos.clave) {
    const e = claveValida(datos.clave);
    if (e) return json({ error: e }, 400);
    u.hash = await crearHash(datos.clave);
    u.version = (u.version || 0) + 1;
  }
  await kvGuardar(env, 'usuario:' + usuario, u);
  return json({ usuario: publico(u) });
}

export async function onRequestDelete({ request, env }) {
  const { respuesta } = await exigir(request, env, 'super');
  if (respuesta) return respuesta;
  const usuario = normalizarUsuario(new URL(request.url).searchParams.get('usuario'));
  await kvBorrar(env, 'usuario:' + usuario);
  return json({ ok: true });
}
