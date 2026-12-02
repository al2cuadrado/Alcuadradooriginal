// PUT    /api/borrador { sitio, rev, base } -> guarda el borrador compartido (sin publicar)
// DELETE /api/borrador                      -> descarta el borrador
// Hay un solo borrador para todo el equipo: si otra persona lo guardó mientras tanto, avisa.
import { exigir, json, cuerpo, kvLeer, kvGuardar, kvBorrar, leerSitio, hayKV } from '../../lib/panel.js';
import { revisarCambios } from '../../lib/permisos.js';
import { normalizar } from '../../lib/sitio.js';

export async function onRequestPut({ request, env }) {
  const { usuario, respuesta } = await exigir(request, env);
  if (respuesta) return respuesta;
  if (!hayKV(env)) return json({ error: 'Para guardar borradores falta conectar Cloudflare KV (DATOS).' }, 503);
  let datos;
  try { datos = await cuerpo(request, 5_000_000); } catch (e) { return json({ error: e.message }, 400); }
  const actual = await kvLeer(env, 'borrador');
  if (actual && datos.rev != null && Number(datos.rev) !== Number(actual.rev) && !datos.forzar) {
    return json({ error: `${actual.autor} guardó otro borrador mientras editabas.`, conflicto: true, autor: actual.autor, fecha: actual.fecha }, 409);
  }
  // un editor no puede guardar en el borrador cambios que no le tocan
  let base;
  try { base = actual ? actual.sitio : (await leerSitio(env)).sitio; } catch (e) { return json({ error: e.message }, 502); }
  const problemas = revisarCambios(normalizar(base), normalizar(datos.sitio || {}), usuario);
  if (problemas.length) return json({ error: problemas.join(' ') }, 403);
  const nuevo = {
    sitio: datos.sitio,
    base: datos.base || actual?.base || '',
    rev: (actual?.rev || 0) + 1,
    autor: usuario.nombre || usuario.usuario,
    usuario: usuario.usuario,
    fecha: new Date().toISOString(),
  };
  await kvGuardar(env, 'borrador', nuevo);
  return json({ rev: nuevo.rev, fecha: nuevo.fecha, autor: nuevo.autor });
}

export async function onRequestDelete({ request, env }) {
  const { respuesta } = await exigir(request, env);
  if (respuesta) return respuesta;
  await kvBorrar(env, 'borrador');
  return json({ ok: true });
}
