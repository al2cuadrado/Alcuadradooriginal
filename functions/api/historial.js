// GET /api/historial          -> últimas publicaciones (cada una es un commit de content/sitio.json)
// GET /api/historial?sha=XXX  -> el contenido completo de esa versión (para verla y volver a ella)
import { exigir, json, github, leerSitio, rama, ARCHIVO_SITIO } from '../../lib/panel.js';

export async function onRequestGet({ request, env }) {
  const { respuesta } = await exigir(request, env);
  if (respuesta) return respuesta;
  const sha = new URL(request.url).searchParams.get('sha');
  if (sha) {
    if (!/^[0-9a-f]{7,40}$/.test(sha)) return json({ error: 'Versión inválida' }, 400);
    try { return json({ sitio: (await leerSitio(env, sha)).sitio }); } catch (e) { return json({ error: e.message }, 502); }
  }
  const r = await github(env, `commits?path=${encodeURIComponent(ARCHIVO_SITIO)}&sha=${encodeURIComponent(rama(env))}&per_page=40`);
  if (!r.ok) return json({ error: `No se pudo leer el historial (${r.status}).` }, 502);
  return json({
    versiones: r.datos.map((c) => ({
      sha: c.sha,
      mensaje: c.commit.message.split('\n')[0],
      autor: c.commit.author?.name || '',
      fecha: c.commit.author?.date || c.commit.committer?.date,
    })),
  });
}
