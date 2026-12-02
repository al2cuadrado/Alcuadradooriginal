// Campos del editor: a partir de la lista de campos de una sección (lib/secciones.js)
// arma el formulario para editarla. Cada cambio escribe en el objeto de datos y avisa.
import { E, el, $$, aviso, copia, pedirTexto } from './estado.js';
import { rich, esc, nuevoId } from '../lib/util.js';
import { archivoDeSlug } from '../lib/sitio.js';
import { elegirMedio, miniatura } from './medios.js';
import { esSuper } from '../lib/permisos.js';

// ---------- editor de texto con formato ----------
export function limpiarRico(html) {
  let h = String(html || '')
    .replace(/<div><br\s*\/?><\/div>/gi, '<br/>')
    .replace(/<\/(div|p)>\s*<(div|p)[^>]*>/gi, '<br/>')
    .replace(/<\/?(div|p)[^>]*>/gi, '')
    .replace(/<i(\s[^>]*)?>/gi, '<em>').replace(/<\/i>/gi, '</em>')
    .replace(/<br\s*\/?>\s*$/i, '')
    .replace(/​/g, '');
  h = rich(h).replace(/<br>/g, '<br/>').replace(/<span>([\s\S]*?)<\/span>/g, '$1');
  return h;
}

export function editorRico(valor, { multilinea = false, alCambiar, placeholder = '' } = {}) {
  const area = el('div', { class: 'rico__area' + (multilinea ? ' rico__area--multi' : ''), contenteditable: 'true', 'data-placeholder': placeholder });
  area.innerHTML = rich(valor || '');
  const emitir = () => alCambiar(limpiarRico(area.innerHTML));
  const cmd = (c, v) => { area.focus(); document.execCommand(c, false, v); emitir(); };
  const barra = el('div', { class: 'rico__barra' }, [
    el('button', { type: 'button', title: 'Negrita', html: '<b>B</b>', onmousedown: (e) => { e.preventDefault(); cmd('bold'); } }),
    el('button', { type: 'button', title: 'Cursiva (la letra elegante de los títulos)', html: '<em>I</em>', onmousedown: (e) => { e.preventDefault(); cmd('italic'); } }),
    el('button', { type: 'button', title: 'Link', text: '🔗', onmousedown: async (e) => {
      e.preventDefault();
      const sel = window.getSelection();
      const rango = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
      if (!rango || rango.collapsed) { aviso('Primero seleccioná las palabras que querés convertir en link.', 'info'); return; }
      const url = await pedirTexto('¿A dónde lleva el link?', { etiqueta: 'Página (ej. packs.html), ancla (#contacto) o dirección completa', valor: 'https://' });
      if (!url) return;
      sel.removeAllRanges(); sel.addRange(rango);
      cmd('createLink', url);
      if (/^https?:/.test(url)) area.querySelectorAll(`a[href="${CSS.escape(url)}"]`).forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });
      emitir();
    } }),
    el('button', { type: 'button', title: 'Quitar formato', text: 'Tx', onmousedown: (e) => { e.preventDefault(); cmd('removeFormat'); cmd('unlink'); } }),
  ]);
  area.addEventListener('input', emitir);
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (multilinea) { document.execCommand('insertLineBreak'); emitir(); }
    }
  });
  area.addEventListener('paste', (e) => {
    e.preventDefault();
    let t = (e.clipboardData || window.clipboardData).getData('text/plain');
    if (!multilinea) t = t.replace(/\s*\n\s*/g, ' ');
    document.execCommand('insertText', false, t);
  });
  const caja = el('div', { class: 'rico' }, [barra, area]);
  caja.fijar = (v) => { if (document.activeElement !== area) area.innerHTML = rich(v || ''); };
  return caja;
}

// ---------- links: página, ancla, WhatsApp, mail o dirección ----------
export function opcionesDeLink() {
  const s = E.sitio;
  const ops = [];
  s.paginas.forEach((p) => {
    if (p.coleccion) return;
    const archivo = archivoDeSlug(p.slug);
    ops.push({ grupo: 'Páginas', texto: p.nombre, valor: archivo });
    (p.secciones || []).filter((x) => x.ancla).forEach((x) => ops.push({ grupo: 'Partes de ' + p.nombre, texto: '  ↳ ' + x.ancla, valor: (p.slug === 'index' ? 'index.html' : archivo) + '#' + x.ancla }));
  });
  (s.colecciones.marcas.items || []).forEach((m) => {
    const pag = s.paginas.find((p) => p.coleccion === 'marcas');
    if (pag) ops.push({ grupo: 'Marcas del porfolio', texto: m.nombre, valor: archivoDeSlug((pag.url || 'marca-{slug}').replace('{slug}', m.slug)) });
  });
  const g = s.general || {};
  if (g.whatsapp) ops.push({ grupo: 'Contacto', texto: 'WhatsApp', valor: 'https://wa.me/' + String(g.whatsapp).replace(/\D/g, '') });
  if (g.email) ops.push({ grupo: 'Contacto', texto: 'Email', valor: 'mailto:' + g.email });
  if (g.instagram) ops.push({ grupo: 'Contacto', texto: 'Instagram', valor: g.instagram });
  return ops;
}

export function campoLink(valor, alCambiar) {
  const input = el('input', { type: 'text', class: 'campo__input', value: valor || '', placeholder: 'contacto.html, #contacto o https://…' });
  input.addEventListener('input', () => alCambiar(input.value.trim()));
  const sel = el('select', { class: 'campo__select campo__select--chico', title: 'Elegir de la lista' });
  sel.append(el('option', { value: '', text: 'Elegir…' }));
  let grupoActual = null;
  let og = null;
  opcionesDeLink().forEach((o) => {
    if (o.grupo !== grupoActual) { og = el('optgroup', { label: o.grupo }); sel.append(og); grupoActual = o.grupo; }
    og.append(el('option', { value: o.valor, text: o.texto }));
  });
  sel.addEventListener('change', () => { if (sel.value) { input.value = sel.value; alCambiar(sel.value); sel.value = ''; } });
  const caja = el('div', { class: 'link' }, [input, sel]);
  caja.fijar = (v) => { if (document.activeElement !== input) input.value = v || ''; };
  return caja;
}

// ---------- arrastrar para ordenar (listas del panel) ----------
export function ordenable(contenedor, { alMover, asa = '.asa', grupo = null }) {
  let arrastrado = null;
  contenedor.addEventListener('dragstart', (e) => {
    const fila = e.target.closest('[data-i]');
    if (!fila || fila.parentElement !== contenedor) return;
    arrastrado = fila;
    fila.classList.add('arrastrando');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', JSON.stringify({ grupo, i: Number(fila.dataset.i) }));
  });
  contenedor.addEventListener('dragend', () => { arrastrado?.classList.remove('arrastrando'); arrastrado = null; $$('.sobre', contenedor).forEach((x) => x.classList.remove('sobre', 'sobre--abajo')); });
  contenedor.addEventListener('dragover', (e) => {
    if (!arrastrado) return;
    const fila = e.target.closest('[data-i]');
    if (!fila || fila.parentElement !== contenedor) return;
    e.preventDefault();
    $$('.sobre', contenedor).forEach((x) => x.classList.remove('sobre', 'sobre--abajo'));
    const r = fila.getBoundingClientRect();
    fila.classList.add('sobre');
    if (e.clientY > r.top + r.height / 2) fila.classList.add('sobre--abajo');
  });
  contenedor.addEventListener('drop', (e) => {
    if (!arrastrado) return;
    const fila = e.target.closest('[data-i]');
    if (!fila || fila.parentElement !== contenedor) return;
    e.preventDefault();
    const desde = Number(arrastrado.dataset.i);
    let hasta = Number(fila.dataset.i);
    const r = fila.getBoundingClientRect();
    if (e.clientY > r.top + r.height / 2) hasta += 1;
    if (hasta > desde) hasta -= 1;
    if (hasta !== desde) alMover(desde, hasta);
  });
  // solo se arrastra desde el asa
  contenedor.addEventListener('mousedown', (e) => {
    const fila = e.target.closest('[data-i]');
    if (fila && fila.parentElement === contenedor) fila.draggable = !!e.target.closest(asa);
  });
}
export function mover(lista, desde, hasta) { const [x] = lista.splice(desde, 1); lista.splice(hasta, 0, x); }

// ---------- formulario a partir de la lista de campos ----------
const cumple = (campo, datos) => !campo.si || Object.entries(campo.si).every(([k, v]) => (datos[k] || '') === v);

/**
 * campos: definición (lib/secciones.js). datos: el objeto que se edita.
 * alCambiar(): se llama después de cada cambio (ya escrito en datos).
 */
export function formulario(campos, datos, alCambiar, opciones = {}) {
  const caja = el('div', { class: 'form' });
  const filas = [];
  const pintar = () => {
    caja.innerHTML = '';
    filas.length = 0;
    campos.forEach((c) => {
      if (!cumple(c, datos)) return;
      const f = campo(c, datos, () => { alCambiar(); if (campos.some((x) => x.si && Object.keys(x.si).includes(c.k))) pintar(); }, opciones);
      if (f) { caja.append(f); filas.push(f); }
    });
  };
  pintar();
  caja.refrescar = () => filas.forEach((f) => f.fijar && f.fijar());
  return caja;
}

function envoltorio(c, control, extra) {
  const f = el('div', { class: 'campo' }, [
    el('span', { class: 'campo__etiqueta', text: c.l }),
    control,
    c.ayuda && el('small', { class: 'campo__ayuda', text: c.ayuda }),
    extra,
  ]);
  f.fijar = control.fijar;
  return f;
}

export function campo(c, datos, avisar, opciones = {}) {
  const v = datos[c.k];
  const poner = (nuevo) => { datos[c.k] = nuevo; avisar(); };
  switch (c.t) {
    case 'texto': {
      const i = c.multilinea ? el('textarea', { class: 'campo__input', rows: 6 }) : el('input', { type: 'text', class: 'campo__input', value: v ?? '' });
      if (c.multilinea) i.value = v ?? '';
      i.addEventListener('input', () => poner(i.value));
      i.fijar = () => { if (document.activeElement !== i) i.value = datos[c.k] ?? ''; };
      return envoltorio(c, i);
    }
    case 'numero': {
      const i = el('input', { type: 'number', class: 'campo__input campo__input--corto', value: v ?? '' });
      i.addEventListener('input', () => poner(i.value === '' ? '' : Number(i.value)));
      return envoltorio(c, i);
    }
    case 'rico':
    case 'parrafo': {
      const ed = editorRico(v, { multilinea: c.t === 'parrafo' || c.multilinea, alCambiar: poner });
      const fijarEd = ed.fijar;
      ed.fijar = () => fijarEd(datos[c.k]);
      return envoltorio(c, ed, c.t === 'parrafo' && el('small', { class: 'campo__ayuda', text: 'Enter = salto de línea. Dos Enter = párrafo nuevo (donde la sección lo permite).' }));
    }
    case 'si': {
      const i = el('input', { type: 'checkbox', checked: !!v });
      i.addEventListener('change', () => poner(i.checked));
      const f = el('label', { class: 'campo campo--check' }, [i, el('span', { text: c.l })]);
      f.fijar = () => { i.checked = !!datos[c.k]; };
      return f;
    }
    case 'opciones': {
      const s = el('select', { class: 'campo__select' }, c.o.map(([val, txt]) => el('option', { value: val, text: txt, selected: (v ?? '') === val })));
      s.addEventListener('change', () => poner(s.value));
      return envoltorio(c, s);
    }
    case 'color': {
      const i = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(v || '') ? v : '#000000' });
      const t = el('input', { type: 'text', class: 'campo__input campo__input--corto', value: v || '', placeholder: '#000000' });
      i.addEventListener('input', () => { t.value = i.value; poner(i.value); });
      t.addEventListener('input', () => { if (/^#[0-9a-f]{3,8}$/i.test(t.value) || !t.value) { if (t.value.length === 7) i.value = t.value; poner(t.value); } });
      return envoltorio(c, el('div', { class: 'color' }, [i, t]));
    }
    case 'link': {
      const l = campoLink(v, poner);
      return envoltorio(c, l);
    }
    case 'boton': {
      const b = datos[c.k] = datos[c.k] || { texto: '', link: '' };
      const t = editorRico(b.texto, { alCambiar: (x) => { b.texto = x; avisar(); }, placeholder: 'Texto del botón (vacío = sin botón)' });
      const l = campoLink(b.link, (x) => { b.link = x; avisar(); });
      const extra = el('details', { class: 'campo__mas' }, [
        el('summary', { text: 'Más opciones' }),
        (() => {
          const p = el('input', { type: 'text', class: 'campo__input', value: b.pack || '', placeholder: 'Ej: By Luly — The Core' });
          p.addEventListener('input', () => { b.pack = p.value; avisar(); });
          return el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Al tocarlo, elegir esta opción en el formulario de la página' }), p]);
        })(),
      ]);
      const f = el('div', { class: 'campo campo--grupo' }, [el('span', { class: 'campo__etiqueta', text: c.l }), t, l, extra]);
      f.fijar = () => { const bb = datos[c.k] || {}; t.querySelector('.rico__area') !== document.activeElement && (t.querySelector('.rico__area').innerHTML = rich(bb.texto || '')); l.fijar(bb.link); };
      return f;
    }
    case 'imagen': {
      const f = campoImagen(datos, c.k, c.alt, avisar, { tipo: 'imagen' });
      return envoltorio(c, f);
    }
    case 'video': {
      const i = el('input', { type: 'text', class: 'campo__input', value: v || '', placeholder: 'Link de YouTube/Vimeo o archivo' });
      i.addEventListener('input', () => poner(i.value.trim()));
      const b = el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: 'Elegir video de la biblioteca', onclick: async () => {
        const r = await elegirMedio({ tipo: 'video' });
        if (r) { i.value = r.ruta; poner(r.ruta); }
      } });
      return envoltorio(c, el('div', { class: 'pila' }, [i, b]));
    }
    case 'lista': return campoLista(c, datos, avisar);
    case 'fotos': return campoFotos(c, datos, avisar);
    case 'items': return campoItems(c, datos, avisar, opciones);
    case 'grupo': {
      const grupos = E.sitio.colecciones.packs.grupos || [];
      const s = el('select', { class: 'campo__select' }, [el('option', { value: '', text: '— Elegí un grupo —' }), ...grupos.map((g) => el('option', { value: g.id, text: g.nombre, selected: v === g.id }))]);
      s.addEventListener('change', () => poner(s.value));
      return envoltorio(c, s, el('small', { class: 'campo__ayuda' }, ['Los packs se editan en ', el('a', { href: '#packs', text: 'Packs y planes' }), '.']));
    }
    case 'formulario': {
      const forms = Object.entries(E.sitio.formularios || {});
      const s = el('select', { class: 'campo__select' }, forms.map(([id, f]) => el('option', { value: id, text: f.nombre || id, selected: v === id })));
      s.addEventListener('change', () => poner(s.value));
      return envoltorio(c, s, el('small', { class: 'campo__ayuda' }, ['Los campos se editan en ', el('a', { href: '#mensajes/formularios', text: 'Formularios' }), '.']));
    }
    case 'html': {
      const t = el('textarea', { class: 'campo__codigo', rows: 10, disabled: !esSuper(E.usuario), spellcheck: 'false' });
      t.value = v || '';
      t.addEventListener('input', () => poner(t.value));
      return envoltorio(c, t, !esSuper(E.usuario) && el('small', { class: 'campo__ayuda', text: 'Solo el super admin puede editar el HTML personalizado.' }));
    }
    default: return null;
  }
}

export function campoImagen(datos, k, altK, avisar, { tipo = 'imagen' } = {}) {
  const caja = el('div', { class: 'imagen' });
  const pintar = () => {
    caja.innerHTML = '';
    const ruta = datos[k];
    caja.append(
      el('button', { type: 'button', class: 'imagen__mini', title: 'Cambiar', onclick: cambiar }, [ruta ? miniatura(ruta) : el('span', { class: 'imagen__vacia', text: '+ Elegir foto' })]),
      el('div', { class: 'imagen__acciones' }, [
        el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: ruta ? 'Cambiar' : 'Elegir', onclick: cambiar }),
        ruta && el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: 'Quitar', onclick: () => { datos[k] = ''; avisar(); pintar(); } }),
      ]),
    );
    if (altK && ruta) {
      const a = el('input', { type: 'text', class: 'campo__input', value: datos[altK] ?? '', placeholder: 'Qué se ve en la foto (para Google y lectores de pantalla)' });
      a.addEventListener('input', () => { datos[altK] = a.value; avisar(); });
      caja.append(el('label', { class: 'imagen__alt' }, [el('span', { text: 'Texto alternativo' }), a]));
    }
  };
  async function cambiar() {
    const r = await elegirMedio({ tipo, actual: datos[k] });
    if (!r) return;
    datos[k] = r.ruta;
    if (altK && r.alt && !datos[altK]) datos[altK] = r.alt;
    avisar(); pintar();
  }
  pintar();
  caja.fijar = pintar;
  return caja;
}

function campoLista(c, datos, avisar) {
  const lista = datos[c.k] = datos[c.k] || [];
  const cont = el('div', { class: 'lista' });
  const pintar = () => {
    cont.innerHTML = '';
    lista.forEach((x, i) => {
      const ed = editorRico(x, { alCambiar: (v) => { lista[i] = v; avisar(); } });
      cont.append(el('div', { class: 'lista__fila', 'data-i': i }, [
        el('span', { class: 'asa', title: 'Arrastrá para ordenar', text: '⋮⋮' }), ed,
        el('button', { type: 'button', class: 'icono', title: 'Quitar', text: '✕', onclick: () => { lista.splice(i, 1); avisar(); pintar(); } }),
      ]));
    });
  };
  ordenable(cont, { alMover: (a, b) => { mover(lista, a, b); avisar(); pintar(); } });
  pintar();
  const f = el('div', { class: 'campo' }, [
    el('span', { class: 'campo__etiqueta', text: c.l }), cont,
    el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: '+ Agregar', onclick: () => { lista.push(''); avisar(); pintar(); setTimeout(() => cont.lastElementChild?.querySelector('.rico__area')?.focus(), 20); } }),
  ]);
  f.fijar = () => { if (!cont.contains(document.activeElement)) pintar(); };
  return f;
}

function campoFotos(c, datos, avisar) {
  const lista = datos[c.k] = datos[c.k] || [];
  const cont = el('div', { class: 'fotos' });
  const pintar = () => {
    cont.innerHTML = '';
    lista.forEach((f, i) => {
      cont.append(el('div', { class: 'fotos__item', 'data-i': i, draggable: 'true' }, [
        el('button', { type: 'button', class: 'fotos__mini asa', title: 'Tocá para cambiarla · arrastrá para ordenar', onclick: async () => {
          const r = await elegirMedio({ tipo: 'imagen', actual: f.src });
          if (r) { f.src = r.ruta; avisar(); pintar(); }
        } }, [miniatura(f.src)]),
        el('div', { class: 'fotos__botones' }, [
          el('button', { type: 'button', class: 'icono', title: 'Texto alternativo', text: 'Alt', onclick: async () => {
            const t = await pedirTexto('Texto alternativo', { valor: f.alt || '', etiqueta: 'Qué se ve en la foto (vacío = decorativa)' });
            if (t != null) { f.alt = t; avisar(); }
          } }),
          el('button', { type: 'button', class: 'icono', title: 'Quitar', text: '✕', onclick: () => { lista.splice(i, 1); avisar(); pintar(); } }),
        ]),
      ]));
    });
    cont.append(el('button', { type: 'button', class: 'fotos__agregar', text: '+ Fotos', onclick: async () => {
      const r = await elegirMedio({ tipo: 'imagen', varias: true });
      if (!r) return;
      [].concat(r).forEach((x) => lista.push({ src: x.ruta, alt: x.alt || '' }));
      avisar(); pintar();
    } }));
  };
  ordenable(cont, { alMover: (a, b) => { mover(lista, a, b); avisar(); pintar(); }, asa: '.asa' });
  pintar();
  const f = el('div', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: c.l }), cont, c.ayuda && el('small', { class: 'campo__ayuda', text: c.ayuda })]);
  f.fijar = pintar;
  return f;
}

function tituloItem(x, campos) {
  for (const c of campos) {
    const v = x[c.k];
    if (typeof v === 'string' && v.trim() && !['imagen', 'link', 'color', 'opciones'].includes(c.t)) return esc(v.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 60);
  }
  return '(vacío)';
}

function campoItems(c, datos, avisar, opciones) {
  const lista = datos[c.k] = datos[c.k] || [];
  const cont = el('div', { class: 'items' });
  const abiertos = new Set();
  const pintar = () => {
    cont.innerHTML = '';
    lista.forEach((x, i) => {
      const titulo = el('span', { class: 'items__titulo', html: tituloItem(x, c.campos) });
      const cuerpo = el('div', { class: 'items__cuerpo', hidden: !abiertos.has(i) });
      if (abiertos.has(i)) cuerpo.append(formulario(c.campos, x, () => { titulo.innerHTML = tituloItem(x, c.campos); avisar(); }, opciones));
      const cab = el('div', { class: 'items__cabeza' }, [
        el('span', { class: 'asa', title: 'Arrastrá para ordenar', text: '⋮⋮' }),
        el('button', { type: 'button', class: 'items__abrir', onclick: () => { abiertos.has(i) ? abiertos.delete(i) : abiertos.add(i); pintar(); } }, [el('span', { class: 'items__flecha', text: abiertos.has(i) ? '▾' : '▸' }), titulo]),
        el('button', { type: 'button', class: 'icono', title: 'Duplicar', text: '⧉', onclick: () => { lista.splice(i + 1, 0, copia(x)); avisar(); pintar(); } }),
        el('button', { type: 'button', class: 'icono', title: 'Quitar', text: '✕', onclick: () => { lista.splice(i, 1); abiertos.clear(); avisar(); pintar(); } }),
      ]);
      cont.append(el('div', { class: 'items__item', 'data-i': i }, [cab, cuerpo]));
    });
  };
  ordenable(cont, { alMover: (a, b) => { mover(lista, a, b); abiertos.clear(); avisar(); pintar(); } });
  pintar();
  const nuevo = () => {
    const base = lista.length ? copia(lista[lista.length - 1]) : {};
    Object.keys(base).forEach((k) => { if (typeof base[k] === 'string') base[k] = ''; else if (Array.isArray(base[k])) base[k] = []; });
    if ('id' in base || c.conId) base.id = nuevoId();
    return base;
  };
  const f = el('div', { class: 'campo' }, [
    el('span', { class: 'campo__etiqueta', text: c.l }), cont,
    el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: '+ Agregar ' + (c.singular || 'ítem'), onclick: () => { lista.push(nuevo()); abiertos.clear(); abiertos.add(lista.length - 1); avisar(); pintar(); } }),
  ]);
  f.fijar = () => { if (!cont.contains(document.activeElement)) pintar(); };
  return f;
}
