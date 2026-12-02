// Bandeja de mensajes de los formularios (permiso "formularios").
// GET    /api/envios            -> lista (lo más nuevo primero)
// GET    /api/envios?id=...     -> un mensaje completo
// GET    /api/envios?csv=1      -> todos en CSV (para Excel)
// PATCH  /api/envios { id, leido }
// DELETE /api/envios?id=...
import { exigir, json, cuerpo, kvLeer, kvGuardar, kvBorrar, kvListar, hayKV } from '../../lib/panel.js';

const idOk = (id) => /^envio:\d{13}-[a-z0-9]+$/.test(String(id || ''));

export async function onRequestGet({ request, env }) {
  const { respuesta } = await exigir(request, env, 'formularios');
  if (respuesta) return respuesta;
  if (!hayKV(env)) return json({ envios: [], kv: false });
  const q = new URL(request.url).searchParams;
  if (q.get('id')) {
    if (!idOk(q.get('id'))) return json({ error: 'Mensaje inválido' }, 400);
    const x = await kvLeer(env, q.get('id'));
    return x ? json({ envio: x }) : json({ error: 'Ese mensaje ya no existe.' }, 404);
  }
  const claves = await kvListar(env, 'envio:', 5000);
  if (q.get('csv')) {
    const filas = [];
    const columnas = new Set(['Fecha', 'Formulario', 'Página']);
    for (const k of claves) {
      const x = await kvLeer(env, k.name);
      if (!x) continue;
      const f = { Fecha: x.fecha, Formulario: x.formularioNombre || x.formulario, 'Página': x.pagina };
      x.campos.forEach((c) => { f[c.etiqueta] = c.valor; columnas.add(c.etiqueta); });
      filas.push(f);
    }
    const cols = [...columnas];
    const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '﻿' + [cols.map(celda).join(';'), ...filas.map((f) => cols.map((c) => celda(f[c])).join(';'))].join('\r\n');
    return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="mensajes.csv"', 'Cache-Control': 'no-store' } });
  }
  return json({ envios: claves.map((k) => ({ id: k.name, ...(k.metadata || {}) })), kv: true });
}

export async function onRequestPatch({ request, env }) {
  const { respuesta } = await exigir(request, env, 'formularios');
  if (respuesta) return respuesta;
  const d = await cuerpo(request, 5000).catch(() => ({}));
  if (!idOk(d.id)) return json({ error: 'Mensaje inválido' }, 400);
  const x = await kvLeer(env, d.id);
  if (!x) return json({ error: 'Ese mensaje ya no existe.' }, 404);
  x.leido = !!d.leido;
  const nombre = x.campos.find((c) => c.nombre === 'nombre')?.valor || '';
  const email = x.campos.find((c) => /@/.test(c.valor))?.valor || '';
  await kvGuardar(env, d.id, x, { metadata: { fecha: x.fecha, formulario: x.formulario, nombre: nombre.slice(0, 60), email: email.slice(0, 80), leido: x.leido, mail: x.mail } });
  return json({ ok: true });
}

export async function onRequestDelete({ request, env }) {
  const { respuesta } = await exigir(request, env, 'formularios');
  if (respuesta) return respuesta;
  const id = new URL(request.url).searchParams.get('id');
  if (!idOk(id)) return json({ error: 'Mensaje inválido' }, 400);
  await kvBorrar(env, id);
  return json({ ok: true });
}
