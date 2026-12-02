// Diseño global (tema): colores, tipografías, tamaños, logo, ícono de la pestaña, telón y animaciones.
// Todo termina en variables CSS (lib/render.js > cssTema) que pisan las de css/style.css solo si cambian.
import { E, el, api, aviso, cambio, confirmar } from './estado.js';
import { formulario, editorRico, campoImagen } from './campos.js';
import { elegirMedio, urlDe } from './medios.js';
import { TEMA_BASE, ANIMACIONES } from '../lib/sitio.js';
import { esSuper } from '../lib/permisos.js';

const FUENTES_SANS = [
  ['Poppins', 'wght@400;500;600;700;800'], ['Montserrat', 'wght@300;400;500;600;700;800'], ['Inter', 'wght@300;400;500;600;700;800'],
  ['DM Sans', 'wght@400;500;600;700;800'], ['Manrope', 'wght@300;400;500;600;700;800'], ['Outfit', 'wght@300;400;500;600;700;800'],
  ['Work Sans', 'wght@300;400;500;600;700;800'], ['Space Grotesk', 'wght@300;400;500;600;700'], ['Syne', 'wght@400;500;600;700;800'],
  ['Rubik', 'wght@300;400;500;600;700;800'], ['Raleway', 'wght@300;400;500;600;700;800'], ['Open Sans', 'wght@300;400;500;600;700;800'],
  ['Lato', 'wght@300;400;700;900'], ['Archivo', 'wght@300;400;500;600;700;800'],
];
const FUENTES_SERIF = [
  ['Playfair Display', 'ital,wght@0,500;0,600;0,700;1,500;1,600;1,700'], ['Cormorant Garamond', 'ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700'],
  ['Libre Baskerville', 'ital,wght@0,400;0,700;1,400'], ['DM Serif Display', 'ital@0;1'], ['Instrument Serif', 'ital@0;1'],
  ['Lora', 'ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700'], ['EB Garamond', 'ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700'],
  ['Bodoni Moda', 'ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700'], ['Fraunces', 'ital,wght@0,400;0,600;0,700;1,400;1,600;1,700'],
  ['Merriweather', 'ital,wght@0,300;0,400;0,700;1,300;1,400;1,700'],
];

function tarjeta(titulo, ayuda, hijos) {
  return el('section', { class: 'tarjeta' }, [el('h3', { text: titulo }), ayuda && el('p', { class: 'ayuda', text: ayuda }), ...[].concat(hijos)]);
}

function selectorFuente(tipo, lista) {
  const t = E.sitio.tema;
  t.fuentes = t.fuentes || {};
  const actual = { ...TEMA_BASE.fuentes[tipo], ...(t.fuentes[tipo] || {}) };
  const enLista = lista.some(([f]) => f === actual.familia);
  const sel = el('select', { class: 'campo__select' }, [
    ...lista.map(([f]) => el('option', { value: f, text: f + (f === TEMA_BASE.fuentes[tipo].familia ? ' (la original)' : ''), selected: f === actual.familia })),
    el('option', { value: '__otra', text: 'Otra de Google Fonts…', selected: !enLista }),
  ]);
  const familia = el('input', { type: 'text', class: 'campo__input', value: actual.familia, placeholder: 'Nombre exacto en Google Fonts' });
  const ejes = el('input', { type: 'text', class: 'campo__input', value: actual.ejes || '', placeholder: 'wght@400;700' });
  const otra = el('div', { class: 'pila', hidden: enLista }, [familia, ejes, el('small', { class: 'campo__ayuda', text: 'Copiá el nombre y los pesos tal como aparecen en fonts.google.com (ej: wght@400;700).' })]);
  const muestra = el('p', { class: 'muestra-fuente', text: tipo === 'sans' ? 'Hacemos crecer marcas al cuadrado' : 'con alma y estrategia', style: { fontFamily: `'${actual.familia}', ${tipo === 'sans' ? 'sans-serif' : 'serif'}`, fontStyle: tipo === 'serif' ? 'italic' : 'normal' } });
  const cargar = (f, e) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f).replace(/%20/g, '+')}${e ? ':' + e : ''}&display=swap`; document.head.append(l); };
  cargar(actual.familia, actual.ejes);
  const guardar = (f, e) => {
    if (f === TEMA_BASE.fuentes[tipo].familia) delete t.fuentes[tipo];
    else t.fuentes[tipo] = { familia: f, ejes: e, respaldo: tipo === 'sans' ? 'sans-serif' : 'serif' };
    muestra.style.fontFamily = `'${f}', ${tipo === 'sans' ? 'sans-serif' : 'serif'}`;
    cargar(f, e);
    cambio();
  };
  sel.addEventListener('change', () => {
    otra.hidden = sel.value !== '__otra';
    if (sel.value === '__otra') return;
    const [f, e] = lista.find(([x]) => x === sel.value);
    familia.value = f; ejes.value = e;
    guardar(f, e);
  });
  [familia, ejes].forEach((i) => i.addEventListener('change', () => { if (familia.value.trim()) guardar(familia.value.trim(), ejes.value.trim()); }));
  return el('div', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: tipo === 'sans' ? 'Letra principal (textos, menú, títulos en negrita)' : 'Letra elegante (palabras en cursiva de los títulos)' }), sel, otra, muestra]);
}

async function generarFavicon() {
  const r = await elegirMedio({ tipo: 'imagen' });
  if (!r) return;
  try {
    const img = await new Promise((ok, mal) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = mal; i.src = urlDe(r.ruta); });
    const subir = async (lado) => {
      const c = document.createElement('canvas');
      c.width = c.height = lado;
      const ctx = c.getContext('2d');
      const k = Math.min(lado / img.naturalWidth, lado / img.naturalHeight);
      const w = img.naturalWidth * k; const h = img.naturalHeight * k;
      ctx.drawImage(img, (lado - w) / 2, (lado - h) / 2, w, h);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
      const x = await api(`/api/medios?nombre=favicon-${lado}.png`, { method: 'POST', body: blob, headers: { 'Content-Type': 'application/octet-stream' } });
      E.recien[x.ruta] = c.toDataURL('image/png');
      return x.ruta;
    };
    const t = E.sitio.tema;
    t.favicon = { png64: await subir(64), png180: await subir(180), ico: '' };
    cambio();
    aviso('Ícono listo. Se ve en la pestaña del navegador después de publicar.');
    return true;
  } catch (e) { aviso('No se pudo armar el ícono: ' + (e.message || 'probá con otra foto'), 'error'); }
}

export function vistaDiseno(lateral) {
  const t = (E.sitio.tema = E.sitio.tema || {});
  const pintar = () => {
    lateral.innerHTML = '';
    // colores
    t.colores = t.colores || {};
    const colores = [['crema', 'Fondo claro (crema)'], ['negro', 'Texto y fondos oscuros (negro)'], ['negro_suave', 'Negro suave (tarjetas sobre negro)'], ['gris', 'Gris (textos secundarios)']].map(([k, l]) => {
      const v = t.colores[k] || TEMA_BASE.colores[k];
      const i = el('input', { type: 'color', value: v });
      const txt = el('input', { type: 'text', class: 'campo__input campo__input--corto', value: v });
      const poner = (x) => { if (x.toLowerCase() === TEMA_BASE.colores[k].toLowerCase()) delete t.colores[k]; else t.colores[k] = x; cambio(); };
      i.addEventListener('input', () => { txt.value = i.value; poner(i.value); });
      txt.addEventListener('change', () => { if (/^#[0-9a-f]{6}$/i.test(txt.value)) { i.value = txt.value; poner(txt.value); } });
      return el('div', { class: 'campo campo--color' }, [el('span', { class: 'campo__etiqueta', text: l }), el('div', { class: 'color' }, [i, txt])]);
    });
    // tamaños
    t.tamanos = t.tamanos || {};
    const rango = (k, l, min, max, paso, unidad) => {
      const v = t.tamanos[k] ?? TEMA_BASE.tamanos[k];
      const out = el('output', { text: v + unidad });
      const i = el('input', { type: 'range', min, max, step: paso, value: v });
      i.addEventListener('input', () => { out.textContent = i.value + unidad; const n = Number(i.value); if (n === TEMA_BASE.tamanos[k]) delete t.tamanos[k]; else t.tamanos[k] = n; cambio(); });
      return el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta' }, [l, ' ', out]), i]);
    };
    // logo
    t.logo = t.logo || {};
    const logo = { ...TEMA_BASE.logo, ...t.logo };
    const tipoLogo = el('select', { class: 'campo__select' }, [el('option', { value: 'texto', text: 'Texto (como ahora)', selected: logo.tipo !== 'imagen' }), el('option', { value: 'imagen', text: 'Imagen', selected: logo.tipo === 'imagen' })]);
    tipoLogo.addEventListener('change', () => { t.logo.tipo = tipoLogo.value; cambio(); pintar(); });
    const logoTexto = editorRico(logo.texto, { alCambiar: (v) => { t.logo.texto = v; cambio(); } });
    const datosLogo = t.logo;
    const altoLogo = el('input', { type: 'number', class: 'campo__input campo__input--corto', value: logo.alto, min: 16, max: 120 });
    altoLogo.addEventListener('input', () => { t.logo.alto = Number(altoLogo.value); cambio(); });
    // animaciones
    t.animaciones = t.animaciones || {};
    const anims = ANIMACIONES.map(([k, l]) => {
      const i = el('input', { type: 'checkbox', checked: t.animaciones[k] !== false });
      i.addEventListener('change', () => { if (i.checked) delete t.animaciones[k]; else t.animaciones[k] = false; cambio(); });
      return el('label', { class: 'campo--check' }, [i, el('span', { text: l })]);
    });
    const telon = el('input', { type: 'text', class: 'campo__input', value: t.telon ?? TEMA_BASE.telon });
    telon.addEventListener('input', () => { if (telon.value === TEMA_BASE.telon) delete t.telon; else t.telon = telon.value; cambio(); });
    const fav = { ...TEMA_BASE.favicon, ...(t.favicon || {}) };

    lateral.append(
      el('h2', { class: 'lateral__titulo', text: 'Diseño' }),
      el('p', { class: 'ayuda', text: 'Cambios para toda la web. Mirá el resultado en la vista previa; nada se publica hasta que toques Publicar.' }),
      tarjeta('Colores', null, [...colores, el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: 'Volver a los colores originales', onclick: async () => { if (await confirmar('¿Volver a la paleta original?', { si: 'Sí' })) { t.colores = {}; cambio(); pintar(); } } })]),
      tarjeta('Tipografías', 'Se cargan de Google Fonts.', [selectorFuente('sans', FUENTES_SANS), selectorFuente('serif', FUENTES_SERIF)]),
      tarjeta('Tamaños', null, [rango('base', 'Tamaño del texto', 13, 20, 1, ' px'), rango('escala', 'Escala general (títulos, botones, espacios)', 0.85, 1.25, 0.05, '×')]),
      tarjeta('Logo', 'Se usa arriba, en el pie y en el mensaje de gracias.', [
        el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Tipo de logo' }), tipoLogo]),
        logo.tipo === 'imagen'
          ? el('div', { class: 'pila' }, [campoImagen(datosLogo, 'imagen', null, () => cambio()), el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Alto del logo (px)' }), altoLogo])])
          : el('div', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Texto del logo' }), logoTexto, el('small', { class: 'campo__ayuda', text: 'Seleccioná una parte y tocá B para negrita (ej. "(al)").' })]),
      ]),
      tarjeta('Ícono de la pestaña (favicon)', 'Elegí una imagen cuadrada (idealmente el isotipo). Se arman solas las versiones para navegador y celular.', [
        el('div', { class: 'favicon' }, [el('img', { src: urlDe(fav.png64 || 'favicon.ico'), alt: '' }), el('button', { type: 'button', class: 'boton boton--suave', text: 'Cambiar ícono…', onclick: async () => { if (await generarFavicon()) pintar(); } }),
          t.favicon && el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: 'Volver al original', onclick: () => { delete t.favicon; cambio(); pintar(); } })]),
      ]),
      tarjeta('Telón entre páginas', 'El texto que aparece en la cortina negra al cambiar de página.', [telon]),
      tarjeta('Animaciones', 'Destildá las que no quieras. Quien tenga activado "reducir movimiento" en su celu o compu nunca ve animaciones.', anims),
      esSuper(E.usuario) && tarjeta('CSS extra (avanzado)', 'Reglas CSS que se agregan al final. Solo super admin.', [(() => {
        const ta = el('textarea', { class: 'campo__codigo', rows: 8, spellcheck: 'false' });
        ta.value = t.css_extra || '';
        ta.addEventListener('input', () => { t.css_extra = ta.value; cambio(); });
        return ta;
      })()]),
    );
  };
  pintar();
  return { refrescar: () => {} };
}
