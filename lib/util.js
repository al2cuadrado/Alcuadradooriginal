// Funciones comunes para armar el HTML de la web.
// Se usan en tres lugares: build.mjs (la web publicada), el panel (/admin, vista previa)
// y las Functions de Cloudflare (validación). No dependen de nada: corren en Node y en el navegador.

/** & < > " ' -> entidades (para atributos y texto plano). */
export function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
}

// ---------- texto enriquecido ----------
// Los textos con formato se guardan como HTML chiquito (lo que produce el editor visual:
// <em>, <strong>, <br>, <sup>…). Antes de publicarlo se limpia con una lista blanca:
// cualquier otra etiqueta o atributo se descarta, así nadie puede meter scripts.
const PERMITIDAS = {
  b: [], strong: [], em: ['class'], i: [], u: [], s: [], small: [], br: [], sup: ['class'], sub: [],
  span: ['class'], a: ['href', 'target', 'rel', 'class'],
};
const VACIAS = new Set(['br']);
const ENTIDAD = /&(?!(?:[a-zA-Z][a-zA-Z0-9]{1,31}|#\d{1,7}|#x[0-9a-fA-F]{1,6});)/g;
const textoSeguro = (t) => t.replace(ENTIDAD, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ETIQUETA = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s=>"'/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+))?)*)\s*\/?>/g;
const ATRIBUTO = /([^\s=>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g;

export function rich(v) {
  const s = String(v == null ? '' : v).replace(/<!--[\s\S]*?-->/g, '');
  let out = '';
  let ultimo = 0;
  const abiertas = [];
  let m;
  ETIQUETA.lastIndex = 0;
  while ((m = ETIQUETA.exec(s))) {
    out += textoSeguro(s.slice(ultimo, m.index));
    ultimo = ETIQUETA.lastIndex;
    const tag = m[2].toLowerCase();
    if (!PERMITIDAS[tag]) continue;
    if (m[1]) { // cierre: solo si está abierta
      const i = abiertas.lastIndexOf(tag);
      if (i === -1) continue;
      while (abiertas.length > i) out += `</${abiertas.pop()}>`;
      continue;
    }
    let attrs = '';
    let a;
    ATRIBUTO.lastIndex = 0;
    while ((a = ATRIBUTO.exec(m[3] || ''))) {
      const nombre = a[1].toLowerCase();
      if (!PERMITIDAS[tag].includes(nombre)) continue;
      let valor = a[2] ?? a[3] ?? a[4] ?? '';
      if (nombre === 'href') valor = link(valor.replace(/&amp;/g, '&'));
      if (nombre === 'target' && valor !== '_blank') continue;
      if (nombre === 'class') valor = valor.replace(/[^\w\s-]/g, '');
      attrs += ` ${nombre}="${esc(valor)}"`;
    }
    if (tag === 'a' && /target="_blank"/.test(attrs) && !/rel=/.test(attrs)) attrs += ' rel="noopener"';
    out += `<${tag}${attrs}>`;
    if (!VACIAS.has(tag)) abiertas.push(tag);
  }
  out += textoSeguro(s.slice(ultimo));
  while (abiertas.length) out += `</${abiertas.pop()}>`;
  return out;
}

/** Texto enriquecido sin etiquetas (para <title>, alt, descripciones de Google). */
export function plano(v) {
  return String(v == null ? '' : v).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ').trim();
}

/** Párrafos: una línea en blanco separa párrafos; cada Enter es un salto de línea. */
export function parrafos(texto, attrs = '') {
  // dos Enter seguidos en el editor (<br><br>) también separan párrafos
  return String(texto || '').replace(/(?:<br\s*\/?>\s*){2,}/gi, '\n\n').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
    .map((x) => `<p${attrs}>${rich(x).replace(/\n/g, '<br/>')}</p>`).join('\n');
}

/** Link de un botón: una página (packs.html), un ancla (#contacto) o una dirección completa. */
export function link(v, porDefecto) {
  const s = String(v == null || v === '' ? porDefecto || '' : v).trim();
  if (/^\s*(javascript|data|vbscript):/i.test(s.replace(/[\u0000-\u001f\s]/g, ''))) return '#';
  return s;
}

export const esExterno = (href) => /^(https?:)?\/\//i.test(href) || /^(mailto|tel|https?):/i.test(href);

export function entero(v, porDefecto = 0) {
  const n = Math.trunc(parseFloat(v));
  return Number.isFinite(n) ? n : porDefecto;
}

export function slugificar(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

/** Valor de un camino tipo "paginas.2.secciones.0.titulo". */
export function leer(obj, camino) {
  return String(camino).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
export function escribir(obj, camino, valor) {
  const partes = String(camino).split('.');
  const ultima = partes.pop();
  const destino = partes.reduce((o, k) => (o[k] == null ? (o[k] = /^\d+$/.test(k) ? [] : {}) : o[k]), obj);
  destino[ultima] = valor;
}

export const nuevoId = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

/**
 * Agrega atributos, clases y estilos a la primera etiqueta de un pedazo de HTML.
 * Se usa para el estilo de cada sección (fondo, espaciado…) y para las marcas del editor,
 * sin envolver la sección en otra caja (así el diseño no cambia).
 */
export function inyectar(html, { clases = [], estilos = [], attrs = {} } = {}) {
  const extra = Object.entries(attrs).filter(([, v]) => v != null && v !== false);
  if (!clases.length && !estilos.length && !extra.length) return html;
  return html.replace(/^(\s*<[a-zA-Z][a-zA-Z0-9-]*)([^>]*?)(\/?>)/, (todo, inicio, resto, fin) => {
    let r = resto;
    if (clases.length) {
      if (/\sclass="/.test(r)) r = r.replace(/\sclass="([^"]*)"/, (x, c) => ` class="${(c + ' ' + clases.join(' ')).trim()}"`);
      else r += ` class="${clases.join(' ')}"`;
    }
    if (estilos.length) {
      const css = esc(estilos.join(';'));
      if (/\sstyle="/.test(r)) r = r.replace(/\sstyle="([^"]*)"/, (x, c) => ` style="${c.replace(/;?\s*$/, ';')}${css}"`);
      else r += ` style="${css}"`;
    }
    for (const [k, v] of extra) {
      const val = v === true ? '' : esc(v);
      const re = new RegExp(`\\s${k}="[^"]*"`);
      if (re.test(r)) r = r.replace(re, ` ${k}="${val}"`);
      else r += ` ${k}="${val}"`;
    }
    return inicio + r + fin;
  });
}

export const ICONOS = {
  whatsapp: '<svg viewBox="0 0 448 512" xmlns="http://www.w3.org/2000/svg"><path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z"/></svg>',
};
