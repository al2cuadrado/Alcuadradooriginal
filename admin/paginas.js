// Páginas y secciones: crear, renombrar, cambiar dirección, ocultar, borrar, ordenar;
// agregar secciones desde la biblioteca, moverlas (también entre columnas), duplicarlas,
// ocultarlas, borrarlas y guardarlas como bloque reutilizable.
import { E, el, $, $$, aviso, modal, confirmar, copia, cambio, pedirTexto, leer } from './estado.js';
import { formulario, campo, campoImagen } from './campos.js';
import { SECCIONES, GRUPOS } from '../lib/secciones.js';
import { validarSlug, archivoDeSlug, RESERVADAS } from '../lib/sitio.js';
import { nuevoId, slugificar, plano } from '../lib/util.js';
import { puede, esSuper } from '../lib/permisos.js';
import { irA, mostrarEnVista, refrescarVista } from './panel.js';

let lateralActual = null;
let formActual = null;

const pagina = () => E.sitio.paginas[E.pagina];
const puedeEstructura = () => puede(E.usuario, 'paginas');

// ---------- caminos ----------
// "paginas.0.secciones.3" o "paginas.0.secciones.3.columnas.1.bloques.0"
function ubicar(camino) {
  const p = camino.split('.');
  const i = Number(p.pop());
  return { lista: leer(E.sitio, p.join('.')), i, caminoLista: p.join('.') };
}
const seccionDe = (camino) => leer(E.sitio, camino);

function resumen(sec) {
  const tipo = SECCIONES[sec.tipo];
  const txt = ['titulo', 'texto', 'frase', 'antetitulo'].map((k) => sec[k]).find((v) => typeof v === 'string' && v && !/^assets\//.test(v));
  return plano(txt || '').slice(0, 48) || tipo?.descripcion?.slice(0, 48) || '';
}

function nuevaSeccion(tipo) {
  return { id: nuevoId(), tipo, ...copia(SECCIONES[tipo].nuevo()) };
}
function conIdsNuevos(sec) {
  const s = copia(sec);
  s.id = nuevoId();
  (s.columnas || []).forEach((c) => (c.bloques || []).forEach((b) => { b.id = nuevoId(); }));
  if (s.ancla) s.ancla = s.ancla + '-2';
  return s;
}

// ---------- acciones sobre una sección (desde el lateral o desde la vista previa) ----------
export async function accionSeccion(camino, accion) {
  if (!puedeEstructura() && accion !== 'editar') { aviso('No tenés permiso para mover, ocultar o borrar secciones.', 'error'); return; }
  const { lista, i } = ubicar(camino);
  const sec = lista?.[i];
  if (!sec) return;
  if (accion === 'editar') { abrirSeccion(camino); return; }
  if (accion === 'subir' && i > 0) { [lista[i - 1], lista[i]] = [lista[i], lista[i - 1]]; E.seccion = null; }
  else if (accion === 'bajar' && i < lista.length - 1) { [lista[i + 1], lista[i]] = [lista[i], lista[i + 1]]; E.seccion = null; }
  else if (accion === 'duplicar') { lista.splice(i + 1, 0, conIdsNuevos(sec)); }
  else if (accion === 'ocultar') { sec.oculta = !sec.oculta; aviso(sec.oculta ? 'Sección oculta: no se ve en la web, pero sigue acá.' : 'La sección vuelve a verse.', 'info'); }
  else if (accion === 'guardar') { await guardarComoBloque(sec); return; }
  else if (accion === 'borrar') {
    if (!(await confirmar(`¿Borrar la sección "${SECCIONES[sec.tipo]?.nombre}"? Si solo querés que no se vea, mejor ocultala. (Se puede deshacer con ↶.)`, { si: 'Borrar', peligro: true }))) return;
    lista.splice(i, 1);
    E.seccion = null;
  } else return;
  cambio({ inmediato: true });
  pintarLateral();
}

async function guardarComoBloque(sec) {
  const nombre = await pedirTexto('Guardar como bloque reutilizable', { valor: SECCIONES[sec.tipo]?.nombre || '', etiqueta: 'Nombre del bloque', ayuda: 'Después lo vas a encontrar en "Agregar sección › Mis bloques" para usarlo en cualquier página.' });
  if (!nombre) return;
  E.sitio.bloques.push({ id: nuevoId(), nombre, seccion: copia(sec) });
  cambio({ vista: false });
  aviso('Bloque guardado en "Mis bloques".');
}

// ---------- biblioteca ----------
function biblioteca({ enColumna = false, alElegir }) {
  const coleccion = !!pagina()?.coleccion;
  const tipos = Object.entries(SECCIONES).filter(([k, t]) => {
    if (t.soloSuper && !esSuper(E.usuario)) return false;
    if (enColumna) return t.enColumna;
    if (t.soloColumna) return false;
    if (t.soloPlantilla && !coleccion) return false;
    return true;
  });
  const grupos = [...GRUPOS.filter((g) => tipos.some(([, t]) => t.grupo === g)), 'Mis bloques'];
  let actual = grupos[0];
  const pestañas = el('div', { class: 'biblio__grupos' });
  const grilla = el('div', { class: 'biblio__grilla' });
  const pintar = () => {
    pestañas.innerHTML = '';
    grupos.forEach((g) => pestañas.append(el('button', { type: 'button', class: g === actual ? 'activo' : '', text: g, onclick: () => { actual = g; pintar(); } })));
    grilla.innerHTML = '';
    if (actual === 'Mis bloques') {
      const bloques = E.sitio.bloques.filter((b) => !enColumna || SECCIONES[b.seccion.tipo]?.enColumna);
      if (!bloques.length) grilla.append(el('p', { class: 'ayuda', text: 'Todavía no guardaste bloques. En cualquier sección tocá ⋯ › "Guardar como bloque".' }));
      bloques.forEach((b) => grilla.append(el('div', { class: 'biblio__item' }, [
        el('button', { type: 'button', class: 'biblio__usar', onclick: () => { m.cerrar(); alElegir(conIdsNuevos(b.seccion)); } }, [
          el('span', { class: 'biblio__icono', text: SECCIONES[b.seccion.tipo]?.icono || '▢' }),
          el('strong', { text: b.nombre }), el('small', { text: SECCIONES[b.seccion.tipo]?.nombre || '' }),
        ]),
        puedeEstructura() && el('button', { type: 'button', class: 'icono biblio__borrar', title: 'Borrar bloque guardado', text: '✕', onclick: async () => {
          if (!(await confirmar(`¿Borrar el bloque guardado "${b.nombre}"? Las páginas que ya lo usan no cambian.`, { si: 'Borrar', peligro: true }))) return;
          E.sitio.bloques = E.sitio.bloques.filter((x) => x !== b); cambio({ vista: false }); pintar();
        } }),
      ])));
      return;
    }
    tipos.filter(([, t]) => t.grupo === actual).forEach(([k, t]) => grilla.append(el('div', { class: 'biblio__item' }, [
      el('button', { type: 'button', class: 'biblio__usar', onclick: () => { m.cerrar(); alElegir(nuevaSeccion(k)); } }, [
        el('span', { class: 'biblio__icono', text: t.icono }), el('strong', { text: t.nombre }), el('small', { text: t.descripcion }),
      ]),
    ])));
  };
  const m = modal({ titulo: enColumna ? 'Agregar a la columna' : 'Agregar sección', ancho: 920, contenido: [pestañas, grilla] });
  pintar();
}

function agregarSeccion(despuesDe) {
  biblioteca({
    alElegir: (sec) => {
      const lista = pagina().secciones;
      let i = lista.length;
      if (despuesDe) { const u = ubicar(despuesDe); if (u.caminoLista === `paginas.${E.pagina}.secciones`) i = u.i + 1; }
      lista.splice(i, 0, sec);
      cambio({ inmediato: true });
      abrirSeccion(`paginas.${E.pagina}.secciones.${i}`);
      setTimeout(() => resaltar(`paginas.${E.pagina}.secciones.${i}`), 500);
    },
  });
}

function resaltar(camino) {
  try { $('#marco')?.contentWindow?.__al2marco?.resaltar(camino); } catch { /* nada */ }
}

// ---------- árbol de secciones con arrastrar y soltar ----------
function filaSeccion(sec, camino, i, total) {
  const t = SECCIONES[sec.tipo] || { nombre: sec.tipo, icono: '?' };
  const est = puedeEstructura();
  const menu = el('details', { class: 'menu-mini' }, [
    el('summary', { class: 'icono', title: 'Más acciones', text: '⋯' }),
    el('div', { class: 'menu-mini__lista' }, [
      ['subir', '↑ Subir', i === 0], ['bajar', '↓ Bajar', i === total - 1], ['duplicar', '⧉ Duplicar'], ['guardar', '★ Guardar como bloque'],
      ['ocultar', sec.oculta ? '👁 Mostrar' : '🙈 Ocultar'], ['borrar', '🗑 Borrar'],
    ].map(([a, txt, des]) => el('button', { type: 'button', text: txt, disabled: des, class: a === 'borrar' ? 'peligro' : '', onclick: (e) => { e.target.closest('details').open = false; accionSeccion(camino, a); } }))),
  ]);
  const fila = el('div', { class: 'sec' + (sec.oculta ? ' sec--oculta' : '') + (E.seccion === camino ? ' activo' : ''), 'data-camino': camino, draggable: est ? 'true' : 'false' }, [
    est && el('span', { class: 'asa', title: 'Arrastrá para mover', text: '⋮⋮' }),
    el('button', { type: 'button', class: 'sec__abrir', onclick: () => abrirSeccion(camino), onmouseenter: () => resaltar(camino) }, [
      el('span', { class: 'sec__icono', text: t.icono }),
      el('span', { class: 'sec__textos' }, [el('strong', { text: t.nombre }), el('small', { text: (sec.oculta ? 'Oculta · ' : '') + resumen(sec) })]),
    ]),
    est && el('button', { type: 'button', class: 'icono', title: sec.oculta ? 'Mostrar' : 'Ocultar sin borrar', text: sec.oculta ? '🙈' : '👁', onclick: () => accionSeccion(camino, 'ocultar') }),
    est && menu,
  ]);
  if (sec.tipo !== 'columnas') return fila;
  const cols = el('div', { class: 'sec__cols' }, (sec.columnas || []).map((col, c) => {
    const lista = el('div', { class: 'sec__col', 'data-lista': `${camino}.columnas.${c}.bloques` }, [el('span', { class: 'sec__col-titulo', text: `Columna ${c + 1}` })]);
    (col.bloques || []).forEach((b, j) => lista.append(filaSeccion(b, `${camino}.columnas.${c}.bloques.${j}`, j, col.bloques.length)));
    if (est) lista.append(el('button', { type: 'button', class: 'sec__col-agregar', text: '+ Agregar acá', onclick: () => biblioteca({ enColumna: true, alElegir: (b) => { col.bloques = col.bloques || []; col.bloques.push(b); cambio({ inmediato: true }); pintarLateral(); } }) }));
    return lista;
  }));
  return el('div', { class: 'sec-grupo' }, [fila, cols]);
}

function activarArrastre(arbol) {
  let origen = null;
  arbol.addEventListener('dragstart', (e) => {
    const fila = e.target.closest('.sec[data-camino]');
    if (!fila) return;
    origen = fila.dataset.camino;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', origen);
    setTimeout(() => fila.classList.add('arrastrando'), 0);
  });
  const limpiar = () => $$('.sobre, .sobre--abajo, .sobre-lista', arbol).forEach((x) => x.classList.remove('sobre', 'sobre--abajo', 'sobre-lista'));
  arbol.addEventListener('dragend', () => { origen = null; limpiar(); $$('.arrastrando', arbol).forEach((x) => x.classList.remove('arrastrando')); });
  const destinoDe = (e) => {
    const fila = e.target.closest('.sec[data-camino]');
    if (fila && fila.dataset.camino !== origen && !fila.dataset.camino.startsWith(origen + '.')) {
      const r = fila.getBoundingClientRect();
      const abajo = e.clientY > r.top + r.height / 2;
      const { caminoLista, i } = ubicar(fila.dataset.camino);
      return { fila, caminoLista, i: i + (abajo ? 1 : 0), abajo };
    }
    const lista = e.target.closest('[data-lista]');
    if (lista && !lista.dataset.lista.startsWith(origen + '.')) return { lista, caminoLista: lista.dataset.lista, i: leer(E.sitio, lista.dataset.lista)?.length || 0 };
    return null;
  };
  arbol.addEventListener('dragover', (e) => {
    if (!origen) return;
    const d = destinoDe(e);
    limpiar();
    if (!d) return;
    const sec = seccionDe(origen);
    if (/\.columnas\.\d+\.bloques$/.test(d.caminoLista) && !SECCIONES[sec?.tipo]?.enColumna) return; // no entra en una columna
    if (!/\.columnas\.\d+\.bloques$/.test(d.caminoLista) && SECCIONES[sec?.tipo]?.soloColumna) return;
    e.preventDefault();
    if (d.fila) { d.fila.classList.add('sobre'); if (d.abajo) d.fila.classList.add('sobre--abajo'); } else d.lista.classList.add('sobre-lista');
  });
  arbol.addEventListener('drop', (e) => {
    if (!origen) return;
    const d = destinoDe(e);
    if (!d) return;
    e.preventDefault();
    const o = ubicar(origen);
    const destinoLista = leer(E.sitio, d.caminoLista);
    if (!destinoLista) return;
    let i = d.i;
    const [x] = o.lista.splice(o.i, 1);
    if (destinoLista === o.lista && i > o.i) i -= 1;
    destinoLista.splice(i, 0, x);
    E.seccion = null;
    origen = null;
    cambio({ inmediato: true });
    pintarLateral();
  });
}

// ---------- editor de una sección ----------
export function abrirSeccion(camino, { sinResaltar = false } = {}) {
  const m = camino.match(/^paginas\.(\d+)\./);
  if (m && Number(m[1]) !== E.pagina) { E.pagina = Number(m[1]); mostrarEnVista({ pagina: E.pagina, item: 0 }); }
  E.seccion = camino;
  pintarLateral();
  if (!sinResaltar) resaltar(camino);
}

function editorSeccion(cont, camino) {
  const sec = seccionDe(camino);
  if (!sec) { E.seccion = null; return pintarLateral(); }
  const tipo = SECCIONES[sec.tipo] || { nombre: sec.tipo, campos: [] };
  let pestaña = 'contenido';
  const cuerpo = el('div', { class: 'editor__cuerpo' });
  const tabs = el('div', { class: 'segmentos' });
  const pintar = () => {
    tabs.innerHTML = '';
    [['contenido', 'Contenido'], ...(puedeEstructura() ? [['estilo', 'Estilo']] : [])].forEach(([k, t]) => tabs.append(el('button', { type: 'button', class: pestaña === k ? 'activo' : '', text: t, onclick: () => { pestaña = k; pintar(); } })));
    cuerpo.innerHTML = '';
    if (pestaña === 'contenido') {
      if (tipo.descripcion) cuerpo.append(el('p', { class: 'ayuda', text: tipo.descripcion + ' También podés tocar los textos y fotos directamente en la vista previa.' }));
      if (sec.tipo === 'columnas') cuerpo.append(editorColumnas(sec));
      formActual = formulario(tipo.campos || [], sec, () => cambio());
      cuerpo.append(formActual);
      if (sec.tipo === 'marca') cuerpo.append(el('p', { class: 'ayuda' }, ['El nombre, la descripción y las fotos de cada marca se editan en ', el('a', { href: '#porfolio', text: 'Porfolio' }), '.']));
    } else {
      cuerpo.append(editorEstilo(sec));
    }
  };
  pintar();
  cont.append(
    el('div', { class: 'editor__cabeza' }, [
      el('button', { type: 'button', class: 'volver', text: '← Secciones', onclick: () => { E.seccion = null; formActual = null; pintarLateral(); } }),
      el('div', { class: 'editor__titulo' }, [el('span', { class: 'sec__icono', text: tipo.icono }), el('h2', { text: tipo.nombre })]),
      puedeEstructura() && el('div', { class: 'editor__acciones' }, [
        el('button', { type: 'button', class: 'icono', title: sec.oculta ? 'Mostrar' : 'Ocultar', text: sec.oculta ? '🙈' : '👁', onclick: () => accionSeccion(camino, 'ocultar') }),
        el('button', { type: 'button', class: 'icono', title: 'Duplicar', text: '⧉', onclick: () => accionSeccion(camino, 'duplicar') }),
        el('button', { type: 'button', class: 'icono', title: 'Guardar como bloque', text: '★', onclick: () => accionSeccion(camino, 'guardar') }),
        el('button', { type: 'button', class: 'icono peligro', title: 'Borrar', text: '🗑', onclick: () => accionSeccion(camino, 'borrar') }),
      ]),
    ]),
    sec.oculta ? el('p', { class: 'banda banda--aviso', text: 'Esta sección está oculta: no se ve en la web.' }) : null,
    tabs, cuerpo,
  );
}

function editorColumnas(sec) {
  const n = (sec.columnas || []).length;
  const s = el('select', { class: 'campo__select' }, [2, 3, 4].map((x) => el('option', { value: x, text: x + ' columnas', selected: x === n })));
  s.addEventListener('change', () => {
    const k = Number(s.value);
    sec.columnas = sec.columnas || [];
    while (sec.columnas.length < k) sec.columnas.push({ bloques: [{ id: nuevoId(), tipo: 'texto', texto: 'Escribí acá.' }] });
    if (sec.columnas.length > k) {
      const sobrantes = sec.columnas.splice(k).flatMap((c) => c.bloques || []);
      sec.columnas[k - 1].bloques.push(...sobrantes);
    }
    cambio({ inmediato: true }); pintarLateral();
  });
  return el('div', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Cantidad de columnas' }), s,
    el('small', { class: 'campo__ayuda', text: 'Los bloques de cada columna se agregan, ordenan y mueven entre columnas desde la lista de secciones (volvé con "← Secciones").' })]);
}

function editorEstilo(sec) {
  const e = (sec.estilo = sec.estilo || {});
  const c = (def) => campo(def, e, () => cambio());
  const caja = el('div', { class: 'form' }, [
    el('p', { class: 'ayuda', text: 'Cambios de estilo solo para esta sección. Si no tocás nada, queda como el diseño original.' }),
    c({ k: 'fondo_color', l: 'Color de fondo', t: 'color' }),
    el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: 'Sin color de fondo', onclick: () => { delete e.fondo_color; cambio(); pintarLateral(); } }),
    el('div', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Foto de fondo' }), campoImagen(e, 'fondo_foto', null, () => cambio())]),
    c({ k: 'texto', l: 'Color del texto', t: 'opciones', o: [['', 'Como está'], ['claro', 'Claro (sobre fondos oscuros)'], ['oscuro', 'Oscuro (sobre fondos claros)']] }),
    c({ k: 'espaciado', l: 'Espacio arriba y abajo', t: 'opciones', o: [['', 'Normal'], ['compacto', 'Menos espacio'], ['amplio', 'Más espacio'], ['sin', 'Sin espacio']] }),
    c({ k: 'alineacion', l: 'Alineación del texto', t: 'opciones', o: [['', 'Como está'], ['izq', 'Izquierda'], ['centro', 'Centro'], ['der', 'Derecha']] }),
    c({ k: 'animacion', l: 'Animación de entrada', t: 'opciones', o: [['', 'La de siempre'], ['aparecer', 'Solo aparecer (sin subir)'], ['subir', 'Aparecer subiendo'], ['ninguna', 'Ninguna (aparece quieta)']] }),
    campo({ k: 'ancla', l: 'Nombre para links (ancla)', t: 'texto', ayuda: 'Ej: "contacto" permite linkear a esta parte con #contacto. Solo letras, números y guiones.' }, sec, () => { sec.ancla = slugificar(sec.ancla).replace(/^-+|-+$/g, ''); cambio(); }),
    esSuper(E.usuario) && c({ k: 'clase', l: 'Clases CSS extra (avanzado)', t: 'texto' }),
  ]);
  return caja;
}

// ---------- páginas: crear, ajustes, borrar ----------
const PLANTILLAS = {
  blanco: { nombre: 'En blanco', desc: 'Una página vacía para armar desde cero.', secciones: () => [] },
  servicio: { nombre: 'Servicio', desc: 'Portada, explicación, foto + texto, preguntas y formulario.', secciones: () => ['hero-flotante', 'titulo-texto', 'foto-texto', 'preguntas', 'formulario'] },
  sobre: { nombre: 'Sobre nosotros', desc: 'Portada, quiénes somos, razones, números y llamada a la acción.', secciones: () => ['hero-flotante', 'foto-texto', 'razones', 'numeros', 'llamada'] },
  landing: { nombre: 'Promoción / landing', desc: 'Portada, números, packs, testimonios y formulario.', secciones: () => ['hero-flotante', 'numeros', 'packs-tarjetas', 'testimonios', 'formulario'] },
  galeria: { nombre: 'Galería', desc: 'Título, galería de fotos y botones.', secciones: () => ['titulo', 'galeria', 'botones'] },
};

function liberarSlug(slug) {
  E.sitio.redirecciones_auto = (E.sitio.redirecciones_auto || []).filter((r) => r.desde !== slug);
  E.sitio.paginas.forEach((p) => { if (p.direcciones_viejas) p.direcciones_viejas = p.direcciones_viejas.filter((x) => x !== slug); });
}

function nuevaPagina() {
  const nombre = el('input', { type: 'text', class: 'campo__input', placeholder: 'Ej: Fotografía' });
  const slug = el('input', { type: 'text', class: 'campo__input' });
  let slugTocado = false;
  nombre.addEventListener('input', () => { if (!slugTocado) slug.value = slugificar(nombre.value); });
  slug.addEventListener('input', () => { slugTocado = true; });
  let modo = 'blanco';
  const copiaDe = el('select', { class: 'campo__select' }, E.sitio.paginas.filter((p) => !p.coleccion).map((p) => el('option', { value: p.id, text: p.nombre })));
  const opciones = el('div', { class: 'plantillas' });
  const pintar = () => {
    opciones.innerHTML = '';
    [...Object.entries(PLANTILLAS), ['copia', { nombre: 'Copia de otra página', desc: 'Duplica una página que ya existe.' }]].forEach(([k, p]) => opciones.append(el('button', { type: 'button', class: 'plantilla' + (modo === k ? ' activo' : ''), onclick: () => { modo = k; pintar(); } }, [el('strong', { text: p.nombre }), el('small', { text: p.desc })])));
    copiaDe.hidden = modo !== 'copia';
  };
  pintar();
  const alMenu = el('input', { type: 'checkbox', checked: puede(E.usuario, 'menu') });
  modal({
    titulo: 'Nueva página', ancho: 720,
    contenido: [
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Nombre' }), nombre]),
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Dirección' }), el('div', { class: 'prefijo' }, [el('span', { text: (E.sitio.ajustes.dominio || '').replace(/^https?:\/\//, '') + '/' }), slug])]),
      el('span', { class: 'campo__etiqueta', text: '¿Cómo arranca?' }), opciones, copiaDe,
      puede(E.usuario, 'menu') && el('label', { class: 'campo--check' }, [alMenu, el('span', { text: 'Agregarla al menú' })]),
    ],
    acciones: [{ texto: 'Cancelar', clase: 'boton--suave' }, { texto: 'Crear página', clase: 'boton--primario', accion: () => {
      const s = slugificar(slug.value || nombre.value);
      const err = validarSlug(s) || (E.sitio.paginas.some((p) => p.slug === s) ? 'Ya hay una página con esa dirección.' : '');
      if (!nombre.value.trim()) { aviso('Poné un nombre a la página.', 'error'); return false; }
      if (err) { aviso(err, 'error'); return false; }
      let p;
      if (modo === 'copia') {
        const base = E.sitio.paginas.find((x) => x.id === copiaDe.value);
        p = copia(base);
        p.secciones = p.secciones.map(conIdsNuevos);
        delete p.direcciones_viejas;
      } else {
        p = { secciones: PLANTILLAS[modo].secciones().map(nuevaSeccion) };
      }
      Object.assign(p, { id: nuevoId(), slug: s, nombre: nombre.value.trim(), oculta: false, google: { titulo: `${nombre.value.trim()} — ${plano(E.sitio.general.nombre || '')}`, descripcion: p.google?.descripcion || '' } });
      liberarSlug(s);
      E.sitio.paginas.push(p);
      if (alMenu.checked && puede(E.usuario, 'menu')) E.sitio.menu.items.push({ texto: p.nombre, link: archivoDeSlug(s), sub: [] });
      E.pagina = E.sitio.paginas.length - 1;
      E.seccion = null;
      cambio({ inmediato: true });
      mostrarEnVista({ pagina: E.pagina, item: 0 });
      pintarLateral();
      aviso('Página creada. Acordate de publicar para que aparezca en la web.');
    } }],
  });
}

function reemplazarLinks(viejo, nuevo) {
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach((x, i) => { if (typeof x === 'string') v[i] = cambiar(x); else walk(x); });
    else if (v && typeof v === 'object') Object.keys(v).forEach((k) => { if (typeof v[k] === 'string') v[k] = cambiar(v[k]); else walk(v[k]); });
  };
  const cambiar = (s) => (s === viejo || s.startsWith(viejo + '#') ? nuevo + s.slice(viejo.length) : s.replace(new RegExp(`href="${viejo.replace('.', '\\.')}(#[^"]*)?"`, 'g'), (m, a) => `href="${nuevo}${a || ''}"`));
  walk(E.sitio);
}

function ajustesPagina() {
  const p = pagina();
  const publicada = E.publicado?.paginas?.find((x) => x.id === p.id);
  const slugAntes = p.slug;
  const g = (p.google = p.google || {});
  const datos = { nombre: p.nombre, slug: p.slug, titulo: g.titulo || '', descripcion: g.descripcion || '', imagen: g.imagen || '', noindex: !!g.noindex, oculta: !!p.oculta, prioridad: p.sitemap?.prioridad || '0.8', url: p.url || '' };
  const contador = (input, max) => { const s = el('small', { class: 'contador' }); const f = () => { s.textContent = `${input.value.length}/${max}`; s.classList.toggle('pasado', input.value.length > max); }; input.addEventListener('input', f); f(); return s; };
  const nombre = el('input', { type: 'text', class: 'campo__input', value: datos.nombre });
  const slug = el('input', { type: 'text', class: 'campo__input', value: datos.slug, disabled: p.slug === 'index' || p.slug === '404' });
  const titulo = el('input', { type: 'text', class: 'campo__input', value: datos.titulo });
  const desc = el('textarea', { class: 'campo__input', rows: 3 });
  desc.value = datos.descripcion;
  const vista = el('div', { class: 'google' });
  const pintarGoogle = () => {
    vista.innerHTML = '';
    vista.append(el('span', { class: 'google__url', text: (E.sitio.ajustes.dominio || '') + '/' + (slug.value === 'index' ? '' : slug.value) }), el('span', { class: 'google__titulo', text: titulo.value || nombre.value }), el('span', { class: 'google__desc', text: desc.value || 'Sin descripción: Google va a elegir un pedazo de texto de la página.' }));
  };
  [titulo, desc, slug, nombre].forEach((x) => x.addEventListener('input', pintarGoogle));
  pintarGoogle();
  const oculta = el('input', { type: 'checkbox', checked: datos.oculta, disabled: p.slug === 'index' });
  const noindex = el('input', { type: 'checkbox', checked: datos.noindex });
  const prioridad = el('select', { class: 'campo__select' }, [['1.0', 'Máxima'], ['0.9', 'Muy alta'], ['0.8', 'Normal'], ['0.6', 'Baja'], ['0.4', 'Muy baja']].map(([v, t]) => el('option', { value: v, text: t, selected: datos.prioridad === v })));
  const img = { imagen: datos.imagen };
  const urlCol = el('input', { type: 'text', class: 'campo__input', value: datos.url });
  const puedeE = puedeEstructura();
  modal({
    titulo: 'Ajustes de la página', ancho: 680,
    contenido: [
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Nombre (para el panel)' }), nombre]),
      p.coleccion
        ? el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Dirección de cada página ({slug} = la dirección de cada marca)' }), urlCol])
        : el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Dirección' }), el('div', { class: 'prefijo' }, [el('span', { text: (E.sitio.ajustes.dominio || '').replace(/^https?:\/\//, '') + '/' }), slug]),
          publicada && el('small', { class: 'campo__ayuda', text: 'Si la cambiás, la dirección vieja redirige sola a la nueva y se actualizan los links de la web.' })]),
      el('h3', { text: 'Cómo aparece en Google' }), vista,
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Título para Google' }), titulo, contador(titulo, 60)]),
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Descripción para Google' }), desc, contador(desc, 160)]),
      el('div', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Imagen al compartir en redes (WhatsApp, Facebook…)' }), campoImagen(img, 'imagen', null, () => {})]),
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Importancia en el mapa del sitio' }), prioridad]),
      el('label', { class: 'campo--check' }, [noindex, el('span', { text: 'Que Google no la muestre' })]),
      puedeE && el('label', { class: 'campo--check' }, [oculta, el('span', { text: 'Ocultar la página (no se publica)' })]),
      puedeE && p.slug !== 'index' && p.slug !== '404' && el('div', { class: 'pila pila--fila' }, [
        el('button', { type: 'button', class: 'boton boton--suave', text: '⧉ Duplicar página', onclick: () => { document.querySelector('.modal')?.remove(); duplicarPagina(); } }),
        !p.coleccion && el('button', { type: 'button', class: 'boton boton--peligro', text: '🗑 Borrar página', onclick: () => { document.querySelector('.modal')?.remove(); borrarPagina(); } }),
      ]),
    ],
    acciones: [{ texto: 'Cancelar', clase: 'boton--suave' }, { texto: 'Guardar', clase: 'boton--primario', accion: () => {
      const nuevoSlug = slugificar(slug.value);
      if (!p.coleccion && p.slug !== 'index' && p.slug !== '404' && nuevoSlug !== slugAntes) {
        const err = validarSlug(nuevoSlug) || (E.sitio.paginas.some((x) => x !== p && x.slug === nuevoSlug) ? 'Ya hay una página con esa dirección.' : '');
        if (err) { aviso(err, 'error'); return false; }
        if (publicada) {
          p.direcciones_viejas = [...new Set([...(p.direcciones_viejas || []), slugAntes])].filter((x) => x !== nuevoSlug);
          reemplazarLinks(archivoDeSlug(slugAntes), archivoDeSlug(nuevoSlug));
        }
        liberarSlug(nuevoSlug);
        p.slug = nuevoSlug;
      }
      p.nombre = nombre.value.trim() || p.nombre;
      if (p.coleccion && urlCol.value.includes('{slug}')) p.url = slugificar(urlCol.value.replace('{slug}', 'xslugx')).replace('xslugx', '{slug}');
      Object.assign(g, { titulo: titulo.value.trim(), descripcion: desc.value.trim(), imagen: img.imagen || '' });
      if (noindex.checked) g.noindex = true; else delete g.noindex;
      if (puedeE) p.oculta = oculta.checked;
      p.sitemap = { ...(p.sitemap || {}), prioridad: prioridad.value };
      cambio({ inmediato: true });
      pintarLateral();
    } }],
  });
}

function duplicarPagina() {
  const p = pagina();
  const n = copia(p);
  n.id = nuevoId();
  let s = p.slug + '-copia'; let k = 2;
  while (E.sitio.paginas.some((x) => x.slug === s)) s = `${p.slug}-copia-${k++}`;
  Object.assign(n, { slug: s, nombre: p.nombre + ' (copia)', oculta: true, secciones: n.secciones.map(conIdsNuevos) });
  delete n.direcciones_viejas;
  if (n.coleccion) { delete n.coleccion; delete n.url; n.secciones = n.secciones.filter((x) => x.tipo !== 'marca'); }
  E.sitio.paginas.splice(E.pagina + 1, 0, n);
  E.pagina += 1; E.seccion = null;
  cambio({ inmediato: true });
  mostrarEnVista({ pagina: E.pagina, item: 0 });
  pintarLateral();
  aviso('Página duplicada (queda oculta hasta que la muestres en sus ajustes).');
}

async function borrarPagina() {
  const p = pagina();
  const publicada = E.publicado?.paginas?.some((x) => x.id === p.id && !x.oculta);
  const destino = el('select', { class: 'campo__select' }, E.sitio.paginas.filter((x) => x !== p && !x.coleccion && x.slug !== '404').map((x) => el('option', { value: x.slug, text: x.nombre })));
  modal({
    titulo: `Borrar "${p.nombre}"`, ancho: 520,
    contenido: [
      el('p', { class: 'modal__texto', text: 'Se borra la página con todas sus secciones. Mientras no publiques se puede deshacer con ↶; después, desde el Historial.' }),
      publicada && el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Quien entre a la dirección vieja, ¿a dónde va?' }), destino]),
    ],
    acciones: [{ texto: 'Cancelar', clase: 'boton--suave' }, { texto: 'Borrar página', clase: 'boton--peligro', accion: () => {
      if (publicada) E.sitio.redirecciones_auto.push({ desde: p.slug, hacia: destino.value });
      const archivo = archivoDeSlug(p.slug);
      if (puede(E.usuario, 'menu')) {
        E.sitio.menu.items = E.sitio.menu.items.filter((it) => it.link !== archivo);
        E.sitio.menu.items.forEach((it) => { it.sub = (it.sub || []).filter((s) => s.link !== archivo); });
      }
      E.sitio.paginas.splice(E.pagina, 1);
      E.pagina = 0; E.seccion = null;
      cambio({ inmediato: true });
      mostrarEnVista({ pagina: 0, item: 0 });
      pintarLateral();
    } }],
  });
}

function administrarPaginas() {
  const lista = el('div', { class: 'paginas-orden' });
  const pintar = () => {
    lista.innerHTML = '';
    E.sitio.paginas.forEach((p, i) => lista.append(el('div', { class: 'pag-fila', 'data-i': i, draggable: 'true' }, [
      el('span', { class: 'asa', text: '⋮⋮' }),
      el('span', { class: 'pag-fila__nombre', text: p.nombre }),
      el('small', { text: p.coleccion ? 'una por marca' : '/' + (p.slug === 'index' ? '' : p.slug) }),
      p.oculta && el('span', { class: 'etiqueta', text: 'oculta' }),
    ])));
  };
  pintar();
  let desde = null;
  lista.addEventListener('dragstart', (e) => { desde = Number(e.target.closest('[data-i]')?.dataset.i); });
  lista.addEventListener('dragover', (e) => e.preventDefault());
  lista.addEventListener('drop', (e) => {
    e.preventDefault();
    const hasta = Number(e.target.closest('[data-i]')?.dataset.i);
    if (Number.isNaN(hasta) || desde == null || hasta === desde) return;
    const actual = E.sitio.paginas[E.pagina];
    const [x] = E.sitio.paginas.splice(desde, 1);
    E.sitio.paginas.splice(hasta, 0, x);
    E.pagina = E.sitio.paginas.indexOf(actual);
    cambio({ inmediato: true, vista: false });
    pintar(); pintarLateral();
  });
  modal({ titulo: 'Ordenar páginas', ancho: 520, contenido: [el('p', { class: 'ayuda', text: 'Arrastrá para cambiar el orden (es el orden del mapa del sitio). El orden del menú se cambia en "Menú y pie".' }), lista] });
}

// ---------- lateral ----------
function pintarLateral() {
  const cont = lateralActual;
  if (!cont) return;
  cont.innerHTML = '';
  formActual = null;
  if (!pagina()) E.pagina = 0;
  if (E.seccion && seccionDe(E.seccion)) { editorSeccion(cont, E.seccion); return; }
  E.seccion = null;
  const p = pagina();
  const selector = el('select', { class: 'campo__select selector-pagina' }, E.sitio.paginas.map((x, i) => el('option', { value: i, text: x.nombre + (x.oculta ? ' (oculta)' : ''), selected: i === E.pagina })));
  selector.addEventListener('change', () => { E.pagina = Number(selector.value); E.seccion = null; mostrarEnVista({ pagina: E.pagina, item: 0 }); pintarLateral(); });
  cont.append(
    el('div', { class: 'lateral__cabeza' }, [
      selector,
      el('button', { type: 'button', class: 'icono', title: 'Ajustes de la página (dirección, Google, ocultar, borrar)', text: '⚙', onclick: ajustesPagina }),
      puedeEstructura() && el('button', { type: 'button', class: 'icono', title: 'Ordenar páginas', text: '⇅', onclick: administrarPaginas }),
      puedeEstructura() && el('button', { type: 'button', class: 'boton boton--primario boton--chico', text: '+ Página', onclick: nuevaPagina }),
    ]),
  );
  if (p.oculta) cont.append(el('p', { class: 'banda banda--aviso', text: 'Esta página está oculta: no se publica.' }));
  if (p.coleccion) {
    const items = E.sitio.colecciones[p.coleccion]?.items || [];
    const ver = el('select', { class: 'campo__select' }, items.map((m, i) => el('option', { value: i, text: m.nombre })));
    ver.addEventListener('change', () => mostrarEnVista({ pagina: E.pagina, item: Number(ver.value) }));
    cont.append(el('div', { class: 'banda banda--info' }, [
      el('span', { text: 'Esta página se repite para cada marca del porfolio, con sus propios textos y fotos. Lo que cambies acá vale para todas. ' }),
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Ver con' }), ver]),
    ]));
  }
  cont.append(el('h3', { class: 'lateral__sub', text: 'Secciones' }));
  const arbol = el('div', { class: 'arbol', 'data-lista': `paginas.${E.pagina}.secciones` });
  p.secciones.forEach((s, i) => arbol.append(filaSeccion(s, `paginas.${E.pagina}.secciones.${i}`, i, p.secciones.length)));
  if (!p.secciones.length) arbol.append(el('p', { class: 'ayuda', text: 'La página está vacía. Agregá la primera sección.' }));
  if (puedeEstructura()) activarArrastre(arbol);
  cont.append(arbol);
  if (puedeEstructura()) cont.append(el('button', { type: 'button', class: 'boton boton--primario boton--ancho', text: '+ Agregar sección', onclick: () => agregarSeccion(null) }));
  cont.append(el('p', { class: 'ayuda', text: 'Tip: tocá cualquier texto o foto en la vista previa para cambiarlo ahí mismo. Pasá el mouse por una sección para moverla, duplicarla u ocultarla.' }));
}

export function vistaPaginas(lateral) {
  lateralActual = lateral;
  if (E.pagina >= E.sitio.paginas.length) E.pagina = 0;
  mostrarEnVista({ pagina: E.pagina, item: 0 });
  pintarLateral();
  return { refrescar: () => { if (formActual) formActual.refrescar(); } };
}

export { pintarLateral as repintarPaginas, refrescarVista };
