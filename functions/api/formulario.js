// POST /api/formulario  (público: lo usan los formularios de la web)
// Valida los campos contra el formulario definido en el panel, frena spam (campo trampa,
// Turnstile y límite por IP), guarda el mensaje en la bandeja del panel (KV) y lo manda por mail
// con Resend. Si todavía no hay mail configurado, responde { respaldo: true } y la web lo
// manda además por Web3Forms (como antes), así nunca se pierde una consulta.
import { json, kvGuardar, hayKV, intentos, sumarIntento, ipDe } from '../../lib/panel.js';
import { esc } from '../../lib/util.js';

const MAX_POR_IP = 6; // mensajes cada 10 minutos

async function sitioPublicado(request, env) {
  try {
    const url = new URL('/content/sitio.json', request.url);
    const r = env.ASSETS ? await env.ASSETS.fetch(url) : await fetch(url);
    if (r.ok) return await r.json();
  } catch { /* nada */ }
  return null;
}

async function turnstileOk(env, token, ip) {
  const f = new FormData();
  f.append('secret', env.TURNSTILE_SECRET);
  f.append('response', String(token || ''));
  f.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: f });
  const j = await r.json().catch(() => ({}));
  return !!j.success;
}

async function mandarMail(env, { para, asunto, campos, responderA }) {
  const filas = campos.map((c) => `<tr><td style="padding:8px 14px 8px 0;color:#5c5a54;vertical-align:top;white-space:nowrap">${esc(c.etiqueta)}</td><td style="padding:8px 0;white-space:pre-wrap">${esc(c.valor)}</td></tr>`).join('');
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#0E0D0B"><h2 style="font-size:18px">${esc(asunto)}</h2><table>${filas}</table><p style="color:#5c5a54;font-size:12px;margin-top:24px">También quedó guardado en el panel de la web (Mensajes).</p></div>`;
  const texto = campos.map((c) => `${c.etiqueta}: ${c.valor}`).join('\n');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.RESEND_FROM || 'Web (al)²cuadrado <onboarding@resend.dev>',
      to: [para], subject: asunto, html, text: texto,
      ...(responderA ? { reply_to: responderA } : {}),
    }),
  });
  return r.ok;
}

export async function onRequestPost({ request, env }) {
  const ip = ipDe(request);
  let datos;
  try {
    const t = await request.text();
    if (t.length > 60_000) return json({ ok: false, error: 'El mensaje es demasiado largo.' }, 400);
    datos = JSON.parse(t);
  } catch { return json({ ok: false, error: 'Datos inválidos.' }, 400); }

  // campo trampa: los humanos no lo ven; si viene marcado es un robot (se le dice que salió bien)
  if (datos.botcheck && datos.botcheck !== 'false') return json({ ok: true });

  const lim = await intentos(env, 'form:' + ip);
  if (lim.n >= MAX_POR_IP) return json({ ok: false, error: 'Mandaste varios mensajes seguidos. Probá de nuevo en unos minutos.' }, 429);

  const sitio = await sitioPublicado(request, env);
  const forms = sitio?.formularios || {};
  const id = forms[datos._formulario] ? datos._formulario : Object.keys(forms)[0];
  const form = forms[id];
  if (!form) return json({ ok: false, respaldo: true }, 503);

  if (env.TURNSTILE_SECRET && sitio?.ajustes?.turnstile_site_key) {
    if (!(await turnstileOk(env, datos['cf-turnstile-response'], ip))) {
      return json({ ok: false, error: 'No pudimos verificar que no seas un robot. Recargá la página y probá de nuevo.' }, 400);
    }
  }

  const campos = [];
  for (const c of form.campos || []) {
    const valor = String(datos[c.nombre] ?? '').replace(/\r\n/g, '\n').trim().slice(0, c.tipo === 'textarea' ? 5000 : 300);
    const etiqueta = String(c.etiqueta || c.nombre).replace(/[()*]/g, '').trim();
    if (c.requerido && !valor) return json({ ok: false, error: `Completá el campo "${etiqueta}".` }, 400);
    if (c.tipo === 'email' && valor && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valor)) return json({ ok: false, error: 'Revisá el email: parece que no está bien escrito.' }, 400);
    if (c.tipo === 'select' && valor && !(c.opciones || []).some((o) => (o.valor || o.texto) === valor)) return json({ ok: false, error: `Elegí una opción válida en "${etiqueta}".` }, 400);
    campos.push({ nombre: c.nombre, etiqueta, valor });
  }
  await sumarIntento(env, 'form:' + ip, 600);

  const asunto = String(datos.subject || form.asunto || 'Nueva consulta desde la web').replace(/[\r\n]+/g, ' ').slice(0, 150);
  const email = campos.find((c) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.valor))?.valor || '';
  const para = sitio?.ajustes?.destinatario || env.FORM_DESTINO || 'alcuadrado.st@gmail.com';

  let mail = false;
  if (env.RESEND_API_KEY) mail = await mandarMail(env, { para, asunto, campos, responderA: email }).catch(() => false);

  let guardado = false;
  if (hayKV(env)) {
    const ahora = Date.now();
    const clave = `envio:${String(9999999999999 - ahora).padStart(13, '0')}-${Math.random().toString(36).slice(2, 7)}`;
    const nombre = campos.find((c) => c.nombre === 'nombre')?.valor || '';
    const registro = {
      id: clave, fecha: new Date(ahora).toISOString(), formulario: id, formularioNombre: form.nombre || id,
      pagina: String(datos._pagina || '').slice(0, 120), asunto, campos, mail, leido: false,
    };
    await kvGuardar(env, clave, registro, { metadata: { fecha: registro.fecha, formulario: id, nombre: nombre.slice(0, 60), email: email.slice(0, 80), leido: false, mail } });
    guardado = true;
  }
  if (!mail && !guardado) return json({ ok: false, respaldo: true }, 503);
  return json({ ok: true, respaldo: !mail });
}
