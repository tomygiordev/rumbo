import {
  ERROR_CODES,
  MSG,
  TARGETS,
  createError,
  createTabLocker,
  formatError,
  getUncapturableReason,
} from './shared/messages.js';

const OFFSCREEN_PATH = 'offscreen.html';
const PERMISSION_PATH = 'permission.html';
const COMMAND_CYCLE = 'cycle-output';

const BADGE_TEXT = 'ON';
const BADGE_BG_COLOR = '#FF7A3D'; // mandarina (brand/README.md)
const BADGE_TEXT_COLOR = '#070B2B'; // abismo
const DEFAULT_TITLE = 'Rumbo';

const STORAGE_ERRORS_KEY = 'transientTabErrors';
const TRANSIENT_ERROR_TTL_MS = 20_000;

// In-flight concurrency guards only (no persistent route state in SW globals).
let offscreenLifecycleChain = Promise.resolve();
let activeOffscreenOps = 0;
let pendingOffscreenStarts = 0;
const withTabLock = createTabLocker();

function serializeLifecycle(task) {
  const run = offscreenLifecycleChain.then(task, task);
  offscreenLifecycleChain = run.catch(() => {});
  return run;
}

async function hasOffscreenDocument() {
  const offscreenUrl = chrome.runtime.getURL(OFFSCREEN_PATH);
  if (typeof chrome.runtime.getContexts === 'function') {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [offscreenUrl],
    });
    return contexts.length > 0;
  }
  const clients = await self.clients.matchAll();
  return clients.some((client) => client.url === offscreenUrl);
}

async function withOffscreen(task) {
  pendingOffscreenStarts += 1;
  let acquired = false;
  try {
    await serializeLifecycle(async () => {
      if (!(await hasOffscreenDocument())) {
        try {
          await chrome.offscreen.createDocument({
            url: OFFSCREEN_PATH,
            reasons: [chrome.offscreen.Reason.USER_MEDIA],
            justification:
              'Reproducir el audio capturado de cada pestaña en el dispositivo de salida elegido.',
          });
        } catch (err) {
          if (!(await hasOffscreenDocument())) {
            throw err;
          }
        }
      }
      activeOffscreenOps += 1;
      acquired = true;
    });
  } finally {
    pendingOffscreenStarts -= 1;
  }

  try {
    return await task();
  } finally {
    if (acquired) {
      activeOffscreenOps -= 1;
    }
  }
}

async function withExistingOffscreen(task) {
  let acquired = false;
  await serializeLifecycle(async () => {
    if (await hasOffscreenDocument()) {
      activeOffscreenOps += 1;
      acquired = true;
    }
  });
  if (!acquired) {
    return null;
  }
  try {
    return await task();
  } finally {
    activeOffscreenOps -= 1;
  }
}

async function closeOffscreenIfIdle() {
  return serializeLifecycle(async () => {
    if (activeOffscreenOps > 0 || pendingOffscreenStarts > 0) {
      return;
    }
    if (!(await hasOffscreenDocument())) {
      return;
    }
    try {
      const response = await sendToOffscreen({ type: MSG.GET_ROUTES }, 0);
      if (response.routes && response.routes.length > 0) {
        return;
      }
    } catch {
      // Offscreen document may already be closing.
    }
    if (activeOffscreenOps > 0 || pendingOffscreenStarts > 0) {
      return;
    }
    try {
      if (await hasOffscreenDocument()) {
        await chrome.offscreen.closeDocument();
      }
    } catch {
      // Ignore if already closed.
    }
  });
}

async function sendToOffscreen(payload, retries = 1) {
  const message = { ...payload, target: TARGETS.OFFSCREEN };
  try {
    const response = await chrome.runtime.sendMessage(message);
    if (!response) {
      throw createError('OFFSCREEN_NO_RESPONSE', 'El proceso de audio no respondió.');
    }
    if (!response.ok) {
      throw createError(
        response.code || 'OFFSCREEN_ERROR',
        response.error || 'No se pudo completar la operación de audio.'
      );
    }
    return response;
  } catch (err) {
    const text = String(err?.message || err);
    if (retries > 0 && text.includes('Receiving end does not exist') && (await hasOffscreenDocument())) {
      await new Promise((resolve) => setTimeout(resolve, 60));
      return sendToOffscreen(payload, retries - 1);
    }
    throw err;
  }
}

function notifyPopupRoutesChanged() {
  chrome.runtime
    .sendMessage({
      target: TARGETS.POPUP,
      type: MSG.ROUTES_CHANGED,
    })
    .catch(() => {});
}

function getTabMediaStreamId(targetTabId) {
  return new Promise((resolve, reject) => {
    try {
      chrome.tabCapture.getMediaStreamId({ targetTabId }, (streamId) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (!streamId) {
          reject(new Error('No se obtuvo el flujo de audio de la pestaña.'));
          return;
        }
        resolve(streamId);
      });
    } catch (err) {
      reject(err);
    }
  });
}

async function setTabBadge(tabId, routed, deviceLabel = '') {
  try {
    if (routed) {
      await chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_BG_COLOR });
      if (typeof chrome.action.setBadgeTextColor === 'function') {
        await chrome.action.setBadgeTextColor({ tabId, color: BADGE_TEXT_COLOR });
      }
      await chrome.action.setBadgeText({ tabId, text: BADGE_TEXT });
      await chrome.action.setTitle({
        tabId,
        title: deviceLabel ? `${DEFAULT_TITLE}: ${deviceLabel}` : DEFAULT_TITLE,
      });
    } else {
      await chrome.action.setBadgeText({ tabId, text: '' });
      await chrome.action.setTitle({ tabId, title: DEFAULT_TITLE });
    }
  } catch {
    // Tab may have already closed.
  }
}

async function getTabSafe(tabId) {
  try {
    return await chrome.tabs.get(tabId);
  } catch {
    return null;
  }
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab || null;
}

async function saveTransientError(tabId, message) {
  if (!chrome.storage?.session || typeof tabId !== 'number') {
    return;
  }
  try {
    const data = await chrome.storage.session.get(STORAGE_ERRORS_KEY);
    const map = data[STORAGE_ERRORS_KEY] || {};
    map[String(tabId)] = { message, at: Date.now() };
    await chrome.storage.session.set({ [STORAGE_ERRORS_KEY]: map });
  } catch {
    // Ignore storage errors.
  }
}

async function consumeTransientError(tabId) {
  if (!chrome.storage?.session || typeof tabId !== 'number') {
    return null;
  }
  try {
    const data = await chrome.storage.session.get(STORAGE_ERRORS_KEY);
    const map = data[STORAGE_ERRORS_KEY] || {};
    const entry = map[String(tabId)];
    if (!entry) {
      return null;
    }
    delete map[String(tabId)];
    await chrome.storage.session.set({ [STORAGE_ERRORS_KEY]: map });
    if (Date.now() - entry.at > TRANSIENT_ERROR_TTL_MS) {
      return null;
    }
    return entry.message;
  } catch {
    return null;
  }
}

async function clearTransientError(tabId) {
  if (!chrome.storage?.session || typeof tabId !== 'number') {
    return;
  }
  try {
    const data = await chrome.storage.session.get(STORAGE_ERRORS_KEY);
    const map = data[STORAGE_ERRORS_KEY];
    if (!map || !(String(tabId) in map)) {
      return;
    }
    delete map[String(tabId)];
    await chrome.storage.session.set({ [STORAGE_ERRORS_KEY]: map });
  } catch {
    // Ignore storage errors.
  }
}

async function enrichAndPruneRoutes(rawRoutes) {
  if (!rawRoutes || rawRoutes.length === 0) {
    return [];
  }

  const aliveRoutes = [];
  const staleTabIds = [];

  await Promise.all(
    rawRoutes.map(async (route) => {
      const tab = await getTabSafe(route.tabId);
      if (!tab) {
        staleTabIds.push(route.tabId);
        return;
      }
      aliveRoutes.push({
        tabId: route.tabId,
        sinkId: route.sinkId,
        deviceLabel: route.deviceLabel || 'Dispositivo de audio',
        tabTitle: tab.title || route.tabTitle || `Pestaña ${route.tabId}`,
      });
    })
  );

  if (staleTabIds.length > 0) {
    await Promise.all(
      staleTabIds.map((staleTabId) =>
        withTabLock(staleTabId, async () => {
          await withExistingOffscreen(() =>
            sendToOffscreen({ type: MSG.STOP_CAPTURE, tabId: staleTabId })
          );
        })
      )
    );
    await closeOffscreenIfIdle();
  }

  aliveRoutes.sort((a, b) => a.tabId - b.tabId);
  return aliveRoutes;
}

async function getCurrentRoutes() {
  const response = await withExistingOffscreen(() => sendToOffscreen({ type: MSG.GET_ROUTES }));
  if (!response || !response.routes) {
    return [];
  }
  return enrichAndPruneRoutes(response.routes);
}

async function openPermissionPage() {
  const url = chrome.runtime.getURL(PERMISSION_PATH);
  try {
    const existingTabs = await chrome.tabs.query({ url });
    if (existingTabs.length > 0) {
      const target = existingTabs[0];
      await chrome.tabs.update(target.id, { active: true });
      if (typeof target.windowId === 'number') {
        await chrome.windows.update(target.windowId, { focused: true });
      }
      return;
    }
  } catch {
    // Fall back to creating a new tab.
  }
  await chrome.tabs.create({ url });
}

async function routeTabUnlocked(tabId, sinkId, deviceLabel, knownTab = null) {
  if (!sinkId) {
    return releaseTabUnlocked(tabId);
  }

  const tab = knownTab || (await getTabSafe(tabId));
  if (!tab) {
    throw createError(ERROR_CODES.USER_FACING, 'La pestaña ya no existe.');
  }

  const tabTitle = tab.title || '';

  let finalRoutes = [];
  let succeeded = false;

  try {
    finalRoutes = await withOffscreen(async () => {
      const stateRes = await sendToOffscreen({ type: MSG.GET_ROUTES });
      const existing = (stateRes.routes || []).find((item) => item.tabId === tabId);

      if (existing) {
        if (existing.sinkId === sinkId) {
          if (tabTitle && tabTitle !== existing.tabTitle) {
            await sendToOffscreen({ type: MSG.UPDATE_TAB_TITLE, tabId, tabTitle });
          }
          return stateRes.routes || [];
        }

        try {
          const changeRes = await sendToOffscreen({
            type: MSG.CHANGE_SINK,
            tabId,
            sinkId,
            deviceLabel,
            tabTitle: tabTitle || existing.tabTitle,
          });
          return changeRes.routes || [];
        } catch (err) {
          if (err?.code !== ERROR_CODES.ROUTE_NOT_FOUND) {
            throw err;
          }
          // Capture ended right before sink switch; proceed with fresh capture.
        }
      }

      const uncapturableReason = getUncapturableReason(tab.url);
      if (uncapturableReason) {
        throw createError(ERROR_CODES.UNCAPTURABLE, uncapturableReason);
      }

      const streamId = await getTabMediaStreamId(tabId);
      const startRes = await sendToOffscreen({
        type: MSG.START_CAPTURE,
        tabId,
        streamId,
        sinkId,
        deviceLabel,
        tabTitle,
      });
      return startRes.routes || [];
    });

    succeeded = true;
  } finally {
    if (!succeeded) {
      const checkRes = await withExistingOffscreen(() =>
        sendToOffscreen({ type: MSG.GET_ROUTES })
      ).catch(() => null);
      const stillRouted = checkRes?.routes?.find((item) => item.tabId === tabId);
      if (stillRouted) {
        await setTabBadge(tabId, true, stillRouted.deviceLabel);
      } else {
        await setTabBadge(tabId, false);
      }
      await closeOffscreenIfIdle();
    }
  }

  await clearTransientError(tabId);
  await setTabBadge(tabId, true, deviceLabel);
  notifyPopupRoutesChanged();
  // Raw routes: pruning takes tab locks, so callers do it after releasing theirs.
  return finalRoutes;
}

async function releaseTabUnlocked(tabId) {
  const response = await withExistingOffscreen(() =>
    sendToOffscreen({ type: MSG.STOP_CAPTURE, tabId })
  );
  await clearTransientError(tabId);
  await setTabBadge(tabId, false);
  await closeOffscreenIfIdle();
  notifyPopupRoutesChanged();
  return response?.routes || [];
}

async function routeTab(tabId, sinkId, deviceLabel, knownTab = null) {
  const routes = await withTabLock(tabId, () =>
    routeTabUnlocked(tabId, sinkId, deviceLabel, knownTab)
  );
  return enrichAndPruneRoutes(routes);
}

async function releaseTab(tabId) {
  const routes = await withTabLock(tabId, () => releaseTabUnlocked(tabId));
  return enrichAndPruneRoutes(routes);
}

async function handleGetState() {
  const [currentTab, routes] = await Promise.all([getActiveTab(), getCurrentRoutes()]);
  let tabInfo = null;
  let lastError = null;

  if (currentTab && typeof currentTab.id === 'number') {
    const uncapturableReason = getUncapturableReason(currentTab.url);
    tabInfo = {
      id: currentTab.id,
      title: currentTab.title || 'Pestaña actual',
      uncapturableReason,
    };
    lastError = await consumeTransientError(currentTab.id);
  }

  return {
    currentTab: tabInfo,
    routes,
    lastError,
  };
}

async function handleRouteEnded(tabId) {
  if (typeof tabId !== 'number') {
    return {};
  }
  await withTabLock(tabId, async () => {
    await setTabBadge(tabId, false);
  });
  await closeOffscreenIfIdle();
  notifyPopupRoutesChanged();
  return {};
}

async function handleTabRemoved(tabId) {
  if (!(await hasOffscreenDocument())) {
    await clearTransientError(tabId);
    return;
  }
  await withTabLock(tabId, async () => {
    const response = await withExistingOffscreen(() =>
      sendToOffscreen({ type: MSG.STOP_CAPTURE, tabId })
    );
    await clearTransientError(tabId);
    if (response?.released) {
      notifyPopupRoutesChanged();
    }
  });
  await closeOffscreenIfIdle();
}

async function handleTabUpdated(tabId, changeInfo, tab) {
  if (changeInfo.status !== 'complete' && !changeInfo.title) {
    return;
  }
  if (!(await hasOffscreenDocument())) {
    return;
  }
  await withTabLock(tabId, async () => {
    const response = await withExistingOffscreen(() => sendToOffscreen({ type: MSG.GET_ROUTES }));
    const route = response?.routes?.find((item) => item.tabId === tabId);
    if (!route) {
      return;
    }
    if (changeInfo.status === 'complete') {
      await setTabBadge(tabId, true, route.deviceLabel);
    }
    if (tab?.title && tab.title !== route.tabTitle) {
      await withExistingOffscreen(() =>
        sendToOffscreen({ type: MSG.UPDATE_TAB_TITLE, tabId, tabTitle: tab.title })
      );
      notifyPopupRoutesChanged();
    }
  });
}

async function cycleCurrentTabOutput(commandTab) {
  const tab = commandTab || (await getActiveTab());
  if (!tab || typeof tab.id !== 'number') {
    return;
  }

  await withTabLock(tab.id, async () => {
    try {
      const snapshot = await withOffscreen(() =>
        sendToOffscreen({ type: MSG.GET_DEVICES_AND_ROUTES })
      );

      if (!snapshot.hasPermission) {
        await saveTransientError(
          tab.id,
          'Falta permiso para listar los dispositivos de audio. Habilitalo desde la pestaña que se abrió.'
        );
        await closeOffscreenIfIdle();
        await openPermissionPage();
        return;
      }

      const devices = snapshot.devices || [];
      const currentRoute = (snapshot.routes || []).find((item) => item.tabId === tab.id);

      if (devices.length === 0) {
        if (currentRoute) {
          await releaseTabUnlocked(tab.id);
        } else {
          await saveTransientError(tab.id, 'No se encontraron dispositivos de salida disponibles.');
          await closeOffscreenIfIdle();
        }
        return;
      }

      let nextDevice = null;
      if (!currentRoute) {
        nextDevice = devices[0];
      } else {
        const currentIndex = devices.findIndex((item) => item.deviceId === currentRoute.sinkId);
        if (currentIndex >= 0 && currentIndex < devices.length - 1) {
          nextDevice = devices[currentIndex + 1];
        } else {
          nextDevice = null;
        }
      }

      if (!nextDevice) {
        await releaseTabUnlocked(tab.id);
      } else {
        await routeTabUnlocked(tab.id, nextDevice.deviceId, nextDevice.label, tab);
      }
    } catch (err) {
      await saveTransientError(tab.id, formatError(err));
      await closeOffscreenIfIdle();
    }
  });
}

async function handleMessage(message) {
  switch (message.type) {
    case MSG.GET_STATE:
      return handleGetState();

    case MSG.ROUTE_TAB:
      return {
        routes: await routeTab(message.tabId, message.sinkId, message.deviceLabel),
      };

    case MSG.RELEASE_TAB:
      return {
        routes: await releaseTab(message.tabId),
      };

    case MSG.OPEN_PERMISSION_PAGE:
      await openPermissionPage();
      return {};

    case MSG.ROUTE_ENDED:
      return handleRouteEnded(message.tabId);

    default:
      throw createError(ERROR_CODES.USER_FACING, 'Acción no reconocida.');
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.target !== TARGETS.BACKGROUND) {
    return;
  }

  handleMessage(message)
    .then((data) => sendResponse({ ok: true, ...data }))
    .catch((err) => sendResponse({ ok: false, error: formatError(err) }));

  return true;
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === COMMAND_CYCLE) {
    cycleCurrentTabOutput(tab);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  handleTabRemoved(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  handleTabUpdated(tabId, changeInfo, tab);
});
