// Biblioteca de medios: fotos y videos.
// Las fotos se achican (máx. 2400 px) y se pasan a WEBP en el navegador antes de subirlas.
import { E, el, $, $$, api, aviso, modal, confirmar, cambio, pedirTexto } from './estado.js';
import { SECCIONES } from '../lib/secciones.js';
import { puede } from '../lib/permisos.js';

const VIDEO = /\.(mp4|webm|mov)$/i;
const LADO_MAX = 2400;

export const urlDe = (ruta) => (E.recien[ruta] || (/^(https?:|data:|blob:)/.test(ruta) ? ruta : '/' + String(ruta || '').replace(/^\/+/, '')));

export function miniatura(ruta) {
  if (!ruta) return el('span', { class: 'mini mini--vacia', text: 'Sin foto' });
  if (VIDEO.test(ruta)) return el('span', { class: 'mini mini--video' }, [el('span', { text: '▶' }), el('small', { text: ruta.split('/').pop() })]);
  const img = el('img', { class: 'mini', src: urlDe(ruta), alt: '', loading: 'lazy' });
  img.addEventListener('error', () => { img.replaceWith(el('span', { class: 'mini mini--vacia', title: ruta, text: 'Publicándose…' })); }, { once: true });
  return img;
}

export async function cargarMedios(forzar) {
  if (E.medios && !forzar) return E.medios;
  const r = await api('/api/medios');
  E.medios = r.archivos;
  E.mediosR2 = r.r2;
  return E.medios;
}

// ---------- dónde se usa cada archivo ----------
export function usos(ruta, sitio = E.sitio) {
  const res = [];
  const walk = (v, camino) => {
    if (typeof v === 'string') { if (v === ruta) res.push(camino); return; }
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, camino ? camino + '.' + i : String(i)));
    else if (v && typeof v === 'object') Object.keys(v).forEach((k) => { if (k !== 'medios') walk(v[k], camino ? camino + '.' + k : k); });
  };
  walk(sitio, '');
  return res;
}

export function describirCamino(camino, sitio = E.sitio) {
  const p = camino.split('.');
  if (p[0] === 'paginas') {
    const pag = sitio.paginas[p[1]];
    let txt = `Página "${pag?.nombre}"`;
    if (p[2] === 'secciones') {
      const sec = pag?.secciones?.[p[3]];
      txt += ` › ${SECCIONES[sec?.tipo]?.nombre || sec?.tipo}`;
    }
    return txt;
  }
  if (p[0] === 'colecciones') {
    const item = sitio.colecciones[p[1]]?.items?.[p[3]];
    return `${p[1] === 'marcas' ? 'Porfolio' : 'Packs'} › ${String(item?.nombre || '').replace(/<[^>]+>/g, '')}`;
  }
  if (p[0] === 'tema') return 'Diseño › ' + (p[1] === 'logo' ? 'Logo' : p[1] === 'favicon' ? 'Ícono de la pestaña' : p[1]);
  if (p[0] === 'ajustes') return 'Ajustes › ' + p[1];
  if (p[0] === 'bloques') return 'Bloques guardados › ' + (sitio.bloques[p[1]]?.nombre || '');
  return camino;
}

function reemplazarRuta(vieja, nueva, sitio = E.sitio) {
  let n = 0;
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach((x, i) => { if (x === vieja) { v[i] = nueva; n++; } else walk(x); });
    else if (v && typeof v === 'object') Object.keys(v).forEach((k) => { if (k === 'medios') return; if (v[k] === vieja) { v[k] = nueva; n++; } else walk(v[k]); });
  };
  walk(sitio);
  if (sitio.medios?.[vieja] && !sitio.medios[nueva]) sitio.medios[nueva] = { ...sitio.medios[vieja] };
  return n;
}

// ---------- subir ----------
function cargarImagen(src) {
  return new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('No se pudo leer la foto.')); i.src = src; });
}
const aBlob = (canvas, tipo, calidad) => new Promise((ok) => canvas.toBlob(ok, tipo, calidad));
const aDataURL = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });

/** Achica y convierte a WEBP (si hace falta recorta). Devuelve { blob, nombre }. */
export async function prepararFoto(archivo, recorte) {
  if (/gif$/i.test(archivo.type) && !recorte) return { blob: archivo, nombre: archivo.name };
  const url = URL.createObjectURL(archivo);
  try {
    const img = await cargarImagen(url);
    const r = recorte || { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    const escala = Math.min(1, LADO_MAX / Math.max(r.w, r.h));
    const c = document.createElement('canvas');
    c.width = Math.round(r.w * escala); c.height = Math.round(r.h * escala);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    let blob = await aBlob(c, 'image/webp', 0.84);
    if (!blob || blob.type !== 'image/webp') blob = await aBlob(c, 'image/jpeg', 0.86);
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return { blob, nombre: archivo.name.replace(/\.[a-z0-9]+$/i, '') + '.' + ext };
  } finally { URL.revokeObjectURL(url); }
}

export async function subirArchivo(archivo, { recorte, alProgreso } = {}) {
  const esVideo = /^video\//.test(archivo.type) || VIDEO.test(archivo.name);
  let blob = archivo; let nombre = archivo.name;
  if (!esVideo) ({ blob, nombre } = await prepararFoto(archivo, recorte));
  alProgreso && alProgreso(esVideo ? 'Subiendo video…' : `Subiendo ${Math.round(blob.size / 1024)} KB…`);
  const r = await api('/api/medios?nombre=' + encodeURIComponent(nombre), { method: 'POST', body: blob, headers: { 'Content-Type': 'application/octet-stream' } });
  E.recien[r.ruta] = esVideo ? URL.createObjectURL(blob) : await aDataURL(blob);
  if (E.medios) E.medios.unshift({ ruta: r.ruta, tamano: blob.size, tipo: r.tipo });
  return r;
}

// ---------- recortar ----------
export function recortar(archivoOUrl) {
  return new Promise(async (ok) => {
    const url = typeof archivoOUrl === 'string' ? archivoOUrl : URL.createObjectURL(archivoOUrl);
    let img;
    try { img = await cargarImagen(url); } catch (e) { aviso(e.message, 'error'); ok(null); return; }
    const W = img.naturalWidth; const H = img.naturalHeight;
    let prop = 0; // 0 = libre
    let r = { x: 0, y: 0, w: W, h: H };
    const vista = el('img', { src: url, class: 'recorte__img', alt: '' });
    const caja = el('div', { class: 'recorte__caja' }, [el('span', { class: 'recorte__asa' })]);
    const marco = el('div', { class: 'recorte' }, [vista, caja]);
    const pintar = () => {
      const k = vista.clientWidth / W;
      Object.assign(caja.style, { left: r.x * k + 'px', top: r.y * k + 'px', width: r.w * k + 'px', height: r.h * k + 'px' });
    };
    const ajustarProp = () => {
      if (!prop) return;
      if (r.w / r.h > prop) r.w = r.h * prop; else r.h = r.w / prop;
      r.x = Math.min(r.x, W - r.w); r.y = Math.min(r.y, H - r.h);
    };
    const proporciones = [['Libre', 0], ['Cuadrada', 1], ['4:5 (vertical)', 4 / 5], ['3:4', 3 / 4], ['16:9 (horizontal)', 16 / 9], ['3:2', 3 / 2]];
    const botones = el('div', { class: 'recorte__props' }, proporciones.map(([t, v]) => el('button', { type: 'button', class: 'boton boton--suave boton--chico' + (v === prop ? ' activo' : ''), text: t, onclick: (e) => {
      prop = v; $$('.recorte__props .boton').forEach((b) => b.classList.remove('activo')); e.target.classList.add('activo');
      r = { x: 0, y: 0, w: W, h: H }; ajustarProp(); r.x = (W - r.w) / 2; r.y = (H - r.h) / 2; pintar();
    } })));
    let arrastre = null;
    caja.addEventListener('pointerdown', (e) => {
      e.preventDefault(); caja.setPointerCapture(e.pointerId);
      arrastre = { modo: e.target.classList.contains('recorte__asa') ? 'tam' : 'mover', x: e.clientX, y: e.clientY, r: { ...r } };
    });
    caja.addEventListener('pointermove', (e) => {
      if (!arrastre) return;
      const k = vista.clientWidth / W;
      const dx = (e.clientX - arrastre.x) / k; const dy = (e.clientY - arrastre.y) / k;
      if (arrastre.modo === 'mover') {
        r.x = Math.max(0, Math.min(W - r.w, arrastre.r.x + dx));
        r.y = Math.max(0, Math.min(H - r.h, arrastre.r.y + dy));
      } else {
        r.w = Math.max(40, Math.min(W - r.x, arrastre.r.w + dx));
        r.h = prop ? r.w / prop : Math.max(40, Math.min(H - r.y, arrastre.r.h + dy));
        if (r.y + r.h > H) { r.h = H - r.y; if (prop) r.w = r.h * prop; }
      }
      pintar();
    });
    caja.addEventListener('pointerup', () => { arrastre = null; });
    let listo = false;
    modal({
      titulo: 'Recortar foto', ancho: 860, contenido: [botones, marco, el('p', { class: 'ayuda', text: 'Arrastrá el recuadro para moverlo y la esquina para cambiar el tamaño.' })],
      alCerrar: () => { if (!listo) ok(null); },
      acciones: [{ texto: 'Cancelar', clase: 'boton--suave' }, { texto: 'Usar este recorte', clase: 'boton--primario', accion: () => { listo = true; ok({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) }); } }],
    });
    if (vista.complete) pintar(); else vista.onload = pintar;
    window.addEventListener('resize', pintar, { once: true });
  });
}

// ---------- zona para soltar archivos ----------
function zonaSubida({ tipo = 'imagen', varias = true, alSubir }) {
  const input = el('input', { type: 'file', multiple: varias, accept: tipo === 'video' ? 'video/mp4,video/webm,video/quicktime' : tipo === 'todos' ? 'image/*,video/mp4,video/webm,video/quicktime' : 'image/*', hidden: true });
  const conRecorte = el('input', { type: 'checkbox' });
  const estado = el('p', { class: 'subida__estado', role: 'status' });
  const zona = el('div', { class: 'subida' }, [
    el('p', { class: 'subida__titulo', text: tipo === 'video' ? 'Soltá acá un video' : 'Soltá acá tus fotos' }),
    el('p', { class: 'subida__sub', text: tipo === 'video' ? 'MP4 o WEBM. Hasta 20 MB (o 95 MB con R2 conectado).' : 'JPG, PNG o WEBP. Se achican y se pasan a WEBP solas.' }),
    el('button', { type: 'button', class: 'boton boton--primario', text: 'Elegir archivos', onclick: () => input.click() }),
    tipo !== 'video' && el('label', { class: 'campo--check' }, [conRecorte, el('span', { text: 'Recortar antes de subir' })]),
    estado, input,
  ]);
  const subir = async (archivos) => {
    const lista = [...archivos];
    const hechos = [];
    for (let i = 0; i < lista.length; i++) {
      const a = lista[i];
      try {
        let recorte = null;
        if (conRecorte.checked && /^image\//.test(a.type)) { recorte = await recortar(a); if (!recorte) continue; }
        estado.textContent = `(${i + 1}/${lista.length}) ${a.name}: preparando…`;
        const r = await subirArchivo(a, { recorte, alProgreso: (t) => { estado.textContent = `(${i + 1}/${lista.length}) ${a.name}: ${t}`; } });
        hechos.push(r);
      } catch (e) { aviso(`${a.name}: ${e.message}`, 'error'); }
    }
    estado.textContent = hechos.length ? `Listo: ${hechos.length} archivo${hechos.length > 1 ? 's' : ''} subido${hechos.length > 1 ? 's' : ''}.` : '';
    if (hechos.length) alSubir(hechos);
  };
  input.addEventListener('change', () => { subir(input.files); input.value = ''; });
  zona.addEventListener('dragover', (e) => { e.preventDefault(); zona.classList.add('encima'); });
  zona.addEventListener('dragleave', () => zona.classList.remove('encima'));
  zona.addEventListener('drop', (e) => { e.preventDefault(); zona.classList.remove('encima'); subir(e.dataTransfer.files); });
  return zona;
}

// ---------- selector (lo usan los campos de foto) ----------
export function elegirMedio({ tipo = 'imagen', varias = false, actual } = {}) {
  return new Promise(async (ok) => {
    let respondio = false;
    const elegidas = new Set();
    const grilla = el('div', { class: 'galeria' });
    const buscar = el('input', { type: 'search', class: 'campo__input', placeholder: 'Buscar por nombre…' });
    const responder = (lista) => { respondio = true; m.cerrar(); ok(varias ? lista : lista[0]); };
    const pintar = async () => {
      grilla.innerHTML = '<p class="ayuda">Cargando…</p>';
      let archivos;
      try { archivos = await cargarMedios(); } catch (e) { grilla.innerHTML = ''; grilla.append(el('p', { class: 'ayuda', text: e.message })); return; }
      const q = buscar.value.trim().toLowerCase();
      grilla.innerHTML = '';
      archivos.filter((a) => (tipo === 'todos' || a.tipo === tipo) && (!q || a.ruta.toLowerCase().includes(q))).forEach((a) => {
        const item = el('button', { type: 'button', class: 'galeria__item' + (a.ruta === actual ? ' actual' : '') + (elegidas.has(a.ruta) ? ' elegida' : ''), title: a.ruta, onclick: () => {
          if (!varias) { responder([{ ruta: a.ruta, alt: E.sitio.medios?.[a.ruta]?.alt || '' }]); return; }
          elegidas.has(a.ruta) ? elegidas.delete(a.ruta) : elegidas.add(a.ruta);
          item.classList.toggle('elegida');
          listoBtn.textContent = `Agregar ${elegidas.size || ''}`;
        } }, [miniatura(a.ruta), el('small', { text: a.ruta.split('/').pop() })]);
        grilla.append(item);
      });
      if (!grilla.children.length) grilla.append(el('p', { class: 'ayuda', text: 'No hay archivos que coincidan.' }));
    };
    buscar.addEventListener('input', pintar);
    const subida = puede(E.usuario, 'medios') ? zonaSubida({ tipo, varias, alSubir: (hechas) => {
      if (!varias) responder([{ ruta: hechas[0].ruta, alt: '' }]);
      else { hechas.forEach((h) => elegidas.add(h.ruta)); pintar(); listoBtn.textContent = `Agregar ${elegidas.size}`; }
    } }) : el('p', { class: 'ayuda', text: 'No tenés permiso para subir archivos.' });
    const listoBtn = el('button', { type: 'button', class: 'boton boton--primario', text: 'Agregar', onclick: () => responder([...elegidas].map((r) => ({ ruta: r, alt: E.sitio.medios?.[r]?.alt || '' }))) });
    const m = modal({
      titulo: tipo === 'video' ? 'Elegir video' : varias ? 'Elegir fotos' : 'Elegir foto', ancho: 980,
      contenido: [subida, el('div', { class: 'galeria__barra' }, [buscar, varias && listoBtn]), grilla],
      alCerrar: () => { if (!respondio) ok(null); },
    });
    pintar();
  });
}

// ---------- vista completa: Medios ----------
export function vistaMedios(lateral, principal) {
  let filtro = 'todos';
  let seleccion = null;
  const grilla = el('div', { class: 'galeria galeria--grande' });
  const detalle = el('aside', { class: 'medio-detalle', hidden: true });
  const buscar = el('input', { type: 'search', class: 'campo__input', placeholder: 'Buscar…' });
  const filtros = el('div', { class: 'segmentos' }, [['todos', 'Todo'], ['imagen', 'Fotos'], ['video', 'Videos'], ['sin-usar', 'Sin usar']].map(([v, t]) =>
    el('button', { type: 'button', class: v === filtro ? 'activo' : '', text: t, onclick: (e) => { filtro = v; $$('button', filtros).forEach((b) => b.classList.remove('activo')); e.target.classList.add('activo'); pintar(); } })));
  const pintar = async () => {
    grilla.innerHTML = '<p class="ayuda">Cargando la biblioteca…</p>';
    let archivos;
    try { archivos = await cargarMedios(); } catch (e) { grilla.innerHTML = ''; grilla.append(el('p', { class: 'ayuda', text: e.message })); return; }
    const q = buscar.value.trim().toLowerCase();
    grilla.innerHTML = '';
    archivos.filter((a) => {
      if (q && !a.ruta.toLowerCase().includes(q)) return false;
      if (filtro === 'sin-usar') return !usos(a.ruta).length;
      return filtro === 'todos' || a.tipo === filtro;
    }).forEach((a) => {
      const n = usos(a.ruta).length;
      grilla.append(el('button', { type: 'button', class: 'galeria__item' + (seleccion === a.ruta ? ' actual' : ''), onclick: () => { seleccion = a.ruta; abrir(a); $$('.galeria__item', grilla).forEach((x) => x.classList.remove('actual')); } }, [
        miniatura(a.ruta), el('small', { text: a.ruta.split('/').pop() }), el('span', { class: 'galeria__usos' + (n ? '' : ' cero'), text: n ? `Se usa en ${n} lugar${n > 1 ? 'es' : ''}` : 'Sin usar' }),
      ]));
    });
  };
  const abrir = (a) => {
    detalle.hidden = false;
    detalle.innerHTML = '';
    const lugares = usos(a.ruta);
    const meta = (E.sitio.medios[a.ruta] = E.sitio.medios[a.ruta] || {});
    const alt = el('input', { type: 'text', class: 'campo__input', value: meta.alt || '', placeholder: 'Qué se ve en la foto' });
    alt.addEventListener('input', () => { meta.alt = alt.value; if (!meta.alt) delete E.sitio.medios[a.ruta]; cambio(); });
    detalle.append(
      el('button', { class: 'icono medio-detalle__cerrar', text: '✕', onclick: () => { detalle.hidden = true; } }),
      a.tipo === 'video' ? el('video', { src: urlDe(a.ruta), controls: true, class: 'medio-detalle__vista' }) : el('img', { src: urlDe(a.ruta), class: 'medio-detalle__vista', alt: '' }),
      el('p', { class: 'medio-detalle__ruta' }, [el('code', { text: a.ruta }), el('button', { class: 'boton boton--suave boton--chico', text: 'Copiar', onclick: () => { navigator.clipboard?.writeText(a.ruta); aviso('Ruta copiada'); } })]),
      el('p', { class: 'ayuda', text: `${Math.round((a.tamano || 0) / 1024)} KB` }),
      a.tipo !== 'video' && el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Texto alternativo (para Google y lectores de pantalla)' }), alt, el('small', { class: 'campo__ayuda', text: 'Se usa donde la foto no tenga uno propio.' })]),
      el('h3', { text: lugares.length ? `Se usa en ${lugares.length} lugar${lugares.length > 1 ? 'es' : ''}` : 'No se usa en ningún lado' }),
      el('ul', { class: 'medio-detalle__usos' }, [...new Set(lugares.map((c) => describirCamino(c)))].map((t) => el('li', { text: t }))),
      el('div', { class: 'pila' }, [
        el('button', { class: 'boton boton--suave', text: 'Reemplazar en todos lados…', disabled: !lugares.length, onclick: async () => {
          const nueva = await elegirMedio({ tipo: a.tipo });
          if (!nueva || nueva.ruta === a.ruta) return;
          const n = reemplazarRuta(a.ruta, nueva.ruta);
          cambio({ inmediato: true, todo: true });
          aviso(`Listo: se reemplazó en ${n} lugar${n > 1 ? 'es' : ''}. Acordate de publicar.`);
          pintar(); abrir({ ...a });
        } }),
        a.tipo !== 'video' && puede(E.usuario, 'medios') && el('button', { class: 'boton boton--suave', text: 'Recortar y guardar como nueva', onclick: async () => {
          const rec = await recortar(urlDe(a.ruta));
          if (!rec) return;
          try {
            const blob = await fetch(urlDe(a.ruta)).then((x) => x.blob());
            const r = await subirArchivo(new File([blob], a.ruta.split('/').pop(), { type: blob.type }), { recorte: rec });
            if (lugares.length && await confirmar('¿Querés usar la foto recortada en todos los lugares donde estaba la original?', { si: 'Sí, reemplazar' })) {
              reemplazarRuta(a.ruta, r.ruta); cambio({ inmediato: true, todo: true });
            }
            aviso('Foto recortada subida.'); pintar();
          } catch (e) { aviso(e.message, 'error'); }
        } }),
        puede(E.usuario, 'medios') && el('button', { class: 'boton boton--peligro', text: 'Borrar', onclick: async () => {
          const msg = lugares.length ? `Esta foto se usa en ${lugares.length} lugar(es). Si la borrás, esos lugares quedan sin foto. ¿Borrarla igual?` : '¿Borrar este archivo? No se puede deshacer.';
          if (!(await confirmar(msg, { si: 'Borrar', peligro: true }))) return;
          try {
            await api('/api/medios?ruta=' + encodeURIComponent(a.ruta), { method: 'DELETE' });
            E.medios = E.medios.filter((x) => x.ruta !== a.ruta);
            detalle.hidden = true; aviso('Archivo borrado.'); pintar();
          } catch (e) { aviso(e.message, 'error'); }
        } }),
      ]),
    );
  };
  buscar.addEventListener('input', pintar);
  lateral.append(
    el('h2', { class: 'lateral__titulo', text: 'Fotos y videos' }),
    el('p', { class: 'ayuda', text: 'Todo lo que usa la web. Tocá un archivo para ver dónde se usa, cambiarle el texto alternativo, reemplazarlo en todos lados o borrarlo.' }),
    puede(E.usuario, 'medios') ? zonaSubida({ tipo: 'todos', alSubir: () => pintar() }) : null,
    el('p', { class: 'ayuda', text: E.mediosR2 === false ? 'Videos de más de 20 MB: conectá Cloudflare R2 (ver README).' : '' }),
  );
  principal.append(el('div', { class: 'medios' }, [el('div', { class: 'medios__barra' }, [buscar, filtros, el('button', { class: 'boton boton--suave boton--chico', text: 'Actualizar', onclick: async () => { await cargarMedios(true); pintar(); } })]), el('div', { class: 'medios__cuerpo' }, [grilla, detalle])]));
  pintar();
}
