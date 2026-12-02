// Arma la web a partir de content/sitio.json (lo que se edita en /admin).
//
//     node build.mjs              arma las páginas, sitemap.xml, robots.txt y _redirects
//     node build.mjs --verificar  además falla si algo del contenido está roto (lo usa GitHub)
//
// Lo corre GitHub solo cada vez que se publica algo desde el panel.
// Si una página se borró u ocultó desde el panel, también borra su .html
// (solo toca archivos que armó este script: los que tienen <meta name="generator" content="al2-panel">).
import fs from 'node:fs';
import crypto from 'node:crypto';
import { renderPagina } from './lib/render.js';
import { SECCIONES } from './lib/secciones.js';
import { normalizar, paginasPublicadas, sitemap, robots, redirecciones, validarSlug, GENERADOR } from './lib/sitio.js';

const verificar = process.argv.includes('--verificar');
const hash = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
const ver = { css: hash('css/style.css'), js: hash('js/main.js') };

const sitio = normalizar(JSON.parse(fs.readFileSync('content/sitio.json', 'utf8')));
const errores = [];
const avisos = [];

// ---------- revisión del contenido ----------
const slugs = new Set();
for (const p of sitio.paginas) {
  const problema = p.slug === '404' ? '' : validarSlug(p.slug);
  if (problema) errores.push(`Página "${p.nombre}": ${problema} (${p.slug})`);
  if (slugs.has(p.slug)) errores.push(`Hay dos páginas con la dirección "${p.slug}"`);
  slugs.add(p.slug);
  const revisar = (secs, donde) => secs.forEach((s) => {
    if (!SECCIONES[s.tipo]) avisos.push(`${donde}: sección de tipo desconocido "${s.tipo}" (no se muestra)`);
    (s.columnas || []).forEach((c) => revisar(c.bloques || [], donde));
  });
  revisar(p.secciones, `Página "${p.nombre}"`);
}
if (!slugs.has('index')) errores.push('Falta la página de inicio (dirección "index").');

// ---------- páginas ----------
const escritas = new Set();
for (const info of paginasPublicadas(sitio)) {
  if (escritas.has(info.archivo)) { errores.push(`Dirección repetida: ${info.archivo}`); continue; }
  const html = renderPagina(sitio, info, { ver });
  fs.writeFileSync(info.archivo, html);
  escritas.add(info.archivo);
  console.log('escrito', info.archivo, html.length, 'bytes');
}

// páginas que ya no existen (borradas u ocultas desde el panel)
for (const f of fs.readdirSync('.')) {
  if (!f.endsWith('.html') || escritas.has(f)) continue;
  const txt = fs.readFileSync(f, 'utf8');
  if (txt.includes(`<meta name="generator" content="${GENERADOR}"/>`)) {
    fs.unlinkSync(f);
    console.log('borrado', f, '(la página ya no existe o está oculta)');
  }
}

fs.writeFileSync('sitemap.xml', sitemap(sitio));
fs.writeFileSync('robots.txt', robots(sitio));
fs.writeFileSync('_redirects', redirecciones(sitio));
console.log('escrito sitemap.xml, robots.txt y _redirects');

avisos.forEach((a) => console.warn('  aviso:', a));
if (errores.length) {
  errores.forEach((e) => console.error('  ERROR:', e));
  if (verificar) process.exit(1);
}
