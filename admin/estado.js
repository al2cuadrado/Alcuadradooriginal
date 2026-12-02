// Estado compartido del panel y utilidades de interfaz (sin dependencias).
import { normalizar } from '../lib/sitio.js';
import { leer, escribir } from '../lib/util.js';

export const E = {
  sitio: null,          // lo que se está editando
  publicado: null,      // lo que está en la web
  sha: '',              // versión publicada (para avisar si alguien publicó mientras tanto)
  borrador: null,       // { rev, autor, fecha } del borrador guardado
  guardado: '',         // JSON del último borrador guardado / publicado (para saber si hay cambios)
  usuario: null,
  csrf: '',
  conexiones: {},
  vista: 'paginas',
  pagina: 0,            // índice de la página que se edita
  seccion: null,        // camino de la sección abierta ("paginas.0.secciones.3")
  item: null,           // ítem de colección abierto
  dispositivo: 'compu',
  recien: {},           // fotos subidas en esta sesión (ruta -> dataURL) para verlas antes de que se publiquen
  medios: null,         // lista de la biblioteca (se carga una vez)
  version: String(Date.now()),
};

export const $ = (s, c) => (c || document).querySelector(s);
export const $$ = (s, c) => [...(c || document).querySelectorAll(s)];

export function el(tag, attrs, hijos) {
  const e = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (v == null || v === false) return;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  });
  [].concat(hijos || []).forEach((h) => { if (h != null && h !== false) e.appendChild(typeof h === 'string' || typeof h === 'number' ? document.createTextNode(String(h)) : h); });
  return e;
}

export const copia = (x) => JSON.parse(JSON.stringify(x));
export { leer, escribir };

// ---------- servidor ----------
export async function api(ruta, opciones = {}) {
  const o = { ...opciones, credentials: 'same-origin', headers: { ...(opciones.headers || {}) } };
  if (o.body && typeof o.body !== 'string' && !(o.body instanceof Blob) && !(o.body instanceof ArrayBuffer)) {
    o.body = JSON.stringify(o.body);
    o.headers['Content-Type'] = 'application/json';
  }
  if (o.method && o.method !== 'GET') o.headers['X-CSRF'] = E.csrf;
  let r;
  try { r = await fetch(ruta, o); } catch { throw new Error('No hay conexión con el servidor. Revisá internet y probá de nuevo.'); }
  const tipo = r.headers.get('Content-Type') || '';
  const j = tipo.includes('json') ? await r.json().catch(() => ({})) : {};
  if (r.status === 401 && !ruta.startsWith('/api/sesion')) { window.dispatchEvent(new CustomEvent('al2:sesion-vencida', { detail: j.error })); }
  if (!r.ok) { const err = new Error(j.error || `Algo falló (${r.status})`); err.status = r.status; err.datos = j; throw err; }
  return j;
}

// ---------- avisos ----------
let toastTimer;
export function aviso(texto, tipo = 'ok', ms) {
  const t = $('#toast');
  t.textContent = texto;
  t.className = 'toast toast--' + tipo;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms || (tipo === 'error' ? 9000 : 4500));
}

// ---------- ventanas ----------
export function modal({ titulo, contenido, acciones = [], ancho, alCerrar }) {
  const fondo = el('div', { class: 'modal' });
  const caja = el('div', { class: 'modal__caja', role: 'dialog', 'aria-modal': 'true', style: ancho ? { maxWidth: ancho + 'px' } : null });
  const cerrar = () => { fondo.remove(); document.removeEventListener('keydown', esc); alCerrar && alCerrar(); };
  const esc = (e) => { if (e.key === 'Escape') cerrar(); };
  document.addEventListener('keydown', esc);
  caja.append(
    el('div', { class: 'modal__cabeza' }, [el('h2', { text: titulo }), el('button', { class: 'icono', 'aria-label': 'Cerrar', text: '✕', onclick: cerrar })]),
    el('div', { class: 'modal__cuerpo' }, [].concat(contenido)),
  );
  if (acciones.length) {
    caja.append(el('div', { class: 'modal__pie' }, acciones.map((a) => el('button', {
      class: 'boton ' + (a.clase || ''), text: a.texto, disabled: a.deshabilitado,
      onclick: async (e) => { const r = await a.accion?.(e, cerrar); if (r !== false && !a.mantener) cerrar(); },
    }))));
  }
  fondo.append(caja);
  fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) cerrar(); });
  document.body.append(fondo);
  setTimeout(() => caja.querySelector('input,textarea,select,[contenteditable]')?.focus(), 30);
  return { cerrar, caja };
}

export function confirmar(texto, { si = 'Sí', no = 'Cancelar', peligro = false, titulo = '¿Seguro?' } = {}) {
  return new Promise((ok) => {
    let respondio = false;
    modal({
      titulo, contenido: el('p', { class: 'modal__texto', text: texto }), ancho: 460,
      alCerrar: () => { if (!respondio) ok(false); },
      acciones: [
        { texto: no, clase: 'boton--suave', accion: () => { respondio = true; ok(false); } },
        { texto: si, clase: peligro ? 'boton--peligro' : 'boton--primario', accion: () => { respondio = true; ok(true); } },
      ],
    });
  });
}

export function pedirTexto(titulo, { valor = '', etiqueta = '', ayuda = '', si = 'Listo' } = {}) {
  return new Promise((ok) => {
    let respondio = false;
    const input = el('input', { type: 'text', value: valor, class: 'campo__input' });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); respondio = true; ok(input.value.trim()); m.cerrar(); } });
    const m = modal({
      titulo, ancho: 480, alCerrar: () => { if (!respondio) ok(null); },
      contenido: el('label', { class: 'campo' }, [etiqueta && el('span', { class: 'campo__etiqueta', text: etiqueta }), input, ayuda && el('small', { class: 'campo__ayuda', text: ayuda })]),
      acciones: [{ texto: 'Cancelar', clase: 'boton--suave' }, { texto: si, clase: 'boton--primario', accion: () => { respondio = true; ok(input.value.trim()); } }],
    });
  });
}

// ---------- cambios, deshacer y rehacer ----------
const pila = [];
const rehacerPila = [];
let ultimo = '';
let pendiente = null;
const oyentes = new Set();

export function alCambiar(fn) { oyentes.add(fn); return () => oyentes.delete(fn); }

export function iniciarHistorialLocal() {
  pila.length = 0; rehacerPila.length = 0;
  ultimo = JSON.stringify(E.sitio);
  avisarCambio({ tipo: 'carga' });
}

function fijar() {
  clearTimeout(pendiente); pendiente = null;
  const ahora = JSON.stringify(E.sitio);
  if (ahora === ultimo) return;
  pila.push(ultimo);
  if (pila.length > 150) pila.shift();
  rehacerPila.length = 0;
  ultimo = ahora;
}

/** Avisar que algo cambió. opciones.vista=false si no hace falta redibujar la vista previa. */
export function cambio(opciones = {}) {
  clearTimeout(pendiente);
  pendiente = setTimeout(fijar, opciones.inmediato ? 0 : 500);
  avisarCambio({ tipo: 'edicion', ...opciones });
}
function avisarCambio(info) { oyentes.forEach((f) => f(info)); }

export function deshacer() {
  fijar();
  if (!pila.length) return false;
  rehacerPila.push(ultimo);
  ultimo = pila.pop();
  E.sitio = normalizar(JSON.parse(ultimo));
  avisarCambio({ tipo: 'deshacer' });
  return true;
}
export function rehacer() {
  fijar();
  if (!rehacerPila.length) return false;
  pila.push(ultimo);
  ultimo = rehacerPila.pop();
  E.sitio = normalizar(JSON.parse(ultimo));
  avisarCambio({ tipo: 'rehacer' });
  return true;
}
export const puedeDeshacer = () => pila.length > 0 || (pendiente && JSON.stringify(E.sitio) !== ultimo);
export const puedeRehacer = () => rehacerPila.length > 0;

/** Reemplaza todo el sitio (cargar una versión, traer lo último) dejando que se pueda deshacer. */
export function reemplazarSitio(nuevo) {
  fijar();
  E.sitio = normalizar(copia(nuevo));
  cambio({ inmediato: true, todo: true });
}

export const hayCambios = () => E.sitio && JSON.stringify(E.sitio) !== E.guardado;
export const sinPublicar = () => E.sitio && E.publicado && JSON.stringify(E.sitio) !== JSON.stringify(E.publicado);

// ---------- fechas ----------
export function fechaLinda(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const hoy = new Date();
  const hora = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === hoy.toDateString()) return 'hoy ' + hora;
  const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1);
  if (d.toDateString() === ayer.toDateString()) return 'ayer ' + hora;
  return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: d.getFullYear() !== hoy.getFullYear() ? 'numeric' : undefined }) + ' ' + hora;
}
