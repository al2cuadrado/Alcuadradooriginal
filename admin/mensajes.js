// Mensajes que llegan por los formularios (bandeja) y edición de los formularios.
import { E, el, $$, api, aviso, cambio, confirmar, fechaLinda, pedirTexto, copia } from './estado.js';
import { formulario } from './campos.js';
import { CAMPOS } from '../lib/secciones.js';
import { slugificar, esc } from '../lib/util.js';
import { esSuper } from '../lib/permisos.js';

const F = CAMPOS;

export function vistaMensajes(lateral, principal, { sub }) {
  let pestaña = sub === 'formularios' ? 'formularios' : 'bandeja';
  const pintar = () => {
    lateral.innerHTML = ''; principal.innerHTML = '';
    lateral.append(
      el('h2', { class: 'lateral__titulo', text: 'Mensajes' }),
      el('div', { class: 'segmentos' }, [['bandeja', 'Bandeja'], ['formularios', 'Formularios']].map(([k, t]) => el('button', { type: 'button', class: pestaña === k ? 'activo' : '', text: t, onclick: () => { pestaña = k; location.hash = '#mensajes' + (k === 'formularios' ? '/formularios' : ''); } }))),
    );
    if (pestaña === 'bandeja') bandeja(lateral, principal); else formularios(lateral, principal);
  };
  pintar();
}

function bandeja(lateral, principal) {
  const c = E.conexiones;
  lateral.append(
    el('p', { class: 'ayuda', text: 'Todo lo que la gente manda por los formularios de la web queda acá, aunque el mail falle.' }),
    el('ul', { class: 'conexiones' }, [
      el('li', { class: c.kv ? 'ok' : 'no', text: c.kv ? 'Bandeja activa' : 'Bandeja apagada: falta conectar Cloudflare KV (DATOS).' }),
      el('li', { class: c.mail ? 'ok' : 'no', text: c.mail ? `Los mensajes llegan por mail a ${E.sitio.ajustes.destinatario || 'alcuadrado.st@gmail.com'}` : 'Mail con Resend sin configurar: por ahora llegan por Web3Forms, como antes.' }),
      el('li', { class: c.turnstile && E.sitio.ajustes.turnstile_site_key ? 'ok' : 'no', text: c.turnstile && E.sitio.ajustes.turnstile_site_key ? 'Antispam (Turnstile) activo' : 'Antispam: campo trampa y límite por persona (Turnstile sin configurar).' }),
    ]),
    el('a', { class: 'boton boton--suave', href: '/api/envios?csv=1', text: '⬇ Descargar todo (Excel/CSV)' }),
  );
  const lista = el('div', { class: 'bandeja__lista' });
  const detalle = el('div', { class: 'bandeja__detalle' }, [el('p', { class: 'ayuda', text: 'Elegí un mensaje para leerlo.' })]);
  const filtro = el('select', { class: 'campo__select campo__select--chico' }, [el('option', { value: '', text: 'Todos' }), el('option', { value: 'no-leidos', text: 'Sin leer' }), ...Object.entries(E.sitio.formularios).map(([id, f]) => el('option', { value: id, text: f.nombre || id }))]);
  principal.append(el('div', { class: 'bandeja' }, [el('div', { class: 'bandeja__col' }, [el('div', { class: 'bandeja__barra' }, [filtro, el('button', { class: 'boton boton--suave boton--chico', text: 'Actualizar', onclick: cargar })]), lista]), detalle]));
  let envios = [];
  async function cargar() {
    lista.innerHTML = '<p class="ayuda">Cargando…</p>';
    try { envios = (await api('/api/envios')).envios || []; } catch (e) { lista.innerHTML = ''; lista.append(el('p', { class: 'error', text: e.message })); return; }
    pintarLista();
  }
  function pintarLista() {
    lista.innerHTML = '';
    const v = filtro.value;
    const vis = envios.filter((x) => !v || (v === 'no-leidos' ? !x.leido : x.formulario === v));
    if (!vis.length) lista.append(el('p', { class: 'ayuda', text: envios.length ? 'No hay mensajes con ese filtro.' : 'Todavía no llegó ningún mensaje.' }));
    vis.forEach((x) => lista.append(el('button', { type: 'button', class: 'msj' + (x.leido ? '' : ' msj--nuevo'), onclick: () => abrir(x) }, [
      el('strong', { text: x.nombre || x.email || 'Sin nombre' }), el('small', { text: fechaLinda(x.fecha) }), el('span', { text: E.sitio.formularios[x.formulario]?.nombre || x.formulario }),
    ])));
  }
  async function abrir(x) {
    detalle.innerHTML = '<p class="ayuda">Abriendo…</p>';
    let m;
    try { m = (await api('/api/envios?id=' + encodeURIComponent(x.id))).envio; } catch (e) { detalle.innerHTML = ''; detalle.append(el('p', { class: 'error', text: e.message })); return; }
    if (!m.leido) { api('/api/envios', { method: 'PATCH', body: { id: x.id, leido: true } }).catch(() => {}); x.leido = true; pintarLista(); }
    const email = m.campos.find((c) => /^[^\s@]+@[^\s@]+$/.test(c.valor))?.valor;
    const tel = m.campos.find((c) => /tel|whats/i.test(c.nombre))?.valor;
    detalle.innerHTML = '';
    detalle.append(
      el('h2', { text: m.asunto }),
      el('p', { class: 'ayuda', text: `${fechaLinda(m.fecha)} · ${m.formularioNombre || m.formulario} · desde ${m.pagina || '?'} · ${m.mail ? 'enviado por mail ✓' : 'sin mail (llegó por Web3Forms)'}` }),
      el('dl', { class: 'msj-campos' }, m.campos.flatMap((c) => [el('dt', { text: c.etiqueta }), el('dd', { text: c.valor || '—' })])),
      el('div', { class: 'pila pila--fila' }, [
        email && el('a', { class: 'boton boton--primario', href: `mailto:${email}?subject=${encodeURIComponent('Re: ' + m.asunto)}`, text: 'Responder por mail' }),
        tel && el('a', { class: 'boton boton--suave', href: `https://wa.me/${tel.replace(/\D/g, '')}`, target: '_blank', rel: 'noopener', text: 'Escribir por WhatsApp' }),
        el('button', { class: 'boton boton--suave', text: 'Marcar como no leído', onclick: async () => { await api('/api/envios', { method: 'PATCH', body: { id: x.id, leido: false } }); x.leido = false; pintarLista(); } }),
        el('button', { class: 'boton boton--peligro', text: 'Borrar', onclick: async () => {
          if (!(await confirmar('¿Borrar este mensaje de la bandeja? No se puede deshacer.', { si: 'Borrar', peligro: true }))) return;
          await api('/api/envios?id=' + encodeURIComponent(x.id), { method: 'DELETE' });
          envios = envios.filter((y) => y !== x); detalle.innerHTML = ''; pintarLista();
        } }),
      ]),
    );
  }
  filtro.addEventListener('change', pintarLista);
  cargar();
}

const CAMPOS_FORM = [
  F.texto('etiqueta', 'Etiqueta (lo que se ve arriba del campo)'),
  F.opciones('tipo', 'Tipo', [['text', 'Texto corto'], ['email', 'Email'], ['tel', 'Teléfono'], ['textarea', 'Texto largo'], ['select', 'Lista de opciones'], ['number', 'Número'], ['date', 'Fecha']]),
  F.si('requerido', 'Obligatorio'),
  F.opciones('ancho', 'Ancho', [['medio', 'Media fila'], ['completo', 'Fila completa']]),
  F.texto('placeholder', 'Texto de ayuda adentro del campo (opcional)'),
  F.items('opciones', 'Opciones de la lista', [F.texto('texto', 'Lo que se ve'), F.texto('valor', 'Lo que llega en el mail (opcional)')], { singular: 'opción', si: { tipo: 'select' } }),
  F.texto('nombre', 'Nombre interno (sin espacios)', { ayuda: 'Se completa solo. No lo cambies si no sabés para qué es.' }),
];

function formularios(lateral, principal) {
  const forms = E.sitio.formularios;
  let actual = Object.keys(forms)[0];
  const cont = el('div', { class: 'form-editor' });
  const pintar = () => {
    cont.innerHTML = '';
    const sel = el('select', { class: 'campo__select' }, Object.entries(forms).map(([id, f]) => el('option', { value: id, text: f.nombre || id, selected: id === actual })));
    sel.addEventListener('change', () => { actual = sel.value; pintar(); });
    const f = forms[actual];
    const usos = E.sitio.paginas.filter((p) => (p.secciones || []).some((s) => s.formulario === actual)).map((p) => p.nombre);
    cont.append(
      el('div', { class: 'lateral__cabeza' }, [sel,
        el('button', { class: 'boton boton--suave boton--chico', text: '+ Nuevo', onclick: async () => {
          const n = await pedirTexto('Nuevo formulario', { etiqueta: 'Nombre (para el panel)' });
          if (!n) return;
          let id = slugificar(n) || 'form'; let k = 2;
          while (forms[id]) id = slugificar(n) + '-' + k++;
          forms[id] = f ? { ...copia(f), nombre: n } : { nombre: n, asunto: 'Nueva consulta desde la web', campos: [], nota: '', boton: 'ENVIAR' };
          actual = id; cambio({ vista: false }); pintar();
        } }),
        el('button', { class: 'boton boton--peligro boton--chico', text: 'Borrar', disabled: usos.length > 0 || Object.keys(forms).length < 2, title: usos.length ? 'Se usa en: ' + usos.join(', ') : '', onclick: async () => {
          if (!(await confirmar(`¿Borrar el formulario "${f.nombre}"?`, { si: 'Borrar', peligro: true }))) return;
          delete forms[actual]; actual = Object.keys(forms)[0]; cambio({ vista: false }); pintar();
        } }),
      ]),
      el('p', { class: 'ayuda', text: usos.length ? 'Se usa en: ' + usos.join(', ') + '.' : 'Todavía no se usa en ninguna página (agregá una sección "Formulario" y elegilo).' }),
      formulario([F.texto('nombre', 'Nombre (para el panel)'), F.texto('asunto', 'Asunto del mail (si la sección no pone otro)'),
        F.items('campos', 'Campos', CAMPOS_FORM, { singular: 'campo' }), F.rico('nota', 'Texto legal debajo'), F.texto('boton', 'Texto del botón')], f, () => {
        (f.campos || []).forEach((c) => { if (!c.nombre && c.etiqueta) c.nombre = slugificar(c.etiqueta.replace(/[()*]/g, '')).replace(/-/g, '_') || 'campo'; c.nombre = String(c.nombre || '').replace(/[^a-zA-Z0-9_-]/g, ''); });
        cambio({ vista: false });
      }),
    );
  };
  pintar();
  lateral.append(el('p', { class: 'ayuda', text: 'Editá los campos de cada formulario. Los cambios se ven en las páginas que lo usan (y se publican con el botón Publicar).' }));
  principal.append(el('div', { class: 'ancho-lectura' }, cont));
}
