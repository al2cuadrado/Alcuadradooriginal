// GET /api/contenido                    -> { publicado, sha, borrador }  (el borrador compartido, si hay)
// PUT /api/contenido { sitio, sha, mensaje } -> publica: guarda content/sitio.json en GitHub (un commit)
import { exigir, json, cuerpo, leerSitio, guardarArchivo, kvLeer, kvBorrar, aBase64, ARCHIVO_SITIO, hoy } from '../../lib/panel.js';
import { revisarCambios, puede } from '../../lib/permisos.js';
import { normalizar, validarSlug } from '../../lib/sitio.js';

export async function onRequestGet({ request, env }) {
  const { usuario, respuesta } = await exigir(request, env);
  if (respuesta) return respuesta;
  try {
    const { sitio, sha } = await leerSitio(env);
    const borrador = await kvLeer(env, 'borrador');
    return json({ publicado: sitio, sha, borrador });
  } catch (e) {
    return json({ error: e.message }, 502);
  }
}

export function validar(sitio) {
  const errores = [];
  if (!sitio || typeof sitio !== 'object' || !Array.isArray(sitio.paginas)) return ['El contenido no tiene el formato esperado.'];
  const slugs = new Set();
  for (const p of sitio.paginas) {
    const e = p.slug === '404' ? '' : validarSlug(p.slug);
    if (e) errores.push(`Página "${p.nombre}": ${e}`);
    if (slugs.has(p.slug)) errores.push(`Hay dos páginas con la dirección "${p.slug}".`);
    slugs.add(p.slug);
  }
  if (!slugs.has('index')) errores.push('Falta la página de inicio.');
  return errores;
}

export async function onRequestPut({ request, env }) {
  const { usuario, respuesta } = await exigir(request, env, 'publicar');
  if (respuesta) return respuesta;
  let datos;
  try { datos = await cuerpo(request, 5_000_000); } catch (e) { return json({ error: e.message }, 400); }
  const nuevo = normalizar(datos.sitio || {});
  const errores = validar(nuevo);
  if (errores.length) return json({ error: errores.join(' ') }, 400);
  let actual;
  try { actual = await leerSitio(env); } catch (e) { return json({ error: e.message }, 502); }
  if (datos.sha && datos.sha !== actual.sha) {
    return json({ error: 'Alguien publicó cambios mientras editabas. Tus cambios siguen en el editor: tocá "Traer lo último" para combinarlos.', conflicto: true }, 409);
  }
  const problemas = revisarCambios(normalizar(actual.sitio), nuevo, usuario);
  if (problemas.length) return json({ error: problemas.join(' ') }, 403);
  nuevo.actualizado = hoy();
  const texto = JSON.stringify(nuevo, null, 2) + '\n';
  const mensaje = `Panel (${usuario.nombre || usuario.usuario}): ${String(datos.mensaje || 'publica cambios').replace(/[\r\n]+/g, ' ').slice(0, 120)}`;
  const r = await guardarArchivo(env, ARCHIVO_SITIO, aBase64(new TextEncoder().encode(texto)), mensaje, actual.sha);
  if (r.status === 409 || r.status === 422) return json({ error: 'Alguien publicó cambios mientras editabas. Recargá y volvé a intentar.', conflicto: true }, 409);
  if (!r.ok) return json({ error: `No se pudo publicar (${r.status}).` }, 502);
  // el borrador ya quedó publicado
  const borrador = await kvLeer(env, 'borrador').catch(() => null);
  if (borrador) await kvBorrar(env, 'borrador');
  return json({ sha: r.datos.content.sha, commit: r.datos.commit?.sha, actualizado: nuevo.actualizado });
}
