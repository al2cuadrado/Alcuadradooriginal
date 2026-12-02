/* Editor visual: corre DENTRO de la vista previa del panel (solo ahí; la web publicada no lo carga).
   - Tocar un texto lo vuelve editable ahí mismo (con negrita, cursiva y link).
   - Tocar una foto abre la biblioteca para cambiarla.
   - Al pasar por una sección aparece una barrita para editarla, moverla, duplicarla, ocultarla o borrarla.
   Todo se guarda en el panel (window.parent.__al2), que es el dueño de los datos. */
(function () {
  var P = window.parent && window.parent !== window ? window.parent.__al2 : null;
  if (!P) return;
  var marco = window.frameElement || {};
  var rapido = marco.dataset && marco.dataset.rapido === '1';
  var soloVer = marco.dataset && marco.dataset.soloVer === '1';
  var AZUL = '#3b6cf6';

  var estilo = document.createElement('style');
  estilo.textContent = [
    'body::after{display:none!important}',
    soloVer ? '' : '[data-ed]{cursor:text}',
    soloVer ? '' : '[data-ed]:hover{outline:2px dashed ' + AZUL + 'aa;outline-offset:4px}',
    '[data-ed][contenteditable]{outline:2px solid ' + AZUL + '!important;outline-offset:4px;cursor:text;caret-color:' + AZUL + '}',
    '[data-ed][contenteditable] .w,[data-ed][contenteditable] .wi{display:inline!important;transform:none!important}',
    soloVer ? '' : '[data-ed-img]{cursor:pointer}',
    soloVer ? '' : '[data-ed-img]:hover{outline:3px solid ' + AZUL + ';outline-offset:-3px;filter:brightness(1.04)}',
    '.al2-marco{position:absolute;pointer-events:none;border:2px solid ' + AZUL + ';border-radius:2px;z-index:99990;transition:all .12s}',
    '.al2-barra{position:absolute;z-index:99991;display:flex;align-items:center;gap:2px;background:' + AZUL + ';color:#fff;border-radius:9px;padding:3px;font:600 12px/1 system-ui,-apple-system,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.25)}',
    '.al2-barra span{padding:0 8px 0 6px;white-space:nowrap}',
    '.al2-barra button,.al2-formato button{all:unset;cursor:pointer;min-width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;border-radius:6px;font:600 13px/1 system-ui,sans-serif;padding:0 6px}',
    '.al2-barra button:hover{background:rgba(255,255,255,.22)}',
    '.al2-formato{position:absolute;z-index:99992;display:flex;gap:2px;background:#111;color:#fff;border-radius:9px;padding:3px;box-shadow:0 6px 18px rgba(0,0,0,.3)}',
    '.al2-formato button:hover{background:rgba(255,255,255,.18)}',
    '.al2-flash{animation:al2flash 1.2s ease}',
    '@keyframes al2flash{0%,60%{box-shadow:0 0 0 4px ' + AZUL + ' inset}100%{box-shadow:0 0 0 0 transparent inset}}',
  ].join('\n');
  document.head.appendChild(estilo);

  // al redibujar después de un cambio, no repetir las animaciones de entrada
  if (rapido) {
    document.addEventListener('DOMContentLoaded', function () {
      var quieto = document.createElement('style');
      quieto.textContent = '*,*::before,*::after{transition:none!important}';
      document.head.appendChild(quieto);
      document.querySelectorAll('.reveal,.split-ready,.stagger-li,.draw-line,.clip-reveal').forEach(function (x) { x.classList.add('in'); });
      requestAnimationFrame(function () { requestAnimationFrame(function () { quieto.remove(); }); });
    });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // ---------- barra de sección ----------
  var cajaSec = document.createElement('div'); cajaSec.className = 'al2-marco'; cajaSec.hidden = true;
  var barra = document.createElement('div'); barra.className = 'al2-barra'; barra.hidden = true;
  var secActual = null;
  document.addEventListener('DOMContentLoaded', function () { document.body.append(cajaSec, barra); });

  function pintarBarra(sec) {
    var camino = sec.getAttribute('data-sec');
    barra.innerHTML = '';
    var nombre = document.createElement('span');
    nombre.textContent = P.nombreTipo(sec.getAttribute('data-tipo'));
    barra.appendChild(nombre);
    var acciones = [['editar', '✎', 'Editar esta sección']];
    if (P.puedeEstructura()) acciones = acciones.concat([['subir', '↑', 'Subir'], ['bajar', '↓', 'Bajar'], ['duplicar', '⧉', 'Duplicar'], ['ocultar', '👁', 'Ocultar / mostrar'], ['borrar', '🗑', 'Borrar']]);
    acciones.forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = a[1]; b.title = a[2];
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); P.accion(camino, a[0]); });
      barra.appendChild(b);
    });
  }
  function ubicarCaja() {
    if (!secActual || !document.contains(secActual)) { cajaSec.hidden = true; barra.hidden = true; return; }
    var r = secActual.getBoundingClientRect();
    var y = window.scrollY;
    cajaSec.hidden = false; barra.hidden = false;
    cajaSec.style.left = r.left + 'px'; cajaSec.style.top = (r.top + y) + 'px';
    cajaSec.style.width = r.width + 'px'; cajaSec.style.height = r.height + 'px';
    var arriba = Math.max(r.top, 8);
    barra.style.left = Math.max(8, r.left + 8) + 'px';
    barra.style.top = (arriba + y + 8) + 'px';
  }
  if (!soloVer) {
    document.addEventListener('mousemove', function (e) {
      if (e.target.closest && e.target.closest('.al2-barra,.al2-formato')) return;
      var sec = e.target.closest ? e.target.closest('[data-sec]') : null;
      if (sec !== secActual) { secActual = sec; if (sec) pintarBarra(sec); }
      ubicarCaja();
    }, { passive: true });
    window.addEventListener('scroll', ubicarCaja, { passive: true });
    document.addEventListener('mouseleave', function () { secActual = null; ubicarCaja(); });
  }

  // ---------- edición de textos ----------
  var formato = document.createElement('div'); formato.className = 'al2-formato'; formato.hidden = true;
  document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(formato); });
  var editando = null;

  function leerValor(elm, tipo) {
    if (tipo === 'p') return elm.innerText.replace(/\s*\n\s*/g, ' ').trim();
    return P.limpiar(elm.innerHTML);
  }
  function mostrarFormato(elm, tipo) {
    formato.innerHTML = '';
    var botones = [];
    if (tipo !== 'p') botones.push(['<b>B</b>', 'Negrita', function () { document.execCommand('bold'); }], ['<em>I</em>', 'Cursiva', function () { document.execCommand('italic'); }],
      ['🔗', 'Convertir en link', function () {
        var url = window.prompt('¿A dónde lleva el link? (ej. packs.html, #contacto o https://…)', 'https://');
        if (url) document.execCommand('createLink', false, url);
      }], ['Tx', 'Quitar formato', function () { document.execCommand('removeFormat'); document.execCommand('unlink'); }]);
    if (elm.hasAttribute('data-ed-href')) botones.push(['↗ Destino', 'A dónde lleva este botón', function () { var c = elm.getAttribute('data-ed-href'); terminar(); P.editarLink(c); }]);
    botones.push(['✓', 'Listo', function () { terminar(); }]);
    botones.forEach(function (b) {
      var x = document.createElement('button');
      x.type = 'button'; x.innerHTML = b[0]; x.title = b[1];
      x.addEventListener('mousedown', function (e) { e.preventDefault(); });
      x.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); b[2](); if (editando) emitir(); });
      formato.appendChild(x);
    });
    var r = elm.getBoundingClientRect();
    formato.hidden = false;
    formato.style.left = Math.max(8, r.left) + 'px';
    formato.style.top = Math.max(8, r.top + window.scrollY - 44) + 'px';
  }
  function emitir() {
    if (!editando) return;
    P.escribir(editando.camino, leerValor(editando.el, editando.tipo));
  }
  function empezar(elm, e) {
    var dato = elm.getAttribute('data-ed');
    var i = dato.indexOf(':');
    var tipo = dato.slice(0, i); var camino = dato.slice(i + 1);
    if (!P.puedeEditar(camino)) return false;
    if (editando && editando.el === elm) return true;
    terminar();
    var valor = P.valor(camino);
    elm.innerHTML = tipo === 'p' ? esc(valor) : P.limpiar(valor || '');
    try { elm.contentEditable = tipo === 'p' ? 'plaintext-only' : 'true'; } catch (err) { elm.contentEditable = 'true'; }
    if (elm.contentEditable !== 'plaintext-only' && tipo === 'p') elm.contentEditable = 'true';
    editando = { el: elm, tipo: tipo, camino: camino, inicial: valor };
    elm.focus();
    var rango = e && document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
    var sel = window.getSelection();
    sel.removeAllRanges();
    if (rango && elm.contains(rango.startContainer)) sel.addRange(rango);
    else { var r2 = document.createRange(); r2.selectNodeContents(elm); r2.collapse(false); sel.addRange(r2); }
    mostrarFormato(elm, tipo);
    return true;
  }
  function terminar() {
    if (!editando) return;
    var x = editando;
    editando = null;
    x.el.removeAttribute('contenteditable');
    formato.hidden = true;
    var cambio = leerValor(x.el, x.tipo) !== (x.tipo === 'p' ? String(x.inicial || '') : P.limpiar(x.inicial || ''));
    P.termino(cambio);
  }
  document.addEventListener('input', function (e) { if (editando && editando.el.contains(e.target)) emitir(); });
  document.addEventListener('keydown', function (e) {
    if (editando) {
      if (e.key === 'Escape') { e.preventDefault(); terminar(); return; }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (editando.tipo === 'p') terminar();
        else { document.execCommand('insertLineBreak'); emitir(); }
      }
      return;
    }
    P.atajo(e);
  });
  document.addEventListener('paste', function (e) {
    if (!editando) return;
    e.preventDefault();
    var t = (e.clipboardData || window.clipboardData).getData('text/plain');
    if (editando.tipo === 'p') t = t.replace(/\s*\n\s*/g, ' ');
    document.execCommand('insertText', false, t);
  });
  document.addEventListener('focusout', function (e) {
    if (editando && e.target === editando.el) setTimeout(function () { if (editando && document.activeElement !== editando.el) terminar(); }, 120);
  });

  // ---------- clics ----------
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t.closest) return;
    if (t.closest('.al2-barra,.al2-formato')) return;
    var dentroEditable = editando && editando.el.contains(t);
    if (dentroEditable) { e.preventDefault(); return; }
    if (soloVer) { if (t.closest('a,button,form')) e.preventDefault(); return; }
    var ed = t.closest('[data-ed]');
    var img = t.closest('[data-ed-img]');
    var sec = t.closest('[data-sec]');
    if (ed && ed.tagName === 'SUMMARY' && !ed.parentElement.open) { /* primero se abre el acordeón */ }
    else if (ed && empezar(ed, e)) { e.preventDefault(); e.stopPropagation(); if (sec) P.seleccionar(sec.getAttribute('data-sec')); return; }
    else if (img && P.puedeEditar(img.getAttribute('data-ed-img'))) { e.preventDefault(); e.stopPropagation(); terminar(); P.elegirFoto(img.getAttribute('data-ed-img'), img.getAttribute('data-ed-alt')); return; }
    terminar();
    if (t.closest('a,button:not(.nav-toggle):not(.nav-drop-btn),input[type=submit]')) e.preventDefault();
    if (sec) P.seleccionar(sec.getAttribute('data-sec'));
  }, true);
  document.addEventListener('submit', function (e) { e.preventDefault(); }, true);

  // ---------- lo que pide el panel ----------
  window.__al2marco = {
    resaltar: function (camino) {
      var s = document.querySelector('[data-sec="' + camino + '"]');
      if (!s) return;
      var r = s.getBoundingClientRect();
      if (r.top < 0 || r.top > window.innerHeight * 0.7) window.scrollTo({ top: Math.max(0, r.top + window.scrollY - 80), behavior: 'smooth' });
      s.classList.remove('al2-flash'); void s.offsetWidth; s.classList.add('al2-flash');
    },
  };
})();
