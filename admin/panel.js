/* =========================================================
   Panel de (al)²cuadrado — constructor de la web
   Todo el sitio vive en content/sitio.json. La vista previa usa
   exactamente el mismo código que arma la web (lib/render.js).
   ========================================================= */
import { renderPagina } from '../lib/render.js';
import { normalizar, archivoDeSlug, slugItem } from '../lib/sitio.js';
import { SECCIONES } from '../lib/secciones.js';
import { puede, esSuper } from '../lib/permisos.js';
import { leer, escribir } from '../lib/util.js';
import {
  E, $, $$, el, api, aviso, modal, confirmar, copia, cambio, alCambiar, deshacer, rehacer, puedeDeshacer, puedeRehacer,
  iniciarHistorialLocal, reemplazarSitio, hayCambios, sinPublicar, fechaLinda, pedirTexto,
} from './estado.js';
import { limpiarRico, opcionesDeLink } from './campos.js';
import { elegirMedio, vistaMedios } from './medios.js';
import { vistaPaginas, accionSeccion, abrirSeccion } from './paginas.js';
import { vistaDiseno } from './diseno.js';
import { vistaMenu } from './menu.js';
import { vistaPorfolio, vistaPacks } from './colecciones.js';
import { vistaMensajes } from './mensajes.js';
import { vistaHistorial } from './historial.js';
import { vistaUsuarios, cambiarMiClave } from './usuarios.js';
import { vistaAjustes } from './ajustes.js';

const VISTAS = {
  paginas: { titulo: 'Páginas', icono: '📄', vista: true, puede: (u) => puede(u, 'textos') || puede(u, 'paginas'), fn: vistaPaginas },
  diseno: { titulo: 'Diseño', icono: '🎨', vista: true, puede: (u) => puede(u, 'tema'), fn: vistaDiseno },
  menu: { titulo: 'Menú y pie', icono: '☰', vista: true, puede: (u) => puede(u, 'menu'), fn: vistaMenu },
  porfolio: { titulo: 'Porfolio', icono: '🗂', vista: true, puede: (u) => puede(u, 'porfolio'), fn: vistaPorfolio },
  packs: { titulo: 'Packs', icono: '📦', vista: true, puede: (u) => puede(u, 'packs'), fn: vistaPacks },
  medios: { titulo: 'Fotos y videos', icono: '🖼', vista: false, puede: () => true, fn: vistaMedios },
  mensajes: { titulo: 'Mensajes', icono: '✉️', vista: false, puede: (u) => puede(u, 'formularios'), fn: vistaMensajes },
  historial: { titulo: 'Historial', icono: '🕘', vista: true, puede: () => true, fn: vistaHistorial },
  usuarios: { titulo: 'Usuarios', icono: '👥', vista: false, puede: esSuper, fn: vistaUsuarios },
  ajustes: { titulo: 'Ajustes', icono: '⚙️', vista: true, puede: esSuper, fn: vistaAjustes },
};

// ======================= ingreso =======================
function mostrarLogin(msg) {
  $('#login').hidden = false;
  $('#loginError').textContent = msg || '';
  setTimeout(() => ($('#loginUsuario').value ? $('#loginClave') : $('#loginUsuario')).focus(), 50);
}

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#loginBtn');
  btn.disabled = true; btn.textContent = 'Entrando…';
  $('#loginError').textContent = '';
  try {
    await api('/api/sesion', { method: 'POST', body: { usuario: $('#loginUsuario').value, clave: $('#loginClave').value } });
    $('#loginClave').value = '';
    const s = await api('/api/sesion');
    Object.assign(E, { usuario: s.usuario, csrf: s.csrf, conexiones: s.conexiones });
    $('#login').hidden = true;
    if (!E.sitio) await cargar(); else aviso('Sesión renovada. Seguís donde estabas.');
  } catch (err) { $('#loginError').textContent = err.message; }
  btn.disabled = false; btn.textContent = 'Entrar';
});

window.addEventListener('al2:sesion-vencida', (e) => mostrarLogin(e.detail || 'Tu sesión venció. Volvé a entrar: tus cambios siguen acá.'));

async function salir() {
  if (hayCambios() && !(await confirmar('Tenés cambios que no guardaste. Si salís, se pierden. ¿Salir igual?', { si: 'Salir', peligro: true }))) return;
  try { await api('/api/sesion', { method: 'DELETE' }); } catch { /* nada */ }
  E.guardado = JSON.stringify(E.sitio);
  location.reload();
}

// ======================= carga =======================
async function inicio() {
  let s;
  try { s = await api('/api/sesion'); } catch (e) { mostrarLogin(e.message); return; }
  E.conexiones = s.conexiones || {};
  if (!E.conexiones.sesion || !E.conexiones.super) {
    $('#loginAviso').hidden = false;
    $('#loginAviso').textContent = 'El panel todavía no está configurado en Cloudflare (faltan SESSION_SECRET y SUPERADMIN_PASSWORD_HASH). Mirá el README.';
  }
  if (!s.sesion) { mostrarLogin(); return; }
  Object.assign(E, { usuario: s.usuario, csrf: s.csrf });
  await cargar();
}

async function cargar() {
  $('#app').hidden = false;
  $('#lateral').innerHTML = '<p class="cargando">Cargando tu web…</p>';
  let r;
  try { r = await api('/api/contenido'); } catch (e) { $('#lateral').innerHTML = ''; $('#lateral').append(el('p', { class: 'error', text: e.message })); return; }
  E.publicado = normalizar(r.publicado);
  E.sha = r.sha;
  E.base = JSON.stringify(E.publicado);
  if (r.borrador?.sitio) {
    E.sitio = normalizar(r.borrador.sitio);
    E.borrador = { rev: r.borrador.rev, autor: r.borrador.autor, fecha: r.borrador.fecha, base: r.borrador.base };
    if (r.borrador.base && r.borrador.base !== r.sha) avisoBanda('borrador-viejo', `El borrador se empezó antes de la última publicación. Si publicás, revisá que no se pierda nada (o usá "Traer lo último").`);
  } else {
    E.sitio = normalizar(copia(r.publicado));
    E.borrador = null;
  }
  E.guardado = JSON.stringify(E.sitio);
  iniciarHistorialLocal();
  pintarUsuario();
  const [v, sub] = decodeURIComponent(location.hash.slice(1)).split('/');
  irA(VISTAS[v] && VISTAS[v].puede(E.usuario) ? v : primeraVista(), sub);
  actualizarBarra();
  presencia();
}

const primeraVista = () => Object.keys(VISTAS).find((k) => VISTAS[k].puede(E.usuario)) || 'medios';

// ======================= navegación =======================
function pintarRiel() {
  const riel = $('#riel');
  riel.innerHTML = '';
  Object.entries(VISTAS).forEach(([k, v]) => {
    if (!v.puede(E.usuario)) return;
    riel.append(el('a', { href: '#' + k, class: 'riel__item' + (E.vista === k ? ' activo' : ''), title: v.titulo }, [el('span', { class: 'riel__icono', text: v.icono }), el('span', { class: 'riel__texto', text: v.titulo })]));
  });
}

let refrescarLateral = null;
export function irA(vista, sub) {
  E.vista = vista;
  E.sub = sub || '';
  const v = VISTAS[vista];
  $('#app').classList.toggle('sin-vista', !v.vista);
  pintarRiel();
  const lateral = $('#lateral');
  const principal = $('#principal');
  lateral.innerHTML = '';
  principal.innerHTML = '';
  refrescarLateral = null;
  enVista.sitio = null;
  const r = v.fn(lateral, principal, { sub, refrescar: refrescarVista, mostrar: mostrarEnVista }) || {};
  refrescarLateral = r.refrescar || null;
  if (v.vista) { if (!$('#marco')) principal.append(crearMarco()); refrescarVista({ forzar: true }); }
  document.title = `${v.titulo} · Panel (al)²cuadrado`;
}
window.addEventListener('hashchange', () => {
  if (!E.sitio) return; // todavía cargando
  const [v, sub] = decodeURIComponent(location.hash.slice(1)).split('/');
  if (VISTAS[v] && VISTAS[v].puede(E.usuario) && (v !== E.vista || (sub || '') !== E.sub)) irA(v, sub);
});

// ======================= vista previa =======================
// qué se muestra: { pagina (índice), item (índice en la colección) } o un sitio distinto (historial)
const enVista = { pagina: 0, item: 0, sitio: null };
export function mostrarEnVista(opciones) { Object.assign(enVista, { sitio: null }, opciones); refrescarVista({ forzar: true }); }

function infoVista(sitio) {
  const indice = Math.min(enVista.pagina ?? E.pagina, sitio.paginas.length - 1);
  const pagina = sitio.paginas[indice];
  if (!pagina) return null;
  if (pagina.coleccion) {
    const items = sitio.colecciones[pagina.coleccion]?.items || [];
    const i = Math.min(enVista.item || 0, Math.max(0, items.length - 1));
    const item = items[i];
    const slug = item ? slugItem(pagina, item) : pagina.slug;
    return { pagina, indice, item, itemCamino: item ? `colecciones.${pagina.coleccion}.items.${i}` : null, slug, archivo: archivoDeSlug(slug) };
  }
  return { pagina, indice, slug: pagina.slug, archivo: archivoDeSlug(pagina.slug) };
}

const ANCHOS = { compu: 1440, tablet: 820, celu: 390 };
function crearMarco() {
  const iframe = el('iframe', { id: 'marco', title: 'Vista previa de la página', sandbox: 'allow-scripts allow-same-origin allow-popups allow-forms' });
  const cont = el('div', { class: 'escenario', id: 'escenario' }, [el('div', { class: 'escenario__hoja', id: 'hoja' }, [iframe])]);
  iframe.addEventListener('load', () => {
    const w = iframe.contentWindow;
    if (!w) return;
    try {
      if (scrollPendiente != null) { w.scrollTo({ top: scrollPendiente, behavior: 'instant' }); scrollPendiente = null; }
    } catch { /* nada */ }
  });
  new ResizeObserver(ajustarEscala).observe(cont);
  return cont;
}
function ajustarEscala() {
  const cont = $('#escenario'); const hoja = $('#hoja'); const iframe = $('#marco');
  if (!cont || !iframe) return;
  const ancho = ANCHOS[E.dispositivo];
  const disponible = cont.clientWidth - 32;
  const escala = Math.min(1, disponible / ancho);
  const alto = (cont.clientHeight - 32) / escala;
  Object.assign(iframe.style, { width: ancho + 'px', height: alto + 'px', transform: `scale(${escala})` });
  Object.assign(hoja.style, { width: ancho * escala + 'px', height: alto * escala + 'px' });
  hoja.dataset.disp = E.dispositivo;
}
$$('.dispositivos button').forEach((b) => b.addEventListener('click', () => {
  E.dispositivo = b.dataset.disp;
  $$('.dispositivos button').forEach((x) => x.classList.toggle('activo', x === b));
  ajustarEscala();
  refrescarVista({ forzar: true });
}));

if (window.innerWidth < 900) {
  E.dispositivo = 'celu';
  $$('.dispositivos button').forEach((x) => x.classList.toggle('activo', x.dataset.disp === 'celu'));
}

let scrollPendiente = null;
let timerVista = null;
export function refrescarVista({ forzar = false, rapido = true } = {}) {
  clearTimeout(timerVista);
  timerVista = setTimeout(() => {
    const iframe = $('#marco');
    if (!iframe || !VISTAS[E.vista].vista) return;
    const sitio = enVista.sitio || E.sitio;
    const info = infoVista(sitio);
    if (!info) return;
    try { scrollPendiente = forzar && iframe.dataset.archivo !== info.archivo ? 0 : iframe.contentWindow?.scrollY ?? 0; } catch { scrollPendiente = 0; }
    iframe.dataset.archivo = info.archivo;
    iframe.dataset.rapido = rapido && !forzar ? '1' : '';
    iframe.dataset.soloVer = enVista.sitio ? '1' : '';
    const html = renderPagina(sitio, info, { preview: true, fotos: E.recien, ver: { css: E.version, js: E.version } });
    iframe.srcdoc = html;
    $('#vistaUrl').textContent = '/' + (info.archivo === 'index.html' ? '' : info.archivo.replace(/\.html$/, ''));
    ajustarEscala();
  }, forzar ? 0 : 220);
}

// API que usa el editor dentro de la vista previa (admin/editor-marco.js)
window.__al2 = {
  valor: (camino) => leer(E.sitio, camino),
  escribir: (camino, valor) => {
    if (enVista.sitio) return;
    escribir(E.sitio, camino, valor);
    cambio({ vista: false });
    refrescarLateral && refrescarLateral();
  },
  termino: (huboCambio) => { if (huboCambio) refrescarVista({ rapido: true }); },
  limpiar: limpiarRico,
  puedeEditar: (camino) => {
    if (enVista.sitio) return false;
    const u = E.usuario;
    if (camino.startsWith('paginas.')) return puede(u, 'textos') || puede(u, 'paginas');
    if (camino.startsWith('colecciones.marcas')) return puede(u, 'porfolio');
    if (camino.startsWith('colecciones.packs')) return puede(u, 'packs');
    if (/^(menu|pie|general)\./.test(camino)) return puede(u, 'menu');
    if (camino.startsWith('formularios.')) return puede(u, 'formularios');
    return esSuper(u);
  },
  puedeEstructura: () => !enVista.sitio && puede(E.usuario, 'paginas'),
  nombreTipo: (tipo) => SECCIONES[tipo]?.nombre || tipo,
  seleccionar: (camino) => {
    if (enVista.sitio || !camino.startsWith('paginas.')) return;
    if (E.vista !== 'paginas') { location.hash = '#paginas'; setTimeout(() => abrirSeccion(camino, { sinResaltar: true }), 60); } else if (E.seccion !== camino) abrirSeccion(camino, { sinResaltar: true });
  },
  accion: (camino, accion) => accionSeccion(camino, accion),
  elegirFoto: async (camino, caminoAlt) => {
    const tipo = /video/.test(camino) ? 'video' : 'imagen';
    const r = await elegirMedio({ tipo, actual: leer(E.sitio, camino) });
    if (!r) return;
    escribir(E.sitio, camino, r.ruta);
    if (caminoAlt && r.alt && !leer(E.sitio, caminoAlt)) escribir(E.sitio, caminoAlt, r.alt);
    cambio(); refrescarLateral && refrescarLateral();
  },
  editarLink: async (camino) => {
    const actual = leer(E.sitio, camino) || '';
    const ops = opcionesDeLink();
    const sel = el('select', { class: 'campo__select' }, [el('option', { value: '', text: '— Elegir de la lista —' }), ...ops.map((o) => el('option', { value: o.valor, text: `${o.grupo}: ${o.texto.trim()}` }))]);
    const input = el('input', { type: 'text', class: 'campo__input', value: actual });
    sel.addEventListener('change', () => { if (sel.value) input.value = sel.value; });
    modal({
      titulo: '¿A dónde lleva?', ancho: 520,
      contenido: [el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Elegí una página o parte de la web' }), sel]), el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'o escribí la dirección' }), input])],
      acciones: [{ texto: 'Cancelar', clase: 'boton--suave' }, { texto: 'Listo', clase: 'boton--primario', accion: () => { escribir(E.sitio, camino, input.value.trim()); cambio(); refrescarLateral && refrescarLateral(); } }],
    });
  },
  atajo: (e) => atajos(e),
};

// ======================= barra de arriba =======================
function pintarUsuario() {
  const u = E.usuario;
  $('#usuarioNombre').textContent = u.nombre || u.usuario;
  $('#usuarioRol').textContent = esSuper(u) ? 'Super admin' : 'Editor';
  $('#btnPublicar').hidden = !puede(u, 'publicar');
}
$('#usuarioBtn').addEventListener('click', () => { $('#usuarioMenu').hidden = !$('#usuarioMenu').hidden; });
document.addEventListener('click', (e) => { if (!e.target.closest('.usuario')) $('#usuarioMenu').hidden = true; });
$('#btnSalir').addEventListener('click', salir);
$('#btnMiClave').addEventListener('click', () => cambiarMiClave());

function actualizarBarra() {
  $('#deshacer').disabled = !puedeDeshacer();
  $('#rehacer').disabled = !puedeRehacer();
  const estado = $('#estado');
  const pendientes = sinPublicar();
  if (hayCambios()) { estado.textContent = 'Cambios sin guardar'; estado.className = 'estado estado--sucio'; }
  else if (E.borrador && pendientes) { estado.textContent = `Borrador guardado ${fechaLinda(E.borrador.fecha)}${E.borrador.autor && E.borrador.autor !== (E.usuario.nombre || E.usuario.usuario) ? ' por ' + E.borrador.autor : ''}`; estado.className = 'estado estado--borrador'; }
  else if (pendientes) { estado.textContent = 'Cambios sin publicar'; estado.className = 'estado estado--borrador'; }
  else { estado.textContent = 'Todo publicado'; estado.className = 'estado estado--ok'; }
  $('#btnBorrador').disabled = !hayCambios();
  $('#btnPublicar').disabled = !pendientes;
  $('#btnDescartar').hidden = !(E.borrador || hayCambios());
}

alCambiar((info) => {
  actualizarBarra();
  if (info.tipo === 'deshacer' || info.tipo === 'rehacer' || info.todo) { irA(E.vista, E.sub); return; }
  if (info.vista !== false) refrescarVista();
  programarAutoguardado();
});

$('#deshacer').addEventListener('click', () => { if (deshacer()) aviso('Deshecho', 'info', 1500); });
$('#rehacer').addEventListener('click', () => { if (rehacer()) aviso('Rehecho', 'info', 1500); });

function atajos(e) {
  const mod = e.metaKey || e.ctrlKey;
  if (!mod) return false;
  const k = e.key.toLowerCase();
  const enTexto = e.target?.closest?.('input,textarea,[contenteditable="true"]');
  if (k === 'z' && !e.shiftKey && !enTexto) { e.preventDefault(); deshacer(); return true; }
  if ((k === 'z' && e.shiftKey) || k === 'y') { if (!enTexto) { e.preventDefault(); rehacer(); return true; } }
  if (k === 's') { e.preventDefault(); guardarBorrador(); return true; }
  return false;
}
document.addEventListener('keydown', atajos);

// ======================= borrador y publicación =======================
let autoTimer = null;
function programarAutoguardado() {
  clearTimeout(autoTimer);
  if (!E.conexiones.kv) return;
  autoTimer = setTimeout(() => { if (hayCambios()) guardarBorrador({ silencioso: true }); }, 30_000);
}

async function guardarBorrador({ silencioso = false, forzar = false } = {}) {
  if (!hayCambios()) return true;
  if (!E.conexiones.kv) { if (!silencioso) aviso('Para guardar borradores hay que conectar Cloudflare KV (ver README). Podés publicar directamente.', 'error'); return false; }
  const btn = $('#btnBorrador');
  btn.disabled = true; btn.textContent = 'Guardando…';
  try {
    const r = await api('/api/borrador', { method: 'PUT', body: { sitio: E.sitio, rev: E.borrador?.rev ?? null, base: E.borrador?.base || E.sha, forzar } });
    E.borrador = { rev: r.rev, autor: r.autor, fecha: r.fecha, base: E.borrador?.base || E.sha };
    E.guardado = JSON.stringify(E.sitio);
    if (!silencioso) aviso('Borrador guardado. Todavía no está en la web: tocá Publicar cuando quieras.');
    return true;
  } catch (e) {
    if (e.status === 409 && e.datos?.conflicto) {
      const pisar = await confirmar(`${e.datos.autor} guardó otro borrador ${fechaLinda(e.datos.fecha)} mientras editabas. ¿Guardar el tuyo encima? (Lo de ${e.datos.autor} que no esté en tu versión se pierde.)`, { si: 'Guardar el mío', peligro: true });
      if (pisar) return guardarBorrador({ silencioso, forzar: true });
    } else if (!silencioso) aviso(e.message, 'error');
    return false;
  } finally {
    btn.textContent = 'Guardar borrador';
    actualizarBarra();
  }
}
$('#btnBorrador').addEventListener('click', () => guardarBorrador());

// combina cambios cuando alguien publicó mientras tanto (por página y por bloque del sitio)
function combinar(base, mio, suyo) {
  const res = copia(suyo);
  const conflictos = [];
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const k of new Set([...Object.keys(mio), ...Object.keys(suyo)])) {
    if (k === 'paginas') continue;
    if (!igual(mio[k], base[k])) { if (!igual(suyo[k], base[k]) && !igual(suyo[k], mio[k])) conflictos.push(k); res[k] = copia(mio[k]); }
  }
  const porId = (lista) => new Map((lista || []).map((p) => [p.id || p.slug, p]));
  const b = porId(base.paginas); const m = porId(mio.paginas); const s = porId(suyo.paginas);
  const orden = (mio.paginas || []).map((p) => p.id || p.slug);
  (suyo.paginas || []).forEach((p) => { const id = p.id || p.slug; if (!orden.includes(id) && !b.has(id)) orden.push(id); });
  res.paginas = orden.map((id) => {
    const pm = m.get(id); const ps = s.get(id); const pb = b.get(id);
    if (!pm) return null;
    if (!ps) return pb ? null : pm; // la borraron los otros (y yo no la cambié) o es nueva mía
    if (igual(pm, pb)) return ps;
    if (igual(ps, pb) || igual(ps, pm)) return pm;
    // los dos cambiaron la misma página: se combina sección por sección
    const sinSecciones = (p) => ({ ...p, secciones: null });
    const r = copia(pm);
    if (!igual(sinSecciones(pm), sinSecciones(pb)) && !igual(sinSecciones(ps), sinSecciones(pb))) conflictos.push(`ajustes de la página ${pm.nombre}`);
    else if (igual(sinSecciones(pm), sinSecciones(pb))) Object.assign(r, sinSecciones(copia(ps)), { secciones: r.secciones });
    const sb = new Map((pb.secciones || []).map((x) => [x.id, x]));
    const ss = new Map((ps.secciones || []).map((x) => [x.id, x]));
    r.secciones = (pm.secciones || []).map((x) => {
      const b = sb.get(x.id); const s = ss.get(x.id);
      if (!b || !s) return x;
      if (igual(x, b)) return copia(s);
      if (!igual(s, b) && !igual(s, x)) conflictos.push(`una sección de ${pm.nombre}`);
      return x;
    }).filter((x) => !(sb.has(x.id) && !ss.has(x.id) && igual(x, sb.get(x.id))));
    (ps.secciones || []).forEach((x, i) => { if (!sb.has(x.id) && !r.secciones.some((y) => y.id === x.id)) r.secciones.splice(Math.min(i, r.secciones.length), 0, copia(x)); });
    return r;
  }).filter(Boolean);
  return { sitio: res, conflictos };
}

async function publicar() {
  const mensaje = el('input', { type: 'text', class: 'campo__input', placeholder: 'Ej: cambié los precios de los packs' });
  modal({
    titulo: 'Publicar en la web', ancho: 520,
    contenido: [
      el('p', { class: 'modal__texto', text: 'Los cambios se ven en la web en 1 o 2 minutos. Cada publicación queda en el Historial y se puede volver atrás.' }),
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: '¿Qué cambiaste? (opcional, para el historial)' }), mensaje]),
    ],
    acciones: [{ texto: 'Cancelar', clase: 'boton--suave' }, { texto: 'Publicar', clase: 'boton--primario', accion: () => { enviarPublicacion(mensaje.value.trim()); } }],
  });
}

async function enviarPublicacion(mensaje, intento = 0) {
  const btn = $('#btnPublicar');
  btn.disabled = true; btn.textContent = 'Publicando…';
  try {
    const r = await api('/api/contenido', { method: 'PUT', body: { sitio: E.sitio, sha: E.sha, mensaje } });
    E.sha = r.sha;
    E.sitio.actualizado = r.actualizado;
    E.publicado = copia(E.sitio);
    E.base = JSON.stringify(E.publicado);
    E.guardado = JSON.stringify(E.sitio);
    E.borrador = null;
    $('#bandas').querySelector('[data-banda="borrador-viejo"]')?.remove();
    aviso('¡Publicado! La web se actualiza en 1 o 2 minutos.', 'ok', 7000);
  } catch (e) {
    if (e.status === 409 && intento === 0) {
      try {
        const ult = await api('/api/contenido');
        const { sitio, conflictos } = combinar(JSON.parse(E.base), E.sitio, normalizar(ult.publicado));
        const seguir = await confirmar(conflictos.length
          ? `Alguien publicó cambios mientras editabas. Los combiné con los tuyos, pero en ${conflictos.join(', ')} los dos cambiaron lo mismo: queda tu versión. ¿Publicar así?`
          : 'Alguien publicó cambios mientras editabas. Los combiné con los tuyos sin problemas. ¿Publicar?', { si: 'Publicar combinado' });
        if (seguir) {
          E.sha = ult.sha; E.base = JSON.stringify(normalizar(ult.publicado));
          reemplazarSitio(sitio);
          return enviarPublicacion(mensaje, 1);
        }
      } catch (e2) { aviso(e2.message, 'error'); }
    } else aviso(e.message, 'error');
  } finally {
    btn.textContent = 'Publicar';
    actualizarBarra();
  }
}
$('#btnPublicar').addEventListener('click', publicar);

$('#btnDescartar').addEventListener('click', async () => {
  if (!(await confirmar('¿Descartar el borrador y todos los cambios sin publicar? La web queda como está publicada ahora.', { si: 'Descartar', peligro: true }))) return;
  try {
    if (E.borrador) await api('/api/borrador', { method: 'DELETE' });
    E.borrador = null;
    reemplazarSitio(E.publicado);
    E.guardado = JSON.stringify(E.sitio);
    actualizarBarra();
    aviso('Listo, volviste a lo publicado.');
  } catch (e) { aviso(e.message, 'error'); }
});

window.addEventListener('beforeunload', (e) => { if (hayCambios()) { e.preventDefault(); e.returnValue = ''; } });

// ======================= quién más está editando =======================
function avisoBanda(id, texto, tipo = 'info') {
  const bandas = $('#bandas');
  let b = bandas.querySelector(`[data-banda="${id}"]`);
  if (!texto) { b?.remove(); return; }
  if (!b) { b = el('div', { class: 'banda banda--' + tipo, 'data-banda': id }); bandas.append(b); }
  b.innerHTML = '';
  b.append(el('span', { text: texto }), el('button', { class: 'icono', text: '✕', onclick: () => b.remove() }));
}
async function presencia() {
  const donde = VISTAS[E.vista]?.titulo + (E.vista === 'paginas' ? ' › ' + (E.sitio.paginas[E.pagina]?.nombre || '') : '');
  try {
    const r = await api('/api/presencia', { method: 'POST', body: { donde } });
    const otros = (r.otros || []).filter((o) => o.usuario !== E.usuario.usuario || true);
    avisoBanda('presencia', otros.length ? `👀 ${otros.map((o) => `${o.nombre} (${o.donde})`).join(', ')} también ${otros.length > 1 ? 'están' : 'está'} editando. Coordinen: si los dos publican, se combinan los cambios, pero conviene no tocar lo mismo.` : '', 'aviso');
  } catch { /* nada */ }
  setTimeout(presencia, 25_000);
}

// ======================= arranque =======================
$('#vistaAbrir').addEventListener('click', () => {
  const info = infoVista(E.sitio);
  window.open('/' + (info?.archivo === 'index.html' ? '' : info?.archivo || ''), '_blank', 'noopener');
});
inicio();
