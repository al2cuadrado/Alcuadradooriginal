// Colecciones: marcas del porfolio (cada una genera su página sola) y packs/planes.
import { E, el, $$, aviso, cambio, confirmar, copia, pedirTexto } from './estado.js';
import { formulario, ordenable, mover } from './campos.js';
import { miniatura } from './medios.js';
import { CAMPOS, CAMPOS_PACK } from '../lib/secciones.js';
import { slugificar, nuevoId, plano } from '../lib/util.js';
import { slugItem, archivoDeSlug } from '../lib/sitio.js';
import { mostrarEnVista } from './panel.js';

const F = CAMPOS;

// ===================== Porfolio =====================
export function vistaPorfolio(lateral) {
  const col = E.sitio.colecciones.marcas;
  const iPlantilla = () => E.sitio.paginas.findIndex((p) => p.coleccion === 'marcas');
  const iPorfolio = () => Math.max(0, E.sitio.paginas.findIndex((p) => (p.secciones || []).some((s) => s.tipo === 'porfolio-grilla')));
  let abierta = null;
  let form = null;

  const lista = () => {
    lateral.innerHTML = '';
    form = null;
    mostrarEnVista({ pagina: iPorfolio() });
    const filas = el('div', { class: 'filas' });
    col.items.forEach((m, i) => filas.append(el('div', { class: 'fila' + (m.oculta ? ' fila--oculta' : ''), 'data-i': i }, [
      el('span', { class: 'asa', text: '⋮⋮', title: 'Arrastrá para cambiar el orden en la grilla' }),
      el('button', { type: 'button', class: 'fila__abrir', onclick: () => abrir(i) }, [miniatura(m.portada), el('span', { class: 'fila__textos' }, [el('strong', { text: m.nombre }), el('small', { text: m.oculta ? 'Oculta' : m.etiqueta || '' })])]),
      el('button', { type: 'button', class: 'icono', title: m.oculta ? 'Mostrar' : 'Ocultar', text: m.oculta ? '🙈' : '👁', onclick: () => { m.oculta = !m.oculta; cambio(); lista(); } }),
    ])));
    ordenable(filas, { alMover: (a, b) => { mover(col.items, a, b); cambio({ inmediato: true }); lista(); } });
    lateral.append(
      el('div', { class: 'lateral__cabeza' }, [el('h2', { class: 'lateral__titulo', text: 'Porfolio' }), el('button', { type: 'button', class: 'boton boton--primario boton--chico', text: '+ Marca', onclick: nueva })]),
      el('p', { class: 'ayuda', text: 'Cada marca aparece en la grilla del porfolio y tiene su propia página con descripción y galería. El orden de acá es el de la grilla.' }),
      filas,
    );
  };

  const nueva = async () => {
    const nombre = await pedirTexto('Nueva marca', { etiqueta: 'Nombre de la marca' });
    if (!nombre) return;
    let slug = slugificar(nombre); let k = 2;
    while (col.items.some((x) => x.slug === slug)) slug = slugificar(nombre) + '-' + k++;
    col.items.push({ id: nuevoId(), slug, nombre, titulo_grilla: nombre, etiqueta: 'Identidad de marca', descripcion: '', portada: '', portada_alt: '', fotos: [] });
    cambio({ inmediato: true });
    abrir(col.items.length - 1);
  };

  const abrir = (i) => {
    abierta = i;
    const m = col.items[i];
    lateral.innerHTML = '';
    if (iPlantilla() >= 0) mostrarEnVista({ pagina: iPlantilla(), item: i });
    const slugAntes = m.slug;
    const publicada = E.publicado?.colecciones?.marcas?.items?.some((x) => x.id === m.id && x.slug === m.slug);
    const datos = m;
    form = formulario([
      F.texto('nombre', 'Nombre (título de su página)'),
      F.texto('titulo_grilla', 'Nombre en la grilla del porfolio'),
      F.texto('etiqueta', 'Qué hicieron (ej: Identidad de marca y Social Media)'),
      { k: 'descripcion', l: 'Descripción', t: 'texto', multilinea: true },
      F.imagen('portada', 'Foto de portada (la de la grilla)'),
      F.fotos('fotos', 'Galería de su página', { ayuda: 'Si hay una cantidad impar, la primera va a lo ancho.' }),
    ], datos, () => cambio());
    const slug = el('input', { type: 'text', class: 'campo__input', value: m.slug });
    slug.addEventListener('change', () => {
      const s = slugificar(slug.value);
      if (!s || col.items.some((x) => x !== m && x.slug === s)) { aviso('Esa dirección no sirve o ya la usa otra marca.', 'error'); slug.value = m.slug; return; }
      if (publicada && s !== slugAntes) m.direcciones_viejas = [...new Set([...(m.direcciones_viejas || []), slugAntes])].filter((x) => x !== s);
      m.slug = s; slug.value = s;
      cambio();
    });
    const pag = E.sitio.paginas[iPlantilla()];
    lateral.append(
      el('div', { class: 'editor__cabeza' }, [
        el('button', { type: 'button', class: 'volver', text: '← Todas las marcas', onclick: () => { abierta = null; lista(); } }),
        el('div', { class: 'editor__titulo' }, [el('h2', { text: m.nombre || 'Marca' })]),
        el('div', { class: 'editor__acciones' }, [
          el('button', { type: 'button', class: 'icono', title: 'Duplicar', text: '⧉', onclick: () => { const c = copia(m); c.id = nuevoId(); c.slug = m.slug + '-copia'; c.nombre += ' (copia)'; delete c.direcciones_viejas; col.items.splice(i + 1, 0, c); cambio({ inmediato: true }); abrir(i + 1); } }),
          el('button', { type: 'button', class: 'icono peligro', title: 'Borrar', text: '🗑', onclick: async () => {
            if (!(await confirmar(`¿Borrar "${m.nombre}" del porfolio? Su página deja de existir (la dirección vieja lleva al porfolio).`, { si: 'Borrar', peligro: true }))) return;
            if (publicada && pag) E.sitio.redirecciones_auto.push({ desde: slugItem(pag, m), hacia: E.sitio.paginas[iPorfolio()]?.slug || 'index' });
            col.items.splice(i, 1); cambio({ inmediato: true }); lista();
          } }),
        ]),
      ]),
      el('label', { class: 'campo--check' }, [(() => { const c = el('input', { type: 'checkbox', checked: !!m.oculta }); c.addEventListener('change', () => { m.oculta = c.checked; cambio(); }); return c; })(), el('span', { text: 'Ocultar esta marca (no aparece ni tiene página)' })]),
      pag && el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Dirección de su página' }), el('div', { class: 'prefijo' }, [el('span', { text: '/' + (pag.url || 'marca-{slug}').replace('{slug}', '') }), slug]),
        publicada && el('small', { class: 'campo__ayuda', text: 'Si la cambiás, la dirección vieja redirige sola.' })]),
      form,
      pag && el('p', { class: 'ayuda' }, ['El diseño de la página de cada marca se cambia en ', el('a', { href: '#paginas', text: 'Páginas › ' + pag.nombre, onclick: () => { E.pagina = iPlantilla(); } }), '.']),
    );
  };

  lista();
  return { refrescar: () => form && form.refrescar() };
}

// ===================== Packs =====================
export function vistaPacks(lateral) {
  const col = E.sitio.colecciones.packs;
  let grupo = col.grupos[0]?.id || '';
  let form = null;
  const paginaDelGrupo = (g) => Math.max(0, E.sitio.paginas.findIndex((p) => (p.secciones || []).some((s) => s.grupo === g && !s.fuente)));

  const lista = () => {
    lateral.innerHTML = '';
    form = null;
    mostrarEnVista({ pagina: paginaDelGrupo(grupo) });
    const pestañas = el('div', { class: 'segmentos segmentos--envolver' }, col.grupos.map((g) => el('button', { type: 'button', class: g.id === grupo ? 'activo' : '', text: g.nombre, onclick: () => { grupo = g.id; lista(); } })));
    const delGrupo = col.items.map((p, i) => ({ p, i })).filter((x) => x.p.grupo === grupo);
    const filas = el('div', { class: 'filas' });
    delGrupo.forEach(({ p, i }, n) => filas.append(el('div', { class: 'fila' + (p.oculto ? ' fila--oculta' : ''), 'data-i': n }, [
      el('span', { class: 'asa', text: '⋮⋮' }),
      el('button', { type: 'button', class: 'fila__abrir', onclick: () => abrir(i) }, [el('span', { class: 'fila__textos' }, [el('strong', { text: plano(p.nombre) || '(sin nombre)' }), el('small', { text: (p.oculto ? 'Oculto · ' : '') + (p.precio || plano(p.descripcion).slice(0, 50)) })])]),
      el('button', { type: 'button', class: 'icono', title: p.oculto ? 'Mostrar' : 'Ocultar', text: p.oculto ? '🙈' : '👁', onclick: () => { p.oculto = !p.oculto; cambio(); lista(); } }),
    ])));
    ordenable(filas, { alMover: (a, b) => {
      const orden = delGrupo.map((x) => x.p);
      mover(orden, a, b);
      let k = 0;
      col.items = col.items.map((x) => (x.grupo === grupo ? orden[k++] : x));
      cambio({ inmediato: true }); lista();
    } });
    const g = col.grupos.find((x) => x.id === grupo);
    lateral.append(
      el('div', { class: 'lateral__cabeza' }, [el('h2', { class: 'lateral__titulo', text: 'Packs y planes' }), el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: '+ Grupo', onclick: nuevoGrupo })]),
      el('p', { class: 'ayuda', text: 'Los packs se agrupan; cada sección de "Packs en tarjetas" muestra un grupo. Arrastrá ⋮⋮ para ordenar.' }),
      pestañas,
      g && el('div', { class: 'pila pila--fila' }, [
        el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: 'Renombrar grupo', onclick: async () => { const n = await pedirTexto('Nombre del grupo', { valor: g.nombre }); if (n) { g.nombre = n; cambio({ vista: false }); lista(); } } }),
        el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: 'Borrar grupo', disabled: delGrupo.length > 0, title: delGrupo.length ? 'Primero borrá o mové sus packs' : '', onclick: () => { col.grupos = col.grupos.filter((x) => x !== g); grupo = col.grupos[0]?.id || ''; cambio({ vista: false }); lista(); } }),
      ]),
      filas,
      grupo && el('button', { type: 'button', class: 'boton boton--primario boton--ancho', text: '+ Agregar pack a este grupo', onclick: () => {
        col.items.push({ id: nuevoId(), grupo, nombre: 'Nuevo <em>pack</em>', kicker: '', duracion: '', descripcion: '', destacado: '', incluye: ['Algo que incluye'], nota: '', precio: '', pack: '', boton: { texto: 'Cotizar', link: 'contacto.html' } });
        cambio({ inmediato: true }); abrir(col.items.length - 1);
      } }),
    );
  };

  const nuevoGrupo = async () => {
    const n = await pedirTexto('Nuevo grupo de packs', { etiqueta: 'Nombre (ej: Fotografía)', ayuda: 'Después agregá una sección "Packs en tarjetas" en la página donde quieras mostrarlo.' });
    if (!n) return;
    let id = slugificar(n); let k = 2;
    while (col.grupos.some((x) => x.id === id)) id = slugificar(n) + '-' + k++;
    col.grupos.push({ id, nombre: n });
    grupo = id;
    cambio({ vista: false }); lista();
  };

  const abrir = (i) => {
    const p = col.items[i];
    lateral.innerHTML = '';
    mostrarEnVista({ pagina: paginaDelGrupo(p.grupo) });
    form = formulario([F.opciones('grupo', 'Grupo', col.grupos.map((g) => [g.id, g.nombre])), ...CAMPOS_PACK], p, () => cambio());
    lateral.append(
      el('div', { class: 'editor__cabeza' }, [
        el('button', { type: 'button', class: 'volver', text: '← Packs', onclick: () => { grupo = p.grupo; lista(); } }),
        el('div', { class: 'editor__titulo' }, [el('h2', { text: plano(p.nombre) || 'Pack' })]),
        el('div', { class: 'editor__acciones' }, [
          el('button', { type: 'button', class: 'icono', title: 'Duplicar', text: '⧉', onclick: () => { const c = copia(p); c.id = nuevoId(); col.items.splice(i + 1, 0, c); cambio({ inmediato: true }); abrir(i + 1); } }),
          el('button', { type: 'button', class: 'icono peligro', title: 'Borrar', text: '🗑', onclick: async () => { if (await confirmar('¿Borrar este pack?', { si: 'Borrar', peligro: true })) { col.items.splice(i, 1); cambio({ inmediato: true }); lista(); } } }),
        ]),
      ]),
      el('label', { class: 'campo--check' }, [(() => { const c = el('input', { type: 'checkbox', checked: !!p.oculto }); c.addEventListener('change', () => { p.oculto = c.checked; cambio(); }); return c; })(), el('span', { text: 'Ocultar este pack' })]),
      form,
    );
  };

  lista();
  return { refrescar: () => form && form.refrescar() };
}
