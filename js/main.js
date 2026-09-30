/* (al)²cuadrado — interacciones compartidas */
(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;

  /* ── Entrada de página ── */
  document.body.classList.add('page-in');

  /* ── Salida suave al navegar ── */
  if (!reduceMotion) {
    document.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('http') || href.startsWith('mailto')) return;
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
  header.appendChild(progress);
  let lastY = window.scrollY;
  const onScrollHeader = () => {
    const y = window.scrollY;
    header.classList.toggle('scrolled', y > 30);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.setProperty('--p', max > 0 ? Math.min(y / max, 1) : 0);
    // se esconde al bajar y vuelve al subir
    if (!reduceMotion && Math.abs(y - lastY) > 6) {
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
  document.querySelectorAll('[data-split]').forEach(splitWords);
  if (!reduceMotion) {
    document.querySelectorAll(
      '.hero-packs h1, .porfolio-head h1, .marca-head h1, .porfolio-copy h2, .pack-title, .combinar-title, .form-title, .paper-card h3, .clipboard h3'
    ).forEach((el) => { if (!el.classList.contains('split-ready')) splitWords(el); });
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

  if (!reduceMotion) {
    // imágenes que se descubren con cortina
    document.querySelectorAll(
      '.work-media img, .contact-img img, .somos-grid > .reveal > img, .servicios-grid > .reveal > img, .porfolio-grid > .reveal > img, .web-img > img:first-child, .hero-porfolio img'
    ).forEach((img) => {
      img.classList.add('clip-reveal');
      // el observer ignora lo que está recortado, así que se observa al contenedor
      const box = img.parentElement;
      (box._clipKids = box._clipKids || []).push(img);
      io.observe(box);
    });
    // listas que entran ítem por ítem
    document.querySelectorAll('.clipboard ul, .paper-card ul, .combinar-step ul').forEach((ul) => {
      ul.classList.add('stagger-li');
      ul.querySelectorAll('li').forEach((li, i) => li.style.setProperty('--i', i));
    });
    // líneas que se dibujan
    document.querySelectorAll('.servicios-list li a, .acordeon details').forEach((el, i, all) => {
      el.classList.add('draw-line');
      el.style.setProperty('--i', i);
    });
  }

  document.querySelectorAll('.reveal, .split-ready, .stagger-li, .draw-line').forEach((el) => io.observe(el));

  // stagger automático dentro de grillas
  document.querySelectorAll('.packs-cards, .branding-cards, .work-grid, .servicios-list, .form-grid, .marca-gallery').forEach((grid) => {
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
  if (!reduceMotion && !isTouch) {
    window.addEventListener('scroll', () => {
      if (!ticking) { requestAnimationFrame(parallax); ticking = true; }
    }, { passive: true });
    parallax();
  }

  /* ── Marquesinas que aceleran (y se invierten) con el scroll ── */
  if (!reduceMotion) {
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
  if (heroHome && !isTouch && !reduceMotion) {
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
  if (!isTouch && !reduceMotion) {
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
  if (!isTouch && !reduceMotion) {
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
  if (!isTouch && !reduceMotion) {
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

  /* ── Modal de gracias ── */
  const modal = document.createElement('div');
  modal.className = 'al-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.innerHTML =
    '<div class="al-modal-card">' +
    '<span class="al-modal-logo"><b>(al)</b><sup>2</sup><span>cuadrado</span></span>' +
    '<h3>¡Gracias por escribirnos!</h3>' +
    '<p>Recibimos tu mensaje y te contactaremos muy pronto. Mientras tanto, podés seguirnos en <a href="https://www.instagram.com/studio.al2/" target="_blank" rel="noopener">Instagram</a> para ver lo que estamos creando.</p>' +
    '<button class="btn" type="button">¡Genial!</button>' +
    '</div>';
  document.body.appendChild(modal);
  const closeModal = () => modal.classList.remove('open');
  modal.querySelector('button').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  /* ── Formulario Web3Forms ── */
  document.querySelectorAll('form.al-form').forEach((form) => {
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      const ok = form.querySelector('.form-ok');
      const original = btn.textContent;
      btn.textContent = 'ENVIANDO…';
      btn.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(form).entries());
        const res = await fetch('https://api.web3forms.com/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(data),
        });
        const json = await res.json();
        if (json.success) {
          form.reset();
          ok.classList.remove('show');
          modal.classList.add('open');
        } else {
          ok.textContent = 'Hubo un problema al enviar. Escribinos a alcuadrado.st@gmail.com';
          ok.classList.add('show');
        }
      } catch {
        ok.textContent = 'Hubo un problema al enviar. Escribinos a alcuadrado.st@gmail.com';
        ok.classList.add('show');
      }
      btn.textContent = original;
      btn.disabled = false;
    });
  });
})();
