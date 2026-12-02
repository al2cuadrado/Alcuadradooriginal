// POST /api/presencia { donde } -> avisa que este usuario está editando y devuelve quién más está
import { exigir, json, cuerpo, kvGuardar, kvListar, hayKV } from '../../lib/panel.js';

export async function onRequestPost({ request, env }) {
  const { usuario, respuesta } = await exigir(request, env);
  if (respuesta) return respuesta;
  if (!hayKV(env)) return json({ otros: [] });
  const datos = await cuerpo(request, 5000).catch(() => ({}));
  const yo = { usuario: usuario.usuario, nombre: usuario.nombre || usuario.usuario, donde: String(datos.donde || '').slice(0, 80), cuando: Date.now(), sid: usuario.sid };
  await kvGuardar(env, `presencia:${usuario.usuario}:${usuario.sid}`, yo, { expirationTtl: 60, metadata: yo });
  const claves = await kvListar(env, 'presencia:');
  const otros = claves.map((k) => k.metadata).filter((m) => m && m.sid !== usuario.sid && Date.now() - m.cuando < 75_000)
    .map(({ usuario: u, nombre, donde }) => ({ usuario: u, nombre, donde }));
  return json({ otros });
}
