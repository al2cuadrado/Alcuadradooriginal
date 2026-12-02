// Menú de arriba (con desplegables), pie de página, datos de contacto y mensaje de gracias.
import { E, el, cambio, confirmar, aviso } from './estado.js';
import { formulario } from './campos.js';
import { CAMPOS } from '../lib/secciones.js';

const F = CAMPOS;

function tarjeta(titulo, ayuda, hijos) {
  return el('section', { class: 'tarjeta' }, [el('h3', { text: titulo }), ayuda && el('p', { class: 'ayuda', text: ayuda }), ...[].concat(hijos)]);
}

// cuando cambia un dato de contacto, ofrecer reemplazarlo en toda la web
function reemplazarEnTodo(viejo, nuevo) {
  if (!viejo || !nuevo || viejo === nuevo) return 0;
  let n = 0;
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach((x, i) => { if (typeof x === 'string' && x.includes(viejo)) { v[i] = x.split(viejo).join(nuevo); n++; } else walk(x); });
    else if (v && typeof v === 'object') Object.keys(v).forEach((k) => { if (typeof v[k] === 'string' && v[k].includes(viejo)) { v[k] = v[k].split(viejo).join(nuevo); n++; } else walk(v[k]); });
  };
  walk(E.sitio.paginas); walk(E.sitio.pie); walk(E.sitio.colecciones); walk(E.sitio.formularios);
  return n;
}

function datoContacto(k, l, ayuda) {
  const g = E.sitio.general;
  const i = el('input', { type: 'text', class: 'campo__input', value: g[k] || '' });
  let antes = g[k] || '';
  i.addEventListener('input', () => { g[k] = i.value.trim(); cambio(); });
  i.addEventListener('change', async () => {
    const nuevo = i.value.trim();
    const viejo = k === 'whatsapp' ? antes.replace(/\D/g, '') : antes;
    const nuevoCmp = k === 'whatsapp' ? nuevo.replace(/\D/g, '') : nuevo;
    if (viejo && nuevoCmp && viejo !== nuevoCmp && await confirmar(`¿Reemplazar "${viejo}" por "${nuevoCmp}" en todos los textos y links de la web?`, { si: 'Sí, en toda la web', no: 'Solo acá' })) {
      const n = reemplazarEnTodo(viejo, nuevoCmp);
      cambio({ inmediato: true });
      aviso(`Reemplazado en ${n} lugar${n === 1 ? '' : 'es'}.`);
    }
    antes = nuevo;
  });
  return el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: l }), i, ayuda && el('small', { class: 'campo__ayuda', text: ayuda })]);
}

export function vistaMenu(lateral) {
  const s = E.sitio;
  const forms = [];
  const avisar = () => cambio();
  const menuCampos = [F.items('items', 'Botones del menú', [
    F.texto('texto', 'Texto'), F.link('link'), F.si('oculto', 'Ocultar este botón'),
    F.items('sub', 'Desplegable (opcional): páginas que aparecen al pasar el mouse', [F.texto('texto', 'Texto'), F.link('link')], { singular: 'opción' }),
  ], { singular: 'botón' }), F.si('whatsapp', 'Mostrar el botón redondo de WhatsApp')];
  const fMenu = formulario(menuCampos, s.menu, avisar);
  forms.push(fMenu);
  s.pie = s.pie || {};
  const piePintar = el('div');
  const pintarPie = () => {
    piePintar.innerHTML = '';
    const chk = el('input', { type: 'checkbox', checked: s.pie.usar_menu !== false });
    chk.addEventListener('change', () => {
      s.pie.usar_menu = chk.checked;
      if (!chk.checked && !(s.pie.links || []).length) s.pie.links = s.menu.items.map((x) => ({ texto: x.texto, link: x.link }));
      avisar(); pintarPie();
    });
    piePintar.append(el('label', { class: 'campo--check' }, [chk, el('span', { text: 'Usar los mismos botones del menú' })]));
    const campos = [
      ...(s.pie.usar_menu === false ? [F.items('links', 'Botones del pie', [F.texto('texto', 'Texto'), F.link('link')], { singular: 'botón' })] : []),
      F.items('grupos', 'Columnas de redes y contacto', [F.texto('titulo', 'Título (ej: Síguenos)'), F.items('links', 'Links', [F.texto('texto', 'Texto'), F.link('link')], { singular: 'link' })], { singular: 'columna' }),
      F.rico('legal', 'Texto legal al pie (opcional)'),
    ];
    const f = formulario(campos, s.pie, avisar);
    forms.push(f);
    piePintar.append(f);
  };
  pintarPie();
  s.general.gracias = s.general.gracias || {};
  const fGracias = formulario([F.texto('titulo', 'Título'), F.rico('texto', 'Texto', { multilinea: true }), F.texto('boton', 'Botón')], s.general.gracias, avisar);
  const fError = formulario([F.texto('error_formulario', 'Si falla el envío, se muestra')], s.general, avisar);
  forms.push(fGracias, fError);

  lateral.append(
    el('h2', { class: 'lateral__titulo', text: 'Menú y pie' }),
    tarjeta('Menú de arriba', 'Arrastrá ⋮⋮ para ordenar. Si un botón tiene opciones en "Desplegable", se abre al pasar el mouse.', fMenu),
    tarjeta('Datos de contacto', 'Se usan en el botón de WhatsApp y como sugerencia en los links.', [
      datoContacto('nombre', 'Nombre de la marca (para Google y títulos)'),
      datoContacto('whatsapp', 'WhatsApp (con código de país, sin +)', 'Ej: 5491160169886'),
      datoContacto('email', 'Email'),
      datoContacto('instagram', 'Instagram (dirección completa)'),
    ]),
    tarjeta('Pie de página', null, piePintar),
    tarjeta('Mensaje de gracias', 'Aparece cuando alguien envía un formulario.', [fGracias, fError]),
  );
  return { refrescar: () => forms.forEach((f) => f.refrescar && f.refrescar()) };
}
