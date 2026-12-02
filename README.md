# (al)²cuadrado — sitio web

Sitio en HTML, CSS y JavaScript, publicado en Cloudflare Pages (somosalcuadrado.com).
Todo el contenido se edita desde el **panel**: **somosalcuadrado.com/admin**.

## El panel (constructor de la web)

Funciona como Tienda Nube o Squarespace, pero con el diseño propio de la web:

- **Páginas**: crear (en blanco, desde una plantilla o copiando otra), renombrar, cambiar la
  dirección (la vieja redirige sola y se actualizan los links), ocultar, borrar, ordenar, título y
  descripción para Google (con vista de cómo aparece), imagen para compartir en redes.
- **Secciones**: biblioteca con todas las secciones de la web (portadas, somos, intención, servicios,
  porfolio, proceso, packs, combinar, formularios, marquesinas, franja de fotos…) y bloques genéricos
  (texto, foto + texto, galería, columnas, video, botones, testimonios, números, preguntas frecuentes,
  separador, HTML propio). Se agregan, se arrastran para reordenar (también entre columnas), se
  duplican, se ocultan sin borrar, se borran y se guardan como "bloque reutilizable".
- **Edición visual**: se toca cualquier texto, foto o botón en la vista previa y se edita ahí mismo.
  Vista compu / tablet / celular. Cada sección tiene una pestaña **Estilo**: fondo (color o foto),
  espaciado, alineación, color del texto y animación de entrada.
- **Diseño**: colores, tipografías (Google Fonts), tamaños, logo (texto o imagen), ícono de la
  pestaña, texto del telón y cada animación prendida o apagada.
- **Menú y pie**: botones, desplegables, orden, botón de WhatsApp, redes, datos de contacto
  (ofrece reemplazarlos en toda la web) y mensaje de gracias.
- **Porfolio**: marcas ilimitadas; cada una genera su propia página (`marca-<dirección>.html`).
- **Packs**: packs y planes ilimitados, agrupados, con su "qué incluye", precio y botón.
- **Fotos y videos**: subir (se achican y se pasan a WEBP solas), recortar, texto alternativo,
  ver dónde se usa cada una, reemplazarla en todos lados, borrar.
- **Mensajes**: todo lo que llega por los formularios queda en una bandeja (y llega por mail).
  También se editan los campos de cada formulario.
- **Borradores e historial**: "Guardar borrador" (y autoguardado) sin publicar; "Publicar" hace un
  commit; el Historial muestra cada publicación, se puede ver y volver a cualquiera. Deshacer y
  rehacer (Ctrl/Cmd + Z).
- **Usuarios**: el super admin crea editores con permisos limitados (solo textos, solo porfolio…).
  Avisa si otra persona está editando al mismo tiempo, y si dos publican, combina los cambios.
- **Ajustes**: dominio, redirecciones, Google Analytics, Meta Pixel, códigos de verificación,
  aviso y popup de promociones, página 404, modo mantenimiento y código extra.

Al tocar **Publicar**, la web se actualiza sola en 1 o 2 minutos.

## Cómo está armado

```
content/sitio.json   TODO el contenido: páginas y secciones, menú, pie, tema, colecciones, formularios, ajustes
lib/secciones.js     la biblioteca de secciones: campos que se editan + cómo se dibuja cada una
lib/render.js        arma la página completa (cabeza, menú, pie, tema, aviso, popup)
lib/sitio.js         reglas del sitio: tema por defecto, páginas de colecciones, sitemap, robots, _redirects
lib/util.js          escape, limpieza del texto con formato (lista blanca), links
lib/permisos.js      permisos de los editores (los usan el panel y el servidor)
lib/panel.js         servidor: sesiones, contraseñas, CSRF, límite de intentos, GitHub, KV
build.mjs            arma los .html, sitemap.xml, robots.txt, _redirects y 404.html: node build.mjs
admin/               el panel (index.html, panel.css, panel.js y una vista por pantalla)
admin/editor-marco.js  el editor que corre dentro de la vista previa
functions/api/       servidor del panel en Cloudflare Pages Functions
functions/medios/    sirve los videos guardados en R2
herramientas/        crear-clave.mjs: genera la huella de la contraseña del super admin
css/style.css        todos los estilos (paleta en :root; al final, lo nuevo del panel)
js/main.js           animaciones, menú, formularios, aviso y popup
assets/              fotos y videos (assets/img/subidas/ = lo que se sube desde el panel)
```

**Los `.html` de la raíz son generados**: no se editan a mano. Los arma `build.mjs`:
- GitHub lo corre solo cada vez que se publica desde el panel (`.github/workflows/armar-web.yml`);
  si una página se borró u ocultó, borra su `.html`. En los pull requests solo verifica.
- Si se cambia código (`lib/`, `css/`, `js/`), correr `node build.mjs` y subir los `.html` junto con el cambio.

La vista previa del panel usa exactamente el mismo código (`lib/render.js`): lo que se ve en el panel
es lo que se publica.

### Cómo se guarda cada cosa

| Qué | Dónde | Por qué |
|---|---|---|
| Contenido de la web | `content/sitio.json` en GitHub | Cada publicación es un commit: historial y "volver atrás" gratis. |
| Fotos | `assets/img/subidas/` en GitHub | El panel las deja en WEBP de 100–400 KB; se versionan y publican con la web, sin costo extra. |
| Videos | Cloudflare R2 (`MEDIOS`), o el repo si pesan ≤ 20 MB | Pages no acepta archivos de más de 25 MB y los videos llenarían el repo. |
| Usuarios, borrador, mensajes, intentos de login, quién está editando | Cloudflare KV (`DATOS`) | No es contenido de la web y no tiene que quedar en el repo público. |

### Agregar un tipo de sección nuevo

En `lib/secciones.js` se agrega una entrada a `SECCIONES` con `nombre`, `icono`, `grupo`
(uno de `GRUPOS`), `descripcion`, `campos` (lo que se edita: `F.texto`, `F.rico`, `F.imagen`,
`F.boton`, `F.items`…), `nuevo()` (con qué datos arranca) y `render(datos, ctx)` (el HTML).
En el render, marcá lo editable para el editor visual: `${ctx.e('titulo')}` en textos con formato,
`${ctx.e('nombre', 'p')}` en textos simples, `${ctx.i('imagen')}` en fotos y `${ctx.h('boton.link')}`
en links; pasá las fotos por `ctx.src()`. Si la sección puede ir dentro de columnas, agregá
`enColumna: true`. Los estilos van al final de `css/style.css`. El panel la muestra sola.

### Probar en la compu

```
cp .dev.vars.ejemplo .dev.vars        # y completarlo
npx wrangler pages dev . --kv DATOS --r2 MEDIOS
```
Abre en http://localhost:8788 (la web) y http://localhost:8788/admin (el panel).
Para no tocar el repo real mientras probás, `GITHUB_REPO` puede apuntar a un repo de prueba.

## Configuración en Cloudflare Pages

En **Settings › Variables and secrets** (Production), como **Secret**:

| Nombre | Para qué | Obligatorio |
|---|---|---|
| `GITHUB_TOKEN` | Token *fine-grained* de GitHub con permiso **Contents: Read and write** solo sobre este repo. El panel lo usa para publicar y subir fotos; nunca llega al navegador. | Sí |
| `SESSION_SECRET` | Texto al azar de 64 caracteres para firmar las sesiones (`herramientas/crear-clave.mjs` sugiere uno). | Sí |
| `SUPERADMIN_PASSWORD_HASH` | Huella de la contraseña del super admin: `node herramientas/crear-clave.mjs`. | Sí |
| `SUPERADMIN_USER` | Usuario del super admin (por defecto `admin`). | No |
| `SUPERADMIN_NOMBRE` | Nombre que se muestra (por defecto "Super admin"). | No |
| `RESEND_API_KEY` | Para que los formularios lleguen por mail con Resend. Sin esto, siguen llegando por Web3Forms. | Recomendado |
| `RESEND_FROM` | Remitente, ej. `Web (al)²cuadrado <web@somosalcuadrado.com>` (dominio verificado en Resend). | Con Resend |
| `TURNSTILE_SECRET` | Antispam de Cloudflare (la *site key* se pega en el panel › Ajustes). | Recomendado |

En **Settings › Bindings**:

| Tipo | Nombre | Para qué |
|---|---|---|
| KV namespace | `DATOS` | Editores, borradores, bandeja de mensajes, límite de intentos. **Necesario.** |
| R2 bucket | `MEDIOS` | Videos de más de 20 MB. Opcional. |

### Seguridad

- Contraseñas con PBKDF2-SHA256 (100.000 vueltas, WebCrypto). La del super admin no está en el código ni en KV.
- Sesión en cookie `HttpOnly` + `Secure` + `SameSite=Strict`, firmada con HMAC, 12 horas.
- Todo cambio exige además un token CSRF y que el pedido venga de la misma web.
- Login: tras 5 intentos fallidos por usuario (u 8 por IP) se bloquea 15 minutos.
- Cada ruta `/api/*` revisa sesión y permisos en el servidor; un editor no puede guardar cambios
  fuera de sus permisos aunque modifique el panel.
- Todo texto con formato se limpia con una lista blanca antes de publicarse. El bloque HTML propio,
  el CSS extra y el código extra de Ajustes solo los puede tocar el super admin.
- Formularios: campo trampa, límite por IP, validación contra los campos definidos y Turnstile.

## Paleta y tipografías

La paleta original vive en `:root`, arriba de `css/style.css` (crema `#FAF6E7`, negro `#0E0D0B`).
Desde el panel se pisan solo las variables que cambian. Letras: Poppins y Playfair Display.
Packs y By Luly cargan además Poppins 300 (así estaban antes); se cambia en `fuentes_sans` de esas páginas.
