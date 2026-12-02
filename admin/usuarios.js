// Usuarios del panel: el super admin crea editores con permisos limitados.
import { E, el, api, aviso, modal, confirmar } from './estado.js';
import { PERMISOS, esSuper } from '../lib/permisos.js';

function generarClave() {
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint32Array(14));
  return [...r].map((n) => letras[n % letras.length]).join('');
}

function casillas(elegidos) {
  return PERMISOS.map(([k, t, d]) => {
    const i = el('input', { type: 'checkbox', value: k, checked: elegidos.includes(k) });
    return el('label', { class: 'permiso' }, [i, el('span', {}, [el('strong', { text: t }), el('small', { text: d })])]);
  });
}
const leerCasillas = (cont) => [...cont.querySelectorAll('input[type=checkbox]:checked')].map((x) => x.value);

function editarUsuario(u, alGuardar) {
  const nuevo = !u;
  const usuario = el('input', { type: 'text', class: 'campo__input', value: u?.usuario || '', disabled: !nuevo, autocomplete: 'off' });
  const nombre = el('input', { type: 'text', class: 'campo__input', value: u?.nombre || '' });
  const email = el('input', { type: 'email', class: 'campo__input', value: u?.email || '' });
  const clave = el('input', { type: 'text', class: 'campo__input', value: nuevo ? generarClave() : '', placeholder: nuevo ? '' : 'Dejala vacía para no cambiarla', autocomplete: 'new-password' });
  const activo = el('input', { type: 'checkbox', checked: u ? u.activo : true });
  const permisos = el('div', { class: 'permisos' }, casillas(u?.permisos || ['textos', 'medios']));
  modal({
    titulo: nuevo ? 'Nuevo editor' : `Editar a ${u.nombre}`, ancho: 640,
    contenido: [
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Usuario (para entrar)' }), usuario]),
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Nombre' }), nombre]),
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Email (opcional)' }), email]),
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: nuevo ? 'Contraseña inicial (pasásela por un medio seguro)' : 'Nueva contraseña' }), clave, el('button', { type: 'button', class: 'boton boton--suave boton--chico', text: 'Generar otra', onclick: () => { clave.value = generarClave(); } })]),
      el('h3', { text: '¿Qué puede hacer?' }), permisos,
      !nuevo && el('label', { class: 'campo--check' }, [activo, el('span', { text: 'Puede entrar al panel' })]),
    ],
    acciones: [{ texto: 'Cancelar', clase: 'boton--suave' }, { texto: nuevo ? 'Crear editor' : 'Guardar', clase: 'boton--primario', accion: async () => {
      try {
        const datos = { usuario: usuario.value, nombre: nombre.value, email: email.value, permisos: leerCasillas(permisos) };
        if (nuevo) await api('/api/usuarios', { method: 'POST', body: { ...datos, clave: clave.value } });
        else await api('/api/usuarios', { method: 'PATCH', body: { ...datos, activo: activo.checked, ...(clave.value ? { clave: clave.value } : {}) } });
        aviso(nuevo ? 'Editor creado.' : 'Cambios guardados. Si estaba conectado, tiene que volver a entrar.');
        alGuardar();
      } catch (e) { aviso(e.message, 'error'); return false; }
    } }],
  });
}

export function cambiarMiClave() {
  if (esSuper(E.usuario)) {
    modal({ titulo: 'Contraseña del super admin', ancho: 560, contenido: el('div', { class: 'modal__texto' }, [
      el('p', { text: 'Por seguridad, la contraseña del super admin no se guarda en la web: vive en Cloudflare como SUPERADMIN_PASSWORD_HASH.' }),
      el('p', { text: 'Para cambiarla: en la carpeta del proyecto corré "node herramientas/crear-clave.mjs", pegá el resultado en Cloudflare Pages › Settings › Variables and secrets › SUPERADMIN_PASSWORD_HASH y volvé a publicar.' }),
    ]) });
    return;
  }
  const actual = el('input', { type: 'password', class: 'campo__input', autocomplete: 'current-password' });
  const nueva = el('input', { type: 'password', class: 'campo__input', autocomplete: 'new-password' });
  const otra = el('input', { type: 'password', class: 'campo__input', autocomplete: 'new-password' });
  modal({
    titulo: 'Cambiar mi contraseña', ancho: 460,
    contenido: [
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Contraseña actual' }), actual]),
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Nueva (mínimo 10 caracteres)' }), nueva]),
      el('label', { class: 'campo' }, [el('span', { class: 'campo__etiqueta', text: 'Repetila' }), otra]),
    ],
    acciones: [{ texto: 'Cancelar', clase: 'boton--suave' }, { texto: 'Cambiar', clase: 'boton--primario', accion: async () => {
      if (nueva.value !== otra.value) { aviso('Las contraseñas nuevas no coinciden.', 'error'); return false; }
      try { await api('/api/usuarios', { method: 'POST', body: { accion: 'mi-clave', actual: actual.value, nueva: nueva.value } }); aviso('Contraseña cambiada. Volvé a entrar.'); setTimeout(() => location.reload(), 1500); }
      catch (e) { aviso(e.message, 'error'); return false; }
    } }],
  });
}

export function vistaUsuarios(lateral, principal) {
  const tabla = el('div', { class: 'usuarios' });
  const cargar = async () => {
    tabla.innerHTML = '<p class="ayuda">Cargando…</p>';
    let r;
    try { r = await api('/api/usuarios'); } catch (e) { tabla.innerHTML = ''; tabla.append(el('p', { class: 'error', text: e.message })); return; }
    tabla.innerHTML = '';
    tabla.append(el('div', { class: 'usuario-fila usuario-fila--super' }, [
      el('div', {}, [el('strong', { text: `${E.usuario.rol === 'super' ? E.usuario.nombre : 'Super admin'} (${r.superUsuario})` }), el('small', { text: 'Super admin: puede todo. Su contraseña se configura en Cloudflare.' })]),
    ]));
    if (!r.kv) tabla.append(el('p', { class: 'banda banda--aviso', text: 'Para crear editores hay que conectar Cloudflare KV (DATOS). Mirá el README.' }));
    (r.usuarios || []).forEach((u) => tabla.append(el('div', { class: 'usuario-fila' + (u.activo ? '' : ' usuario-fila--inactivo') }, [
      el('div', {}, [el('strong', { text: `${u.nombre} (${u.usuario})` + (u.activo ? '' : ' · sin acceso') }), el('small', { text: u.permisos.map((p) => PERMISOS.find((x) => x[0] === p)?.[1]).filter(Boolean).join(' · ') || 'Sin permisos' })]),
      el('div', { class: 'pila pila--fila' }, [
        el('button', { class: 'boton boton--suave boton--chico', text: 'Editar', onclick: () => editarUsuario(u, cargar) }),
        el('button', { class: 'boton boton--peligro boton--chico', text: 'Borrar', onclick: async () => {
          if (!(await confirmar(`¿Borrar a ${u.nombre}? No va a poder entrar más.`, { si: 'Borrar', peligro: true }))) return;
          try { await api('/api/usuarios?usuario=' + encodeURIComponent(u.usuario), { method: 'DELETE' }); cargar(); } catch (e) { aviso(e.message, 'error'); }
        } }),
      ]),
    ])));
  };
  lateral.append(
    el('h2', { class: 'lateral__titulo', text: 'Usuarios' }),
    el('p', { class: 'ayuda', text: 'Creá editores con permisos limitados: por ejemplo, alguien que solo cambie textos o solo el porfolio. Lo que no pueden tocar ni lo ven, y el servidor lo rechaza igual.' }),
    el('button', { class: 'boton boton--primario boton--ancho', text: '+ Nuevo editor', onclick: () => editarUsuario(null, cargar) }),
    el('button', { class: 'boton boton--suave boton--ancho', text: 'Cerrar la sesión de todos', onclick: async () => {
      if (!(await confirmar('Todos (vos incluido) van a tener que volver a entrar. Útil si alguien perdió el celu o se fue del equipo.', { si: 'Cerrar sesiones' }))) return;
      try { await api('/api/usuarios', { method: 'POST', body: { accion: 'cerrar-sesiones' } }); location.reload(); } catch (e) { aviso(e.message, 'error'); }
    } }),
  );
  principal.append(el('div', { class: 'ancho-lectura' }, [el('h2', { text: 'Quién puede entrar al panel' }), tabla]));
  cargar();
}
