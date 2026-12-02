// Permisos de los editores. Lo usan el panel (para mostrar solo lo que cada uno puede tocar)
// y el servidor (para rechazar de verdad cualquier cambio fuera de sus permisos).

export const PERMISOS = [
  ['textos', 'Textos y fotos de las páginas', 'Cambiar textos, fotos y botones de las secciones que ya existen.'],
  ['paginas', 'Páginas y secciones', 'Crear, mover, ocultar y borrar páginas y secciones (incluye textos).'],
  ['porfolio', 'Porfolio', 'Agregar y editar las marcas del porfolio.'],
  ['packs', 'Packs y planes', 'Agregar y editar packs, planes y lo que incluye cada uno.'],
  ['menu', 'Menú, pie y contacto', 'Ítems del menú, pie de página, datos de contacto y mensaje de gracias.'],
  ['tema', 'Diseño', 'Colores, tipografías, logo y animaciones.'],
  ['formularios', 'Formularios y mensajes', 'Leer los mensajes que llegan y editar los campos de los formularios.'],
  ['medios', 'Fotos y videos', 'Subir, reemplazar y borrar fotos y videos.'],
  ['publicar', 'Publicar', 'Publicar los cambios en la web (sin esto, solo guarda borradores).'],
];

export const esSuper = (u) => u?.rol === 'super';
export const puede = (u, permiso) => !!u && (esSuper(u) || (u.permisos || []).includes(permiso));

// campos que definen la estructura (no son "textos")
const ESTRUCTURA = new Set(['id', 'tipo', 'slug', 'ancla', 'grupo', 'formulario', 'fuente', 'variante', 'coleccion', 'url', 'marco',
  'menu_activo', 'fuentes_sans', 'columnas', 'proporcion', 'centrar', 'invertido', 'oscura', 'principal', 'ancho', 'repeticiones', 'tamano', 'estilo', 'alinear']);

function esqueleto(v, k) {
  if (Array.isArray(v)) return v.map((x) => esqueleto(x));
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((kk) => [kk, esqueleto(v[kk], kk)]));
  if (typeof v === 'string' && !ESTRUCTURA.has(k)) return '';
  return v;
}
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Todo el HTML propio que hay en el sitio (solo el super admin lo puede cambiar). */
function htmlPropio(s) {
  const lista = [];
  const juntar = (secs) => (secs || []).forEach((x) => {
    if (x.tipo === 'html') lista.push(x.codigo || '');
    (x.columnas || []).forEach((c) => juntar(c.bloques));
  });
  (s.paginas || []).forEach((p) => juntar(p.secciones));
  (s.bloques || []).forEach((b) => juntar([b.seccion]));
  lista.push(s.tema?.css_extra || '');
  return lista;
}

/**
 * Qué permisos hacen falta para pasar de `viejo` a `nuevo`.
 * Devuelve una lista de problemas (vacía si el usuario puede hacer todos los cambios).
 */
export function revisarCambios(viejo, nuevo, usuario) {
  if (esSuper(usuario)) return [];
  const problemas = [];
  const falta = (permiso, que) => { if (!puede(usuario, permiso)) problemas.push(`No tenés permiso para cambiar ${que}.`); };
  if (!igual(htmlPropio(viejo), htmlPropio(nuevo))) problemas.push('Solo el super admin puede cambiar el HTML personalizado o el CSS extra.');
  if (!igual(viejo.ajustes, nuevo.ajustes)) problemas.push('Solo el super admin puede cambiar los Ajustes.');
  if (!igual(viejo.tema, nuevo.tema)) falta('tema', 'el diseño');
  if (!igual(viejo.menu, nuevo.menu) || !igual(viejo.pie, nuevo.pie) || !igual(viejo.general, nuevo.general)) falta('menu', 'el menú, el pie o los datos de contacto');
  if (!igual(viejo.colecciones?.marcas, nuevo.colecciones?.marcas)) falta('porfolio', 'el porfolio');
  if (!igual(viejo.colecciones?.packs, nuevo.colecciones?.packs)) falta('packs', 'los packs');
  if (!igual(viejo.formularios, nuevo.formularios)) falta('formularios', 'los formularios');
  if (!igual(viejo.medios, nuevo.medios)) { if (!puede(usuario, 'medios') && !puede(usuario, 'textos') && !puede(usuario, 'paginas')) problemas.push('No tenés permiso para cambiar los textos alternativos de las fotos.'); }
  if (!igual(viejo.bloques, nuevo.bloques) || !igual(viejo.redirecciones_auto, nuevo.redirecciones_auto)) falta('paginas', 'los bloques guardados o las páginas');
  if (!igual(viejo.paginas, nuevo.paginas)) {
    if (!igual(esqueleto(viejo.paginas), esqueleto(nuevo.paginas))) falta('paginas', 'páginas o secciones (agregar, mover, ocultar o borrar)');
    else if (!puede(usuario, 'textos') && !puede(usuario, 'paginas')) problemas.push('No tenés permiso para cambiar los textos de las páginas.');
  }
  const otras = new Set([...Object.keys(viejo), ...Object.keys(nuevo)]);
  ['version', 'actualizado', 'ajustes', 'tema', 'menu', 'pie', 'general', 'colecciones', 'formularios', 'medios', 'bloques', 'paginas', 'redirecciones_auto'].forEach((k) => otras.delete(k));
  for (const k of otras) if (!igual(viejo[k], nuevo[k])) problemas.push(`Solo el super admin puede cambiar "${k}".`);
  return [...new Set(problemas)];
}
