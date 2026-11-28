import { MSG, TARGETS } from './shared/messages.js';
import { listAudioOutputs } from './shared/devices.js';

const SYSTEM_DEFAULT_LABEL = 'Predeterminado del sistema';

const tabTitleEl = document.getElementById('tab-title');
const errorBoxEl = document.getElementById('error-box');
const permissionBoxEl = document.getElementById('permission-box');
const permissionBtnEl = document.getElementById('permission-btn');
const routeStatusEl = document.getElementById('route-status');
const deviceListEl = document.getElementById('device-list');
const emptyDevicesEl = document.getElementById('empty-devices');
const otherTabsSectionEl = document.getElementById('other-tabs-section');
const otherTabsListEl = document.getElementById('other-tabs-list');
const shortcutHintEl = document.getElementById('shortcut-hint');

const state = {
  currentTab: null,
  routes: [],
  devices: [],
  hasPermission: true,
  busy: false,
  error: null,
};

// Set when an update arrives while an action is in flight.
let pendingRefresh = false;

async function finishAction() {
  if (pendingRefresh) {
    pendingRefresh = false;
    await Promise.all([refreshDevices(), refreshBackgroundState()]);
  }
  state.busy = false;
  render();
}

function refreshOrDefer() {
  if (state.busy) {
    pendingRefresh = true;
    return;
  }
  Promise.all([refreshDevices(), refreshBackgroundState()]).then(render);
}

async function sendToBackground(payload) {
  const response = await chrome.runtime.sendMessage({
    ...payload,
    target: TARGETS.BACKGROUND,
  });
  if (!response) {
    throw new Error('No se pudo comunicar con la extensión.');
  }
  if (!response.ok) {
    throw new Error(response.error || 'No se pudo completar la acción.');
  }
  return response;
}

function getCurrentTabRoute() {
  if (!state.currentTab) {
    return null;
  }
  return state.routes.find((route) => route.tabId === state.currentTab.id) || null;
}

function renderError() {
  const uncapturable =
    state.currentTab && !getCurrentTabRoute() ? state.currentTab.uncapturableReason : null;
  const message = state.error || uncapturable;

  if (message) {
    errorBoxEl.textContent = message;
    errorBoxEl.hidden = false;
  } else {
    errorBoxEl.textContent = '';
    errorBoxEl.hidden = true;
  }
}

function createDeviceButton({ deviceId, label, active, disabled }) {
  const li = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = active ? 'device-btn is-active' : 'device-btn';
  button.disabled = disabled;
  button.setAttribute('aria-pressed', active ? 'true' : 'false');
  button.title = label;

  const radio = document.createElement('span');
  radio.className = 'device-radio';
  radio.setAttribute('aria-hidden', 'true');

  const text = document.createElement('span');
  text.className = 'device-label';
  text.textContent = label;

  button.append(radio, text);

  if (active) {
    const tag = document.createElement('span');
    tag.className = 'device-tag';
    tag.textContent = 'Activo';
    button.append(tag);
  }

  button.addEventListener('click', () => {
    handleSelectDevice(deviceId, label);
  });

  li.append(button);
  return li;
}

function renderDevices() {
  const activeRoute = getCurrentTabRoute();
  const activeSinkId = activeRoute ? activeRoute.sinkId : null;
  const tabBlocked = Boolean(state.currentTab?.uncapturableReason && !activeRoute);

  if (activeRoute) {
    routeStatusEl.textContent = 'Personalizado';
    routeStatusEl.hidden = false;
  } else {
    routeStatusEl.textContent = '';
    routeStatusEl.hidden = true;
  }

  permissionBoxEl.hidden = state.hasPermission;

  const fragment = document.createDocumentFragment();
  fragment.append(
    createDeviceButton({
      deviceId: null,
      label: SYSTEM_DEFAULT_LABEL,
      active: activeSinkId === null,
      disabled: state.busy || !state.currentTab,
    })
  );

  for (const device of state.devices) {
    fragment.append(
      createDeviceButton({
        deviceId: device.deviceId,
        label: device.label,
        active: activeSinkId === device.deviceId,
        disabled: state.busy || !state.currentTab || tabBlocked,
      })
    );
  }

  deviceListEl.replaceChildren(fragment);
  emptyDevicesEl.hidden = !state.hasPermission || state.devices.length > 0;
}

function renderOtherRoutedTabs() {
  const currentTabId = state.currentTab ? state.currentTab.id : null;
  const others = state.routes.filter((route) => route.tabId !== currentTabId);

  if (others.length === 0) {
    otherTabsSectionEl.hidden = true;
    otherTabsListEl.replaceChildren();
    return;
  }

  const fragment = document.createDocumentFragment();

  for (const route of others) {
    const item = document.createElement('li');
    item.className = 'routed-item';

    const meta = document.createElement('div');
    meta.className = 'routed-meta';

    const titleEl = document.createElement('span');
    titleEl.className = 'routed-title';
    titleEl.textContent = route.tabTitle;
    titleEl.title = route.tabTitle;

    const deviceEl = document.createElement('span');
    deviceEl.className = 'routed-device';
    deviceEl.textContent = route.deviceLabel;
    deviceEl.title = route.deviceLabel;

    meta.append(titleEl, deviceEl);

    const releaseBtn = document.createElement('button');
    releaseBtn.type = 'button';
    releaseBtn.className = 'btn btn-release';
    releaseBtn.textContent = 'Liberar';
    releaseBtn.disabled = state.busy;
    releaseBtn.setAttribute('aria-label', `Liberar salida de ${route.tabTitle}`);
    releaseBtn.addEventListener('click', () => {
      handleReleaseTab(route.tabId);
    });

    item.append(meta, releaseBtn);
    fragment.append(item);
  }

  otherTabsListEl.replaceChildren(fragment);
  otherTabsSectionEl.hidden = false;
}

function render() {
  tabTitleEl.textContent = state.currentTab ? state.currentTab.title : '';
  tabTitleEl.title = state.currentTab ? state.currentTab.title : '';
  renderError();
  renderDevices();
  renderOtherRoutedTabs();
}

async function handleSelectDevice(sinkId, deviceLabel) {
  if (!state.currentTab || state.busy) {
    return;
  }

  const activeRoute = getCurrentTabRoute();
  if ((sinkId === null && !activeRoute) || (activeRoute && activeRoute.sinkId === sinkId)) {
    return;
  }

  state.busy = true;
  state.error = null;
  render();

  try {
    const response =
      sinkId === null
        ? await sendToBackground({
            type: MSG.RELEASE_TAB,
            tabId: state.currentTab.id,
          })
        : await sendToBackground({
            type: MSG.ROUTE_TAB,
            tabId: state.currentTab.id,
            sinkId,
            deviceLabel,
          });
    state.routes = response.routes || [];
  } catch (err) {
    state.error = err.message || 'No se pudo cambiar la salida de audio.';
    await refreshBackgroundState();
  } finally {
    await finishAction();
  }
}

async function handleReleaseTab(tabId) {
  if (state.busy) {
    return;
  }

  state.busy = true;
  state.error = null;
  render();

  try {
    const response = await sendToBackground({
      type: MSG.RELEASE_TAB,
      tabId,
    });
    state.routes = response.routes || [];
  } catch (err) {
    state.error = err.message || 'No se pudo liberar la pestaña.';
    await refreshBackgroundState();
  } finally {
    await finishAction();
  }
}

async function refreshDevices() {
  try {
    const info = await listAudioOutputs();
    state.devices = info.devices;
    state.hasPermission = info.hasPermission;
  } catch {
    state.devices = [];
    state.hasPermission = false;
  }
}

async function refreshBackgroundState() {
  try {
    const response = await sendToBackground({ type: MSG.GET_STATE });
    state.currentTab = response.currentTab || null;
    state.routes = response.routes || [];
    if (response.lastError && !state.error) {
      state.error = response.lastError;
    }
  } catch (err) {
    state.error = err.message || 'No se pudo leer el estado actual.';
  }
}

async function loadShortcutHint() {
  try {
    const commands = await chrome.commands.getAll();
    const cycle = commands.find((cmd) => cmd.name === 'cycle-output');
    if (cycle && cycle.shortcut) {
      shortcutHintEl.textContent = `Atajo: ${cycle.shortcut}`;
    } else {
      shortcutHintEl.textContent = 'Sin atajo asignado';
    }
  } catch {
    shortcutHintEl.textContent = 'Atajo: Alt+Shift+A';
  }
}

permissionBtnEl.addEventListener('click', async () => {
  try {
    await sendToBackground({ type: MSG.OPEN_PERMISSION_PAGE });
    window.close();
  } catch (err) {
    state.error = err.message || 'No se pudo abrir la página de permiso.';
    render();
  }
});

chrome.runtime.onMessage.addListener((message) => {
  if (!message || message.target !== TARGETS.POPUP) {
    return;
  }
  if (message.type === MSG.ROUTES_CHANGED) {
    refreshOrDefer();
  }
});

navigator.mediaDevices.addEventListener('devicechange', refreshOrDefer);

Promise.all([refreshBackgroundState(), refreshDevices(), loadShortcutHint()]).then(render);
