/* Rumbo — escena del hero, grano, revelados y coreografía de scroll.
   Todo el movimiento usa transform/opacity, corre en requestAnimationFrame y
   se detiene fuera de pantalla o con la pestaña oculta. Si algo falla, el
   contenido ya es visible: las clases que ocultan solo se agregan al final. */
(() => {
  "use strict";

  const raiz = document.documentElement;
  raiz.classList.add("js");

  const movimientoReducido = window.matchMedia("(prefers-reduced-motion: reduce)");
  let quieto = movimientoReducido.matches;

  /* ---------- Paleta leída desde CSS (única fuente de color) ---------- */
  const estilo = getComputedStyle(raiz);
  const canal = (nombre) =>
    estilo
      .getPropertyValue(nombre)
      .trim()
      .split(/\s+/)
      .map(Number);
  const PALETA = {
    abismo: canal("--c-abismo"),
    noche: canal("--c-noche"),
    celeste: canal("--c-celeste"),
    porcelana: canal("--c-porcelana"),
    mandarina: canal("--c-mandarina"),
    menta: canal("--c-menta"),
  };
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  /* ---------- Grano: textura generada una vez con colores de la paleta ---------- */
  try {
    const lado = 180;
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = lado;
    const ctx = lienzo.getContext("2d");
    const img = ctx.createImageData(lado, lado);
    const a = PALETA.porcelana;
    const b = PALETA.abismo;
    for (let i = 0; i < img.data.length; i += 4) {
      const claro = Math.random() > 0.5;
      const c = claro ? a : b;
      img.data[i] = c[0];
      img.data[i + 1] = c[1];
      img.data[i + 2] = c[2];
      img.data[i + 3] = Math.random() * (claro ? 70 : 110);
    }
    ctx.putImageData(img, 0, 0);
    raiz.style.setProperty("--grano", `url(${lienzo.toDataURL("image/png")})`);
  } catch (e) {
    /* sin grano: no pasa nada */
  }

  /* ---------- Menú móvil ---------- */
  const botonMenu = document.querySelector("[data-menu]");
  const nav = document.getElementById("navegacion");
  if (botonMenu && nav) {
    const cerrar = () => {
      botonMenu.setAttribute("aria-expanded", "false");
      nav.classList.remove("abierta");
    };
    botonMenu.addEventListener("click", () => {
      const abierto = botonMenu.getAttribute("aria-expanded") === "true";
      botonMenu.setAttribute("aria-expanded", String(!abierto));
      nav.classList.toggle("abierta", !abierto);
    });
    nav.addEventListener("click", (e) => {
      if (e.target.closest("a")) cerrar();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("abierta")) {
        cerrar();
        botonMenu.focus();
      }
    });
  }

  /* ---------- Helpers ---------- */
  const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
  const visible = () => document.visibilityState === "visible";

  function puntoBezier(p0, p1, p2, p3, t) {
    const u = 1 - t;
    const a = u * u * u;
    const b = 3 * u * u * t;
    const c = 3 * u * t * t;
    const d = t * t * t;
    return [
      a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
      a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
    ];
  }

  /* ---------- HERO: escena con paralaje, pulsos y polvo ---------- */
  const hero = document.querySelector("[data-hero]");
  const escena = document.querySelector("[data-escena]");
  const svgEscena = escena && escena.querySelector("svg");
  const polvo = document.querySelector("[data-polvo]");

  const grupos = {};
  if (svgEscena) {
    svgEscena.querySelectorAll("[data-grupo]").forEach((g) => {
      grupos[g.dataset.grupo] = { el: g, prof: parseFloat(g.dataset.prof) || 0, x: 0, y: 0 };
    });
  }
  const fondo = svgEscena && svgEscena.querySelector("[data-capa]:not([data-grupo])");

  // Geometría base de los cables (coordenadas del viewBox)
  const CABLES = [
    {
      el: svgEscena && svgEscena.querySelector('[data-cable="a"]'),
      desde: "ventana",
      hasta: "parlante",
      p: [[150, 312], [260, 340], [300, 470], [228, 508]],
      vel: 0.22,
    },
    {
      el: svgEscena && svgEscena.querySelector('[data-cable="b"]'),
      desde: "ventana",
      hasta: "auris",
      p: [[330, 312], [340, 470], [470, 560], [490, 488]],
      vel: 0.18,
    },
  ].filter((c) => c.el);

  CABLES.forEach((c) => {
    c.trazos = Array.from(c.el.querySelectorAll(":scope > path"));
    c.pulsos = Array.from(c.el.querySelectorAll(".pulso"));
    c.trazos.forEach((t) => t.setAttribute("pathLength", "1"));
  });

  const puntero = { x: 0, y: 0, tx: 0, ty: 0 };
  let heroVisible = true;
  let scrollHero = 0;

  function dibujarCables(t) {
    for (const c of CABLES) {
      const a = grupos[c.desde] || { x: 0, y: 0 };
      const b = grupos[c.hasta] || { x: 0, y: 0 };
      const p0 = [c.p[0][0] + a.x, c.p[0][1] + a.y];
      const p1 = [c.p[1][0] + a.x * 0.7 + b.x * 0.3, c.p[1][1] + a.y * 0.7 + b.y * 0.3];
      const p2 = [c.p[2][0] + a.x * 0.3 + b.x * 0.7, c.p[2][1] + a.y * 0.3 + b.y * 0.7];
      const p3 = [c.p[3][0] + b.x, c.p[3][1] + b.y];
      const d = `M${p0[0].toFixed(1)} ${p0[1].toFixed(1)} C${p1[0].toFixed(1)} ${p1[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)} ${p3[0].toFixed(1)} ${p3[1].toFixed(1)}`;
      for (const trazo of c.trazos) trazo.setAttribute("d", d);
      c.pulsos.forEach((pulso, i) => {
        const fase = (t * c.vel + i / c.pulsos.length) % 1;
        const q = puntoBezier(p0, p1, p2, p3, fase);
        pulso.setAttribute("transform", `translate(${q[0].toFixed(1)} ${q[1].toFixed(1)})`);
        pulso.style.opacity = String(Math.sin(Math.PI * fase) * (encendido ? 1 : 0));
      });
    }
  }

  function moverCapas(t) {
    puntero.x += (puntero.tx - puntero.x) * 0.06;
    puntero.y += (puntero.ty - puntero.y) * 0.06;
    const flote = Math.sin(t * 1.1) * 5;
    for (const nombre in grupos) {
      const g = grupos[nombre];
      const prof = g.prof;
      g.x = puntero.x * 18 * prof;
      g.y = puntero.y * 12 * prof - scrollHero * 90 * prof + (nombre === "ventana" ? flote : 0);
      g.el.setAttribute("transform", `translate(${g.x.toFixed(2)} ${g.y.toFixed(2)})`);
    }
    if (fondo) {
      fondo.setAttribute(
        "transform",
        `translate(${(puntero.x * 6).toFixed(2)} ${(puntero.y * 4 - scrollHero * 20).toFixed(2)})`
      );
    }
  }

  /* polvo y bokeh en canvas */
  const motas = [];
  let ctxPolvo = null;
  let anchoPolvo = 0;
  let altoPolvo = 0;
  function prepararPolvo() {
    if (!polvo) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = polvo.getBoundingClientRect();
    anchoPolvo = r.width;
    altoPolvo = r.height;
    polvo.width = Math.round(r.width * dpr);
    polvo.height = Math.round(r.height * dpr);
    ctxPolvo = polvo.getContext("2d");
    ctxPolvo.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!motas.length) {
      const cantidad = anchoPolvo < 700 ? 36 : 70;
      const colores = [PALETA.porcelana, PALETA.porcelana, PALETA.celeste, PALETA.mandarina, PALETA.menta];
      for (let i = 0; i < cantidad; i++) {
        const bokeh = i % 9 === 0;
        motas.push({
          x: bokeh ? 0.45 + Math.random() * 0.55 : Math.random(),
          y: Math.random(),
          r: bokeh ? 14 + Math.random() * 34 : 0.6 + Math.random() * 1.8,
          a: bokeh ? 0.05 + Math.random() * 0.06 : 0.25 + Math.random() * 0.5,
          vx: (Math.random() - 0.5) * 0.006,
          vy: -0.004 - Math.random() * 0.01,
          f: Math.random() * Math.PI * 2,
          c: colores[(Math.random() * colores.length) | 0],
          bokeh,
          prof: bokeh ? 0.3 : 0.6 + Math.random() * 0.8,
        });
      }
    }
  }

  function dibujarPolvo(t, dt) {
    if (!ctxPolvo) return;
    ctxPolvo.clearRect(0, 0, anchoPolvo, altoPolvo);
    for (const m of motas) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.y < -0.05) {
        m.y = 1.05;
        m.x = Math.random();
      }
      if (m.x < -0.05) m.x = 1.05;
      if (m.x > 1.05) m.x = -0.05;
      const px = m.x * anchoPolvo + puntero.x * 22 * m.prof;
      const py = m.y * altoPolvo + puntero.y * 14 * m.prof;
      const brillo = m.bokeh ? m.a : m.a * (0.55 + 0.45 * Math.sin(t * 1.6 + m.f));
      ctxPolvo.beginPath();
      ctxPolvo.arc(px, py, m.r, 0, Math.PI * 2);
      ctxPolvo.fillStyle = rgba(m.c, brillo);
      ctxPolvo.fill();
      if (m.bokeh) {
        ctxPolvo.lineWidth = 1;
        ctxPolvo.strokeStyle = rgba(m.c, brillo * 1.6);
        ctxPolvo.stroke();
      }
    }
  }

  let encendido = false;
  let ultimo = 0;
  let reloj = 0;
  let bucleHero = 0;

  function cuadroHero(ahora) {
    bucleHero = 0;
    const dt = ultimo ? Math.min(0.05, (ahora - ultimo) / 1000) : 0.016;
    ultimo = ahora;
    reloj += dt;
    moverCapas(reloj);
    dibujarCables(reloj);
    dibujarPolvo(reloj, dt);
    if (debeCorrerHero()) bucleHero = requestAnimationFrame(cuadroHero);
  }

  function debeCorrerHero() {
    return !quieto && heroVisible && visible();
  }

  function arrancarHero() {
    if (!bucleHero && debeCorrerHero()) {
      ultimo = 0;
      bucleHero = requestAnimationFrame(cuadroHero);
    }
    if (hero) hero.classList.toggle("en-pausa", !debeCorrerHero() && !quieto);
  }

  function detenerHero() {
    if (bucleHero) cancelAnimationFrame(bucleHero);
    bucleHero = 0;
    if (hero) hero.classList.toggle("en-pausa", !quieto);
  }

  if (hero && !quieto && window.matchMedia("(pointer: fine)").matches) {
    hero.addEventListener(
      "pointermove",
      (e) => {
        puntero.tx = (e.clientX / window.innerWidth - 0.5) * 2;
        puntero.ty = (e.clientY / window.innerHeight - 0.5) * 2;
      },
      { passive: true }
    );
    hero.addEventListener("pointerleave", () => {
      puntero.tx = 0;
      puntero.ty = 0;
    });
  }

  /* ---------- Coreografía de scroll ---------- */
  const barra = document.querySelector("[data-barra]");
  // por clase: el id cambia según el idioma (#instalar / #install)
  const instalar = document.querySelector("section.instalar");
  const pistaPasos = document.querySelector(".pasos-pista");
  const cierre = document.querySelector("[data-cierre]");
  const pasos = Array.from(document.querySelectorAll(".paso"));
  const enlacesNav = Array.from(document.querySelectorAll('.nav a[href^="#"]'));
  const seccionesNav = enlacesNav
    .map((a) => document.querySelector(a.getAttribute("href")))
    .filter(Boolean);

  function progreso(el, inicio, fin) {
    // 0 cuando el borde superior del elemento está en `inicio` (fracción de
    // la ventana), 1 cuando el borde inferior llega a `fin`.
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const desde = r.top - vh * inicio;
    const total = r.height + vh * (inicio - fin);
    return limitar(-desde / Math.max(1, total), 0, 1);
  }

  /* ---------- Cable de "Cómo funciona" ----------
     Se mide el centro real de cada conector y el cable pasa exactamente por
     ahí, a cualquier ancho. La luz avanza con el scroll y enciende cada
     estación cuando alcanza su conector. */
  const cable = (() => {
    const svg = document.querySelector("[data-cable-svg]");
    const pista = document.querySelector("[data-pista]");
    if (!svg || !pista) return null;
    const q = (s) => svg.querySelector(s);
    const c = {
      svg,
      pista,
      grad: q("[data-cable-grad]"),
      base: ["cc-sombra", "cc-borde", "cc-funda", "cc-brillo"].map((k) => q("." + k)),
      luces: ["cc-aura", "cc-luz", "cc-filamento"].map((k) => q("." + k)),
      sombra: q(".cc-sombra"),
      brillo: q(".cc-brillo"),
      medida: q(".cc-medida"),
      chispas: Array.from(svg.querySelectorAll(".cc-chispa")),
      frente: q(".cc-frente"),
      jacks: Array.from(pista.querySelectorAll(".estacion__jack")),
      estaciones: Array.from(pista.querySelectorAll(".estacion")),
      total: 0,
      prefijos: [],
      muestras: [],
      vertical: false,
      L: 0,
      enVista: false,
      bucle: 0,
      t: 0,
      ultimo: 0,
    };
    return c;
  })();

  function trazarCable() {
    if (!cable) return;
    const pr = cable.pista.getBoundingClientRect();
    const w = pr.width;
    const h = pr.height;
    if (!w || !h) return;
    cable.svg.setAttribute("viewBox", `0 0 ${w.toFixed(1)} ${h.toFixed(1)}`);
    const cs = cable.jacks.map((j) => {
      const r = j.getBoundingClientRect();
      return { x: r.left + r.width / 2 - pr.left, y: r.top + r.height / 2 - pr.top };
    });
    if (cs.length < 2) return;
    const vertical = Math.abs(cs[0].x - cs[cs.length - 1].x) < 4;
    cable.vertical = vertical;
    const f = (n) => n.toFixed(1);
    const tramos = [];
    let inicio;

    if (!vertical) {
      const y = cs[0].y;
      const x0 = -pr.left;
      const x1 = document.documentElement.clientWidth - pr.left;
      inicio = `M${f(x0)} ${f(y)}`;
      let d = cs[0].x - x0;
      tramos.push(`C${f(x0 + d * 0.4)} ${f(y + Math.min(24, d * 0.08))} ${f(cs[0].x - d * 0.35)} ${f(y + Math.min(10, d * 0.03))} ${f(cs[0].x)} ${f(y)}`);
      for (let i = 1; i < cs.length; i++) {
        d = cs[i].x - cs[i - 1].x;
        const comba = Math.min(26, d * 0.07);
        tramos.push(`C${f(cs[i - 1].x + d * 0.33)} ${f(y + comba)} ${f(cs[i].x - d * 0.33)} ${f(y + comba)} ${f(cs[i].x)} ${f(y)}`);
      }
      d = x1 - cs[cs.length - 1].x;
      const ul = cs[cs.length - 1].x;
      tramos.push(`C${f(ul + d * 0.35)} ${f(y + Math.min(10, d * 0.03))} ${f(x1 - d * 0.4)} ${f(y + Math.min(24, d * 0.08))} ${f(x1)} ${f(y)}`);
      cable.grad.setAttribute("x1", f(cs[0].x));
      cable.grad.setAttribute("x2", f(cs[cs.length - 1].x));
      cable.grad.setAttribute("y1", f(y));
      cable.grad.setAttribute("y2", f(y));
      cable.brillo.setAttribute("transform", "translate(0 -3)");
      cable.sombra.setAttribute("transform", "translate(0 8)");
    } else {
      const x = cs[0].x;
      inicio = `M${f(x)} 0`;
      let d = cs[0].y;
      tramos.push(`C${f(x + 6)} ${f(d * 0.4)} ${f(x)} ${f(cs[0].y - d * 0.3)} ${f(x)} ${f(cs[0].y)}`);
      for (let i = 1; i < cs.length; i++) {
        d = cs[i].y - cs[i - 1].y;
        tramos.push(`C${f(x + 9)} ${f(cs[i - 1].y + d * 0.33)} ${f(x + 9)} ${f(cs[i].y - d * 0.33)} ${f(x)} ${f(cs[i].y)}`);
      }
      const yf = h;
      d = yf - cs[cs.length - 1].y;
      tramos.push(`C${f(x)} ${f(cs[cs.length - 1].y + d * 0.4)} ${f(x + 6)} ${f(yf - d * 0.3)} ${f(x)} ${f(yf)}`);
      cable.grad.setAttribute("x1", f(x));
      cable.grad.setAttribute("x2", f(x));
      cable.grad.setAttribute("y1", f(cs[0].y));
      cable.grad.setAttribute("y2", f(cs[cs.length - 1].y));
      cable.brillo.setAttribute("transform", "translate(-3 0)");
      cable.sombra.setAttribute("transform", "translate(5 5)");
    }

    const d = inicio + " " + tramos.join(" ");
    cable.base.concat(cable.luces).forEach((p) => p.setAttribute("d", d));
    cable.medida.setAttribute("d", d);
    cable.total = cable.medida.getTotalLength();
    cable.prefijos = cs.map((_, k) => {
      cable.medida.setAttribute("d", inicio + " " + tramos.slice(0, k + 1).join(" "));
      return cable.medida.getTotalLength();
    });
    cable.medida.setAttribute("d", d);
    // muestras para ubicar la luz en vertical según la altura de la ventana
    cable.muestras = [];
    for (let l = 0; l <= cable.total; l += 6) {
      cable.muestras.push([l, cable.medida.getPointAtLength(l).y]);
    }
    actualizarCable();
  }

  function actualizarCable() {
    if (!cable || !cable.total) return;
    let L;
    if (quieto) {
      L = cable.total;
    } else if (!cable.vertical) {
      L = progreso(cable.pista, 0.85, 0.55) * cable.total;
    } else {
      const pr = cable.pista.getBoundingClientRect();
      const objetivo = window.innerHeight * 0.62 - pr.top;
      L = 0;
      for (const [l, y] of cable.muestras) {
        if (y <= objetivo) L = l;
        else break;
      }
    }
    cable.L = L;
    const dash = `${L.toFixed(1)} ${(cable.total + 100).toFixed(0)}`;
    cable.luces.forEach((p) => p.setAttribute("stroke-dasharray", dash));
    cable.estaciones.forEach((e, k) => {
      e.classList.toggle("encendida", L >= cable.prefijos[k] - 2);
    });
    if (quieto || L <= 1 || L >= cable.total - 1) {
      cable.frente.style.opacity = "0";
    } else {
      const p = cable.medida.getPointAtLength(L);
      cable.frente.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
      cable.frente.style.opacity = "1";
    }
  }

  function cuadroCable(ahora) {
    cable.bucle = 0;
    const dt = cable.ultimo ? Math.min(0.05, (ahora - cable.ultimo) / 1000) : 0.016;
    cable.ultimo = ahora;
    cable.t += dt;
    const L = cable.L;
    cable.chispas.forEach((ch, i) => {
      if (L < 30) {
        ch.style.opacity = "0";
        return;
      }
      const fase = (cable.t * 0.35 + i / cable.chispas.length) % 1;
      const p = cable.medida.getPointAtLength(fase * L);
      ch.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
      ch.style.opacity = String(Math.sin(Math.PI * fase).toFixed(3));
    });
    if (cable.enVista && !quieto && visible()) cable.bucle = requestAnimationFrame(cuadroCable);
  }

  function arrancarCable() {
    if (!cable || cable.bucle || quieto || !cable.enVista || !visible()) return;
    cable.ultimo = 0;
    cable.bucle = requestAnimationFrame(cuadroCable);
  }

  function detenerCable() {
    if (cable && cable.bucle) cancelAnimationFrame(cable.bucle);
    if (cable) cable.bucle = 0;
  }

  if (cable) {
    if ("ResizeObserver" in window) new ResizeObserver(trazarCable).observe(cable.pista);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((en) => {
        cable.enVista = en[0].isIntersecting;
        if (cable.enVista) arrancarCable();
        else detenerCable();
      }).observe(cable.pista);
    }
    document.addEventListener("visibilitychange", () => (visible() ? arrancarCable() : detenerCable()));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(trazarCable);
    window.addEventListener("load", trazarCable);
  }

  let pedidoScroll = 0;
  function alScroll() {
    pedidoScroll = 0;
    const y = window.scrollY;
    if (barra) barra.classList.toggle("es-solida", y > 30);

    if (hero) {
      scrollHero = limitar(y / Math.max(1, hero.offsetHeight), 0, 1);
      if (quieto || !debeCorrerHero()) {
        /* sin bucle: no hace falta mover capas */
      }
    }

    actualizarCable();
    if (quieto) return;

    if (instalar && pistaPasos) {
      const p = progreso(pistaPasos, 0.62, 0.62);
      instalar.style.setProperty("--p", p.toFixed(4));
      pasos.forEach((e) => {
        e.classList.toggle("encendida", p >= parseFloat(e.dataset.umbral || "0"));
      });
    }

    if (cierre) {
      const p = progreso(cierre, 0.95, 0.75);
      cierre.style.setProperty("--p", limitar(p * 1.5, 0, 1).toFixed(4));
    }

    // sección activa en la navegación
    let actual = null;
    for (const s of seccionesNav) {
      const r = s.getBoundingClientRect();
      if (r.top <= window.innerHeight * 0.4 && r.bottom > window.innerHeight * 0.4) actual = s;
    }
    enlacesNav.forEach((a) => {
      if (actual && a.getAttribute("href") === "#" + actual.id) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
  }

  function pedirScroll() {
    if (!pedidoScroll) pedidoScroll = requestAnimationFrame(alScroll);
  }

  window.addEventListener("scroll", pedirScroll, { passive: true });
  window.addEventListener("resize", () => {
    prepararPolvo();
    pedirScroll();
  });

  /* ---------- Revelados ---------- */
  function prepararRevelados() {
    const elementos = Array.from(document.querySelectorAll("[data-revelar]"));
    if (quieto || !("IntersectionObserver" in window)) return;

    // escalonado dentro de cada grupo
    const porPadre = new Map();
    elementos.forEach((el) => {
      const padre = el.parentElement;
      const n = porPadre.get(padre) || 0;
      porPadre.set(padre, n + 1);
      el.style.setProperty("--retraso", `${Math.min(n, 5) * 0.09}s`);
    });

    const io = new IntersectionObserver(
      (entradas) => {
        entradas.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add("visto");
            io.unobserve(en.target);
          }
        });
      },
      { rootMargin: "0px 0px -4% 0px", threshold: 0 }
    );
    elementos.forEach((el) => io.observe(el));
    raiz.classList.add("anim-listo");

    // red de seguridad: si por algo el observador no dispara, mostrar todo
    window.setTimeout(() => {
      elementos.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) el.classList.add("visto");
      });
    }, 2500);
  }

  /* ---------- Arranque ---------- */
  function iniciar() {
    if (svgEscena) {
      if (!quieto) {
        prepararPolvo();
        if ("IntersectionObserver" in window && hero) {
          new IntersectionObserver((entradas) => {
            heroVisible = entradas[0].isIntersecting;
            if (heroVisible) arrancarHero();
            else detenerHero();
          }).observe(hero);
        }
        document.addEventListener("visibilitychange", () => {
          if (visible()) arrancarHero();
          else detenerHero();
        });
      }
    }

    prepararRevelados();
    trazarCable();
    alScroll();

    if (!quieto) {
      // encender cables después del primer cuadro (dibujado)
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (hero) hero.classList.add("encendida");
          window.setTimeout(() => {
            encendido = true;
          }, 1500);
        });
      });
      arrancarHero();
    } else {
      encendido = true;
      if (hero) hero.classList.add("encendida");
    }
  }

  movimientoReducido.addEventListener &&
    movimientoReducido.addEventListener("change", (e) => {
      quieto = e.matches;
      if (quieto) {
        detenerHero();
        raiz.classList.remove("anim-listo");
        [instalar, cierre].forEach((s) => s && s.style.removeProperty("--p"));
        pasos.forEach((el) => el.classList.add("encendida"));
        detenerCable();
        actualizarCable();
        if (hero) hero.classList.remove("en-pausa");
      } else {
        prepararPolvo();
        arrancarHero();
        arrancarCable();
        alScroll();
      }
    });

  iniciar();
})();
