/* (al)²cuadrado — interacciones compartidas */
(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  // animaciones apagadas desde el panel (Diseño > Animaciones): <body data-sin="cursor tarjetas">
  const apagadas = new Set((document.body.dataset.sin || '').split(/\s+/).filter(Boolean));
  const anim = (k) => !reduceMotion && !apagadas.has(k);
  // dentro del editor del panel no se navega ni se anima la salida
  const enEditor = document.body.hasAttribute('data-editor');
  // secciones con "Animación de entrada: ninguna"
  const sinEntrada = (el) => !!el.closest('.anim-ninguna');

  /* ── Entrada de página ── */
  document.body.classList.add('page-in');

  /* ── Salida suave al navegar ── */
  if (anim('telon') && !enEditor) {
    document.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('http') || href.startsWith('mailto') || href.startsWith('tel')) return;
      a.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || a.target === '_blank') return;
        e.preventDefault();
        document.body.classList.add('page-out');
        setTimeout(() => { location.href = href; }, 600);
      });
    });
  }
  // al volver con "atrás" el navegador restaura la página con el telón cerrado
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) document.body.classList.remove('page-out');
  });

  /* ── Header sticky con estado de scroll ── */
  const header = document.querySelector('.site-header');
  const progress = document.createElement('div');
  progress.className = 'scroll-progress';
  if (anim('progreso') || reduceMotion) header.appendChild(progress);
  let lastY = window.scrollY;
  const onScrollHeader = () => {
    const y = window.scrollY;
    header.classList.toggle('scrolled', y > 30);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.setProperty('--p', max > 0 ? Math.min(y / max, 1) : 0);
    // se esconde al bajar y vuelve al subir
    if (anim('header') && Math.abs(y - lastY) > 6) {
      const hide = y > lastY && y > 400 && !header.classList.contains('nav-open');
      header.classList.toggle('hide', hide);
      lastY = y;
    }
  };
  onScrollHeader();
  window.addEventListener('scroll', onScrollHeader, { passive: true });

  /* ── Menú hamburguesa (mobile) ── */
  const navToggle = document.querySelector('.nav-toggle');
  if (navToggle) {
    navToggle.addEventListener('click', () => {
      const open = header.classList.toggle('nav-open');
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      navToggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    });
    document.querySelectorAll('.main-nav a').forEach((a) => {
      a.addEventListener('click', () => header.classList.remove('nav-open'));
    });
  }
  // desplegables del menú
  document.querySelectorAll('.nav-drop-btn').forEach((b) => {
    b.addEventListener('click', () => {
      const abierto = b.parentElement.classList.toggle('open');
      b.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    });
  });

  /* ── Split de titulares en palabras animadas ── */
  // Recorre los nodos de texto para no romper <em>, <sup> ni imágenes internas.
  const splitWords = (el) => {
    let i = 0;
    const walk = (node) => {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType === 1) { walk(child); return; }
        if (child.nodeType !== 3 || !child.textContent.trim()) return;
        const frag = document.createDocumentFragment();
        child.textContent.split(/([ \t\n\r]+)/).forEach((part) => {
          if (!part) return;
          if (/^[ \t\n\r]+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          const w = document.createElement('span');
          w.className = 'w';
          const wi = document.createElement('span');
          wi.className = 'wi';
          wi.style.setProperty('--i', Math.min(i++, 14));
          wi.textContent = part;
          w.appendChild(wi);
          frag.appendChild(w);
        });
        child.replaceWith(frag);
      });
    };
    walk(el);
    el.classList.add('split-ready');
  };
  if (anim('titulos')) {
    document.querySelectorAll('[data-split]').forEach((el) => { if (!sinEntrada(el)) splitWords(el); });
    document.querySelectorAll(
      '.hero-packs h1, .porfolio-head h1, .marca-head h1, .porfolio-copy h2, .pack-title, .combinar-title, .form-title, .paper-card h3, .clipboard h3'
    ).forEach((el) => { if (!el.classList.contains('split-ready') && !sinEntrada(el)) splitWords(el); });
  } else if (reduceMotion) {
    document.querySelectorAll('[data-split]').forEach(splitWords);
  }

  /* ── Reveal on scroll con stagger ── */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      if (e.target._clipKids) e.target._clipKids.forEach((img) => img.classList.add('in'));
      io.unobserve(e.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  if (anim('cortinas')) {
    // imágenes que se descubren con cortina
    document.querySelectorAll(
      '.work-media img, .contact-img img, .somos-grid > .reveal > img, .servicios-grid > .reveal > img, .porfolio-grid > .reveal > img, .web-img > img:first-child, .hero-porfolio img'
    ).forEach((img) => {
      if (sinEntrada(img)) return;
      img.classList.add('clip-reveal');
      // el observer ignora lo que está recortado, así que se observa al contenedor
      const box = img.parentElement;
      (box._clipKids = box._clipKids || []).push(img);
      io.observe(box);
    });
  }
  if (anim('listas')) {
    // listas que entran ítem por ítem
    document.querySelectorAll('.clipboard ul, .paper-card ul, .combinar-step ul').forEach((ul) => {
      if (sinEntrada(ul)) return;
      ul.classList.add('stagger-li');
      ul.querySelectorAll('li').forEach((li, i) => li.style.setProperty('--i', i));
    });
  }
  if (anim('lineas')) {
    // líneas que se dibujan
    document.querySelectorAll('.servicios-list li a, .acordeon details').forEach((el, i, all) => {
      if (sinEntrada(el)) return;
      el.classList.add('draw-line');
      el.style.setProperty('--i', i);
    });
  }

  document.querySelectorAll('.reveal, .split-ready, .stagger-li, .draw-line').forEach((el) => io.observe(el));

  // stagger automático dentro de grillas
  document.querySelectorAll('.packs-cards, .branding-cards, .work-grid, .servicios-list, .form-grid, .marca-gallery').forEach((grid) => {
    if (sinEntrada(grid)) return;
    Array.from(grid.children).forEach((child, i) => {
      child.classList.add('reveal');
      child.style.transitionDelay = `${Math.min(i * 0.08, 0.5)}s`;
      io.observe(child);
    });
  });

  /* ── Parallax de imágenes flotantes y fondos ── */
  const pxItems = [];
  document.querySelectorAll('.float-img, .ast, .sticker-flor, .sticker-negro, .somos-sticker').forEach((el, i) => {
    pxItems.push({ el, speed: 0.05 + (i % 4) * 0.035 });
    el.classList.add('parallax');
  });
  const heroBg = document.querySelector('.hero-home .hero-bg');
  let ticking = false;
  const parallax = () => {
    ticking = false;
    const vh = window.innerHeight;
    pxItems.forEach(({ el, speed }) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      const delta = (r.top + r.height / 2 - vh / 2) * speed;
      el.style.setProperty('--py', `${-delta}px`);
    });
    if (heroBg) heroBg.style.transform = `translateY(${window.scrollY * 0.25}px) scale(1.08)`;
  };
  if (anim('parallax') && !isTouch) {
    window.addEventListener('scroll', () => {
      if (!ticking) { requestAnimationFrame(parallax); ticking = true; }
    }, { passive: true });
    parallax();
  }

  /* ── Marquesinas que aceleran (y se invierten) con el scroll ── */
  if (anim('marquesinas_scroll') && anim('marquesinas')) {
    const tracks = Array.from(document.querySelectorAll('.marquee-track, .strip-track'))
      .map((t) => t.getAnimations()[0]).filter(Boolean);
    if (tracks.length) {
      let prevY = window.scrollY, rate = 1, target = 1, running = false;
      const tick = () => {
        target += (1 - target) * 0.06; // vuelve solo a la velocidad normal
        rate += (target - rate) * 0.12;
        tracks.forEach((a) => { a.playbackRate = rate; });
        if (Math.abs(rate - 1) > 0.01 || Math.abs(target - 1) > 0.01) requestAnimationFrame(tick);
        else { tracks.forEach((a) => { a.playbackRate = 1; }); running = false; }
      };
      window.addEventListener('scroll', () => {
        const dy = window.scrollY - prevY;
        prevY = window.scrollY;
        target = Math.max(-5, Math.min(5, 1 + dy * 0.12));
        if (Math.abs(target) < 1 && dy < 0) target = -1;
        if (!running) { running = true; requestAnimationFrame(tick); }
      }, { passive: true });
    }
  }

  /* ── Hero del home que sigue al mouse ── */
  const heroHome = document.querySelector('.hero-home');
  if (heroHome && !isTouch && anim('hero')) {
    const agenda = heroHome.querySelector('.hero-home-agenda');
    const title = heroHome.querySelector('h1');
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    const step = () => {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      agenda.style.translate = `${cx * 26}px ${cy * 18}px`;
      title.style.translate = `${cx * -14}px ${cy * -10}px`;
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.001 ? requestAnimationFrame(step) : 0;
    };
    heroHome.addEventListener('mousemove', (e) => {
      const r = heroHome.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width - 0.5;
      ty = (e.clientY - r.top) / r.height - 0.5;
      if (!raf) raf = requestAnimationFrame(step);
    });
    heroHome.addEventListener('mouseleave', () => {
      tx = 0; ty = 0;
      if (!raf) raf = requestAnimationFrame(step);
    });
  }

  /* ── Tarjetas con inclinación 3D ── */
  if (!isTouch && anim('tarjetas')) {
    document.querySelectorAll('.clipboard, .paper-card').forEach((card) => {
      card.classList.add('tilt');
      card.addEventListener('mousemove', (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.classList.add('tilting');
        card.style.setProperty('--ry', `${x * 8}deg`);
        card.style.setProperty('--rx', `${y * -8}deg`);
      });
      card.addEventListener('mouseleave', () => {
        card.classList.remove('tilting');
        card.style.setProperty('--ry', '0deg');
        card.style.setProperty('--rx', '0deg');
      });
    });
  }

  /* ── Cursor personalizado (solo desktop) ── */
  if (!isTouch && anim('cursor')) {
    const dot = document.createElement('div');
    dot.id = 'cursor-dot';
    const ring = document.createElement('div');
    ring.id = 'cursor-ring';
    document.body.append(dot, ring);
    let mx = -100, my = -100, rx = -100, ry = -100;
    window.addEventListener('mousemove', (e) => { mx = e.clientX; my = e.clientY; });
    (function loop() {
      rx += (mx - rx) * 0.16;
      ry += (my - ry) * 0.16;
      dot.style.transform = `translate(${mx}px,${my}px) translate(-50%,-50%)`;
      ring.style.transform = `translate(${rx}px,${ry}px) translate(-50%,-50%)`;
      requestAnimationFrame(loop);
    })();
    document.querySelectorAll('a, button, summary, input, textarea, select').forEach((el) => {
      el.addEventListener('mouseenter', () => document.body.classList.add('cursor-hover'));
      el.addEventListener('mouseleave', () => document.body.classList.remove('cursor-hover'));
    });
  }

  /* ── Botones magnéticos ── */
  if (!isTouch && anim('magneticos')) {
    document.querySelectorAll('.btn, .pill, .nav-wsp').forEach((btn) => {
      btn.addEventListener('mousemove', (e) => {
        const r = btn.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * 0.22;
        const y = (e.clientY - r.top - r.height / 2) * 0.32;
        btn.style.setProperty('--mx', `${x}px`);
        btn.style.setProperty('--my', `${y}px`);
      });
      btn.addEventListener('mouseleave', () => {
        btn.style.setProperty('--mx', '0px');
        btn.style.setProperty('--my', '0px');
      });
    });
  }

  /* ── Acordeón animado: cierra los demás y anima la altura ── */
  document.querySelectorAll('.acordeon details').forEach((d) => {
    const body = d.querySelector('.acordeon-body');
    if (!body) return;
    d.addEventListener('toggle', () => {
      if (d.open) {
        d.closest('.acordeon').querySelectorAll('details[open]').forEach((o) => {
          if (o !== d) o.open = false;
        });
        if (!reduceMotion) {
          body.style.maxHeight = '0px';
          body.style.opacity = '0';
          requestAnimationFrame(() => {
            body.style.maxHeight = body.scrollHeight + 40 + 'px';
            body.style.opacity = '1';
          });
        }
      }
    });
  });

  /* ── Modal de gracias (el texto se edita en el panel: Datos generales) ── */
  let modal = document.getElementById('al-gracias');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'al-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML =
      '<div class="al-modal-card">' +
      '<span class="al-modal-logo"><b>(al)</b><sup>2</sup><span>cuadrado</span></span>' +
      '<h3>¡Gracias por escribirnos!</h3>' +
      '<p>Recibimos tu mensaje y te contactaremos muy pronto.</p>' +
      '<button class="btn" type="button">¡Genial!</button>' +
      '</div>';
    document.body.appendChild(modal);
  }
  const closeModal = () => modal.classList.remove('open');
  modal.querySelector('button').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); cerrarPopup(); } });

  /* ── Los botones de un pack preseleccionan el servicio en el formulario ── */
  document.querySelectorAll('[data-pack]').forEach((a) => {
    a.addEventListener('click', () => {
      const sel = document.querySelector('#contacto select[name="servicio"]') || document.querySelector('form.al-form select[name="servicio"]');
      if (sel) sel.value = a.dataset.pack;
    });
  });

  /* ── Formularios: llegan al mail y quedan guardados en el panel ── */
  // Se mandan a /api/formulario (Cloudflare). Si eso todavía no está configurado,
  // se mandan como antes por Web3Forms, así nunca se pierde una consulta.
  const web3forms = async (data) => {
    if (!data.access_key) return false;
    const limpio = {};
    Object.keys(data).forEach((k) => { if (!k.startsWith('_') && k !== 'cf-turnstile-response') limpio[k] = data[k]; });
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(limpio),
    });
    const json = await res.json().catch(() => ({}));
    return !!json.success;
  };
  document.querySelectorAll('form.al-form').forEach((form) => {
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (enEditor) return;
      const btn = form.querySelector('button[type="submit"]');
      const ok = form.querySelector('.form-ok');
      const errorTxt = form.dataset.error || 'Hubo un problema al enviar. Escribinos por mail o WhatsApp.';
      const faltan = Array.from(form.querySelectorAll('[required]')).filter((c) => !String(c.value || '').trim());
      if (faltan.length || !form.checkValidity()) {
        (faltan[0] || form.querySelector(':invalid'))?.focus();
        ok.textContent = 'Completá los campos marcados con * para poder enviar.';
        ok.classList.add('show');
        return;
      }
      const original = btn.textContent;
      btn.textContent = 'ENVIANDO…';
      btn.disabled = true;
      let enviado = false;
      try {
        const data = Object.fromEntries(new FormData(form).entries());
        data._formulario = form.dataset.form || '';
        data._pagina = location.pathname;
        let respaldo = true;
        try {
          const res = await fetch('/api/formulario', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(data),
          });
          const json = await res.json().catch(() => ({}));
          if (res.ok && json.ok) {
            enviado = true;
            respaldo = !!json.respaldo; // guardado, pero todavía sin mail configurado
          } else if (res.status === 400 || res.status === 429) {
            respaldo = false;
            if (json.error) ok.textContent = json.error;
          }
        } catch (e) { /* sin servidor: va por Web3Forms */ }
        if (respaldo) enviado = (await web3forms(data)) || enviado;
      } catch (e) { enviado = false; }
      if (enviado) {
        form.reset();
        ok.classList.remove('show');
        modal.classList.add('open');
        if (window.turnstile) try { window.turnstile.reset(); } catch (e) { /* nada */ }
      } else {
        if (!ok.textContent || ok.textContent.startsWith('Completá')) ok.textContent = errorTxt;
        ok.classList.add('show');
      }
      btn.textContent = original;
      btn.disabled = false;
    });
  });

  /* ── Números que suben solos ── */
  const ioNum = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      ioNum.unobserve(e.target);
      const fin = Number(e.target.dataset.count) || 0;
      if (reduceMotion) { e.target.textContent = fin; return; }
      const t0 = performance.now();
      const paso = (t) => {
        const k = Math.min(1, (t - t0) / 1400);
        e.target.textContent = Math.round(fin * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    });
  }, { threshold: 0.5 });
  document.querySelectorAll('[data-count]').forEach((n) => { n.textContent = '0'; ioNum.observe(n); });

  /* ── Aviso de arriba y popup de promociones ── */
  const guardado = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const guardar = (k) => { try { localStorage.setItem(k, '1'); } catch (e) { /* nada */ } };
  const aviso = document.querySelector('.al-aviso');
  if (aviso) {
    const k = 'al2-aviso-' + aviso.dataset.aviso;
    if (guardado(k) && !enEditor) aviso.remove();
    aviso.querySelector('.al-aviso-x')?.addEventListener('click', () => { aviso.remove(); guardar(k); });
  }
  const popup = document.querySelector('.al-popup');
  function cerrarPopup() {
    if (!popup) return;
    popup.classList.remove('open');
    if (!popup.dataset.siempre) guardar('al2-popup-' + popup.dataset.popup);
  }
  if (popup) {
    popup.querySelector('.al-popup-x')?.addEventListener('click', cerrarPopup);
    popup.addEventListener('click', (e) => { if (e.target === popup) cerrarPopup(); });
    popup.querySelector('.btn')?.addEventListener('click', cerrarPopup);
    if (enEditor) popup.classList.add('open');
    else if (popup.dataset.siempre || !guardado('al2-popup-' + popup.dataset.popup)) {
      setTimeout(() => popup.classList.add('open'), (Number(popup.dataset.retraso) || 0) * 1000);
    }
  }
})();
