// Arma el HTML completo de una página a partir de content/sitio.json.
// Lo usan build.mjs (la web publicada) y el panel (vista previa en vivo): lo que se ve en el
// panel es exactamente lo que se publica.
import { esc, rich, plano, link, inyectar, ICONOS } from './util.js';
import { SECCIONES } from './secciones.js';
import { temaDe, TEMA_BASE, GENERADOR, plantilla, urlItem, dominio, urlDeArchivo, archivoDeSlug } from './sitio.js';

// ---------- contexto que reciben las secciones ----------
export function crearCtx(o) {
  const pv = !!o.preview;
  const ctx = {
    ...o,
    general: o.sitio.general || {},
    ea: (camino, t = 'r') => (pv ? ` data-ed="${t}:${camino}"` : ''),
    e: (rel, t) => ctx.ea(`${o.base}.${rel}`, t),
    ia: (camino, alt) => (pv ? ` data-ed-img="${camino}"${alt ? ` data-ed-alt="${alt}"` : ''}` : ''),
    i: (rel, altRel) => ctx.ia(`${o.base}.${rel}`, `${o.base}.${altRel || rel + '_alt'}`),
    ha: (camino) => (pv ? ` data-ed-href="${camino}"` : ''),
    h: (rel) => ctx.ha(`${o.base}.${rel}`),
    conBase: (base) => crearCtx({ ...o, base }),
    src: (v) => {
      if (!v) return '';
      const s = String(v);
      if (o.fotos && o.fotos[s]) return o.fotos[s];
      if (/^(https?:|data:|blob:)/.test(s)) return s;
      return (pv ? '/' : '') + s.replace(/^\/+/, '');
    },
    altDe: (ruta, porDefecto = '') => o.sitio.medios?.[ruta]?.alt ?? porDefecto,
    urlItem: (col, item) => urlItem(o.sitio, col, item),
    hijo: (bloque, rel) => renderSeccion(bloque, crearCtx({ ...o, base: `${o.base}.${rel}` })),
  };
  return ctx;
}

const CLASE_OK = (c) => String(c || '').replace(/[^\w\s-]/g, '').trim();

/** Dibuja una sección con su estilo (fondo, espaciado…). Si algo falla, en la web no aparece. */
export function renderSeccion(sec, ctx) {
  const tipo = SECCIONES[sec.tipo];
  if (!tipo) return ctx.preview ? `<div data-sec="${ctx.base}" style="padding:30px;text-align:center;font:14px sans-serif;background:#fff3f3">Sección desconocida: ${esc(sec.tipo)}</div>` : '';
  if (sec.oculta && !ctx.preview) return '';
  let html;
  try {
    html = tipo.render(sec, ctx);
  } catch (err) {
    if (ctx.preview) return `<div data-sec="${ctx.base}" style="padding:30px;background:#fff3f3;color:#900;text-align:center;font:14px sans-serif">No se pudo mostrar "${esc(tipo.nombre)}": ${esc(err.message)}</div>`;
    console.warn('  aviso: la sección ' + sec.tipo + ' no se pudo armar:', err.message);
    return '';
  }
  const e = sec.estilo || {};
  const clases = [];
  const estilos = [];
  if (CLASE_OK(e.clase)) clases.push(CLASE_OK(e.clase));
  if (['compacto', 'amplio', 'sin'].includes(e.espaciado)) clases.push('esp-' + e.espaciado);
  if (['izq', 'centro', 'der'].includes(e.alineacion)) clases.push('al-' + e.alineacion);
  if (['ninguna', 'aparecer', 'subir'].includes(e.animacion)) clases.push('anim-' + e.animacion);
  if (['claro', 'oscuro'].includes(e.texto)) clases.push('txt-' + e.texto);
  if (/^#[0-9a-fA-F]{3,8}$/.test(e.fondo_color || '')) estilos.push('background-color:' + e.fondo_color);
  if (e.fondo_foto) estilos.push(`background-image:url('${ctx.src(e.fondo_foto).replace(/['"()\\]/g, '')}')`, 'background-size:cover', 'background-position:center');
  if (sec.oculta) estilos.push('opacity:.35');
  const attrs = {};
  if (sec.ancla) attrs.id = String(sec.ancla).replace(/[^\w-]/g, '');
  if (ctx.preview) { attrs['data-sec'] = ctx.base; attrs['data-tipo'] = sec.tipo; }
  if (!/^\s*</.test(html) && (clases.length || estilos.length || Object.keys(attrs).length)) {
    html = `<div>${html}</div>`;
  }
  return inyectar(html, { clases, estilos, attrs });
}

// ---------- cabeza ----------
function fuentesURL(tema) {
  const f = [tema.fuentes.sans, tema.fuentes.serif].filter((x) => x.familia && x.google !== false);
  const unicas = [...new Map(f.map((x) => [x.familia, x])).values()];
  if (!unicas.length) return '';
  return 'https://fonts.googleapis.com/css2?' + unicas.map((x) => 'family=' + encodeURIComponent(x.familia).replace(/%20/g, '+') + (x.ejes ? ':' + x.ejes : '')).join('&') + '&display=swap';
}

const COLOR = /^#[0-9a-fA-F]{3,8}$/;
const cssTexto = (s) => "'" + String(s).replace(/[\\'\n\r<>]/g, '') + "'";

/** Variables CSS del tema que cambiaron respecto de css/style.css. */
export function cssTema(sitio) {
  const t = temaDe(sitio);
  const v = [];
  const nombres = { crema: '--crema', negro: '--negro', negro_suave: '--negro-suave', gris: '--gris' };
  for (const [k, n] of Object.entries(nombres)) {
    if (COLOR.test(t.colores[k] || '') && t.colores[k].toLowerCase() !== TEMA_BASE.colores[k].toLowerCase()) v.push(`${n}:${t.colores[k]}`);
  }
  for (const k of ['sans', 'serif']) {
    if (t.fuentes[k].familia !== TEMA_BASE.fuentes[k].familia) v.push(`--${k}:${cssTexto(t.fuentes[k].familia)},${t.fuentes[k].respaldo === 'serif' ? 'serif' : 'sans-serif'}`);
  }
  const base = Number(t.tamanos.base);
  if (base && base !== 16 && base >= 12 && base <= 24) v.push(`--tam-base:${base}px`);
  const escala = Number(t.tamanos.escala);
  if (escala && escala !== 1 && escala >= 0.7 && escala <= 1.5) v.push(`--escala:${escala}`);
  if (t.telon !== TEMA_BASE.telon) v.push(`--telon:${cssTexto(t.telon || '')}`);
  let css = v.length ? `:root{${v.join(';')}}` : '';
  if (t.logo.tipo === 'imagen' && t.logo.imagen) css += `.logo img,.al-modal-logo img{height:${Math.max(16, Math.min(120, Number(t.logo.alto) || 40))}px;width:auto;display:block}`;
  if (t.css_extra) css += String(t.css_extra).replace(/<\/style/gi, '');
  return css;
}

function cabeza(sitio, pagina, info, opciones) {
  const t = temaDe(sitio);
  // una página puede cargar pesos de letra propios (By Luly carga Poppins 300 desde siempre)
  if (pagina.fuentes_sans && t.fuentes.sans.familia === TEMA_BASE.fuentes.sans.familia) t.fuentes.sans = { ...t.fuentes.sans, ejes: pagina.fuentes_sans };
  const g = pagina.google || {};
  const titulo = plantilla(g.titulo, info.item) || `${plano(pagina.nombre)} — ${plano(sitio.general?.nombre || '')}`;
  const descripcion = plantilla(g.descripcion, info.item).slice(0, 300);
  const url = dominio(sitio) + '/' + urlDeArchivo(info.archivo);
  const imagenSocial = (info.item?.portada) || g.imagen || sitio.ajustes?.imagen_social || '';
  const aj = sitio.ajustes || {};
  const fav = t.favicon;
  const r = opciones.preview ? '/' : '';
  const css = cssTema(sitio);
  const lineas = [
    `<title>${esc(titulo)}</title>`,
    `<meta name="description" content="${esc(descripcion)}"/>`,
  ];
  if (g.noindex || info.slug === '404' || aj.mantenimiento?.activo) lineas.push('<meta name="robots" content="noindex"/>');
  else lineas.push(`<link rel="canonical" href="${esc(url)}"/>`);
  lineas.push(
    `<meta property="og:type" content="website"/>`,
    `<meta property="og:title" content="${esc(titulo)}"/>`,
    `<meta property="og:description" content="${esc(descripcion)}"/>`,
    `<meta property="og:url" content="${esc(url)}"/>`,
  );
  if (imagenSocial) lineas.push(`<meta property="og:image" content="${esc(/^https?:/.test(imagenSocial) ? imagenSocial : dominio(sitio) + '/' + String(imagenSocial).replace(/^\/+/, ''))}"/>`, '<meta name="twitter:card" content="summary_large_image"/>');
  if (aj.verificacion?.google) lineas.push(`<meta name="google-site-verification" content="${esc(aj.verificacion.google)}"/>`);
  if (aj.verificacion?.meta) lineas.push(`<meta name="facebook-domain-verification" content="${esc(aj.verificacion.meta)}"/>`);
  lineas.push(`<meta name="generator" content="${GENERADOR}"/>`);
  const fuentes = fuentesURL(t);
  if (fuentes) lineas.push('<link rel="preconnect" href="https://fonts.googleapis.com"/>', '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>', `<link href="${esc(fuentes)}" rel="stylesheet"/>`);
  if (fav.png64) lineas.push(`<link rel="icon" type="image/png" sizes="64x64" href="${esc(r + fav.png64)}"/>`);
  if (fav.ico) lineas.push(`<link rel="icon" href="${esc(r + fav.ico)}" sizes="any"/>`);
  if (fav.png180) lineas.push(`<link rel="apple-touch-icon" href="${esc(r + fav.png180)}"/>`);
  lineas.push(`<link rel="stylesheet" href="${r}css/style.css?v=${opciones.ver.css}"/>`);
  if (css) lineas.push(`<style id="tema">${css}</style>`);
  if (!opciones.preview) lineas.push(...scriptsMedicion(aj));
  if (aj.head_extra && !opciones.preview) lineas.push(String(aj.head_extra));
  return lineas.join('\n');
}

function scriptsMedicion(aj) {
  const s = [];
  const ga = String(aj.analytics?.ga || '').trim();
  if (/^G-[A-Z0-9]{4,15}$/.test(ga)) {
    s.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${ga}"></script>`,
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga}');</script>`);
  }
  const px = String(aj.analytics?.pixel || '').trim();
  if (/^\d{6,20}$/.test(px)) {
    s.push(`<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${px}');fbq('track','PageView');</script>`);
  }
  return s;
}

// ---------- menú, pie y piezas fijas ----------
export function logoHTML(sitio, ctx) {
  const l = temaDe(sitio).logo;
  if (l.tipo === 'imagen' && l.imagen) return `<img src="${esc(ctx.src(l.imagen))}" alt="${esc(plano(sitio.general?.nombre || ''))}"/>`;
  return rich(l.texto);
}

const archivoDeLink = (href) => String(href || '').split('#')[0].split('?')[0].replace(/^\.?\//, '') || '';

function menuHTML(sitio, info, ctx) {
  const activo = info.pagina.menu_activo || info.archivo;
  const esActivo = (it) => {
    const a = archivoDeLink(it.link);
    return a && (a === activo || (a.replace(/\.html$/, '') === activo.replace(/\.html$/, '')));
  };
  return (sitio.menu.items || []).filter((it) => it.texto && !it.oculto).map((it, i) => {
    const camino = `menu.items.${i}`;
    const ext = /^https?:/i.test(it.link || '') ? ' target="_blank" rel="noopener"' : '';
    const sub = (it.sub || []).filter((s) => s.texto && !s.oculto);
    const a = `<a class="pill${esActivo(it) || sub.some(esActivo) ? ' active' : ''}" href="${esc(link(it.link, '#'))}"${ext}${ctx.ea(camino + '.texto', 'p')}>${esc(it.texto)}</a>`;
    if (!sub.length) return '    ' + a;
    return `    <div class="nav-drop">${a}<button class="nav-drop-btn" type="button" aria-label="Ver más de ${esc(it.texto)}" aria-expanded="false"></button><div class="nav-sub">${sub.map((s, j) => `<a href="${esc(link(s.link, '#'))}"${esActivo(s) ? ' class="active"' : ''}${ctx.ea(`${camino}.sub.${j}.texto`, 'p')}>${esc(s.texto)}</a>`).join('')}</div></div>`;
  }).join('\n');
}

function encabezado(sitio, info, ctx) {
  const g = sitio.general || {};
  const wsp = sitio.menu.whatsapp !== false && g.whatsapp
    ? `<a class="nav-wsp" href="https://wa.me/${esc(String(g.whatsapp).replace(/\D/g, ''))}" target="_blank" rel="noopener" aria-label="Escribinos por WhatsApp">${ICONOS.whatsapp}</a>` : '';
  return `<header class="site-header">
  <a class="logo" href="index.html">${logoHTML(sitio, ctx)}</a>
  <div class="nav-right"><nav class="main-nav">
${menuHTML(sitio, info, ctx)}
  </nav><button class="nav-toggle" type="button" aria-label="Abrir menú" aria-expanded="false"><span></span><span></span><span></span></button>${wsp}</div>
</header>`;
}

function pie(sitio, ctx) {
  const p = sitio.pie || {};
  const links = p.usar_menu !== false
    ? (sitio.menu.items || []).filter((x) => x.texto && !x.oculto).map((x, i) => ({ ...x, camino: `menu.items.${i}` }))
    : (p.links || []).filter((x) => x.texto).map((x, i) => ({ ...x, camino: `pie.links.${i}` }));
  const grupos = (p.grupos || []).map((gr, i) => {
    const ls = (gr.links || []).filter((l) => l.texto).map((l, j) => {
      const ext = /^https?:/i.test(l.link || '') ? ' target="_blank" rel="noopener"' : '';
      return `      <a href="${esc(link(l.link, '#'))}"${ext}${ctx.ea(`pie.grupos.${i}.links.${j}.texto`, 'p')}>${esc(l.texto)}</a>`;
    });
    return [`      <strong${ctx.ea(`pie.grupos.${i}.titulo`, 'p')}>${esc(gr.titulo)}</strong>`, ...ls].join('\n');
  }).join('\n');
  return `<footer class="site-footer">
  <div class="footer-inner">
    <a class="logo" href="index.html">${logoHTML(sitio, ctx)}</a>
    <nav class="footer-nav">
${links.map((l) => `      <a class="pill" href="${esc(link(l.link, '#'))}"${p.usar_menu === false ? ctx.ea(l.camino + '.texto', 'p') : ''}>${esc(l.texto)}</a>`).join('\n')}
    </nav>
    <div class="footer-social">
${grupos}
    </div>
  </div>
  ${p.legal ? `<p class="footer-legal"${ctx.ea('pie.legal')}>${rich(p.legal)}</p>` : ''}
</footer>`;
}

function gracias(sitio, ctx) {
  const g = sitio.general?.gracias || {};
  return `<div class="al-modal" id="al-gracias" role="dialog" aria-modal="true"><div class="al-modal-card"><span class="al-modal-logo">${logoHTML(sitio, ctx)}</span><h3${ctx.ea('general.gracias.titulo', 'p')}>${esc(g.titulo || '¡Gracias!')}</h3><p${ctx.ea('general.gracias.texto')}>${rich(g.texto)}</p><button class="btn" type="button"${ctx.ea('general.gracias.boton', 'p')}>${esc(g.boton || 'Cerrar')}</button></div></div>`;
}

function aviso(sitio, ctx) {
  const a = sitio.ajustes?.aviso || {};
  if (!a.activo || !a.texto) return '';
  const t = `<span${ctx.ea('ajustes.aviso.texto')}>${rich(a.texto)}</span>`;
  return `<div class="al-aviso" data-aviso="${esc(hash(a.texto))}">${a.link ? `<a href="${esc(link(a.link))}">${t}</a>` : t}<button type="button" class="al-aviso-x" aria-label="Cerrar aviso">&times;</button></div>`;
}

function popup(sitio, info, ctx) {
  const p = sitio.ajustes?.popup || {};
  if (!p.activo || !(p.titulo || p.texto)) return '';
  if (p.paginas === 'inicio' && info.slug !== 'index') return '';
  return `<div class="al-modal al-popup" data-popup="${esc(hash(JSON.stringify([p.titulo, p.texto, p.imagen])))}" data-retraso="${Math.max(0, Number(p.retraso) || 0)}"${p.siempre ? ' data-siempre="1"' : ''} role="dialog" aria-modal="true"><div class="al-modal-card">${p.imagen ? `<img class="al-popup-img" src="${esc(ctx.src(p.imagen))}" alt=""${ctx.ia('ajustes.popup.imagen')}/>` : ''}<button type="button" class="al-popup-x" aria-label="Cerrar">&times;</button><h3${ctx.ea('ajustes.popup.titulo', 'p')}>${esc(p.titulo)}</h3><p${ctx.ea('ajustes.popup.texto')}>${rich(p.texto)}</p>${p.boton ? `<a class="btn" href="${esc(link(p.link, '#'))}"${ctx.ea('ajustes.popup.boton', 'p')}>${esc(p.boton)}</a>` : ''}</div></div>`;
}

function hash(s) {
  let h = 5381;
  for (const c of String(s)) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

// ---------- páginas especiales ----------
function puente(sitio, info, ver) {
  // la vieja marca.html?m=slug: lleva a la página nueva de esa marca
  const col = sitio.colecciones?.[info.pagina.coleccion]?.items || [];
  const mapa = Object.fromEntries(col.filter((x) => !x.oculta).map((x) => [x.slug, urlItem(sitio, info.pagina.coleccion, x)]));
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<meta name="robots" content="noindex"/>
<meta name="generator" content="${GENERADOR}"/>
<title>${esc(plano(sitio.general?.nombre || ''))}</title>
<script>(function(){var m=${JSON.stringify(mapa).replace(/</g, '\\u003c')};var s=new URLSearchParams(location.search).get('m');location.replace(m[s]||'porfolio.html');})();</script>
</head>
<body><p><a href="porfolio.html">Ver el porfolio</a></p></body>
</html>
`;
}

export function renderMantenimiento(sitio, ver) {
  const m = sitio.ajustes?.mantenimiento || {};
  const ctx = crearCtx({ sitio, base: '', preview: false });
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<meta name="robots" content="noindex"/>
<meta name="generator" content="${GENERADOR}"/>
<title>${esc(plano(sitio.general?.nombre || 'En mantenimiento'))}</title>
<link rel="stylesheet" href="css/style.css?v=${ver.css}"/>
<style>body::after{display:none}.mant{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:40px 24px;background:var(--negro);color:var(--crema)}.mant .logo{font-size:2.2rem;margin-bottom:28px}.mant h1{font-family:var(--serif);font-weight:600;font-size:clamp(2rem,5vw,3.4rem);line-height:1.1;margin-bottom:14px}.mant p{max-width:520px;opacity:.85}${cssTema(sitio)}</style>
</head>
<body>
<main class="mant"><span class="logo">${logoHTML(sitio, ctx)}</span><h1>${rich(m.titulo || 'Volvemos enseguida')}</h1><p>${rich(m.texto || 'Estamos haciendo cambios en la web. Mientras tanto, escribinos por WhatsApp o Instagram.')}</p></main>
</body>
</html>
`;
}

/**
 * HTML completo de una página.
 * info: una entrada de paginasPublicadas() (o {pagina, slug, archivo} para la vista previa).
 * opciones: { ver: {css, js}, preview: bool, fotos: {ruta: dataURL} }
 */
export function renderPagina(sitio, info, opciones = {}) {
  const ver = opciones.ver || { css: '0', js: '0' };
  if (info.puente && !opciones.preview) return puente(sitio, info, ver);
  if (sitio.ajustes?.mantenimiento?.activo && !opciones.preview) return renderMantenimiento(sitio, ver);
  const { pagina } = info;
  const base = `paginas.${info.indice}`;
  const ctx = crearCtx({ sitio, pagina, item: info.item, itemCamino: info.itemCamino, preview: !!opciones.preview, fotos: opciones.fotos, base });
  const secciones = (pagina.secciones || []).map((sec, i) => renderSeccion(sec, ctx.conBase(`${base}.secciones.${i}`))).filter(Boolean).join('\n\n');
  const t = temaDe(sitio);
  const sin = Object.entries(t.animaciones || {}).filter(([, v]) => v === false).map(([k]) => k);
  const aj = sitio.ajustes || {};
  const fin = [];
  if (opciones.preview) fin.push(`<script src="/admin/editor-marco.js?v=${ver.js}"></script>`);
  fin.push(`<script src="${opciones.preview ? '/' : ''}js/main.js?v=${ver.js}"></script>`);
  if (aj.turnstile_site_key && /data-form=/.test(secciones)) fin.push('<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>');
  if (aj.body_extra && !opciones.preview) fin.push(String(aj.body_extra));
  return '<!DOCTYPE html>\n<html lang="es">\n<head>\n'
    + (opciones.preview ? '<base href="/"/>\n' : '')
    + '<meta charset="UTF-8"/>\n<meta name="viewport" content="width=device-width,initial-scale=1.0"/>\n'
    + cabeza(sitio, pagina, info, { ...opciones, ver })
    + `\n</head>\n<body${sin.length ? ` data-sin="${esc(sin.join(' '))}"` : ''}${opciones.preview ? ' data-editor=""' : ''}>\n\n`
    + aviso(sitio, ctx) + (aviso(sitio, ctx) ? '\n' : '')
    + encabezado(sitio, info, ctx) + '\n\n'
    + secciones + '\n\n'
    + pie(sitio, ctx) + '\n\n'
    + gracias(sitio, ctx) + '\n'
    + popup(sitio, info, ctx)
    + '\n' + fin.join('\n') + '\n</body>\n</html>\n';
}

export { archivoDeSlug };
