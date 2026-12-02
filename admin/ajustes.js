// Ajustes generales (solo super admin): dominio, redirecciones, medición, verificaciones,
// avisos y popup de promociones, 404, mantenimiento, formularios y código extra.
import { E, el, cambio } from './estado.js';
import { formulario, campoImagen } from './campos.js';
import { CAMPOS } from '../lib/secciones.js';
import { irA, mostrarEnVista } from './panel.js';

const F = CAMPOS;

function tarjeta(titulo, ayuda, hijos, abierta = false) {
  return el('details', { class: 'tarjeta tarjeta--plegable', open: abierta }, [el('summary', {}, [el('h3', { text: titulo })]), ayuda && el('p', { class: 'ayuda', html: ayuda }), ...[].concat(hijos)]);
}

export function vistaAjustes(lateral) {
  const a = E.sitio.ajustes;
  ['analytics', 'verificacion', 'aviso', 'popup', 'mantenimiento'].forEach((k) => { a[k] = a[k] || {}; });
  const forms = [];
  const f = (campos, datos, opts) => { const x = formulario(campos, datos, () => cambio(opts)); forms.push(x); return x; };
  const c = E.conexiones;
  const estado = (ok, si, no) => el('li', { class: ok ? 'ok' : 'no', text: ok ? si : no });
  const i404 = E.sitio.paginas.findIndex((p) => p.slug === '404');

  lateral.append(
    el('h2', { class: 'lateral__titulo', text: 'Ajustes' }),
    tarjeta('Conexiones', 'Lo que está configurado en Cloudflare (los secretos nunca se ven acá).', el('ul', { class: 'conexiones' }, [
      estado(c.github, 'GitHub conectado: se puede publicar', 'Falta GITHUB_TOKEN: no se puede publicar'),
      estado(c.kv, 'KV conectado: borradores, editores y bandeja', 'Falta KV (DATOS): sin borradores, editores ni bandeja'),
      estado(c.mail, 'Resend conectado: los formularios llegan por mail', 'Sin RESEND_API_KEY: los mails salen por Web3Forms'),
      estado(c.turnstile, 'Turnstile (antispam) conectado', 'Sin TURNSTILE_SECRET'),
      estado(c.r2, 'R2 conectado: videos grandes', 'Sin R2 (MEDIOS): videos de hasta 20 MB'),
    ]), true),
    tarjeta('Dominio y redirecciones', 'El dominio se usa para Google y para compartir en redes. El dominio en sí se conecta en Cloudflare Pages › Custom domains.<br>Las redirecciones mandan a quien entre a una dirección vieja a otra (ej: <code>/promo</code> → <code>/packs</code>). Las de páginas que cambiaron de dirección se arman solas.', [
      f([F.texto('dominio', 'Dominio (con https://)'), F.items('redirecciones', 'Redirecciones', [F.texto('desde', 'Desde (ej: /promo)'), F.texto('hacia', 'Hacia (ej: /packs o https://…)'), F.opciones('codigo', 'Tipo', [['301', 'Permanente (301)'], ['302', 'Temporal (302)']])], { singular: 'redirección' })], a, { vista: false }),
      el('div', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Imagen para compartir por defecto (si la página no tiene una)' }), campoImagen(a, 'imagen_social', null, () => cambio({ vista: false }))]),
    ]),
    tarjeta('Formularios y antispam', 'A dónde llegan los mensajes. Turnstile es el antispam gratis de Cloudflare: creá un widget en dash.cloudflare.com › Turnstile, pegá acá la <em>site key</em> y cargá la <em>secret key</em> como TURNSTILE_SECRET.', [
      f([F.texto('destinatario', 'Mail que recibe los mensajes'), F.texto('turnstile_site_key', 'Turnstile: site key (pública)'), F.texto('web3forms_key', 'Web3Forms: access key (respaldo)')], a),
    ]),
    tarjeta('Google Analytics y Meta Pixel', 'Pegá solo el ID: Analytics empieza con G-, el Pixel son números.', f([F.texto('ga', 'Google Analytics (G-XXXXXXX)'), F.texto('pixel', 'Meta Pixel (ID)')], a.analytics, { vista: false })),
    tarjeta('Códigos de verificación', 'Para demostrar que la web es tuya en Google Search Console o Meta. (El archivo de Google que ya existe se mantiene.)', f([F.texto('google', 'Google (content de google-site-verification)'), F.texto('meta', 'Meta (content de facebook-domain-verification)')], a.verificacion, { vista: false })),
    tarjeta('Aviso arriba de todo', 'Una franja finita arriba del menú, por ejemplo para una promo. Se puede cerrar.', f([F.si('activo', 'Mostrar el aviso'), F.rico('texto', 'Texto'), F.link('link', 'Link (opcional)')], a.aviso)),
    tarjeta('Popup de promociones', 'Una ventana que aparece sola. Cada visitante la ve una vez (salvo que elijas "siempre").', f([F.si('activo', 'Mostrar el popup'), F.texto('titulo', 'Título'), F.rico('texto', 'Texto', { multilinea: true }), F.imagen('imagen', 'Imagen (opcional)'), F.texto('boton', 'Texto del botón'), F.link('link', 'A dónde lleva el botón'), F.numero('retraso', 'Aparece a los (segundos)'), F.opciones('paginas', 'Dónde', [['todas', 'En todas las páginas'], ['inicio', 'Solo en el Home']]), F.si('siempre', 'Mostrarlo siempre (aunque ya lo hayan visto)')], a.popup)),
    tarjeta('Página no encontrada (404)', 'Lo que ve alguien que entra a una dirección que no existe.', [
      i404 >= 0 ? el('button', { class: 'boton boton--suave', text: 'Editar la página 404', onclick: () => { E.pagina = i404; E.seccion = null; location.hash = '#paginas'; } }) : el('p', { class: 'ayuda', text: 'No hay página 404.' }),
    ]),
    tarjeta('Modo mantenimiento', 'Mientras esté activo, todas las páginas muestran solo este mensaje (el panel sigue funcionando). Se aplica al publicar.', f([F.si('activo', 'Activar modo mantenimiento'), F.texto('titulo', 'Título'), F.rico('texto', 'Texto', { multilinea: true })], a.mantenimiento, { vista: false })),
    tarjeta('Código extra (avanzado)', 'HTML que se agrega en todas las páginas publicadas (no en la vista previa). Por ejemplo, el código de otro servicio.', f([F.html('head_extra', 'Dentro de <head>'), F.html('body_extra', 'Al final de <body>')], a, { vista: false })),
  );
  return { refrescar: () => forms.forEach((x) => x.refrescar && x.refrescar()) };
}
