// GET /medios/<archivo> -> sirve los videos (y fotos grandes) guardados en Cloudflare R2 (binding MEDIOS)
export async function onRequestGet({ params, request, env }) {
  if (!env.MEDIOS) return new Response('No encontrado', { status: 404 });
  const clave = [].concat(params.ruta || []).join('/');
  if (!clave || clave.includes('..')) return new Response('No encontrado', { status: 404 });
  const rango = request.headers.get('Range');
  let opciones = {};
  const m = rango && rango.match(/bytes=(\d+)-(\d*)/);
  if (m) opciones = { range: { offset: Number(m[1]), ...(m[2] ? { length: Number(m[2]) - Number(m[1]) + 1 } : {}) } };
  const obj = await env.MEDIOS.get(clave, opciones);
  if (!obj) return new Response('No encontrado', { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set('ETag', obj.httpEtag);
  h.set('Accept-Ranges', 'bytes');
  h.set('Cache-Control', 'public, max-age=31536000, immutable');
  if (m && obj.range) {
    const inicio = obj.range.offset;
    const fin = inicio + obj.range.length - 1;
    h.set('Content-Range', `bytes ${inicio}-${fin}/${obj.size}`);
    h.set('Content-Length', String(obj.range.length));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set('Content-Length', String(obj.size));
  return new Response(obj.body, { headers: h });
}
