// Biblioteca de fotos y videos.
// GET    /api/medios                      -> todos los archivos de assets/ (GitHub) y los videos de R2
// POST   /api/medios?nombre=foto.webp     -> sube un archivo (el cuerpo son los bytes)
// DELETE /api/medios?ruta=assets/img/...  -> borra un archivo
//
// Por qué cada cosa va donde va:
//  - Las fotos van al repo (assets/img/subidas/): el panel las achica y las pasa a WEBP antes de
//    subirlas (pesan 100–400 KB), quedan versionadas con la web y se publican con ella, sin
//    servicios extra ni costos.
//  - Los videos pesan mucho más. Cloudflare Pages no acepta archivos de más de 25 MB y llenarían
//    el repo, así que si está conectado R2 (binding MEDIOS) van ahí y se sirven en /medios/...
//    Sin R2, se aceptan videos de hasta 20 MB en el repo.
import { exigir, json, github, guardarArchivo, aBase64, rama } from '../../lib/panel.js';
import { slugificar } from '../../lib/util.js';

const FOTO = /\.(jpe?g|png|webp|gif|avif)$/i;
const VIDEO = /\.(mp4|webm|mov)$/i;
const MAX_FOTO = 8 * 1024 * 1024;
const MAX_VIDEO_REPO = 20 * 1024 * 1024;
const MAX_VIDEO_R2 = 95 * 1024 * 1024;

function tipoDe(b) {
  const s = (i, n) => String.fromCharCode(...b.subarray(i, i + n));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['jpg', 'image/jpeg'];
  if (b[0] === 0x89 && s(1, 3) === 'PNG') return ['png', 'image/png'];
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return ['webp', 'image/webp'];
  if (s(0, 4) === 'GIF8') return ['gif', 'image/gif'];
  if (s(4, 4) === 'ftyp') return s(8, 2) === 'qt' ? ['mov', 'video/quicktime'] : s(8, 4).startsWith('avif') ? ['avif', 'image/avif'] : ['mp4', 'video/mp4'];
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return ['webm', 'video/webm'];
  return null;
}

export async function onRequestGet({ request, env }) {
  const { respuesta } = await exigir(request, env);
  if (respuesta) return respuesta;
  const r = await github(env, `git/trees/${encodeURIComponent(rama(env))}?recursive=1`);
  if (!r.ok) return json({ error: `No se pudo leer la biblioteca (${r.status}).` }, 502);
  const archivos = (r.datos.tree || [])
    .filter((x) => x.type === 'blob' && x.path.startsWith('assets/') && (FOTO.test(x.path) || VIDEO.test(x.path)))
    .map((x) => ({ ruta: x.path, tamano: x.size, tipo: VIDEO.test(x.path) ? 'video' : 'imagen' }));
  if (env.MEDIOS) {
    let cursor;
    do {
      const l = await env.MEDIOS.list({ cursor, limit: 1000 });
      l.objects.forEach((o) => archivos.push({ ruta: 'medios/' + o.key, tamano: o.size, tipo: VIDEO.test(o.key) ? 'video' : 'imagen' }));
      cursor = l.truncated ? l.cursor : null;
    } while (cursor);
  }
  return json({ archivos, r2: !!env.MEDIOS });
}

export async function onRequestPost({ request, env }) {
  const { usuario, respuesta } = await exigir(request, env, 'medios');
  if (respuesta) return respuesta;
  const nombre = new URL(request.url).searchParams.get('nombre') || 'archivo';
  const largo = Number(request.headers.get('Content-Length') || 0);
  if (largo > MAX_VIDEO_R2) return json({ error: 'El archivo es demasiado grande (máximo 95 MB).' }, 413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  const t = tipoDe(bytes);
  if (!t) return json({ error: 'El archivo no es una foto (JPG, PNG, WEBP, GIF) ni un video (MP4, WEBM, MOV).' }, 400);
  const [ext, mime] = t;
  const esVideo = mime.startsWith('video/');
  if (!esVideo && bytes.length > MAX_FOTO) return json({ error: 'La foto es demasiado grande (máximo 8 MB).' }, 413);
  const base = slugificar(nombre.replace(/\.[a-z0-9]+$/i, '')).slice(0, 40) || 'archivo';
  const fecha = new Date().toISOString().slice(0, 7).replace('-', '');
  const archivo = `${fecha}-${base}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  if (esVideo && env.MEDIOS) {
    await env.MEDIOS.put('videos/' + archivo, bytes, { httpMetadata: { contentType: mime, cacheControl: 'public, max-age=31536000, immutable' } });
    return json({ ruta: 'medios/videos/' + archivo, tipo: 'video' });
  }
  if (esVideo && bytes.length > MAX_VIDEO_REPO) return json({ error: 'Para videos de más de 20 MB hay que conectar Cloudflare R2 (MEDIOS). Mirá el README.' }, 413);
  const ruta = (esVideo ? 'assets/video/subidas/' : 'assets/img/subidas/') + archivo;
  const r = await guardarArchivo(env, ruta, aBase64(bytes), `Panel (${usuario.nombre || usuario.usuario}): sube ${ruta}`);
  if (!r.ok) return json({ error: `No se pudo subir (${r.status}).` }, 502);
  return json({ ruta, tipo: esVideo ? 'video' : 'imagen' });
}

export async function onRequestDelete({ request, env }) {
  const { usuario, respuesta } = await exigir(request, env, 'medios');
  if (respuesta) return respuesta;
  const ruta = String(new URL(request.url).searchParams.get('ruta') || '');
  if (ruta.includes('..')) return json({ error: 'Ruta inválida' }, 400);
  if (ruta.startsWith('medios/') && env.MEDIOS) {
    await env.MEDIOS.delete(ruta.slice('medios/'.length));
    return json({ ok: true });
  }
  if (!ruta.startsWith('assets/') || !(FOTO.test(ruta) || VIDEO.test(ruta))) return json({ error: 'Solo se pueden borrar fotos y videos.' }, 400);
  const camino = ruta.split('/').map(encodeURIComponent).join('/');
  const info = await github(env, `contents/${camino}?ref=${encodeURIComponent(rama(env))}`);
  if (!info.ok) return json({ error: 'Ese archivo ya no existe.' }, 404);
  const r = await github(env, `contents/${camino}`, {
    method: 'DELETE',
    body: JSON.stringify({ message: `Panel (${usuario.nombre || usuario.usuario}): borra ${ruta}`, sha: info.datos.sha, branch: rama(env) }),
  });
  if (!r.ok) return json({ error: `No se pudo borrar (${r.status}).` }, 502);
  return json({ ok: true });
}
