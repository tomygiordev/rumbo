/* Rumbo — simulador interactivo y botón de copiar.
   Es una simulación visual: no usa APIs de audio ni reproduce sonido.
   Los textos salen en el idioma del <html lang> (es por defecto, en). */
(() => {
  "use strict";

  const EN = (document.documentElement.lang || "").slice(0, 2) === "en";
  const t = (es, en) => (EN ? en : es);

  const DEVICES = [
    { id: "default", label: t("Predeterminado del sistema", "System default"), routed: false },
    { id: "speakers", label: t("Parlantes de escritorio", "Desktop speakers"), routed: true },
    { id: "headphones", label: t("Auriculares USB", "USB headphones"), routed: true },
  ];

  const state = {
    activeTabId: "video",
    showPermissionBox: false,
    tabs: [
      { id: "video", title: t("Video en vivo", "Live video"), deviceId: "speakers", tono: "mandarina" },
      { id: "call", title: t("Llamada o música", "Call or music"), deviceId: "headphones", tono: "menta" },
    ],
  };

  const $ = (id) => document.getElementById(id);
  const tabTitleEl = $("tab-title");
  const routeStatusEl = $("route-status");
  const deviceListEl = $("device-list");
  const otherSectionEl = $("other-tabs-section");
  const otherListEl = $("other-tabs-list");
  const permissionBoxEl = $("permission-box");
  const permissionBtnEl = $("permission-btn");
  const shortcutHintEl = $("shortcut-hint");
  const extBadgeEl = $("sim-ext-badge");
  const cycleBtnEl = $("sim-cycle-btn");
  const permToggleEl = $("sim-perm-toggle");
  const liveRegionEl = $("demo-live");

  const demoEl = document.querySelector("[data-demo]");
  const lienzoEl = document.querySelector("[data-lienzo]");
  const cablesSvg = document.querySelector("[data-cables]");
  const simTabBtns = Array.from(document.querySelectorAll("[data-sim-tab]"));
  const fichaBtns = Array.from(document.querySelectorAll("[data-fuente]"));
  const equipoBtns = Array.from(document.querySelectorAll("[data-equipo]"));

  if (!deviceListEl || !lienzoEl || !cablesSvg) return;

  const quietoMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
  let quieto = quietoMQ.matches;

  const getDevice = (id) => DEVICES.find((d) => d.id === id) || DEVICES[0];
  const getTab = (id) => state.tabs.find((t) => t.id === id) || state.tabs[0];

  function announce(message) {
    if (!liveRegionEl) return;
    liveRegionEl.textContent = "";
    window.requestAnimationFrame(() => {
      liveRegionEl.textContent = message;
    });
  }

  /* ---------- Réplica del menú (misma estructura que extension/popup.html) ---------- */
  function renderPopup() {
    const currentTab = getTab(state.activeTabId);
    const currentDevice = getDevice(currentTab.deviceId);

    tabTitleEl.textContent = currentTab.title;
    routeStatusEl.hidden = !currentDevice.routed;
    routeStatusEl.textContent = currentDevice.routed ? t("Personalizado", "Custom") : "";
    extBadgeEl.hidden = !currentDevice.routed;

    permissionBoxEl.hidden = !state.showPermissionBox;
    permToggleEl.setAttribute("aria-pressed", state.showPermissionBox ? "true" : "false");

    const fragment = document.createDocumentFragment();
    DEVICES.forEach((device) => {
      const isSelected = device.id === currentTab.deviceId;
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "device-btn" + (isSelected ? " is-active" : "");
      btn.dataset.deviceId = device.id;
      btn.setAttribute("aria-pressed", isSelected ? "true" : "false");
      btn.title = device.label;

      const radio = document.createElement("span");
      radio.className = "device-radio";
      radio.setAttribute("aria-hidden", "true");

      const label = document.createElement("span");
      label.className = "device-label";
      label.textContent = device.label;

      btn.append(radio, label);
      if (isSelected) {
        const tag = document.createElement("span");
        tag.className = "device-tag";
        tag.textContent = t("Activo", "Active");
        btn.append(tag);
      }
      btn.addEventListener("click", () => selectDeviceForActiveTab(device.id, true));
      li.appendChild(btn);
      fragment.appendChild(li);
    });
    deviceListEl.replaceChildren(fragment);

    const others = state.tabs.filter(
      (tab) => tab.id !== currentTab.id && getDevice(tab.deviceId).routed
    );
    const otherFragment = document.createDocumentFragment();
    others.forEach((tab) => {
      const dev = getDevice(tab.deviceId);
      const li = document.createElement("li");
      li.className = "routed-item";
      const meta = document.createElement("div");
      meta.className = "routed-meta";
      const title = document.createElement("span");
      title.className = "routed-title";
      title.textContent = tab.title;
      const deviceSpan = document.createElement("span");
      deviceSpan.className = "routed-device";
      deviceSpan.textContent = dev.label;
      meta.append(title, deviceSpan);
      const releaseBtn = document.createElement("button");
      releaseBtn.type = "button";
      releaseBtn.className = "btn btn-release";
      releaseBtn.textContent = t("Liberar", "Release");
      releaseBtn.setAttribute("aria-label", t(`Liberar salida de ${tab.title}`, `Release output of ${tab.title}`));
      releaseBtn.addEventListener("click", () => releaseTab(tab.id));
      li.append(meta, releaseBtn);
      otherFragment.appendChild(li);
    });
    otherListEl.replaceChildren(otherFragment);
    otherSectionEl.hidden = others.length === 0;
  }

  /* ---------- Pestañas, fichas y dispositivos ---------- */
  function renderControles() {
    const actual = getTab(state.activeTabId);
    simTabBtns.forEach((btn) => {
      const tab = getTab(btn.dataset.simTab);
      const esActual = tab.id === state.activeTabId;
      btn.classList.toggle("is-current", esActual);
      btn.setAttribute("aria-pressed", esActual ? "true" : "false");
      const pill = btn.querySelector("[data-tab-pill]");
      if (pill) pill.hidden = !getDevice(tab.deviceId).routed;
    });

    fichaBtns.forEach((btn) => {
      const tab = getTab(btn.dataset.fuente);
      const esActual = tab.id === state.activeTabId;
      btn.setAttribute("aria-pressed", esActual ? "true" : "false");
      btn.setAttribute(
        "aria-label",
        t(
          `${tab.title}: suena en ${getDevice(tab.deviceId).label}. Seleccionar esta pestaña.`,
          `${tab.title}: plays on ${getDevice(tab.deviceId).label}. Select this tab.`
        )
      );
    });

    equipoBtns.forEach((btn) => {
      const id = btn.dataset.equipo;
      const dev = getDevice(id);
      const recibe = state.tabs.filter((t) => t.deviceId === id);
      btn.classList.toggle("recibe", recibe.length > 0);
      btn.classList.toggle("recibe-video", recibe.some((t) => t.id === "video"));
      btn.classList.toggle("recibe-call", recibe.some((t) => t.id === "call"));
      const esDelActual = actual.deviceId === id;
      btn.setAttribute("aria-pressed", esDelActual ? "true" : "false");
      btn.setAttribute("aria-label", t(`Mandar ${actual.title} a ${dev.label}`, `Send ${actual.title} to ${dev.label}`));
    });
  }

  /* ---------- Escenario: posiciones en dos disposiciones ---------- */
  const DISPOSICIONES = {
    ancha: {
      W: 640,
      H: 480,
      iconFrac: 0.56,
      fichaW: 168,
      equipoW: 172,
      icono: 96,
      fuentes: { video: [104, 150], call: [104, 330] },
      equipos: { speakers: [500, 84], headphones: [500, 238], default: [500, 392] },
      curva: (s, e) => [[s[0] + 150, s[1]], [e[0] - 170, e[1]]],
    },
    angosta: {
      W: 360,
      H: 520,
      iconFrac: 0.68,
      fichaW: 158,
      equipoW: 118,
      icono: 80,
      fuentes: { video: [94, 56], call: [266, 120] },
      equipos: { speakers: [60, 372], headphones: [180, 372], default: [300, 372] },
      curva: (s, e) => [[s[0], s[1] + 150], [e[0], e[1] - 160]],
    },
  };
  let disp = DISPOSICIONES.ancha;
  let nombreDisp = "";

  const SVGNS = "http://www.w3.org/2000/svg";
  const cables = {};

  function crearCable(tab) {
    const g = document.createElementNS(SVGNS, "g");
    const trazos = ["cable__aura", "cable__cuerpo", "cable__nucleo"].map((clase) => {
      const p = document.createElementNS(SVGNS, "path");
      p.setAttribute("class", clase);
      g.appendChild(p);
      return p;
    });
    const pulsosG = document.createElementNS(SVGNS, "g");
    const pulsos = [0, 1, 2].map(() => {
      const pg = document.createElementNS(SVGNS, "g");
      pg.setAttribute("class", "pulso");
      const halo = document.createElementNS(SVGNS, "circle");
      halo.setAttribute("r", "10");
      const nucleo = document.createElementNS(SVGNS, "circle");
      nucleo.setAttribute("r", "3.2");
      pg.append(halo, nucleo);
      pulsosG.appendChild(pg);
      return pg;
    });
    g.appendChild(pulsosG);
    cablesSvg.appendChild(g);
    cables[tab.id] = { g, trazos, pulsos, fin: null, objetivo: null };
  }

  state.tabs.forEach(crearCable);

  function puntoEquipo(deviceId, tabId) {
    const base = disp.equipos[deviceId];
    const compartido = state.tabs.filter((t) => t.deviceId === deviceId).length > 1;
    const desvio = compartido ? (tabId === "video" ? -10 : 10) : 0;
    return disp === DISPOSICIONES.ancha
      ? [base[0] - disp.icono * 0.2, base[1] + desvio]
      : [base[0] + desvio, base[1] - disp.icono * 0.15];
  }

  function aplicarDisposicion() {
    const ancho = lienzoEl.clientWidth;
    const nuevo = ancho < 520 ? "angosta" : "ancha";
    if (nuevo === nombreDisp) return;
    nombreDisp = nuevo;
    disp = DISPOSICIONES[nuevo];
    lienzoEl.style.aspectRatio = `${disp.W} / ${disp.H}`;
    lienzoEl.dataset.disp = nuevo;
    lienzoEl.style.setProperty("--icono-frac", `${disp.iconFrac * 100}%`);
    cablesSvg.setAttribute("viewBox", `0 0 ${disp.W} ${disp.H}`);

    fichaBtns.forEach((btn) => {
      const [x, y] = disp.fuentes[btn.dataset.fuente];
      btn.style.left = `${(x / disp.W) * 100}%`;
      btn.style.top = `${(y / disp.H) * 100}%`;
      btn.style.width = `${(disp.fichaW / disp.W) * 100}%`;
    });

    equipoBtns.forEach((btn) => {
      const [x, y] = disp.equipos[btn.dataset.equipo];
      const w = disp.equipoW;
      // el centro del ícono cae en (x, y)
      btn.style.left = `${((x - w / 2) / disp.W) * 100}%`;
      btn.style.top = `${((y - disp.icono / 2) / disp.H) * 100}%`;
      btn.style.width = `${(w / disp.W) * 100}%`;
    });

    // saltar cables a su lugar en la nueva disposición
    state.tabs.forEach((tab) => {
      const c = cables[tab.id];
      c.objetivo = puntoEquipo(tab.deviceId, tab.id);
      c.fin = c.objetivo.slice();
    });
    dibujar(reloj);
  }

  let reloj = 0;

  function dibujar(t) {
    state.tabs.forEach((tab) => {
      const c = cables[tab.id];
      if (!c.fin) return;
      const s = disp.fuentes[tab.id];
      const e = c.fin;
      const [c1, c2] = disp.curva(s, e);
      const d = `M${s[0]} ${s[1]} C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${e[0].toFixed(1)} ${e[1].toFixed(1)}`;
      c.trazos.forEach((p) => p.setAttribute("d", d));

      const libre = !getDevice(tab.deviceId).routed;
      c.g.setAttribute(
        "class",
        "cable " +
          (libre ? "cable--libre" : `cable--${tab.tono}`) +
          (tab.id !== state.activeTabId ? " cable--atenuado" : "")
      );

      const vel = libre ? 0.12 : 0.32;
      c.pulsos.forEach((pulso, i) => {
        if (quieto) {
          pulso.style.opacity = "0";
          return;
        }
        const fase = (t * vel + i / c.pulsos.length) % 1;
        const u = 1 - fase;
        const x = u * u * u * s[0] + 3 * u * u * fase * c1[0] + 3 * u * fase * fase * c2[0] + fase * fase * fase * e[0];
        const y = u * u * u * s[1] + 3 * u * u * fase * c1[1] + 3 * u * fase * fase * c2[1] + fase * fase * fase * e[1];
        pulso.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        pulso.style.opacity = String(Math.sin(Math.PI * fase));
      });
    });
  }

  /* ---------- Bucle del escenario: solo con la sección visible ---------- */
  let enVista = false;
  let bucle = 0;
  let ultimo = 0;

  function cuadro(ahora) {
    bucle = 0;
    const dt = ultimo ? Math.min(0.05, (ahora - ultimo) / 1000) : 0.016;
    ultimo = ahora;
    reloj += dt;
    const k = 1 - Math.exp(-dt / 0.11);
    state.tabs.forEach((tab) => {
      const c = cables[tab.id];
      if (!c.fin || !c.objetivo) return;
      c.fin[0] += (c.objetivo[0] - c.fin[0]) * k;
      c.fin[1] += (c.objetivo[1] - c.fin[1]) * k;
    });
    dibujar(reloj);
    if (corre()) bucle = requestAnimationFrame(cuadro);
  }

  const corre = () => enVista && !quieto && document.visibilityState === "visible";

  function arrancar() {
    if (demoEl) demoEl.classList.toggle("en-pausa", !corre() && !quieto);
    if (!bucle && corre()) {
      ultimo = 0;
      bucle = requestAnimationFrame(cuadro);
    }
  }

  function detener() {
    if (bucle) cancelAnimationFrame(bucle);
    bucle = 0;
    if (demoEl) demoEl.classList.toggle("en-pausa", !quieto);
  }

  function renderAll() {
    renderPopup();
    renderControles();
    state.tabs.forEach((tab) => {
      const c = cables[tab.id];
      c.objetivo = puntoEquipo(tab.deviceId, tab.id);
      if (!c.fin || quieto || !corre()) c.fin = c.objetivo.slice();
    });
    dibujar(reloj);
    arrancar();
  }

  /* ---------- Acciones ---------- */
  function setActiveTab(tabId) {
    if (state.activeTabId === tabId) return;
    state.activeTabId = tabId;
    const tab = getTab(tabId);
    renderAll();
    announce(
      t(
        `Pestaña seleccionada: ${tab.title}. Salida actual: ${getDevice(tab.deviceId).label}.`,
        `Selected tab: ${tab.title}. Current output: ${getDevice(tab.deviceId).label}.`
      )
    );
  }

  function selectDeviceForActiveTab(deviceId, desdeMenu) {
    const tab = getTab(state.activeTabId);
    tab.deviceId = deviceId;
    const dev = getDevice(deviceId);
    renderAll();
    if (desdeMenu) {
      const activeBtn = deviceListEl.querySelector(`[data-device-id="${deviceId}"]`);
      if (activeBtn) activeBtn.focus({ preventScroll: true });
    }
    announce(
      dev.routed
        ? t(`${tab.title} ahora suena en ${dev.label}.`, `${tab.title} now plays on ${dev.label}.`)
        : t(`${tab.title} liberada: vuelve a ${dev.label}.`, `${tab.title} released: back to ${dev.label}.`)
    );
  }

  function releaseTab(tabId) {
    const tab = getTab(tabId);
    tab.deviceId = "default";
    renderAll();
    const currentActiveBtn = deviceListEl.querySelector(".device-btn.is-active");
    if (currentActiveBtn) currentActiveBtn.focus({ preventScroll: true });
    announce(t(`${tab.title} liberada: vuelve a ${DEVICES[0].label}.`, `${tab.title} released: back to ${DEVICES[0].label}.`));
  }

  let timerAtajo = 0;
  function cycleActiveTabDevice() {
    const tab = getTab(state.activeTabId);
    const idx = DEVICES.findIndex((d) => d.id === tab.deviceId);
    const next = DEVICES[(idx + 1) % DEVICES.length];
    tab.deviceId = next.id;
    renderAll();
    if (shortcutHintEl) shortcutHintEl.classList.add("is-pulsed");
    if (cycleBtnEl) cycleBtnEl.classList.add("destello");
    window.clearTimeout(timerAtajo);
    timerAtajo = window.setTimeout(() => {
      if (shortcutHintEl) shortcutHintEl.classList.remove("is-pulsed");
      if (cycleBtnEl) cycleBtnEl.classList.remove("destello");
    }, 700);
    announce(t(`Atajo Alt+Shift+A: ${tab.title} cambió a ${next.label}.`, `Alt+Shift+A shortcut: ${tab.title} switched to ${next.label}.`));
  }

  simTabBtns.forEach((btn) => btn.addEventListener("click", () => setActiveTab(btn.dataset.simTab)));
  fichaBtns.forEach((btn) => btn.addEventListener("click", () => setActiveTab(btn.dataset.fuente)));
  equipoBtns.forEach((btn) =>
    btn.addEventListener("click", () => selectDeviceForActiveTab(btn.dataset.equipo, false))
  );

  if (cycleBtnEl) cycleBtnEl.addEventListener("click", cycleActiveTabDevice);

  if (permToggleEl) {
    permToggleEl.addEventListener("click", () => {
      state.showPermissionBox = !state.showPermissionBox;
      renderPopup();
      announce(
        state.showPermissionBox
          ? t("Mostrando el aviso de permiso único en la simulación.", "Showing the one-time permission notice in the simulation.")
          : t("Aviso de permiso oculto.", "Permission notice hidden.")
      );
    });
  }

  if (permissionBtnEl) {
    permissionBtnEl.addEventListener("click", () => {
      state.showPermissionBox = false;
      renderPopup();
      const activeBtn = deviceListEl.querySelector(".device-btn.is-active");
      if (activeBtn) activeBtn.focus({ preventScroll: true });
      announce(t("Permiso simulado habilitado. Dispositivos visibles.", "Simulated permission granted. Devices visible."));
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && event.code === "KeyA") {
      event.preventDefault();
      cycleActiveTabDevice();
    }
  });

  if ("ResizeObserver" in window) {
    new ResizeObserver(() => aplicarDisposicion()).observe(lienzoEl);
  } else {
    window.addEventListener("resize", aplicarDisposicion);
  }

  if ("IntersectionObserver" in window && demoEl) {
    new IntersectionObserver((entradas) => {
      enVista = entradas[0].isIntersecting;
      if (enVista) arrancar();
      else detener();
    }).observe(demoEl);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") arrancar();
    else detener();
  });

  if (quietoMQ.addEventListener) {
    quietoMQ.addEventListener("change", (e) => {
      quieto = e.matches;
      if (quieto) detener();
      renderAll();
    });
  }

  aplicarDisposicion();
  renderAll();

})();

/* ---------- Página de extensiones según el navegador + copiar ---------- */
(() => {
  "use strict";

  const EN = (document.documentElement.lang || "").slice(0, 2) === "en";
  const t = (es, en) => (EN ? en : es);

  const NAVEGADORES = {
    chrome: { nombre: "Chrome", dir: "chrome://extensions" },
    edge: { nombre: "Edge", dir: "edge://extensions" },
    brave: { nombre: "Brave", dir: "brave://extensions" },
    opera: { nombre: "Opera", dir: "opera://extensions" },
    vivaldi: { nombre: "Vivaldi", dir: "vivaldi://extensions" },
  };

  const copyBtn = document.getElementById("copy-url-btn");
  const copyLabel = document.getElementById("copy-btn-label");
  const copyStatus = document.getElementById("copy-status");
  const extUrlEl = document.getElementById("ext-url");
  const detectadoEl = document.querySelector("[data-detectado]");
  const atajosEls = Array.from(document.querySelectorAll("[data-dir-atajos]"));
  const radios = Array.from(document.querySelectorAll('input[name="navegador"]'));
  let actual = "chrome";
  let copyResetTimer = 0;

  // Detección conservadora: solo cuando la señal es clara. Vivaldi se
  // presenta como Chrome, así que no se puede distinguir con seguridad.
  function detectar() {
    try {
      const ua = navigator.userAgent || "";
      const marcas = ((navigator.userAgentData && navigator.userAgentData.brands) || []).map((b) => b.brand);
      if (navigator.brave || marcas.includes("Brave")) return "brave";
      if (/Edg\//.test(ua) || marcas.includes("Microsoft Edge")) return "edge";
      if (/OPR\//.test(ua) || marcas.includes("Opera")) return "opera";
      if (/Vivaldi\//.test(ua)) return "vivaldi";
    } catch (e) {
      /* sin detección */
    }
    return null;
  }

  function elegir(id) {
    if (!NAVEGADORES[id]) id = "chrome";
    actual = id;
    const nav = NAVEGADORES[id];
    if (extUrlEl) extUrlEl.textContent = nav.dir;
    atajosEls.forEach((el) => (el.textContent = nav.dir + "/shortcuts"));
    radios.forEach((r) => (r.checked = r.value === id));
    if (copyStatus) copyStatus.textContent = "";
  }

  radios.forEach((r) => r.addEventListener("change", () => r.checked && elegir(r.value)));

  const detectado = detectar();
  elegir(detectado || "chrome");
  if (detectado && detectadoEl) {
    detectadoEl.textContent = t(
      `Elegimos ${NAVEGADORES[detectado].nombre} porque parece ser el navegador que estás usando.`,
      `We picked ${NAVEGADORES[detectado].nombre} because it looks like the browser you are using.`
    );
    detectadoEl.hidden = false;
  }

  async function copiarDireccion() {
    const nav = NAVEGADORES[actual];
    let copied = false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(nav.dir);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (!copied) {
      const temp = document.createElement("textarea");
      temp.value = nav.dir;
      temp.setAttribute("readonly", "");
      temp.style.position = "fixed";
      temp.style.opacity = "0";
      document.body.appendChild(temp);
      temp.select();
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      document.body.removeChild(temp);
    }

    window.clearTimeout(copyResetTimer);
    if (copied) {
      if (copyLabel) copyLabel.textContent = t("Copiada", "Copied");
      copyBtn.classList.add("copiado");
      if (copyStatus) {
        copyStatus.textContent = t(
          `Dirección copiada. Pegala en la barra de direcciones de ${nav.nombre}.`,
          `Address copied. Paste it into the ${nav.nombre} address bar.`
        );
      }
    } else if (extUrlEl) {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(extUrlEl);
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      if (copyStatus) copyStatus.textContent = t("Texto seleccionado: apretá Ctrl+C para copiarlo.", "Text selected: press Ctrl+C to copy it.");
    }
    copyResetTimer = window.setTimeout(() => {
      if (copyLabel) copyLabel.textContent = t("Copiar dirección", "Copy address");
      copyBtn.classList.remove("copiado");
    }, 2400);
  }

  if (copyBtn) copyBtn.addEventListener("click", copiarDireccion);
})();
