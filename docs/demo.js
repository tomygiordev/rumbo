(() => {
  const DEVICES = [
    { id: "default", label: "Predeterminado del sistema", routed: false },
    { id: "speakers", label: "Parlantes de escritorio", routed: true },
    { id: "headphones", label: "Auriculares USB", routed: true },
  ];

  const state = {
    activeTabId: "video",
    showPermissionBox: false,
    tabs: [
      { id: "video", title: "Video en vivo", deviceId: "speakers" },
      { id: "call", title: "Llamada o música", deviceId: "headphones" },
    ],
  };

  const tabTitleEl = document.getElementById("tab-title");
  const routeStatusEl = document.getElementById("route-status");
  const deviceListEl = document.getElementById("device-list");
  const otherSectionEl = document.getElementById("other-tabs-section");
  const otherListEl = document.getElementById("other-tabs-list");
  const permissionBoxEl = document.getElementById("permission-box");
  const permissionBtnEl = document.getElementById("permission-btn");
  const shortcutHintEl = document.getElementById("shortcut-hint");
  const extBadgeEl = document.getElementById("sim-ext-badge");
  const cycleBtnEl = document.getElementById("sim-cycle-btn");
  const permToggleEl = document.getElementById("sim-perm-toggle");
  const routingBoardEl = document.getElementById("routing-board");
  const routingSvgEl = document.getElementById("routing-svg");
  const liveRegionEl = document.getElementById("demo-live");

  const simTabBtns = Array.from(document.querySelectorAll("[data-sim-tab]"));
  const sourceCards = Array.from(
    document.querySelectorAll("[data-source-card]")
  );

  function getDevice(deviceId) {
    return DEVICES.find((d) => d.id === deviceId) || DEVICES[0];
  }

  function getTab(tabId) {
    return state.tabs.find((t) => t.id === tabId) || state.tabs[0];
  }

  function announce(message) {
    if (!liveRegionEl) return;
    liveRegionEl.textContent = "";
    window.requestAnimationFrame(() => {
      liveRegionEl.textContent = message;
    });
  }

  function renderPopup() {
    const currentTab = getTab(state.activeTabId);
    const currentDevice = getDevice(currentTab.deviceId);

    tabTitleEl.textContent = currentTab.title;
    routeStatusEl.hidden = !currentDevice.routed;
    routeStatusEl.textContent = currentDevice.routed ? "Personalizado" : "";
    extBadgeEl.hidden = !currentDevice.routed;

    permissionBoxEl.hidden = !state.showPermissionBox;
    permToggleEl.setAttribute(
      "aria-pressed",
      state.showPermissionBox ? "true" : "false"
    );

    deviceListEl.textContent = "";
    DEVICES.forEach((device) => {
      const isSelected = device.id === currentTab.deviceId;
      const li = document.createElement("li");

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "device-btn" + (isSelected ? " is-active" : "");
      btn.dataset.deviceId = device.id;
      btn.setAttribute("aria-pressed", isSelected ? "true" : "false");

      const radio = document.createElement("span");
      radio.className = "device-radio";
      radio.setAttribute("aria-hidden", "true");

      const label = document.createElement("span");
      label.className = "device-label";
      label.textContent = device.label;

      const tag = document.createElement("span");
      tag.className = "device-tag";
      tag.textContent = isSelected ? "Activo" : "";

      btn.append(radio, label, tag);
      btn.addEventListener("click", () => {
        selectDeviceForActiveTab(device.id);
      });

      li.appendChild(btn);
      deviceListEl.appendChild(li);
    });

    const otherRoutedTabs = state.tabs.filter(
      (tab) => tab.id !== currentTab.id && getDevice(tab.deviceId).routed
    );

    otherListEl.textContent = "";
    if (otherRoutedTabs.length === 0) {
      otherSectionEl.hidden = true;
    } else {
      otherSectionEl.hidden = false;
      otherRoutedTabs.forEach((tab) => {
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
        releaseBtn.textContent = "Liberar";
        releaseBtn.setAttribute("aria-label", `Liberar ${tab.title}`);
        releaseBtn.addEventListener("click", () => {
          releaseTab(tab.id, true);
        });

        li.append(meta, releaseBtn);
        otherListEl.appendChild(li);
      });
    }
  }

  function renderBrowserAndNodes() {
    simTabBtns.forEach((btn) => {
      const tab = getTab(btn.dataset.simTab);
      const isCurrent = tab.id === state.activeTabId;
      const isRouted = getDevice(tab.deviceId).routed;

      btn.classList.toggle("is-current", isCurrent);
      btn.setAttribute("aria-pressed", isCurrent ? "true" : "false");

      const pill = btn.querySelector("[data-tab-pill]");
      if (pill) {
        pill.hidden = !isRouted;
      }
    });

    sourceCards.forEach((card) => {
      const tab = getTab(card.dataset.sourceCard);
      const dev = getDevice(tab.deviceId);
      const isCurrent = tab.id === state.activeTabId;

      card.classList.toggle("is-selected", isCurrent);
      card.classList.toggle("is-routed-source", dev.routed);
      card.setAttribute("aria-pressed", isCurrent ? "true" : "false");

      const badge = card.querySelector("[data-source-badge]");
      if (badge) {
        badge.hidden = !dev.routed;
      }

      const routeText = card.querySelector("[data-source-route]");
      if (routeText) {
        routeText.textContent = `→ ${dev.label}`;
      }
    });

    DEVICES.forEach((device) => {
      const sinkCard = document.querySelector(
        `[data-sink-card="${device.id}"]`
      );
      const sinkList = document.querySelector(
        `[data-sink-list="${device.id}"]`
      );
      if (!sinkCard || !sinkList) return;

      const matchingTabs = state.tabs.filter((t) => t.deviceId === device.id);
      sinkCard.classList.toggle("is-active-sink", matchingTabs.length > 0);

      sinkList.textContent = "";
      if (matchingTabs.length === 0) {
        const empty = document.createElement("span");
        empty.className = "sink-empty";
        empty.textContent = "Sin pestañas acá";
        sinkList.appendChild(empty);
      } else {
        matchingTabs.forEach((tab) => {
          const chip = document.createElement("span");
          chip.className = "assigned-chip";
          chip.textContent = tab.title;
          sinkList.appendChild(chip);
        });
      }
    });
  }

  function drawCables() {
    if (!routingBoardEl || !routingSvgEl) return;

    const boardRect = routingBoardEl.getBoundingClientRect();
    if (boardRect.width === 0 || boardRect.height === 0) return;

    routingSvgEl.setAttribute(
      "viewBox",
      `0 0 ${boardRect.width} ${boardRect.height}`
    );
    routingSvgEl.textContent = "";

    const countsByDevice = {};
    state.tabs.forEach((t) => {
      countsByDevice[t.deviceId] = (countsByDevice[t.deviceId] || 0) + 1;
    });
    const seenByDevice = {};

    state.tabs.forEach((tab) => {
      const outPort = routingBoardEl.querySelector(
        `[data-port-out="${tab.id}"]`
      );
      const inPort = routingBoardEl.querySelector(
        `[data-port-in="${tab.deviceId}"]`
      );
      if (!outPort || !inPort) return;

      const outRect = outPort.getBoundingClientRect();
      const inRect = inPort.getBoundingClientRect();

      if (outRect.width === 0 || inRect.left <= outRect.right + 12) {
        return;
      }

      const indexInSink = seenByDevice[tab.deviceId] || 0;
      seenByDevice[tab.deviceId] = indexInSink + 1;
      const totalInSink = countsByDevice[tab.deviceId] || 1;
      const yOffset =
        totalInSink > 1 ? (indexInSink - (totalInSink - 1) / 2) * 6 : 0;

      const x1 = outRect.left - boardRect.left + outRect.width / 2;
      const y1 = outRect.top - boardRect.top + outRect.height / 2;
      const x2 = inRect.left - boardRect.left + inRect.width / 2;
      const y2 = inRect.top - boardRect.top + inRect.height / 2 + yOffset;

      const curve = Math.max(32, (x2 - x1) * 0.5);
      const d = `M ${x1} ${y1} C ${x1 + curve} ${y1}, ${x2 - curve} ${y2}, ${x2} ${y2}`;

      const path = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "path"
      );
      const isRouted = getDevice(tab.deviceId).routed;
      const isCurrent = tab.id === state.activeTabId;

      path.setAttribute("d", d);
      path.setAttribute(
        "class",
        [
          "cable-path",
          isRouted ? "is-routed" : "is-default",
          !isCurrent ? "is-dimmed" : "",
        ]
          .filter(Boolean)
          .join(" ")
      );

      routingSvgEl.appendChild(path);
    });
  }

  function renderAll() {
    renderPopup();
    renderBrowserAndNodes();
    window.requestAnimationFrame(drawCables);
  }

  function setActiveTab(tabId) {
    if (state.activeTabId === tabId) return;
    state.activeTabId = tabId;
    const tab = getTab(tabId);
    const dev = getDevice(tab.deviceId);
    renderAll();
    announce(`Pestaña seleccionada: ${tab.title}. Salida actual: ${dev.label}.`);
  }

  function selectDeviceForActiveTab(deviceId) {
    const tab = getTab(state.activeTabId);
    tab.deviceId = deviceId;
    const dev = getDevice(deviceId);
    renderAll();

    const activeBtn = deviceListEl.querySelector(
      `[data-device-id="${deviceId}"]`
    );
    if (activeBtn) {
      activeBtn.focus({ preventScroll: true });
    }

    if (dev.routed) {
      announce(`${tab.title} ahora suena en ${dev.label}.`);
    } else {
      announce(`${tab.title} liberada: vuelve a ${dev.label}.`);
    }
  }

  function releaseTab(tabId, restoreFocus) {
    const tab = getTab(tabId);
    tab.deviceId = "default";
    renderAll();

    if (restoreFocus) {
      const currentActiveBtn = deviceListEl.querySelector(
        ".device-btn.is-active"
      );
      if (currentActiveBtn) {
        currentActiveBtn.focus({ preventScroll: true });
      }
    }

    announce(`${tab.title} liberada: vuelve a Predeterminado del sistema.`);
  }

  let shortcutTimer = null;
  function cycleActiveTabDevice() {
    const tab = getTab(state.activeTabId);
    const idx = DEVICES.findIndex((d) => d.id === tab.deviceId);
    const nextDevice = DEVICES[(idx + 1) % DEVICES.length];
    tab.deviceId = nextDevice.id;
    renderAll();

    if (shortcutHintEl) {
      shortcutHintEl.classList.add("is-pulsed");
      window.clearTimeout(shortcutTimer);
      shortcutTimer = window.setTimeout(() => {
        shortcutHintEl.classList.remove("is-pulsed");
      }, 700);
    }

    announce(
      `Atajo Alt+Shift+A: ${tab.title} cambió a ${nextDevice.label}.`
    );
  }

  simTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      setActiveTab(btn.dataset.simTab);
    });
  });

  sourceCards.forEach((card) => {
    card.addEventListener("click", () => {
      setActiveTab(card.dataset.sourceCard);
    });
  });

  if (cycleBtnEl) {
    cycleBtnEl.addEventListener("click", cycleActiveTabDevice);
  }

  if (permToggleEl) {
    permToggleEl.addEventListener("click", () => {
      state.showPermissionBox = !state.showPermissionBox;
      renderPopup();
      window.requestAnimationFrame(drawCables);
      announce(
        state.showPermissionBox
          ? "Mostrando aviso de permiso único en la simulación."
          : "Aviso de permiso oculto."
      );
    });
  }

  if (permissionBtnEl) {
    permissionBtnEl.addEventListener("click", () => {
      state.showPermissionBox = false;
      renderPopup();
      window.requestAnimationFrame(drawCables);
      const activeBtn = deviceListEl.querySelector(".device-btn.is-active");
      if (activeBtn) {
        activeBtn.focus({ preventScroll: true });
      }
      announce("Permiso simulado habilitado. Dispositivos visibles.");
    });
  }

  document.addEventListener("keydown", (event) => {
    if (
      event.altKey &&
      event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      event.code === "KeyA"
    ) {
      event.preventDefault();
      cycleActiveTabDevice();
    }
  });

  if ("ResizeObserver" in window && routingBoardEl) {
    const observer = new ResizeObserver(() => {
      drawCables();
    });
    observer.observe(routingBoardEl);
  } else {
    window.addEventListener("resize", drawCables);
  }

  /* Copy button for brave://extensions */
  const copyBtn = document.getElementById("copy-url-btn");
  const copyLabel = document.getElementById("copy-btn-label");
  const copyStatus = document.getElementById("copy-status");
  const extUrlEl = document.getElementById("ext-url");
  const BRAVE_URL = "brave://extensions";
  let copyResetTimer = null;

  async function copyBraveAddress() {
    let copied = false;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(BRAVE_URL);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      const temp = document.createElement("textarea");
      temp.value = BRAVE_URL;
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
      if (copyLabel) copyLabel.textContent = "Copiada";
      if (copyStatus) {
        copyStatus.textContent =
          "Dirección copiada. Pegala en la barra de direcciones de Brave.";
      }
    } else if (extUrlEl) {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(extUrlEl);
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
      if (copyStatus) {
        copyStatus.textContent =
          "Texto seleccionado: apretá Ctrl+C para copiarlo.";
      }
    }

    copyResetTimer = window.setTimeout(() => {
      if (copyLabel) copyLabel.textContent = "Copiar dirección";
    }, 2400);
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", copyBraveAddress);
  }

  renderAll();
})();
