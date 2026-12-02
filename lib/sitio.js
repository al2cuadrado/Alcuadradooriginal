// Reglas del sitio que comparten build.mjs, el panel y las Functions:
// valores por defecto del tema, qué archivos genera cada página (incluidas las de colecciones),
// sitemap.xml, robots.txt y _redirects.
import { esc, plano, slugificar } from './util.js';

export const GENERADOR = 'al2-panel';

// direcciones que no puede usar una página (son carpetas o archivos del sistema)
export const RESERVADAS = new Set(['admin', 'api', 'assets', 'css', 'js', 'lib', 'content', 'functions', 'herramientas',
  'medios', 'robots', 'sitemap', 'favicon', '_redirects', '_headers']);

export const TEMA_BASE = {
  colores: { crema: '#FAF6E7', negro: '#0E0D0B', negro_suave: '#1a1917', gris: '#5c5a54' },
  fuentes: {
    sans: { familia: 'Poppins', ejes: 'wght@400;500;600;700;800', respaldo: 'sans-serif' },
    serif: { familia: 'Playfair Display', ejes: 'ital,wght@0,500;0,600;0,700;1,500;1,600;1,700', respaldo: 'serif' },
  },
  tamanos: { base: 16, escala: 1 },
  logo: { tipo: 'texto', texto: '<b>(al)</b><sup>2</sup><span>cuadrado</span>', imagen: '', alto: 40 },
  favicon: { png64: 'assets/img/favicon-64.png', ico: 'favicon.ico', png180: 'assets/img/favicon-180.png' },
  telon: '(al)²cuadrado',
  animaciones: {},
  css_extra: '',
};

export const ANIMACIONES = [
  ['telon', 'Telón negro con el logo al cambiar de página'],
  ['titulos', 'Títulos que entran palabra por palabra'],
  ['aparicion', 'Bloques que aparecen al bajar'],
  ['cortinas', 'Fotos que se descubren con una cortina'],
  ['listas', 'Listas que entran ítem por ítem'],
  ['lineas', 'Líneas que se dibujan'],
  ['tarjetas', 'Tarjetas que se inclinan en 3D con el mouse'],
  ['marquesinas', 'Marquesinas y franja de fotos en movimiento'],
  ['marquesinas_scroll', 'Marquesinas que aceleran con el scroll'],
  ['header', 'Menú que se esconde al bajar y vuelve al subir'],
  ['progreso', 'Barra de progreso de lectura'],
  ['parallax', 'Fotos flotantes con profundidad (parallax)'],
  ['flotacion', 'Agenda que flota y asteriscos que giran'],
  ['hero', 'Portada del Home que sigue al mouse'],
  ['cursor', 'Cursor personalizado'],
  ['magneticos', 'Botones magnéticos'],
];

export function temaDe(sitio) {
  const t = sitio.tema || {};
  return {
    ...TEMA_BASE, ...t,
    colores: { ...TEMA_BASE.colores, ...(t.colores || {}) },
    fuentes: { sans: { ...TEMA_BASE.fuentes.sans, ...(t.fuentes?.sans || {}) }, serif: { ...TEMA_BASE.fuentes.serif, ...(t.fuentes?.serif || {}) } },
    tamanos: { ...TEMA_BASE.tamanos, ...(t.tamanos || {}) },
    logo: { ...TEMA_BASE.logo, ...(t.logo || {}) },
    favicon: { ...TEMA_BASE.favicon, ...(t.favicon || {}) },
    animaciones: { ...(t.animaciones || {}) },
  };
}

/** Completa lo que falte para que el panel y el build no tengan que preguntar a cada rato. */
export function normalizar(s) {
  s.general = s.general || {};
  s.tema = s.tema || {};
  s.menu = s.menu || { items: [] };
  s.menu.items = s.menu.items || [];
  s.pie = s.pie || { usar_menu: true, grupos: [] };
  s.colecciones = s.colecciones || {};
  for (const k of ['marcas', 'packs']) {
    s.colecciones[k] = s.colecciones[k] || { items: [] };
    s.colecciones[k].items = s.colecciones[k].items || [];
  }
  s.colecciones.packs.grupos = s.colecciones.packs.grupos || [];
  s.formularios = s.formularios || {};
  s.bloques = s.bloques || [];
  s.medios = s.medios || {};
  s.ajustes = s.ajustes || {};
  s.ajustes.redirecciones = s.ajustes.redirecciones || [];
  s.redirecciones_auto = s.redirecciones_auto || [];
  s.paginas = s.paginas || [];
  s.paginas.forEach((p) => { p.secciones = p.secciones || []; p.google = p.google || {}; });
  return s;
}

// ---------- archivos que genera cada página ----------
export const archivoDeSlug = (slug) => (slug === 'index' ? 'index.html' : slug + '.html');
export const urlDeArchivo = (archivo) => (archivo === 'index.html' ? '' : archivo);

export function slugItem(pagina, item) {
  const patron = pagina.url || pagina.slug + '-{slug}';
  return patron.replace('{slug}', item.slug || slugificar(item.nombre));
}

/** Reemplaza {nombre}, {descripcion}… en títulos de páginas de colecciones. */
export function plantilla(texto, item) {
  if (!item) return texto || '';
  return String(texto || '').replace(/\{(\w+)\}/g, (x, k) => plano(item[k] ?? ''));
}

/**
 * Todas las páginas que se publican: las normales y una por cada ítem de una colección
 * (por ejemplo, cada marca del porfolio). Las ocultas no se publican.
 */
export function paginasPublicadas(sitio) {
  const lista = [];
  sitio.paginas.forEach((pagina, indice) => {
    if (pagina.oculta) return;
    if (pagina.coleccion) {
      const col = sitio.colecciones?.[pagina.coleccion];
      (col?.items || []).forEach((item, i) => {
        if (item.oculta) return;
        const slug = slugItem(pagina, item);
        lista.push({ pagina, indice, item, itemCamino: `colecciones.${pagina.coleccion}.items.${i}`, slug, archivo: archivoDeSlug(slug) });
      });
      // la dirección vieja de la plantilla (ej. marca.html?m=vive-liviano) redirige a la página nueva
      lista.push({ pagina, indice, puente: true, slug: pagina.slug, archivo: archivoDeSlug(pagina.slug) });
      return;
    }
    lista.push({ pagina, indice, slug: pagina.slug, archivo: archivoDeSlug(pagina.slug) });
  });
  return lista;
}

export function urlItem(sitio, coleccion, item) {
  const pagina = sitio.paginas.find((p) => p.coleccion === coleccion);
  if (!pagina) return '#';
  return archivoDeSlug(slugItem(pagina, item));
}

export function validarSlug(slug) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug || '')) return 'La dirección solo puede tener letras minúsculas, números y guiones.';
  if (RESERVADAS.has(slug)) return 'Esa dirección está reservada por el sistema. Elegí otra.';
  return '';
}

// ---------- sitemap, robots, redirecciones ----------
export function dominio(sitio) {
  return String(sitio.ajustes?.dominio || 'https://somosalcuadrado.com').replace(/\/+$/, '');
}

export function sitemap(sitio) {
  const d = dominio(sitio);
  const fecha = String(sitio.actualizado || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
  const urls = paginasPublicadas(sitio).filter((x) => !x.puente && x.slug !== '404' && !x.pagina.google?.noindex);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((x) => `  <url>
    <loc>${esc(d + '/' + urlDeArchivo(x.archivo))}</loc>
    <lastmod>${fecha}</lastmod>
    <changefreq>${esc(x.pagina.sitemap?.frecuencia || 'monthly')}</changefreq>
    <priority>${esc(x.item ? x.pagina.sitemap?.prioridad || '0.6' : x.pagina.sitemap?.prioridad || '0.8')}</priority>
  </url>`).join('\n')}
</urlset>
`;
}

export function robots(sitio) {
  return `User-agent: *
Allow: /
Disallow: /admin/

Sitemap: ${dominio(sitio)}/sitemap.xml
`;
}

// Cloudflare Pages sirve /packs.html como /packs: se redirige directo a la dirección limpia
const limpia = (slug) => (slug === 'index' ? '/' : '/' + slug);

/** _redirects de Cloudflare Pages: las que se cargan a mano y las de páginas que cambiaron de dirección. */
export function redirecciones(sitio) {
  const lineas = ['# Lo arma build.mjs a partir del panel (Ajustes > Redirecciones). No editar a mano.'];
  // nunca redirigir una dirección que hoy es una página que existe
  const vistas = new Set();
  for (const x of paginasPublicadas(sitio)) {
    if (x.puente) continue;
    vistas.add('/' + x.slug); vistas.add('/' + x.archivo);
  }
  const agregar = (desde, hacia, codigo = 301) => {
    let a = String(desde || '').trim();
    let b = String(hacia || '').trim();
    if (!a || !b || /\s/.test(a) || /\s/.test(b)) return;
    if (!a.startsWith('/')) a = '/' + a;
    if (!/^https?:\/\//.test(b) && !b.startsWith('/')) b = '/' + b;
    if (a === b || vistas.has(a)) return;
    vistas.add(a);
    lineas.push(`${a} ${b} ${[301, 302].includes(Number(codigo)) ? Number(codigo) : 301}`);
  };
  for (const p of sitio.paginas) {
    if (p.oculta) continue;
    if (p.coleccion) {
      // marcas que cambiaron de dirección
      for (const item of sitio.colecciones?.[p.coleccion]?.items || []) {
        if (item.oculta) continue;
        for (const viejo of item.direcciones_viejas || []) {
          const desde = slugItem(p, { ...item, slug: viejo });
          agregar('/' + desde, limpia(slugItem(p, item)));
          agregar('/' + desde + '.html', limpia(slugItem(p, item)));
        }
      }
      continue;
    }
    const destino = limpia(p.slug);
    for (const viejo of p.direcciones_viejas || []) {
      if (viejo === p.slug) continue;
      agregar('/' + viejo, destino);
      agregar('/' + viejo + '.html', destino);
    }
  }
  // páginas borradas desde el panel: su dirección vieja lleva a donde se eligió al borrarla
  for (const r of sitio.redirecciones_auto || []) {
    agregar('/' + r.desde, limpia(r.hacia || 'index'));
    agregar('/' + r.desde + '.html', limpia(r.hacia || 'index'));
  }
  for (const r of sitio.ajustes?.redirecciones || []) agregar(r.desde, r.hacia, r.codigo);
  return lineas.join('\n') + '\n';
}
