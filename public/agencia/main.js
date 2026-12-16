/* GrowthBrand · Agencia — interacción sin dependencias.
   Todo el contenido, los enlaces y las secciones se leen sin este archivo. */
(function () {
  'use strict';

  var root = document.documentElement;
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var reduceMotion = mqReduce.matches;

  function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { return t * t * (3 - 2 * t); }                 // entrada y salida suaves entre momentos
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function absTop(el) { return el.getBoundingClientRect().top + window.scrollY; }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* ------------------------------------------------------------------
     Menú móvil
     ------------------------------------------------------------------ */
  function initMenu() {
    var toggle = document.querySelector('.menu-toggle');
    var nav = document.getElementById('menu-principal');
    if (!toggle || !nav) return;
    var mq = window.matchMedia('(max-width: 959.98px)');

    function isOpen() { return toggle.getAttribute('aria-expanded') === 'true'; }
    function setOpen(open, opts) {
      toggle.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('is-open', open);
      document.body.style.overflow = open ? 'hidden' : '';
      if (open) {
        var first = nav.querySelector('a');
        if (first) first.focus({ preventScroll: true });
      } else if (!opts || opts.returnFocus !== false) {
        toggle.focus({ preventScroll: true });
      }
    }

    toggle.addEventListener('click', function () { setOpen(!isOpen()); });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a') && mq.matches && isOpen()) setOpen(false, { returnFocus: false });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) setOpen(false);
      if (e.key === 'Tab' && isOpen() && mq.matches) {
        var items = [toggle].concat($all('a', nav));
        var first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    var onChange = function () { if (!mq.matches && isOpen()) setOpen(false, { returnFocus: false }); };
    if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);

    // Solo con los eventos ya instalados se colapsa el menú.
    root.classList.add('menu-ready');
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () { root.classList.add('menu-animate'); });
    });
  }

  /* ------------------------------------------------------------------
     Sección actual en la navegación
     ------------------------------------------------------------------ */
  function initCurrentSection() {
    if (!('IntersectionObserver' in window)) return;
    var links = $all('.site-nav__link');
    var map = {};
    links.forEach(function (link) {
      var id = decodeURIComponent(link.getAttribute('href').slice(1));
      if (document.getElementById(id)) map[id] = link;
    });
    function clear() { links.forEach(function (l) { l.classList.remove('is-current'); l.removeAttribute('aria-current'); }); }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        clear();
        var link = map[entry.target.id];
        if (link) { link.classList.add('is-current'); link.setAttribute('aria-current', 'location'); }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { io.observe(document.getElementById(id)); });
    ['inicio', 'recorrido'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) clear();
      }, { rootMargin: '-45% 0px -50% 0px' }).observe(el);
    });
  }

  /* ------------------------------------------------------------------
     Revelados discretos
     ------------------------------------------------------------------ */
  function initReveal() {
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    var items = $all('[data-reveal]');
    if (!items.length) return;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    items.forEach(function (el) { if (el.getBoundingClientRect().top < vh * 0.92) el.classList.add('is-visible'); });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add('is-visible'); io.unobserve(entry.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el) { if (!el.classList.contains('is-visible')) io.observe(el); });
    root.classList.add('reveal-ready');
    function showAll() { items.forEach(function (el) { el.classList.add('is-visible'); }); }
    window.addEventListener('hashchange', showAll);
    window.addEventListener('beforeprint', showAll);
  }

  /* ==================================================================
     Reloj único (principios de Lenis y ScrollTrigger)
     - Un solo requestAnimationFrame para todo el sitio: lee scrollY una
       vez por cuadro y lo reparte a cada escena activa.
     - Se detiene cuando ninguna escena tiene trabajo pendiente.
     - Las medidas se toman al cargar y al cambiar el tamaño, nunca dentro
       del cuadro. Solo se escriben transform, opacity y clip-path.
     ================================================================== */
  var Clock = (function () {
    var scenes = [];
    var running = false;
    var last = 0;
    var view = { vw: 1, vh: 1 };

    function frame(now) {
      var dt = Math.min(Math.max(now - last, 1), 64);
      last = now;
      var y = window.scrollY;
      var busy = false;
      for (var i = 0; i < scenes.length; i++) {
        var s = scenes[i];
        if (s.active && s.tick(y, dt, view)) busy = true;
      }
      if (busy) window.requestAnimationFrame(frame);
      else running = false;
    }

    return {
      add: function (scene) { scenes.push(scene); },
      wake: function () {
        if (running || !window.requestAnimationFrame) return;
        running = true;
        last = performance.now();
        window.requestAnimationFrame(frame);
      },
      measure: function () {
        view.vw = document.documentElement.clientWidth || 1;
        view.vh = window.innerHeight || 1;
        for (var i = 0; i < scenes.length; i++) if (scenes[i].measure) scenes[i].measure(view);
      }
    };
  })();

  function watch(el, scene, margin) {
    scene.active = true;
    if (!('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (entries) {
      scene.active = entries[0].isIntersecting;
      if (scene.active) Clock.wake();
    }, { root: document, rootMargin: margin || '10% 0px 10% 0px' }).observe(el);
  }

  /* ------------------------------------------------------------------
     Recorrido: anuncio → WhatsApp → agenda → apertura del Método CRECE
     Cada pieza tiene momentos clave (p = progreso de la escena fija).
     Entre momentos se interpola con entrada y salida suaves; dentro de
     un momento la pieza se queda quieta para poder leerla.
     Unidades: x en fracción del ancho del área visual, y del alto.
     ------------------------------------------------------------------ */
  var FLOW_KEYS = {
    //        p     x     y     escala giro  opacidad
    ad:     [[0,    0,    0,    1,    -4,   1],
             [.12,  0,    0,    1,     0,   1],
             [.30, -.30, -.30,  .42,  -2,   1],
             [.50, -.30, -.30,  .42,  -2,   1],
             [.62, -.42, -.38,  .30,   0,   0]],
    chat:   [[0,    .75,  .10,  .92,   4,   0],
             [.14,  .75,  .10,  .92,   4,   0],
             [.32,  .04,  .04,  1,     0,   1],
             [.54,  .04,  .04,  1,     0,   1],
             [.70, -.30, -.04,  .86,  -3,   .3],
             [.80, -.36, -.04,  .84,  -3,   0]],
    agenda: [[0,    .80,  .14,  .9,    5,   0],
             [.56,  .80,  .14,  .9,    5,   0],
             [.72,  .10,  .06,  1,     0,   1],
             [1,    .10,  .06,  1,     0,   1]]
  };
  var FLOW_STEP_AT = [0, .3, .58];      // dónde empieza cada uno de los tres momentos
  var FLOW_OPEN = [.8, 1];              // apertura hacia el Método CRECE

  function sample(keys, p) {
    if (p <= keys[0][0]) return keys[0];
    for (var i = 1; i < keys.length; i++) {
      if (p <= keys[i][0]) {
        var a = keys[i - 1], b = keys[i];
        var t = ease((p - a[0]) / (b[0] - a[0]));
        return [p, lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t), lerp(a[4], b[4], t), lerp(a[5], b[5], t)];
      }
    }
    return keys[keys.length - 1];
  }

  function sceneFlow() {
    var section = document.getElementById('recorrido');
    if (!section) return null;
    var stage = section.querySelector('.flow__stage');
    var visual = section.querySelector('[data-flow-visual]');
    var panels = {
      ad: section.querySelector('[data-flow="ad"]'),
      chat: section.querySelector('[data-flow="chat"]'),
      agenda: section.querySelector('[data-flow="agenda"]')
    };
    var bubbles = $all('[data-bubble]', section);
    var steps = $all('[data-flow-step]', section);
    var bar = section.querySelector('[data-flow-bar]');
    var open = section.querySelector('[data-flow-open]');
    if (!stage || !visual || !panels.ad || !panels.chat || !panels.agenda || !open) return null;

    var top = 0, range = 1, vW = 1, vH = 1, cx = 0, cy = 0, diag = 1;
    var qs = null, step = -1;
    var cache = {};

    function write(el, key, value, prop) {
      if (cache[key] === value) return;
      cache[key] = value;
      el.style[prop || 'transform'] = value;
    }

    var scene = {
      live: false,
      measure: function (view) {
        if (!scene.live) return;
        top = absTop(section);
        range = Math.max(section.offsetHeight - view.vh, 1);
        var vr = visual.getBoundingClientRect();
        var sr = stage.getBoundingClientRect();
        vW = vr.width || 1;
        vH = vr.height || 1;
        // Centro del área visual dentro de la escena fija.
        cx = vr.left - sr.left + vW / 2;
        cy = vr.top - sr.top + vH / 2;
        diag = Math.sqrt(sr.width * sr.width + sr.height * sr.height);
        cache = {};
        qs = null;
      },
      tick: function (y, dt) {
        if (!scene.live) return false;
        var q = clamp((y - top) / range, 0, 1);
        if (qs === null || Math.abs(q - qs) > 0.25) qs = q;          // salto por ancla: sin persecución
        else qs += (q - qs) * (1 - Math.exp(-dt / 90));
        if (Math.abs(q - qs) < 0.0004) qs = q;
        var p = qs;

        ['ad', 'chat', 'agenda'].forEach(function (k) {
          var f = sample(FLOW_KEYS[k], p);
          write(panels[k], k + 't',
            'translate3d(' + (f[1] * vW).toFixed(1) + 'px,' + (f[2] * vH).toFixed(1) + 'px,0) scale(' + f[3].toFixed(4) + ') rotate(' + f[4].toFixed(2) + 'deg)');
          write(panels[k], k + 'o', f[5].toFixed(3), 'opacity');
          panels[k].style.visibility = f[5] < 0.01 ? 'hidden' : '';
        });

        // Mensajes de WhatsApp: entran uno a uno mientras el chat está al frente.
        for (var i = 0; i < bubbles.length; i++) {
          var b0 = .3 + i * .05;
          var t = ease(clamp((p - b0) / .05, 0, 1));
          write(bubbles[i], 'b' + i + 't', 'translate3d(0,' + ((1 - t) * 14).toFixed(1) + 'px,0)');
          write(bubbles[i], 'b' + i + 'o', t.toFixed(3), 'opacity');
        }

        var s = p >= FLOW_STEP_AT[2] ? 2 : p >= FLOW_STEP_AT[1] ? 1 : 0;
        if (s !== step) {
          step = s;
          steps.forEach(function (el, idx) {
            el.classList.toggle('is-active', idx === s);
            if (idx === s) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
          });
        }
        if (bar) write(bar, 'bar', 'scaleX(' + clamp(p / FLOW_OPEN[0], 0, 1).toFixed(4) + ')');

        // Apertura circular desde la agenda hacia el marfil del método.
        var o = ease(clamp((p - FLOW_OPEN[0]) / (FLOW_OPEN[1] - FLOW_OPEN[0]), 0, 1));
        var ax = cx + FLOW_KEYS.agenda[3][1] * vW;
        var ay = cy + FLOW_KEYS.agenda[3][2] * vH;
        write(open, 'open', 'circle(' + (o * diag).toFixed(1) + 'px at ' + ax.toFixed(1) + 'px ' + ay.toFixed(1) + 'px)', 'clipPath');

        return qs !== q;
      },
      reset: function () {
        cache = {};
        step = -1;
        [panels.ad, panels.chat, panels.agenda, bar, open].concat(bubbles).forEach(function (el) {
          if (!el) return;
          el.style.transform = '';
          el.style.opacity = '';
          el.style.visibility = '';
          el.style.clipPath = '';
        });
        steps.forEach(function (el) { el.classList.remove('is-active'); el.removeAttribute('aria-current'); });
      }
    };
    watch(section, scene, '5% 0px 5% 0px');
    return scene;
  }

  /* «Ver recorrido animado»: activación explícita. Con movimiento reducido
     el recorrido empieza estático; sin esa preferencia empieza animado.
     El mismo botón lo pausa (vuelve a los tres paneles quietos). */
  function initFlow(flow, remeasure, orbit) {
    var section = document.getElementById('recorrido');
    var btn = section && section.querySelector('[data-motion-toggle]');
    var label = btn && btn.querySelector('[data-motion-label]');
    var start = document.querySelector('[data-motion-start]');
    if (!flow || !btn || !label) return;

    function setLive(on, keepPlace) {
      flow.live = on;
      root.classList.toggle('flow-live', on);
      btn.setAttribute('aria-pressed', String(on));
      label.textContent = on ? 'Pausar recorrido animado' : 'Ver recorrido animado';
      if (!on) flow.reset();
      remeasure(true);
      if (keepPlace) {
        // El alto de la sección cambia: volver a su inicio para no perder el lugar.
        window.scrollTo({ top: absTop(section) - (on ? 0 : 72), behavior: 'instant' });
        btn.focus({ preventScroll: true });
      }
    }

    btn.hidden = false;
    btn.addEventListener('click', function () { setLive(btn.getAttribute('aria-pressed') !== 'true', true); });
    if (start) start.addEventListener('click', function () {
      root.classList.add('motion-opt-in');
      if (!flow.live) setLive(true, false);
      if (orbit) orbit.resume();
    });
    setLive(!reduceMotion, false);
  }

  /* ------------------------------------------------------------------
     Galería en órbita
     Las piezas giran alrededor de la luz naranja. Al elegir una (clic o
     teclado) la órbita se pausa, la pieza gira al frente y su ficha
     aparece al lado. Datos: solo el HTML (<li data-work> + <article>).
     ------------------------------------------------------------------ */
  function sceneOrbit() {
    var wrap = document.querySelector('[data-orbit]');
    if (!wrap) return null;
    var ring = wrap.querySelector('.orbit__ring');
    var items = $all('.orbit__item', wrap);
    var cards = items.map(function (li) { return li.querySelector('.orbit__card'); });
    var fichas = $all('.ficha', wrap);
    var hint = wrap.querySelector('[data-ficha-hint]');
    var controls = wrap.querySelector('[data-orbit-controls]');
    var pauseBtn = wrap.querySelector('[data-orbit-pause]');
    var prevBtn = wrap.querySelector('[data-orbit-prev]');
    var nextBtn = wrap.querySelector('[data-orbit-next]');
    var n = items.length;
    if (!ring || n < 2) return null;

    var step = 360 / n;
    var rot = 0;                         // grados
    var autoplay = !reduceMotion;        // con movimiento reducido no gira sola
    var transitionsEnabled = !reduceMotion;
    var hold = 0;                        // pausa temporal (puntero o foco dentro)
    var tween = null;
    var selected = -1;
    var W = 1, H = 1, Rx = 1, Ry = 1;
    var SPEED = 360 / 45000;             // una vuelta cada 45 s

    root.classList.add('orbit-ready');
    controls.hidden = false;
    hint.hidden = false;
    fichas.forEach(function (f) { f.hidden = true; });

    function updatePauseLabel() {
      pauseBtn.textContent = autoplay ? 'Pausar órbita' : 'Girar órbita';
    }
    updatePauseLabel();

    function frontIndex() {
      var best = 0, bestCos = -2;
      for (var i = 0; i < n; i++) {
        var c = Math.cos((rot + i * step) * Math.PI / 180);
        if (c > bestCos) { bestCos = c; best = i; }
      }
      return best;
    }

    function place() {
      for (var i = 0; i < n; i++) {
        var a = (rot + i * step) * Math.PI / 180;
        var sin = Math.sin(a), cos = Math.cos(a);
        var depth = (cos + 1) / 2;                           // 1 al frente, 0 atrás
        var x = sin * Rx;
        var y = -(1 - depth) * Ry;
        var s = .56 + .44 * depth;
        items[i].style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotateY(' + (-sin * 26).toFixed(2) + 'deg) scale(' + s.toFixed(4) + ')';
        items[i].style.opacity = (.5 + .5 * depth).toFixed(3);
        items[i].style.zIndex = String(Math.round(depth * 10));
      }
    }

    function select(i, opts) {
      i = ((i % n) + n) % n;
      selected = i;
      autoplay = false;
      updatePauseLabel();
      // Giro más corto hasta dejar la pieza al frente (ángulo 0).
      var target = -i * step;
      var delta = ((target - rot) % 360 + 540) % 360 - 180;
      if (!transitionsEnabled || Math.abs(delta) < .5) { rot += delta; tween = null; }
      else tween = { from: rot, to: rot + delta, start: performance.now(), dur: 650 };
      cards.forEach(function (c, k) { c.setAttribute('aria-pressed', String(k === i)); });
      hint.hidden = true;
      var id = items[i].getAttribute('data-work');
      fichas.forEach(function (f) {
        var show = f.getAttribute('data-work') === id;
        if (show && f.hidden) {
          f.hidden = false;
          if (transitionsEnabled) { f.classList.remove('is-entering'); void f.offsetWidth; f.classList.add('is-entering'); }
        } else if (!show) f.hidden = true;
      });
      if (opts && opts.focusCard) cards[i].focus({ preventScroll: true });
      var ficha = document.getElementById('ficha-' + id);
      if (ficha && window.matchMedia('(max-width: 999.98px)').matches) {
        ficha.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
      }
      place();
      Clock.wake();
    }

    cards.forEach(function (c, i) { c.addEventListener('click', function () { select(i); }); });
    function current() { return selected < 0 ? frontIndex() : selected; }
    function resume() {
      autoplay = true;
      transitionsEnabled = true;
      tween = null;
      if (selected >= 0) {
        selected = -1;
        cards.forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
        fichas.forEach(function (f) { f.hidden = true; });
        hint.hidden = false;
      }
      updatePauseLabel();
      Clock.wake();
    }
    prevBtn.addEventListener('click', function () { select(current() - 1); });
    nextBtn.addEventListener('click', function () { select(current() + 1); });
    pauseBtn.addEventListener('click', function () {
      if (!autoplay) { resume(); return; }
      autoplay = false;
      updatePauseLabel();
    });
    ring.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); select(current() + 1, { focusCard: true }); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); select(current() - 1, { focusCard: true }); }
    });
    // Mientras el puntero o el foco están en la órbita, deja de girar sola.
    ring.addEventListener('pointerenter', function () { hold++; });
    ring.addEventListener('pointerleave', function () { hold = Math.max(0, hold - 1); Clock.wake(); });
    ring.addEventListener('focusin', function () { hold++; });
    ring.addEventListener('focusout', function () { hold = Math.max(0, hold - 1); Clock.wake(); });

    var scene = {
      resume: resume,
      measure: function () {
        W = ring.clientWidth || 1;
        H = ring.clientHeight || 1;
        var cardW = Math.round(Math.min(W < 560 ? W * .56 : W * .42, 290, H * .62));
        ring.style.setProperty('--card-w', cardW + 'px');
        Rx = Math.min(W * .34, 300);
        Ry = H * .1;
        place();
      },
      tick: function (y, dt) {
        if (tween) {
          var t = clamp((performance.now() - tween.start) / tween.dur, 0, 1);
          rot = lerp(tween.from, tween.to, easeOutCubic(t));
          if (t >= 1) tween = null;
          place();
          return true;
        }
        if (autoplay && hold === 0) {
          rot -= dt * SPEED;
          place();
          return true;
        }
        return false;
      }
    };
    watch(ring, scene);
    return scene;
  }

  /* ------------------------------------------------------------------
     Carrusel de planes · Crece empieza al centro
     ------------------------------------------------------------------ */
  function initPlans() {
    var wrap = document.querySelector('[data-plans]');
    if (!wrap) return;
    var track = wrap.querySelector('[data-plans-track]');
    var cards = $all('.plan', wrap);
    var tabs = $all('[data-plan-go]', wrap);
    var prev = wrap.querySelector('[data-plans-prev]');
    var next = wrap.querySelector('[data-plans-next]');
    var status = wrap.querySelector('[data-plans-status]');
    var switcher = wrap.querySelector('[data-plans-switch]');
    var n = cards.length;
    if (!track || n < 2) return;

    var active = 0;
    cards.forEach(function (c, i) { if (c.getAttribute('data-plan-card') === 'Crece') active = i; });

    function render(announce) {
      cards.forEach(function (card, i) {
        var pos = ((i - active + n + 1) % n) - 1;       // circular: -1, 0, 1
        card.setAttribute('data-pos', String(pos));
        var cta = card.querySelector('.plan__cta');
        if (cta) {
          if (pos === 0) cta.removeAttribute('tabindex'); else cta.setAttribute('tabindex', '-1');
        }
      });
      tabs.forEach(function (t) { t.setAttribute('aria-pressed', String(Number(t.getAttribute('data-plan-go')) === active)); });
      if (announce && status) status.textContent = 'Plan ' + cards[active].getAttribute('data-plan-card') + ', ' + (active + 1) + ' de ' + n + '.';
    }
    function go(i) { active = ((i % n) + n) % n; render(true); }

    root.classList.add('plans-ready');
    switcher.hidden = false;
    prev.hidden = false;
    next.hidden = false;
    render(false);

    tabs.forEach(function (t) { t.addEventListener('click', function () { go(Number(t.getAttribute('data-plan-go'))); }); });
    prev.addEventListener('click', function () { go(active - 1); });
    next.addEventListener('click', function () { go(active + 1); });

    // Clic en una tarjeta lateral: pasa al centro (su CTA no navega todavía).
    var swiped = false;
    cards.forEach(function (card, i) {
      card.addEventListener('click', function (e) {
        if (swiped) { e.preventDefault(); swiped = false; return; }
        if (card.getAttribute('data-pos') !== '0') { e.preventDefault(); go(i); }
      });
    });

    wrap.addEventListener('keydown', function (e) {
      if (e.target.closest('input, select, textarea')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); go(active + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(active - 1); }
    });

    // Deslizar con el dedo.
    var sx = 0, sy = 0, tracking = false;
    track.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      tracking = true; sx = e.clientX; sy = e.clientY;
    });
    track.addEventListener('pointerup', function (e) {
      if (!tracking) return;
      tracking = false;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        swiped = true;
        go(active + (dx < 0 ? 1 : -1));
        window.setTimeout(function () { swiped = false; }, 350);
      }
    });
    track.addEventListener('pointercancel', function () { tracking = false; });
  }

  /* ------------------------------------------------------------------
     Plan seleccionado en el formulario
     - La CTA de cada plan (data-plan="Crece") lo selecciona sin borrar
       lo que ya está escrito.
     - Las CTA generales (data-plan="") limpian la selección.
     ------------------------------------------------------------------ */
  var planUI = null;

  function initPlanSelection() {
    var input = document.querySelector('[data-plan-input]');
    var chip = document.querySelector('[data-plan-chip]');
    var name = document.querySelector('[data-plan-chip-name]');
    var clearBtn = document.querySelector('[data-plan-clear]');
    if (!input || !chip || !name) return;

    function setPlan(value) {
      value = (value || '').trim();
      input.value = value;
      input.disabled = !value;               // sin plan: el campo no se envía
      chip.hidden = !value;
      name.textContent = value;
      if (value && !reduceMotion) { chip.classList.remove('is-updated'); void chip.offsetWidth; chip.classList.add('is-updated'); }
    }
    planUI = { set: setPlan };

    document.addEventListener('click', function (e) {
      var link = e.target.closest('a[data-plan]');
      if (!link || e.defaultPrevented) return;   // el carrusel ya usó este clic para mover el plan
      // Un CTA de plan en una tarjeta lateral solo mueve el carrusel.
      var card = link.closest('.plan');
      if (card && card.getAttribute('data-pos') && card.getAttribute('data-pos') !== '0') return;
      setPlan(link.getAttribute('data-plan'));
    });
    if (clearBtn) clearBtn.addEventListener('click', function () {
      setPlan('');
      var first = document.getElementById('f-nombre');
      if (first) first.focus();
    });
  }

  /* ------------------------------------------------------------------
     Formulario de diagnóstico
     - En growthbrandgt.com envía a la integración existente (Formspree)
       y confirma en la página.
     - En cualquier otro origen (archivo local, vista previa) el envío se
       SIMULA: no sale ninguna solicitud de red.
     - ?simular fuerza la simulación también en el dominio real;
       ?simular=error simula un fallo para revisar el estado de error.
     ------------------------------------------------------------------ */
  var PRODUCTION_HOSTS = ['growthbrandgt.com', 'www.growthbrandgt.com'];
  var WHATSAPP_URL = 'https://wa.link/447jwu';

  var MESSAGES = {
    nombre: { valueMissing: 'Escribí tu nombre.', tooShort: 'Escribí tu nombre completo.' },
    empresa: { valueMissing: 'Escribí el nombre de tu negocio.', tooShort: 'Revisá el nombre del negocio.' },
    telefono: { valueMissing: 'Escribí tu número de WhatsApp.', patternMismatch: 'Revisá el número: usá solo dígitos, espacios o el signo +.' },
    objetivo: { valueMissing: 'Elegí tu objetivo principal.' }
  };

  function initForm() {
    var form = document.getElementById('form-diagnostico');
    if (!form) return;

    var params = new URLSearchParams(window.location.search);
    var simulate = PRODUCTION_HOSTS.indexOf(window.location.hostname) === -1 || params.has('simular');
    var simulateError = params.get('simular') === 'error';

    var notice = document.querySelector('[data-sim-notice]');
    var status = form.querySelector('[data-form-status]');
    var submit = form.querySelector('.form__submit');
    var label = form.querySelector('.form__submit-label');
    var success = document.querySelector('[data-form-success]');
    var successTitle = document.querySelector('[data-success-title]');
    var successText = document.querySelector('[data-success-text]');
    var resetBtn = document.querySelector('[data-form-reset]');
    var phone = document.getElementById('f-telefono');
    var idleLabel = label.textContent;
    var sending = false;
    // Formspree vive en data-endpoint (no en action): sin este script
    // el formulario no puede enviarse a ninguna parte.
    var endpoint = form.getAttribute('data-endpoint');

    if (simulate && notice) notice.hidden = false;
    form.setAttribute('data-mode', simulate ? 'simulacion' : 'real');

    function fieldsToCheck() { return $all('input:not([type="hidden"]), select', form); }
    function errorEl(field) { return form.querySelector('[data-error-for="' + field.id + '"]'); }
    function validatePhone() {
      if (!phone) return;
      var digits = phone.value.replace(/\D/g, '').length;
      var wrongLength = phone.value.trim() !== '' && (digits < 8 || digits > 15);
      phone.setCustomValidity(wrongLength ? 'Escribí un número de WhatsApp de 8 a 15 dígitos.' : '');
    }
    function messageFor(field) {
      var v = field.validity;
      var m = MESSAGES[field.name] || {};
      if (v.valueMissing) return m.valueMissing || 'Completá este campo.';
      if (v.customError) return field.validationMessage;
      if (v.tooShort) return m.tooShort || 'Revisá este dato.';
      if (v.patternMismatch) return m.patternMismatch || 'Revisá este dato.';
      if (v.typeMismatch) return m.typeMismatch || 'Revisá este dato.';
      return 'Revisá este dato.';
    }
    function showError(field) {
      field.setAttribute('aria-invalid', 'true');
      var el = errorEl(field);
      if (el) el.textContent = messageFor(field);
    }
    function clearError(field) {
      field.removeAttribute('aria-invalid');
      var el = errorEl(field);
      if (el) el.textContent = '';
    }

    if (phone) phone.addEventListener('input', validatePhone);
    form.addEventListener('input', function (e) {
      var f = e.target;
      if (f.getAttribute('aria-invalid') === 'true' && f.checkValidity()) clearError(f);
    });
    form.addEventListener('change', function (e) {
      var f = e.target;
      if (f.getAttribute('aria-invalid') === 'true' && f.checkValidity()) clearError(f);
    });
    form.addEventListener('blur', function (e) {
      var f = e.target;
      if (f.matches && f.matches('input[required]') && f.value.trim() !== '' && !f.checkValidity()) showError(f);
    }, true);

    function setSending(on) {
      sending = on;
      submit.disabled = on;
      submit.setAttribute('aria-busy', String(on));
      label.textContent = on ? 'Enviando…' : idleLabel;
    }

    function setStatus(text, isError, withActions) {
      status.classList.toggle('is-error', !!isError);
      status.textContent = text;
      if (!withActions) return;
      var retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'form__retry';
      retry.textContent = 'Reintentar';
      retry.addEventListener('click', function () {
        if (form.requestSubmit) form.requestSubmit(); else submit.click();
      });
      status.appendChild(document.createTextNode(' '));
      status.appendChild(retry);
      status.appendChild(document.createTextNode(' o '));
      var a = document.createElement('a');
      a.href = WHATSAPP_URL;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = 'escribinos por WhatsApp';
      status.appendChild(a);
      status.appendChild(document.createTextNode('.'));
    }

    function showSuccess(isSimulation) {
      successTitle.textContent = isSimulation ? 'Simulación completada.' : 'Recibimos tu solicitud.';
      successText.textContent = isSimulation
        ? 'Esta es la confirmación de la vista previa. El envío real se gestiona desde el sitio publicado.'
        : 'Te escribimos por WhatsApp para coordinar tu diagnóstico con Javier.';
      form.hidden = true;
      if (notice) notice.hidden = true;
      success.hidden = false;
      if (!reduceMotion) { success.classList.remove('is-entering'); void success.offsetWidth; success.classList.add('is-entering'); }
      success.focus({ preventScroll: true });
      success.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (sending) return;                       // evita el doble envío

      $all('input[type="text"], input[type="tel"]', form).forEach(function (f) { f.value = f.value.trim(); });
      validatePhone();
      setStatus('', false);

      var fields = fieldsToCheck();
      var invalid = fields.filter(function (f) { return !f.checkValidity(); });
      fields.forEach(clearError);
      if (invalid.length) {
        invalid.forEach(showError);
        setStatus(invalid.length === 1 ? 'Revisá el campo marcado.' : 'Revisá los ' + invalid.length + ' campos marcados.', true);
        invalid[0].focus();
        return;
      }

      setSending(true);

      if (simulate) {
        // Simulación explícita: sin fetch ni envío del formulario.
        window.setTimeout(function () {
          setSending(false);
          if (simulateError) {
            setStatus('Simulación de error: no pudimos enviar tu solicitud.', true, true);
            submit.focus();
          } else {
            showSuccess(true);
          }
        }, 900);
        return;
      }

      // Envío real con la integración existente (solo en growthbrandgt.com).
      fetch(endpoint, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' }
      }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        setSending(false);
        showSuccess(false);
      }).catch(function () {
        setSending(false);
        setStatus('No pudimos enviar tu solicitud.', true, true);
        submit.focus();
      });
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        form.reset();
        validatePhone();
        if (planUI) planUI.set('');
        fieldsToCheck().forEach(clearError);
        setStatus('', false);
        success.hidden = true;
        form.hidden = false;
        if (simulate && notice) notice.hidden = false;
        var first = form.querySelector('input:not([type="hidden"])');
        if (first) first.focus();
      });
    }

    // Último paso: con el manejador instalado, se habilita el botón.
    if (simulate || endpoint) submit.disabled = false;
  }

  /* ------------------------------------------------------------------
     Arranque del reloj y de las escenas
     ------------------------------------------------------------------ */
  function initMotion() {
    if (!window.requestAnimationFrame) return;
    var flow = sceneFlow();
    var orbit = sceneOrbit();
    // Orden de página, como se refrescan los triggers de ScrollTrigger.
    if (flow) Clock.add(flow);
    if (orbit) Clock.add(orbit);

    var pending = false;
    function remeasure(now) {
      if (now === true) { Clock.measure(); Clock.wake(); return; }
      if (pending) return;
      pending = true;
      window.requestAnimationFrame(function () {
        pending = false;
        Clock.measure();          // lecturas de layout fuera del cuadro de animación
        Clock.wake();
      });
    }

    if (flow) initFlow(flow, remeasure, orbit);
    Clock.measure();
    Clock.wake();

    window.addEventListener('scroll', Clock.wake, { passive: true });
    window.addEventListener('resize', remeasure, { passive: true });
    window.addEventListener('load', remeasure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
    if ('ResizeObserver' in window) {
      var lastH = document.body.offsetHeight;
      new ResizeObserver(function () {
        var h = document.body.offsetHeight;
        if (h !== lastH) { lastH = h; remeasure(); }
      }).observe(document.body);
    }
  }

  function safe(fn) { try { fn(); } catch (err) { if (window.console) console.error(err); } }

  safe(initMenu);
  safe(initCurrentSection);
  safe(initReveal);
  safe(initMotion);
  safe(initPlans);
  safe(initPlanSelection);
  safe(initForm);
})();
