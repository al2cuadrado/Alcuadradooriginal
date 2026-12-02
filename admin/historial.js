// Historial: cada publicación es un commit de content/sitio.json en GitHub.
// Se puede ver cualquier versión en la vista previa y volver a ella (se carga en el editor para publicarla).
import { E, el, api, aviso, fechaLinda, reemplazarSitio, confirmar } from './estado.js';
import { normalizar } from '../lib/sitio.js';
import { mostrarEnVista } from './panel.js';

export function vistaHistorial(lateral) {
  let elegida = null;
  const lista = el('div', { class: 'versiones' }, [el('p', { class: 'ayuda', text: 'Cargando…' })]);
  const barra = el('div', { class: 'version-barra', hidden: true });
  lateral.append(
    el('h2', { class: 'lateral__titulo', text: 'Historial' }),
    el('p', { class: 'ayuda', text: 'Cada vez que alguien publica queda guardada una versión. Tocá una para verla; si querés, volvé a ella.' }),
    barra, lista,
  );
  mostrarEnVista({ pagina: E.pagina });
  const ver = async (v, boton) => {
    [...lista.children].forEach((x) => x.classList.remove('activo'));
    boton.classList.add('activo');
    barra.hidden = false;
    barra.innerHTML = '<p class="ayuda">Cargando versión…</p>';
    try {
      const r = await api('/api/historial?sha=' + v.sha);
      elegida = { ...v, sitio: normalizar(r.sitio) };
      const paginas = elegida.sitio.paginas;
      const sel = el('select', { class: 'campo__select' }, paginas.map((p, i) => el('option', { value: i, text: p.nombre })));
      sel.addEventListener('change', () => mostrarEnVista({ sitio: elegida.sitio, pagina: Number(sel.value) }));
      barra.innerHTML = '';
      barra.append(
        el('p', { html: `Viendo la versión del <strong>${fechaLinda(v.fecha)}</strong>` }),
        el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Página' }), sel]),
        el('button', { class: 'boton boton--primario boton--ancho', text: 'Volver a esta versión', onclick: async () => {
          if (!(await confirmar('Se carga esta versión en el editor (lo que tenías se puede recuperar con ↶). Después revisala y tocá Publicar para que quede en la web.', { si: 'Cargar esta versión' }))) return;
          reemplazarSitio(elegida.sitio);
          aviso('Versión cargada en el editor. Tocá Publicar para que quede en la web.', 'ok', 8000);
        } }),
        el('button', { class: 'boton boton--suave boton--ancho', text: 'Dejar de ver esta versión', onclick: () => { barra.hidden = true; [...lista.children].forEach((x) => x.classList.remove('activo')); mostrarEnVista({ pagina: E.pagina }); } }),
      );
      mostrarEnVista({ sitio: elegida.sitio, pagina: Math.min(E.pagina, paginas.length - 1) });
    } catch (e) { barra.innerHTML = ''; barra.append(el('p', { class: 'error', text: e.message })); }
  };
  api('/api/historial').then((r) => {
    lista.innerHTML = '';
    (r.versiones || []).forEach((v, i) => {
      const b = el('button', { type: 'button', class: 'version', onclick: () => ver(v, b) }, [
        el('strong', { text: fechaLinda(v.fecha) + (i === 0 ? ' · la actual' : '') }),
        el('span', { text: v.mensaje.replace(/^Panel \(([^)]+)\): /, '$1: ') }),
      ]);
      lista.append(b);
    });
    if (!r.versiones?.length) lista.append(el('p', { class: 'ayuda', text: 'Todavía no hay publicaciones.' }));
  }).catch((e) => { lista.innerHTML = ''; lista.append(el('p', { class: 'error', text: e.message })); });
}
