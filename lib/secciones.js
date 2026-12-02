// Biblioteca de secciones del constructor de páginas.
// Cada tipo tiene: nombre, ícono y grupo (para el panel), qué campos se editan, con qué datos
// arranca cuando se agrega una nueva, y cómo se dibuja (render) con el mismo HTML de la web.
//
// En render, `ctx` trae el sitio, la página y las marcas para el editor visual:
//   ctx.e('titulo')        -> marca un texto con formato como editable (solo en la vista previa)
//   ctx.e('nombre', 'p')   -> texto sin formato
//   ctx.i('imagen')        -> foto que se cambia tocándola
//   ctx.h('boton.link')    -> a dónde lleva un botón
//   ctx.src(ruta)          -> ruta de una foto (en la vista previa puede ser una recién subida)
// En la web publicada todas esas marcas quedan vacías.
import { esc, rich, plano, link, entero, parrafos } from './util.js';

// ---------- campos ----------
const F = {
  texto: (k, l, x) => ({ k, l, t: 'texto', ...x }),
  rico: (k, l, x) => ({ k, l, t: 'rico', ...x }),
  parrafo: (k, l, x) => ({ k, l, t: 'parrafo', ...x }),
  imagen: (k, l, x) => ({ k, l, t: 'imagen', alt: k + '_alt', ...x }),
  video: (k, l, x) => ({ k, l, t: 'video', ...x }),
  link: (k, l, x) => ({ k, l: l || 'A dónde lleva', t: 'link', ...x }),
  boton: (k, l, x) => ({ k, l: l || 'Botón', t: 'boton', ...x }),
  lista: (k, l, x) => ({ k, l, t: 'lista', ...x }),
  fotos: (k, l, x) => ({ k, l, t: 'fotos', ...x }),
  items: (k, l, campos, x) => ({ k, l, t: 'items', campos, ...x }),
  opciones: (k, l, o, x) => ({ k, l, t: 'opciones', o, ...x }),
  si: (k, l, x) => ({ k, l, t: 'si', ...x }),
  numero: (k, l, x) => ({ k, l, t: 'numero', ...x }),
  grupo: (k, l, x) => ({ k, l: l || 'Qué packs muestra', t: 'grupo', ...x }),
  formulario: (k, l, x) => ({ k, l: l || 'Formulario', t: 'formulario', ...x }),
  html: (k, l, x) => ({ k, l, t: 'html', ...x }),
  color: (k, l, x) => ({ k, l, t: 'color', ...x }),
};

const dos = (n) => String(n).padStart(2, '0');

// ---------- piezas comunes ----------
function boton(b, clases, ctx, camino) {
  if (!b || (!b.texto && !b.link)) return '';
  const pack = b.pack ? ` data-pack="${esc(b.pack)}"` : '';
  const externo = /^https?:/i.test(b.link || '') ? ' target="_blank" rel="noopener"' : '';
  return `<a class="${clases}" href="${esc(link(b.link, '#'))}"${pack}${externo}${ctx.e(camino + '.texto')}${ctx.h(camino + '.link')}>${rich(b.texto)}</a>`;
}

function imagen(ctx, d, k, attrs = '', altPorDefecto = '') {
  const alt = d[k + '_alt'] != null ? d[k + '_alt'] : ctx.altDe(d[k], altPorDefecto);
  return `<img${attrs} src="${esc(ctx.src(d[k]))}" alt="${esc(alt)}"${ctx.i(k)}/>`;
}

function fotosLista(ctx, lista, k, clase = (i) => '', alt = '') {
  return (lista || []).map((f, i) => {
    const c = clase(i);
    return `<img${c ? ` class="${c}"` : ''} src="${esc(ctx.src(f.src))}" alt="${esc(f.alt != null ? f.alt : alt)}"${ctx.i(`${k}.${i}.src`, `${k}.${i}.alt`)}/>`;
  }).join('\n    ');
}

// ---------- formularios ----------
function campoForm(c, ctx, camino) {
  const id = 'f-' + c.nombre;
  const req = c.requerido ? ' required' : '';
  const ph = c.placeholder ? ` placeholder="${esc(c.placeholder)}"` : '';
  let control;
  if (c.tipo === 'select') {
    control = `<select id="${esc(id)}" name="${esc(c.nombre)}"${req}>
          <option value="" disabled selected>${esc(c.placeholder || 'Elegí una opción')}</option>
${(c.opciones || []).map((o) => `          <option value="${esc(o.valor != null && o.valor !== '' ? o.valor : o.texto)}">${esc(o.texto)}</option>`).join('\n')}
        </select>`;
  } else if (c.tipo === 'textarea') {
    control = `<textarea id="${esc(id)}" name="${esc(c.nombre)}"${ph}${req}></textarea>`;
  } else {
    const tipo = ['text', 'email', 'tel', 'number', 'date', 'url'].includes(c.tipo) ? c.tipo : 'text';
    control = `<input id="${esc(id)}" type="${tipo}" name="${esc(c.nombre)}"${ph}${req}/>`;
  }
  return `<div class="field${c.ancho === 'completo' ? ' full' : ''}"><label for="${esc(id)}"${ctx.e(camino + '.etiqueta', 'p')}>${esc(c.etiqueta)}</label>${control}</div>`;
}

export function formularioHTML(ctx, formId, asunto, clases) {
  const forms = ctx.sitio.formularios || {};
  const id = forms[formId] ? formId : Object.keys(forms)[0];
  const f = forms[id];
  if (!f) return '';
  const base = `formularios.${id}`;
  const aj = ctx.sitio.ajustes || {};
  const ts = aj.turnstile_site_key ? `\n  <div class="cf-turnstile" data-sitekey="${esc(aj.turnstile_site_key)}" data-theme="light"></div>` : '';
  const error = ctx.sitio.general?.error_formulario;
  return `<form class="${clases}" novalidate="" data-form="${esc(id)}"${error ? ` data-error="${esc(error)}"` : ''}>
  <input type="hidden" name="access_key" value="${esc(aj.web3forms_key || '')}"/>
  <input type="hidden" name="subject" value="${esc(asunto || f.asunto || 'Nueva consulta desde la web')}"/>
  <input type="checkbox" name="botcheck" style="display:none"/>
  <div class="form-grid">
    ${(f.campos || []).map((c, i) => campoForm(c, ctx, `${base}.campos.${i}`)).join('\n    ')}
  </div>
  <p class="form-note"${ctx.ea(base + '.nota')}>${rich(f.nota)}</p>${ts}
  <div class="form-send"><button class="btn" type="submit"${ctx.ea(base + '.boton', 'p')}>${esc(f.boton || 'ENVIAR')}</button></div>
  <p class="form-ok" role="status"></p>
</form>`;
}

// ---------- tarjetas de packs ----------
function packsDe(ctx, d) {
  const col = ctx.sitio.colecciones?.packs?.items || [];
  if (d.fuente === 'propias') return (d.tarjetas || []).map((p, i) => ({ p, camino: `${ctx.base}.tarjetas.${i}` }));
  return col.map((p, i) => ({ p, camino: `colecciones.packs.items.${i}` }))
    .filter(({ p }) => !p.oculto && p.grupo === d.grupo);
}

function tarjetaClipboard({ p, camino }, ctx, variante) {
  const e = (k, t) => ctx.ea(`${camino}.${k}`, t);
  const partes = [];
  if (p.kicker) partes.push(`<p class="bl-kicker"${e('kicker', 'p')}>${esc(p.kicker)}</p>`);
  partes.push(`<h3${e('nombre')}>${rich(p.nombre)}</h3>`);
  if (p.duracion) partes.push(`<p class="bl-dur"${e('duracion', 'p')}>${esc(p.duracion)}</p>`);
  if (p.descripcion) partes.push(`<p class="pack-desc${variante === 'cm' ? ' cm-desc' : ''}"${e('descripcion')}>${rich(p.descripcion)}</p>`);
  if ((p.incluye || []).length) partes.push(`<ul>\n${p.incluye.map((x, i) => `            <li${e('incluye.' + i)}>${rich(x)}</li>`).join('\n')}\n          </ul>`);
  if (p.nota) partes.push(`<p class="footnote"${e('nota')}>${rich(p.nota)}</p>`);
  if (p.precio) partes.push(`<p class="pack-precio"${e('precio', 'p')}>${esc(p.precio)}</p>`);
  const b = p.boton || {};
  const bot = b.texto ? boton({ ...b, pack: p.pack }, 'btn btn-crema', ctx.conBase(camino), 'boton') : '';
  return `<div class="pack-card reveal">
        <div class="clipboard">
          ${partes.join('\n          ')}
        </div>
        ${bot}
      </div>`;
}

function tarjetaPapel({ p, camino }, ctx) {
  const e = (k, t) => ctx.ea(`${camino}.${k}`, t);
  const partes = [`<h3${e('nombre')}>${rich(p.nombre)}</h3>`];
  if (p.descripcion) partes.push(`<p class="paper-sub"${e('descripcion')}>${rich(p.descripcion)}</p>`);
  if (p.destacado) partes.push(`<p class="paper-sub" style="font-weight:600;"${e('destacado')}>${rich(p.destacado)}</p>`);
  if ((p.incluye || []).length) partes.push(`<ul>\n${p.incluye.map((x, i) => `          <li${e('incluye.' + i)}>${rich(x)}</li>`).join('\n')}\n        </ul>`);
  if (p.precio) partes.push(`<p class="pack-precio"${e('precio', 'p')}>${esc(p.precio)}</p>`);
  if (p.nota) partes.push(`<p class="paper-note"${e('nota')}>${rich(p.nota)}</p>`);
  const b = p.boton || {};
  if (b.texto) partes.push(boton({ ...b, pack: p.pack }, 'btn', ctx.conBase(camino), 'boton'));
  return `<div class="paper-card reveal">
        ${partes.join('\n        ')}
      </div>`;
}

const CAMPOS_PACK = [
  F.texto('kicker', 'Texto chico arriba (opcional)'),
  F.rico('nombre', 'Nombre del pack'),
  F.texto('duracion', 'Duración (opcional)'),
  F.rico('descripcion', 'Descripción'),
  F.rico('destacado', 'Línea en negrita (solo tarjetas de papel)'),
  F.lista('incluye', 'Qué incluye'),
  F.rico('nota', 'Nota al pie (opcional)'),
  F.texto('precio', 'Precio (opcional, vacío = no se muestra)'),
  F.boton('boton', 'Botón'),
  F.texto('pack', 'Al tocar el botón, elegir en el formulario (opcional)', { ayuda: 'Escribí el valor de la opción del formulario, ej: By Luly — The Core' }),
];

// ---------- secciones ----------
export const SECCIONES = {

  // ===== Portadas =====
  'hero-home': {
    nombre: 'Portada con agenda (Home)', icono: '🏠', grupo: 'Portadas',
    descripcion: 'Foto de fondo, agenda flotante que sigue al mouse y título grande.',
    campos: [F.imagen('fondo', 'Foto de fondo (vacío = la actual)'), F.imagen('imagen', 'Agenda'), F.rico('titulo', 'Título')],
    nuevo: () => ({ fondo: '', imagen: 'assets/img/agenda-hero.png', imagen_alt: '', titulo: 'Un título <em>grande</em>' }),
    render: (d, ctx) => `<section class="hero-home">
  <div class="hero-bg" aria-hidden="true"${d.fondo ? ` style="background-image:url('${esc(ctx.src(d.fondo))}')"` : ''}${ctx.i('fondo')}></div>
  <div class="hero-home-inner">
    <div class="hero-home-agenda reveal">
      ${imagen(ctx, d, 'imagen')}
    </div>
    <h1 data-split=""${ctx.e('titulo')}>${rich(d.titulo)}</h1>
  </div>
</section>`,
  },

  'hero-flotante': {
    nombre: 'Portada con fotos flotantes', icono: '✨', grupo: 'Portadas',
    descripcion: 'Título centrado, texto y botón, con 5 fotos flotando alrededor.',
    campos: [F.fotos('fotos', 'Fotos flotantes (5)'), F.imagen('logo', 'Logo arriba del título (opcional)'), F.rico('titulo', 'Título'),
      F.parrafo('texto', 'Texto'), F.boton('boton'), F.opciones('variante', 'Estilo', [['', 'Normal'], ['byluly', 'By Luly (más espacio abajo)']])],
    nuevo: () => ({ fotos: [1, 2, 3, 4, 5].map(() => ({ src: 'assets/img/rosetta-caffe/rosetta-caffe-01.jpg', alt: '' })), logo: '', titulo: 'Un título con <em>alma</em>', texto: 'Contá en pocas líneas qué hacés.', boton: { texto: '¿Trabajamos juntos?', link: 'contacto.html' } }),
    render: (d, ctx) => `<section class="hero-packs${d.variante === 'byluly' ? ' bl-hero' : ''}">
  ${fotosLista(ctx, d.fotos, 'fotos', (i) => `float-img hp-${(i % 5) + 1}`)}
  <div class="hero-packs-inner">
    ${d.logo ? imagen(ctx, d, 'logo', ' class="bl-logo reveal"') + '\n    ' : ''}<h1 class="reveal"${ctx.e('titulo')}>${rich(d.titulo)}</h1>
    <p class="lead reveal"${ctx.e('texto')}>${rich(d.texto)}</p>
    ${d.boton?.texto ? `<div class="reveal">${boton(d.boton, 'btn', ctx, 'boton')}</div>` : ''}
  </div>
</section>`,
  },

  'hero-video': {
    nombre: 'Portada con video', icono: '🎬', grupo: 'Portadas',
    descripcion: 'Un video a lo ancho que se reproduce solo, sin sonido.',
    campos: [F.video('video', 'Video (mp4)')],
    nuevo: () => ({ video: 'assets/video/contacto.mp4' }),
    render: (d, ctx) => `<section class="hero-contacto">
  <video autoplay muted loop playsinline${ctx.i('video')}>
    <source src="${esc(ctx.src(d.video))}" type="video/mp4"/>
  </video>
</section>`,
  },

  'porfolio-hero': {
    nombre: 'Portada con una foto', icono: '🖼', grupo: 'Portadas',
    descripcion: 'Una foto grande centrada (como la carpeta del porfolio).',
    campos: [F.imagen('imagen', 'Foto')],
    nuevo: () => ({ imagen: 'assets/img/porfolio-binder.png', imagen_alt: '' }),
    render: (d, ctx) => `<section class="hero-porfolio">
  ${imagen(ctx, d, 'imagen', ' class="reveal in"')}
</section>`,
  },

  // ===== Textos y fotos =====
  somos: {
    nombre: 'Somos (texto con sticker + foto)', icono: '👋', grupo: 'Textos y fotos',
    descripcion: 'Sticker, texto y botón a la izquierda; foto a la derecha.',
    campos: [F.imagen('sticker', 'Sticker del título'), F.parrafo('texto', 'Texto'), F.boton('boton'), F.imagen('imagen', 'Foto')],
    nuevo: () => ({ sticker: 'assets/img/somos-sticker.png', sticker_alt: 'somos', texto: 'Contá quiénes son.', boton: { texto: 'Contactate con nosotros', link: 'contacto.html' }, imagen: 'assets/img/presentacion.png', imagen_alt: '' }),
    render: (d, ctx) => `<section class="section">
  <div class="section-inner somos-grid">
    <div class="somos-text reveal">
      ${imagen(ctx, d, 'sticker', ' class="somos-sticker"')}
      <p${ctx.e('texto')}>${rich(d.texto)}</p>
      ${boton(d.boton, 'btn', ctx, 'boton')}
    </div>
    <div class="reveal">
      ${imagen(ctx, d, 'imagen')}
    </div>
  </div>
</section>`,
  },

  intencion: {
    nombre: 'Título-imagen con fotos flotantes', icono: '💫', grupo: 'Textos y fotos',
    descripcion: '"Nosotros creamos con intención": título en imagen, asteriscos girando y 5 fotos.',
    campos: [F.fotos('fotos', 'Fotos flotantes (5)'), F.imagen('asterisco', 'Asterisco que gira'), F.imagen('titulo', 'Título (imagen)'), F.boton('boton')],
    nuevo: () => ({ fotos: [], asterisco: 'assets/img/asterisco.png', titulo: 'assets/img/creamos-intencion.png', titulo_alt: '', boton: { texto: 'Conocé nuestros servicios', link: 'packs.html' } }),
    render: (d, ctx) => `<section class="intencion">
  <div class="intencion-inner">
    ${fotosLista(ctx, d.fotos, 'fotos', (i) => `float-img fl-${(i % 5) + 1}`)}
    <img class="ast ast-l" src="${esc(ctx.src(d.asterisco))}" alt=""${ctx.i('asterisco')}/>
    <img class="ast ast-r" src="${esc(ctx.src(d.asterisco))}" alt=""${ctx.i('asterisco')}/>
    ${imagen(ctx, d, 'titulo', ' class="intencion-title reveal"')}
    <div class="reveal">
      ${boton(d.boton, 'btn', ctx, 'boton')}
    </div>
  </div>
</section>`,
  },

  servicios: {
    nombre: 'Lista de servicios + foto', icono: '📋', grupo: 'Textos y fotos',
    descripcion: 'Foto a la izquierda y lista numerada de servicios con links.',
    campos: [F.imagen('imagen', 'Foto'), F.items('items', 'Servicios', [F.texto('texto', 'Nombre'), F.link('link')], { singular: 'servicio' })],
    nuevo: () => ({ imagen: 'assets/img/servicios.png', imagen_alt: '', items: [{ texto: 'Branding', link: 'packs.html#branding' }] }),
    render: (d, ctx) => `<section class="section">
  <div class="section-inner servicios-grid">
    <div class="reveal">
      ${imagen(ctx, d, 'imagen')}
    </div>
    <ul class="servicios-list reveal">
${(d.items || []).map((s, i) => `      <li><a href="${esc(link(s.link, '#'))}"${ctx.h(`items.${i}.link`)}${ctx.e(`items.${i}.texto`, 'p')}>${esc(s.texto)} <span>(${i + 1})</span></a></li>`).join('\n')}
    </ul>
  </div>
</section>`,
  },

  'foto-texto': {
    nombre: 'Foto + texto', icono: '📰', grupo: 'Textos y fotos', enColumna: false,
    descripcion: 'Foto (o polaroid) de un lado y título, párrafos y botón del otro.',
    campos: [F.imagen('imagen', 'Foto'), F.opciones('marco', 'Marco de la foto', [['', 'Sin marco'], ['polaroid', 'Polaroid con epígrafe']]),
      F.texto('epigrafe', 'Epígrafe de la polaroid'), F.imagen('sticker', 'Sticker sobre la foto (opcional)'),
      F.rico('titulo', 'Título'), F.items('parrafos', 'Párrafos', [F.parrafo('texto', 'Texto'), F.si('separado', 'Con más aire arriba')], { singular: 'párrafo' }),
      F.boton('boton'), F.si('invertido', 'Texto a la izquierda y foto a la derecha')],
    nuevo: () => ({ imagen: 'assets/img/desarrollo-web.png', imagen_alt: '', titulo: 'Un título', parrafos: [{ texto: 'Escribí acá el texto.' }], boton: { texto: 'Trabajemos juntos', link: 'contacto.html' } }),
    render: (d, ctx) => {
      const foto = d.marco === 'polaroid'
        ? `<figure class="bl-polaroid">
        ${imagen(ctx, d, 'imagen')}
        <figcaption${ctx.e('epigrafe', 'p')}>${esc(d.epigrafe)}</figcaption>
      </figure>`
        : imagen(ctx, d, 'imagen');
      const img = `<div class="web-img reveal">
      ${foto}${d.sticker ? '\n      ' + imagen(ctx, d, 'sticker', ' class="sticker-negro"') : ''}
    </div>`;
      const copy = `<div class="web-copy reveal">
      <h2 data-split=""${ctx.e('titulo')}>${rich(d.titulo)}</h2>
      ${(d.parrafos || []).map((p, i) => `<p${p.separado ? ' class="bl-p2"' : ''}${ctx.e(`parrafos.${i}.texto`)}>${rich(p.texto)}</p>`).join('\n      ')}
      ${boton(d.boton, 'btn', ctx, 'boton')}
    </div>`;
      return `<section class="section">
  <div class="section-inner web-grid${d.invertido ? ' bl-reverse' : ''}">
    ${d.invertido ? copy + '\n    ' + img : img + '\n    ' + copy}
  </div>
</section>`;
    },
  },

  'foto-ancha': {
    nombre: 'Título + foto a todo el ancho', icono: '📷', grupo: 'Textos y fotos',
    descripcion: 'Título, texto y botón centrados, y abajo una foto que ocupa todo el ancho.',
    campos: [F.rico('titulo', 'Título'), F.parrafo('texto', 'Texto'), F.boton('boton'), F.imagen('imagen', 'Foto ancha')],
    nuevo: () => ({ titulo: 'Fotografía &amp; video', texto: 'Contá de qué se trata.', boton: { texto: '¡Lo necesito!', link: 'contacto.html' }, imagen: 'assets/img/fotos-videos.jpg', imagen_alt: '' }),
    render: (d, ctx) => `<section class="section foto-sec" style="padding-bottom:0;">
  <div class="section-inner">
    <h2 data-split=""${ctx.e('titulo')}>${rich(d.titulo)}</h2>
    <p class="lead reveal"${ctx.e('texto')}>${rich(d.texto)}</p>
    ${d.boton?.texto ? `<div class="reveal">${boton(d.boton, 'btn', ctx, 'boton')}</div>` : ''}
  </div>
</section>
${imagen(ctx, d, 'imagen', ' class="foto-full"')}`,
  },

  razones: {
    nombre: 'Razones numeradas (01, 02, 03)', icono: '🔢', grupo: 'Textos y fotos',
    descripcion: 'Título con signos de pregunta y tres columnas numeradas.',
    campos: [F.rico('titulo', 'Título'), F.items('items', 'Razones', [F.rico('titulo', 'Título'), F.parrafo('texto', 'Texto')], { singular: 'razón' })],
    nuevo: () => ({ titulo: '<span class="q-open">¿</span>Por qué <em>elegirnos</em>&nbsp;<span class="q-mark">?</span>', items: [{ titulo: 'Porque sí.', texto: 'Explicá por qué.' }] }),
    render: (d, ctx) => `<section class="section bl-why">
  <div class="section-inner">
    <h2 class="combinar-title reveal"${ctx.e('titulo')}>${rich(d.titulo)}</h2>
    <div class="bl-reasons">
${(d.items || []).map((r, i) => `      <div class="bl-reason reveal">
        <span class="step-num">${dos(i + 1)}</span>
        <h3${ctx.e(`items.${i}.titulo`)}>${rich(r.titulo)}</h3>
        <p${ctx.e(`items.${i}.texto`)}>${rich(r.texto)}</p>
      </div>`).join('\n')}
    </div>
  </div>
</section>`,
  },

  'titulo-texto': {
    nombre: 'Título y texto', icono: '📝', grupo: 'Textos y fotos', enColumna: true,
    descripcion: 'Un título y uno o más párrafos. Ideal para contar algo.',
    campos: [F.texto('antetitulo', 'Texto chico arriba (opcional)'), F.rico('titulo', 'Título'), F.parrafo('texto', 'Texto'), F.boton('boton')],
    nuevo: () => ({ antetitulo: '', titulo: 'Un título <em>lindo</em>', texto: 'Escribí acá el texto. Tocalo en la vista previa para cambiarlo.', boton: { texto: '', link: '' } }),
    render: (d, ctx) => `<section class="section blq-texto">
  <div class="section-inner blq-angosto">
    ${d.antetitulo ? `<p class="blq-ante reveal"${ctx.e('antetitulo', 'p')}>${esc(d.antetitulo)}</p>` : ''}
    ${d.titulo ? `<h2 class="blq-titulo" data-split=""${ctx.e('titulo')}>${rich(d.titulo)}</h2>` : ''}
    <div class="blq-cuerpo reveal"${ctx.e('texto', 'parrafos')}>${parrafos(d.texto)}</div>
    ${d.boton?.texto ? `<div class="reveal blq-acciones">${boton(d.boton, 'btn', ctx, 'boton')}</div>` : ''}
  </div>
</section>`,
  },

  titulo: {
    nombre: 'Título grande', icono: '🔠', grupo: 'Textos y fotos', enColumna: true,
    descripcion: 'Solo un título grande, con la animación palabra por palabra.',
    campos: [F.rico('titulo', 'Título'), F.opciones('tamano', 'Tamaño', [['', 'Grande'], ['xl', 'Enorme'], ['m', 'Mediano']])],
    nuevo: () => ({ titulo: 'Un título <em>que se anima</em>' }),
    render: (d, ctx) => `<section class="section blq-solo-titulo">
  <div class="section-inner">
    <h2 class="blq-titulo${d.tamano ? ' blq-titulo--' + esc(d.tamano) : ''}" data-split=""${ctx.e('titulo')}>${rich(d.titulo)}</h2>
  </div>
</section>`,
  },

  llamada: {
    nombre: 'Franja de llamada a la acción', icono: '📣', grupo: 'Textos y fotos',
    descripcion: 'Franja oscura con un título, una línea y un botón.',
    campos: [F.rico('titulo', 'Título'), F.parrafo('texto', 'Texto'), F.boton('boton')],
    nuevo: () => ({ titulo: '¿Arrancamos <em>tu proyecto</em>?', texto: 'Escribinos y te contamos cómo trabajamos.', boton: { texto: 'Hablemos', link: 'contacto.html' } }),
    render: (d, ctx) => `<section class="section section-dark blq-llamada">
  <div class="section-inner blq-angosto">
    <h2 class="blq-titulo" data-split=""${ctx.e('titulo')}>${rich(d.titulo)}</h2>
    ${d.texto ? `<p class="lead reveal"${ctx.e('texto')}>${rich(d.texto)}</p>` : ''}
    ${d.boton?.texto ? `<div class="reveal blq-acciones">${boton(d.boton, 'btn btn-crema', ctx, 'boton')}</div>` : ''}
  </div>
</section>`,
  },

  // ===== Servicios y packs =====
  'packs-tarjetas': {
    nombre: 'Packs en tarjetas (portapapeles)', icono: '🗂', grupo: 'Servicios y packs',
    descripcion: 'Fondo negro, título y tarjetas tipo portapapeles con lo que incluye cada pack.',
    campos: [F.rico('titulo', 'Título'), F.imagen('sticker', 'Sticker al lado del título (opcional)'), F.parrafo('texto', 'Texto'),
      F.opciones('fuente', 'Tarjetas', [['', 'Packs de la colección'], ['propias', 'Tarjetas propias de esta sección']]),
      F.grupo('grupo'), F.items('tarjetas', 'Tarjetas propias', CAMPOS_PACK, { singular: 'tarjeta', si: { fuente: 'propias' } }),
      F.opciones('variante', 'Diseño', [['', 'Normal'], ['cm', 'Community manager (con fotos de fondo)'], ['bl', 'By Luly (5 tarjetas: 3 + 2)']]),
      F.imagen('foto_film', 'Foto de fondo: tira de film', { si: { variante: 'cm' } }), F.imagen('foto_equipo', 'Foto del equipo', { si: { variante: 'cm' } }),
      F.imagen('foto_gancho', 'Gancho', { si: { variante: 'cm' } })],
    nuevo: () => ({ titulo: 'Nuestros <em>packs</em>', texto: 'Contá qué ofrecen.', grupo: 'social-media', variante: '' }),
    render: (d, ctx) => {
      const cm = d.variante === 'cm';
      const deco = cm ? `\n  <img class="cm-film" src="${esc(ctx.src(d.foto_film))}" alt=""${ctx.i('foto_film')}/>
  <div class="cm-team-wrap" aria-hidden="true">
    <img class="cm-team" src="${esc(ctx.src(d.foto_equipo))}" alt=""${ctx.i('foto_equipo')}/>
    <img class="cm-gancho" src="${esc(ctx.src(d.foto_gancho))}" alt=""${ctx.i('foto_gancho')}/>
  </div>` : '';
      const sticker = d.sticker ? `\n        ${imagen(ctx, d, 'sticker', ' class="sticker-flor"')}\n      ` : '';
      return `<section class="section section-dark${cm ? ' cm-sec' : ''}">${deco}
  <div class="section-inner">
    <div class="pack-title-wrap reveal">
      <h2 class="pack-title"${ctx.e('titulo')}>${rich(d.titulo)}${sticker}</h2>
    </div>
    ${d.texto ? `<p class="lead reveal"${ctx.e('texto')}>${rich(d.texto)}</p>` : ''}
    <div class="packs-cards${cm ? ' cm-cards' : d.variante === 'bl' ? ' bl-cards' : ''}">
      ${packsDe(ctx, d).map((x) => tarjetaClipboard(x, ctx, d.variante)).join('\n      ')}
    </div>
  </div>
</section>`;
    },
  },

  'tarjetas-papel': {
    nombre: 'Tarjetas de papel', icono: '📄', grupo: 'Servicios y packs',
    descripcion: 'Título y tarjetas tipo hoja (como Branding o Medios de pago).',
    campos: [F.imagen('film', 'Tira de film decorativa (opcional)'), F.rico('titulo', 'Título'), F.parrafo('texto', 'Texto (opcional)'),
      F.opciones('fuente', 'Tarjetas', [['', 'Packs de la colección'], ['propias', 'Tarjetas propias de esta sección']]),
      F.grupo('grupo'), F.items('tarjetas', 'Tarjetas propias', CAMPOS_PACK, { singular: 'tarjeta', si: { fuente: 'propias' } }),
      F.boton('link_final', 'Link al pie (opcional)')],
    nuevo: () => ({ titulo: '<em>Branding</em>', texto: '', fuente: 'propias', tarjetas: [{ nombre: 'Una <em>tarjeta</em>', descripcion: 'Descripción', incluye: ['Ítem'] }] }),
    render: (d, ctx) => `<section class="section branding-sec">
  <div class="section-inner">
    ${d.film ? `<img class="branding-film" src="${esc(ctx.src(d.film))}" alt=""${ctx.i('film')}/>` : ''}
    <div class="branding-head reveal">
      <h2 class="pack-title"${ctx.e('titulo')}>${rich(d.titulo)}</h2>
      ${d.texto ? `<p class="lead"${ctx.e('texto')}>${rich(d.texto)}</p>` : ''}
    </div>
    <div class="branding-cards">
      ${packsDe(ctx, d).map((x) => tarjetaPapel(x, ctx)).join('\n      ')}
    </div>
    ${d.link_final?.texto ? `<p class="bl-cross reveal">${boton(d.link_final, 'link-proyectos', ctx, 'link_final')}</p>` : ''}
  </div>
</section>`,
  },

  combinar: {
    nombre: 'Pasos en papel (cómo se arma)', icono: '🧩', grupo: 'Servicios y packs',
    descripcion: 'Título, pastilla y 3 pasos numerados con listas, más una foto de papeles con frase.',
    campos: [F.rico('antetitulo', 'Texto arriba del título'), F.rico('titulo', 'Título'), F.parrafo('texto', 'Texto (opcional)'), F.texto('pastilla', 'Pastilla'),
      F.items('pasos', 'Pasos', [F.texto('titulo', 'Título del paso'), F.lista('items', 'Ítems')], { singular: 'paso' }),
      F.imagen('foto', 'Foto de papeles'), F.texto('frase', 'Frase sobre los papeles'), F.rico('nota', 'Nota al pie (opcional)')],
    nuevo: () => ({ antetitulo: 'Personalizado<em>AL</em><sup>2</sup>', titulo: 'Cómo <em>funciona</em>', texto: '', pastilla: 'cómo se arma', pasos: [{ titulo: 'Paso uno:', items: ['Algo'] }], foto: 'assets/img/cm-papers.png', frase: 'Una frase linda.', nota: '' }),
    render: (d, ctx) => `<section class="section combinar-sec">
  <div class="section-inner">
    <div class="combinar-head reveal">
      <p class="combinar-kicker"${ctx.e('antetitulo')}>${rich(d.antetitulo)}</p>
      <h2 class="combinar-title"${ctx.e('titulo')}>${rich(d.titulo)}</h2>
      ${d.texto ? `<p class="lead"${ctx.e('texto')}>${rich(d.texto)}</p>` : ''}
    </div>
    <div class="combinar-flow reveal">
      <span class="como-pill"${ctx.e('pastilla', 'p')}>${esc(d.pastilla)}</span>
      <div class="combinar-steps">
${(d.pasos || []).map((p, i) => `        <div class="combinar-step">
          <span class="step-num">${dos(i + 1)}</span>
          <p class="step-head"${ctx.e(`pasos.${i}.titulo`, 'p')}>${esc(p.titulo)}</p>
          <ul>
${(p.items || []).map((x, j) => `            <li${ctx.e(`pasos.${i}.items.${j}`)}>${rich(x)}</li>`).join('\n')}
          </ul>
        </div>`).join('\n')}
      </div>
      <div class="combinar-papers" aria-hidden="true">
        <img src="${esc(ctx.src(d.foto))}" alt=""${ctx.i('foto')}/>
        <p class="papers-quote"${ctx.e('frase', 'p')}>${esc(d.frase)}</p>
      </div>
    </div>
    ${d.nota ? `<p class="combinar-nota reveal"${ctx.e('nota')}>${rich(d.nota)}</p>` : ''}
  </div>
</section>`,
  },

  proceso: {
    nombre: 'Proceso en acordeón', icono: '🪜', grupo: 'Servicios y packs',
    descripcion: 'Título y pasos que se abren y cierran (como "Así es nuestro proceso").',
    campos: [F.rico('titulo', 'Título'), F.items('items', 'Pasos', [F.texto('titulo', 'Título del paso'), F.rico('texto', 'Texto', { multilinea: true })], { singular: 'paso' })],
    nuevo: () => ({ titulo: '*❝Así trabajamos❞*', items: [{ titulo: 'Primer paso', texto: '<em>Un subtítulo…</em><br/>El texto del paso.' }] }),
    render: (d, ctx) => `<section class="section proceso">
  <div class="section-inner">
    <h2 data-split=""${ctx.e('titulo')}>${rich(d.titulo)}</h2>
    <div class="acordeon reveal">
${(d.items || []).map((x, i) => `      <details>
        <summary${ctx.e(`items.${i}.titulo`, 'p')}>${esc(x.titulo)}</summary>
        <div class="acordeon-body">
          <p${ctx.e(`items.${i}.texto`)}>${rich(x.texto)}</p>
        </div>
      </details>`).join('\n')}
    </div>
  </div>
</section>`,
  },

  // ===== Porfolio =====
  'porfolio-destacado': {
    nombre: 'Porfolio destacado (carpeta + link)', icono: '📁', grupo: 'Porfolio',
    descripcion: 'Foto de la carpeta y un título con link a los proyectos.',
    campos: [F.imagen('imagen', 'Foto'), F.rico('titulo', 'Título'), F.boton('link_proyectos', 'Link')],
    nuevo: () => ({ imagen: 'assets/img/porfolio-binder.png', imagen_alt: '', titulo: 'Mirá <em>nuestros proyectos</em>', link_proyectos: { texto: '( > Ver proyectos )', link: 'porfolio.html' } }),
    render: (d, ctx) => `<section class="section">
  <div class="section-inner porfolio-grid">
    <div class="reveal">
      ${imagen(ctx, d, 'imagen')}
    </div>
    <div class="porfolio-copy reveal">
      <h2${ctx.e('titulo')}>${rich(d.titulo)}</h2>
      ${boton(d.link_proyectos, 'link-proyectos', ctx, 'link_proyectos')}
    </div>
  </div>
</section>`,
  },

  'porfolio-grilla': {
    nombre: 'Grilla de marcas del porfolio', icono: '🗃', grupo: 'Porfolio',
    descripcion: 'Título, texto y todas las marcas de la colección "Marcas" con su foto de portada.',
    campos: [F.rico('titulo', 'Título'), F.parrafo('texto', 'Texto'), F.texto('texto_link', 'Texto debajo de cada marca')],
    nuevo: () => ({ titulo: 'Nuestros <em>proyectos</em>', texto: '', texto_link: '( > Ver proyectos )' }),
    render: (d, ctx) => {
      const marcas = (ctx.sitio.colecciones?.marcas?.items || []).map((m, i) => ({ m, i })).filter(({ m }) => !m.oculta);
      return `<section class="section" style="padding-top:40px;">
  <div class="section-inner porfolio-head">
    <h1 class="reveal"${ctx.e('titulo')}>${rich(d.titulo)}</h1>
    ${d.texto ? `<p class="lead reveal"${ctx.e('texto')}>${rich(d.texto)}</p>` : ''}
    <div class="work-grid">
${marcas.map(({ m, i }, n) => `      <a class="work w-4${n % 2 === 0 ? ' w-off' : ''} reveal" href="${esc(ctx.urlItem('marcas', m))}">
        <div class="work-media"><img src="${esc(ctx.src(m.portada))}" alt="${esc(m.portada_alt || '')}"${ctx.ia(`colecciones.marcas.items.${i}.portada`, `colecciones.marcas.items.${i}.portada_alt`)}/></div>
        <div class="work-caption"><h3${ctx.ea(`colecciones.marcas.items.${i}.titulo_grilla`, 'p')}>${esc(m.titulo_grilla || m.nombre)}</h3><span${ctx.e('texto_link', 'p')}>${esc(d.texto_link)}</span></div>
      </a>`).join('\n')}
    </div>
  </div>
</section>`;
    },
  },

  marca: {
    nombre: 'Detalle de una marca (página de cada marca)', icono: '🏷', grupo: 'Porfolio', soloPlantilla: true,
    descripcion: 'Nombre, descripción y galería de la marca. Va en la página de cada marca del porfolio.',
    campos: [F.boton('boton', 'Botón para volver')],
    nuevo: () => ({ boton: { texto: '< Volver al porfolio', link: 'porfolio.html' } }),
    render: (d, ctx) => {
      const m = ctx.item || { nombre: 'Nombre de la marca', descripcion: 'Acá va la descripción de la marca.', fotos: [] };
      const base = ctx.itemCamino || '';
      const ea = (k, t) => (base ? ctx.ea(`${base}.${k}`, t) : '');
      const fotos = m.fotos || [];
      const alt = `${m.nombre} — ${m.etiqueta || ''}`;
      return `<section class="marca-head">
  <h1 id="marca-nombre"${ea('nombre', 'p')}>${esc(m.nombre)}</h1>
  <p id="marca-desc"${ea('descripcion', 'p')}>${esc(m.descripcion)}</p>
</section>

<div class="marca-gallery" id="marca-gallery">${fotos.map((f, i) => `<img src="${esc(ctx.src(f.src))}" alt="${esc(f.alt || alt)}" loading="${i > 1 ? 'lazy' : 'eager'}"${i === 0 && fotos.length % 2 === 1 ? ' class="wide"' : ''}${base ? ctx.ia(`${base}.fotos.${i}.src`, `${base}.fotos.${i}.alt`) : ''}/>`).join('')}</div>

<div class="marca-back">
  ${boton(d.boton, 'btn', ctx, 'boton')}
</div>`;
    },
  },

  galeria: {
    nombre: 'Galería de fotos', icono: '🖼', grupo: 'Porfolio', enColumna: true,
    descripcion: 'Grilla de fotos con título opcional.',
    campos: [F.rico('titulo', 'Título (opcional)'), F.fotos('fotos', 'Fotos'), F.opciones('columnas', 'Columnas', [['3', '3'], ['2', '2'], ['4', '4']])],
    nuevo: () => ({ titulo: '', fotos: [{ src: 'assets/img/enimar/enimar-01.jpg', alt: '' }, { src: 'assets/img/enimar/enimar-02.jpg', alt: '' }, { src: 'assets/img/enimar/enimar-03.jpg', alt: '' }], columnas: '3' }),
    render: (d, ctx) => `<section class="section blq-galeria">
  <div class="section-inner">
    ${d.titulo ? `<h2 class="blq-titulo" data-split=""${ctx.e('titulo')}>${rich(d.titulo)}</h2>` : ''}
    <div class="blq-grilla blq-grilla--${entero(d.columnas, 3)}">
      ${(d.fotos || []).map((f, i) => `<figure class="reveal"><img src="${esc(ctx.src(f.src))}" alt="${esc(f.alt || '')}" loading="lazy"${ctx.i(`fotos.${i}.src`, `fotos.${i}.alt`)}/></figure>`).join('\n      ')}
    </div>
  </div>
</section>`,
  },

  franja: {
    nombre: 'Franja de fotos en movimiento', icono: '🎞', grupo: 'Porfolio',
    descripcion: 'Fotos que pasan solas de un lado a otro (y aceleran con el scroll).',
    campos: [F.fotos('fotos', 'Fotos')],
    nuevo: () => ({ fotos: [] }),
    render: (d, ctx) => {
      const una = (d.fotos || []).map((f, i) => `<img src="${esc(ctx.src(f.src))}" alt=""${ctx.i(`fotos.${i}.src`)}/>`).join('');
      return `<div class="strip-work" aria-hidden="true">
  <div class="strip-track">
    ${una}${una}
  </div>
</div>`;
    },
  },

  // ===== Contacto =====
  'contacto-foto': {
    nombre: 'Contacto con foto y formulario', icono: '💌', grupo: 'Contacto',
    descripcion: 'Foto a la izquierda; título, texto y formulario a la derecha.',
    campos: [F.imagen('imagen', 'Foto'), F.rico('titulo', 'Título'), F.texto('texto', 'Texto chico'), F.formulario('formulario'), F.texto('asunto', 'Asunto del mail que llega')],
    nuevo: () => ({ imagen: 'assets/img/contactanos.png', imagen_alt: '', titulo: 'Escribinos <em>¡Hablemos!</em>', texto: '', formulario: 'contacto', asunto: 'Nueva consulta desde la web' }),
    render: (d, ctx) => `<section class="section">
  <div class="section-inner contact-grid">
    <div class="contact-img reveal">
      ${imagen(ctx, d, 'imagen')}
    </div>
    <div class="reveal">
      <h2 class="form-title"${ctx.e('titulo')}>${rich(d.titulo)}</h2>
      ${d.texto ? `<p class="form-sub"${ctx.e('texto', 'p')}>${esc(d.texto)}</p>` : ''}
      ${formularioHTML(ctx, d.formulario, d.asunto, 'al-form')}
    </div>
  </div>
</section>`,
  },

  formulario: {
    nombre: 'Formulario centrado', icono: '✉️', grupo: 'Contacto', enColumna: true,
    descripcion: 'Título, texto y formulario de contacto, centrados.',
    campos: [F.rico('titulo', 'Título'), F.texto('texto', 'Texto chico'), F.formulario('formulario'), F.texto('asunto', 'Asunto del mail que llega'),
      F.si('principal', 'Es el título principal de la página (más grande)'), F.numero('ancho', 'Ancho máximo (px)')],
    nuevo: () => ({ titulo: 'Escribinos <em>¡Hablemos!</em>', texto: '', formulario: 'contacto', asunto: 'Nueva consulta desde la web', ancho: 900 }),
    render: (d, ctx) => {
      const h = d.principal ? 'h1' : 'h2';
      const est = d.principal ? ' style="font-size:clamp(2rem,4vw,3.1rem);"' : '';
      return `<section class="section">
  <div class="section-inner" style="max-width:${entero(d.ancho, 900)}px;">
    <div class="reveal" style="text-align:center;">
      <${h} class="form-title"${est}${ctx.e('titulo')}>${rich(d.titulo)}</${h}>
      ${d.texto ? `<p class="form-sub"${ctx.e('texto', 'p')}>${esc(d.texto)}</p>` : ''}
    </div>
    ${formularioHTML(ctx, d.formulario, d.asunto, 'al-form form-wrap reveal')}
  </div>
</section>`;
    },
  },

  // ===== Decoración =====
  marquesina: {
    nombre: 'Marquesina de texto', icono: '〰️', grupo: 'Decoración',
    descripcion: 'Una frase que pasa sola de lado a lado (y reacciona al scroll).',
    campos: [F.texto('frase', 'Frase'), F.numero('repeticiones', 'Cuántas veces se repite'), F.si('oscura', 'Fondo negro')],
    nuevo: () => ({ frase: 'branding * social media * diseño *', repeticiones: 3, oscura: false }),
    render: (d, ctx) => {
      const t = esc(Array(Math.max(1, Math.min(10, entero(d.repeticiones, 3)))).fill(d.frase || '').join(' '));
      return `<div class="marquee${d.oscura ? ' dark' : ''}" aria-hidden="true">
  <div class="marquee-track">
    <span${ctx.e('frase', 'p')}>${t}</span><span>${t}</span>
  </div>
</div>`;
    },
  },

  separador: {
    nombre: 'Separador', icono: '➖', grupo: 'Decoración', enColumna: true,
    descripcion: 'Una línea, un asterisco o solo espacio entre secciones.',
    campos: [F.opciones('estilo', 'Estilo', [['linea', 'Línea'], ['asterisco', 'Asterisco'], ['espacio', 'Solo espacio']]), F.numero('alto', 'Alto (px)')],
    nuevo: () => ({ estilo: 'linea', alto: 60 }),
    render: (d) => `<div class="blq-sep blq-sep--${esc(d.estilo || 'linea')}" style="height:${entero(d.alto, 60)}px" aria-hidden="true">${d.estilo === 'asterisco' ? '<span>*</span>' : ''}</div>`,
  },

  // ===== Más bloques =====
  columnas: {
    nombre: 'Columnas', icono: '▥', grupo: 'Más bloques',
    descripcion: 'De 2 a 4 columnas; en cada una ponés bloques (texto, foto, botones, video…).',
    campos: [F.opciones('proporcion', 'Proporción', [['', 'Iguales'], ['1-2', 'Angosta + ancha'], ['2-1', 'Ancha + angosta']]), F.si('centrar', 'Centrar verticalmente')],
    nuevo: () => ({ columnas: [{ bloques: [{ id: 'c1', tipo: 'texto', texto: '<strong>Columna 1</strong><br/>Escribí acá.' }] }, { bloques: [{ id: 'c2', tipo: 'texto', texto: '<strong>Columna 2</strong><br/>Escribí acá.' }] }] }),
    render: (d, ctx) => `<section class="section blq-columnas">
  <div class="section-inner blq-cols blq-cols--${(d.columnas || []).length}${d.proporcion ? ' blq-cols--p' + esc(d.proporcion) : ''}${d.centrar ? ' blq-cols--centro' : ''}">
${(d.columnas || []).map((col, i) => `    <div class="blq-col"${ctx.preview ? ` data-col="${ctx.base}.columnas.${i}"` : ''}>
      ${(col.bloques || []).map((b, j) => ctx.hijo(b, `columnas.${i}.bloques.${j}`)).join('\n      ')}
    </div>`).join('\n')}
  </div>
</section>`,
  },

  texto: {
    nombre: 'Texto', icono: '¶', grupo: 'Más bloques', enColumna: true, soloColumna: true,
    descripcion: 'Un párrafo con formato (para usar dentro de columnas).',
    campos: [F.rico('texto', 'Texto', { multilinea: true })],
    nuevo: () => ({ texto: 'Escribí acá.' }),
    render: (d, ctx) => `<div class="blq-txt reveal"${ctx.e('texto')}>${rich(d.texto)}</div>`,
  },

  foto: {
    nombre: 'Foto', icono: '🖼', grupo: 'Más bloques', enColumna: true, soloColumna: true,
    descripcion: 'Una foto, con link opcional (para usar dentro de columnas).',
    campos: [F.imagen('imagen', 'Foto'), F.link('link', 'Link (opcional)'), F.texto('epigrafe', 'Epígrafe (opcional)')],
    nuevo: () => ({ imagen: 'assets/img/presentacion.png', imagen_alt: '', link: '', epigrafe: '' }),
    render: (d, ctx) => {
      const img = imagen(ctx, d, 'imagen', ' loading="lazy"');
      return `<figure class="blq-foto reveal">${d.link ? `<a href="${esc(link(d.link))}">${img}</a>` : img}${d.epigrafe ? `<figcaption${ctx.e('epigrafe', 'p')}>${esc(d.epigrafe)}</figcaption>` : ''}</figure>`;
    },
  },

  botones: {
    nombre: 'Botones', icono: '🔘', grupo: 'Más bloques', enColumna: true,
    descripcion: 'Uno o más botones, alineados como quieras.',
    campos: [F.items('botones', 'Botones', [F.texto('texto', 'Texto'), F.link('link'), F.opciones('estilo', 'Color', [['', 'Negro'], ['crema', 'Crema'], ['link', 'Link entre paréntesis']])], { singular: 'botón' }),
      F.opciones('alinear', 'Alineación', [['centro', 'Centro'], ['izq', 'Izquierda'], ['der', 'Derecha']])],
    nuevo: () => ({ botones: [{ texto: '¿Trabajamos juntos?', link: 'contacto.html', estilo: '' }], alinear: 'centro' }),
    render: (d, ctx) => `<div class="blq-botones blq-botones--${esc(d.alinear || 'centro')} reveal">
  ${(d.botones || []).map((b, i) => boton(b, b.estilo === 'link' ? 'link-proyectos' : b.estilo === 'crema' ? 'btn btn-crema' : 'btn', ctx, `botones.${i}`)).join('\n  ')}
</div>`,
  },

  video: {
    nombre: 'Video', icono: '▶️', grupo: 'Más bloques', enColumna: true,
    descripcion: 'Un video de YouTube, Vimeo o subido a la web.',
    campos: [F.rico('titulo', 'Título (opcional)'), F.video('video', 'Video: link de YouTube/Vimeo o archivo mp4'), F.si('auto', 'Reproducir solo y sin sonido (solo mp4)')],
    nuevo: () => ({ titulo: '', video: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', auto: false }),
    render: (d, ctx) => {
      const v = String(d.video || '');
      const yt = v.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
      const vm = v.match(/vimeo\.com\/(?:video\/)?(\d+)/);
      let media;
      if (yt) media = `<iframe src="https://www.youtube-nocookie.com/embed/${esc(yt[1])}" title="Video" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
      else if (vm) media = `<iframe src="https://player.vimeo.com/video/${esc(vm[1])}" title="Video" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe>`;
      else media = `<video src="${esc(ctx.src(v))}"${d.auto ? ' autoplay muted loop playsinline' : ' controls playsinline'} preload="metadata"></video>`;
      return `<section class="section blq-video">
  <div class="section-inner">
    ${d.titulo ? `<h2 class="blq-titulo" data-split=""${ctx.e('titulo')}>${rich(d.titulo)}</h2>` : ''}
    <div class="blq-video__marco reveal"${ctx.i('video')}>${media}</div>
  </div>
</section>`;
    },
  },

  testimonios: {
    nombre: 'Testimonios', icono: '💬', grupo: 'Más bloques',
    descripcion: 'Lo que dicen los clientes, en tarjetas.',
    campos: [F.rico('titulo', 'Título'), F.items('items', 'Testimonios', [F.parrafo('texto', 'Testimonio'), F.texto('nombre', 'Nombre'), F.texto('rol', 'Marca o rol'), F.imagen('foto', 'Foto (opcional)')], { singular: 'testimonio' })],
    nuevo: () => ({ titulo: 'Lo que dicen <em>nuestras marcas</em>', items: [{ texto: '¡Nos encantó trabajar con ustedes!', nombre: 'Nombre', rol: 'Marca' }] }),
    render: (d, ctx) => `<section class="section blq-testimonios">
  <div class="section-inner">
    ${d.titulo ? `<h2 class="blq-titulo" data-split=""${ctx.e('titulo')}>${rich(d.titulo)}</h2>` : ''}
    <div class="blq-testis">
${(d.items || []).map((t, i) => `      <figure class="blq-testi reveal">
        <blockquote${ctx.e(`items.${i}.texto`)}>${rich(t.texto)}</blockquote>
        <figcaption>${t.foto ? `<img src="${esc(ctx.src(t.foto))}" alt="${esc(t.nombre || '')}" loading="lazy"${ctx.i(`items.${i}.foto`)}/>` : ''}<span><strong${ctx.e(`items.${i}.nombre`, 'p')}>${esc(t.nombre)}</strong>${t.rol ? `<small${ctx.e(`items.${i}.rol`, 'p')}>${esc(t.rol)}</small>` : ''}</span></figcaption>
      </figure>`).join('\n')}
    </div>
  </div>
</section>`,
  },

  numeros: {
    nombre: 'Números que suben solos', icono: '📈', grupo: 'Más bloques',
    descripcion: 'Ej: +10 marcas, +3 años. Cuentan desde 0 al aparecer.',
    campos: [F.items('items', 'Números', [F.texto('prefijo', 'Antes del número (ej: +)'), F.numero('numero', 'Número'), F.texto('sufijo', 'Después (ej: %)'), F.texto('etiqueta', 'Texto debajo')], { singular: 'número' }), F.si('oscura', 'Fondo negro')],
    nuevo: () => ({ items: [{ prefijo: '+', numero: 40, sufijo: '', etiqueta: 'marcas' }, { prefijo: '+', numero: 5, sufijo: '', etiqueta: 'años' }, { prefijo: '+', numero: 300, sufijo: '', etiqueta: 'piezas' }] }),
    render: (d, ctx) => `<section class="section blq-numeros${d.oscura ? ' section-dark' : ''}">
  <div class="section-inner blq-nums">
${(d.items || []).map((n, i) => `    <div class="blq-num reveal"><p class="blq-num__n">${esc(n.prefijo || '')}<span data-count="${entero(n.numero)}">${entero(n.numero)}</span>${esc(n.sufijo || '')}</p><p class="blq-num__t"${ctx.e(`items.${i}.etiqueta`, 'p')}>${esc(n.etiqueta)}</p></div>`).join('\n')}
  </div>
</section>`,
  },

  preguntas: {
    nombre: 'Preguntas frecuentes', icono: '❓', grupo: 'Más bloques',
    descripcion: 'Preguntas que se abren y cierran, con el mismo estilo del proceso.',
    campos: [F.rico('titulo', 'Título'), F.items('items', 'Preguntas', [F.texto('pregunta', 'Pregunta'), F.parrafo('respuesta', 'Respuesta')], { singular: 'pregunta' })],
    nuevo: () => ({ titulo: 'Preguntas <em>frecuentes</em>', items: [{ pregunta: '¿Cuánto tarda un proyecto?', respuesta: 'Depende del pack: entre 4 y 5 semanas.' }] }),
    render: (d, ctx) => `<section class="section proceso blq-faq">
  <div class="section-inner">
    <h2 data-split=""${ctx.e('titulo')}>${rich(d.titulo)}</h2>
    <div class="acordeon reveal">
${(d.items || []).map((x, i) => `      <details>
        <summary${ctx.e(`items.${i}.pregunta`, 'p')}>${esc(x.pregunta)}</summary>
        <div class="acordeon-body"${ctx.e(`items.${i}.respuesta`, 'parrafos')}>${parrafos(x.respuesta)}</div>
      </details>`).join('\n')}
    </div>
  </div>
</section>`,
  },

  html: {
    nombre: 'HTML personalizado', icono: '</>', grupo: 'Más bloques', enColumna: true, soloSuper: true,
    descripcion: 'Código HTML propio (mapas, widgets, embeds). Solo lo puede editar el super admin.',
    campos: [F.html('codigo', 'Código HTML')],
    nuevo: () => ({ codigo: '<div style="text-align:center;padding:40px">Tu código acá</div>' }),
    render: (d) => String(d.codigo || ''),
  },
};

// orden en que se ofrecen al agregar una sección
export const GRUPOS = ['Portadas', 'Textos y fotos', 'Servicios y packs', 'Porfolio', 'Contacto', 'Decoración', 'Más bloques'];

export { F as CAMPOS, CAMPOS_PACK, plano };
