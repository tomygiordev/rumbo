import {
  ERROR_CODES,
  MSG,
  TARGETS,
  createError,
  createTabLocker,
} from './shared/messages.js';
import { listAudioOutputs } from './shared/devices.js';

// Source of truth for all currently routed tabs.
const routes = new Map();
const withTabLock = createTabLocker();

let deviceChangeChain = Promise.resolve();

function serializeRoutes() {
  const list = [];
  for (const route of routes.values()) {
    list.push({
      tabId: route.tabId,
      sinkId: route.sinkId,
      deviceLabel: route.deviceLabel,
      tabTitle: route.tabTitle,
    });
  }
  list.sort((a, b) => a.tabId - b.tabId);
  return list;
}

function configureStereoDestination(audioContext) {
  const maxChannels = audioContext.destination.maxChannelCount;
  if (maxChannels >= 2) {
    audioContext.destination.channelCount = 2;
    audioContext.destination.channelCountMode = 'explicit';
    audioContext.destination.channelInterpretation = 'speakers';
  } else if (maxChannels >= 1) {
    audioContext.destination.channelCount = maxChannels;
  }
}

async function disposePlayback(source, audioContext, stream) {
  if (source) {
    try {
      source.disconnect();
    } catch {
      // Ignore disconnect errors.
    }
  }
  if (stream) {
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore stop errors.
      }
    }
  }
  if (audioContext) {
    try {
      if (audioContext.state !== 'closed') {
        await audioContext.close();
      }
    } catch {
      // Ignore close errors.
    }
  }
}

function notifyBackgroundRouteEnded(tabId, reason) {
  chrome.runtime
    .sendMessage({
      target: TARGETS.BACKGROUND,
      type: MSG.ROUTE_ENDED,
      tabId,
      reason,
    })
    .catch(() => {});
}

async function stopRouteUnlocked(tabId) {
  const route = routes.get(tabId);
  if (!route) {
    return false;
  }
  route.stopping = true;
  // The entry stays until teardown ends, so a new capture waits on the tab lock.
  await disposePlayback(route.source, route.audioContext, route.stream);
  routes.delete(tabId);
  return true;
}

async function handleUnexpectedRouteEnd(tabId, expectedRoute, reason) {
  let released = false;
  await withTabLock(tabId, async () => {
    const current = routes.get(tabId);
    if (!current || current !== expectedRoute || current.stopping) {
      return;
    }
    released = await stopRouteUnlocked(tabId);
  });

  if (released) {
    notifyBackgroundRouteEnded(tabId, reason);
  }
}

async function startCapture({ tabId, streamId, sinkId, deviceLabel, tabTitle }) {
  return withTabLock(tabId, async () => {
    if (routes.has(tabId)) {
      await stopRouteUnlocked(tabId);
    }

    let stream = null;
    let audioContext = null;
    let source = null;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          mandatory: {
            chromeMediaSource: 'tab',
            chromeMediaSourceId: streamId,
          },
        },
        video: false,
      });

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        throw createError(
          ERROR_CODES.SINK_FAILED,
          'No se obtuvo una pista de audio de la pestaña.'
        );
      }

      const settings =
        typeof audioTracks[0].getSettings === 'function' ? audioTracks[0].getSettings() : {};
      const preferredSampleRate =
        settings.sampleRate && settings.sampleRate >= 44100 && settings.sampleRate <= 96000
          ? settings.sampleRate
          : 48000;

      audioContext = new AudioContext({
        sampleRate: preferredSampleRate,
        // Lowest latency keeps audio in sync with video.
        latencyHint: 'interactive',
      });

      if (typeof audioContext.setSinkId !== 'function') {
        throw createError(
          ERROR_CODES.SINK_FAILED,
          'Este navegador no permite cambiar la salida de audio.'
        );
      }

      await audioContext.setSinkId(sinkId);
      configureStereoDestination(audioContext);

      source = audioContext.createMediaStreamSource(stream);
      source.connect(audioContext.destination);

      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }
      if (audioContext.state !== 'running') {
        throw createError(
          ERROR_CODES.SINK_FAILED,
          'No se pudo iniciar la reproducción en el dispositivo elegido.'
        );
      }

      // devicechange cannot see this route yet, so re-check before committing it.
      const outputs = await navigator.mediaDevices.enumerateDevices();
      if (!outputs.some((d) => d.kind === 'audiooutput' && d.deviceId === sinkId)) {
        throw createError('NotFoundError', 'El dispositivo de salida elegido ya no está disponible.');
      }
    } catch (err) {
      await disposePlayback(source, audioContext, stream);
      throw err;
    }

    const route = {
      tabId,
      sinkId,
      deviceLabel: (deviceLabel || '').trim() || 'Dispositivo de audio',
      tabTitle: tabTitle || '',
      stream,
      audioContext,
      source,
      stopping: false,
    };

    for (const track of stream.getAudioTracks()) {
      track.addEventListener(
        'ended',
        () => {
          handleUnexpectedRouteEnd(tabId, route, 'track_ended');
        },
        { once: true }
      );
    }

    // A render or device error suspends the context while the tab stays muted:
    // try to resume, and release the tab if playback does not come back.
    const recover = () =>
      withTabLock(tabId, async () => {
        if (routes.get(tabId) !== route || route.stopping) {
          return false;
        }
        if (audioContext.state !== 'closed') {
          await Promise.race([
            audioContext.resume().catch(() => {}),
            new Promise((resolve) => setTimeout(resolve, 1500)),
          ]);
        }
        if (audioContext.state === 'running') {
          return false;
        }
        return stopRouteUnlocked(tabId);
      }).then((released) => {
        if (released) {
          notifyBackgroundRouteEnded(tabId, 'playback_stopped');
        }
      });

    audioContext.addEventListener('statechange', () => {
      if (audioContext.state !== 'running') {
        recover();
      }
    });
    audioContext.addEventListener('error', recover);

    routes.set(tabId, route);

    return {
      routes: serializeRoutes(),
    };
  });
}

async function changeSink({ tabId, sinkId, deviceLabel, tabTitle }) {
  let droppedUnexpectedly = false;

  try {
    return await withTabLock(tabId, async () => {
      const route = routes.get(tabId);
      if (!route || route.stopping) {
        throw createError(ERROR_CODES.ROUTE_NOT_FOUND, 'La pestaña ya no está capturada.');
      }

      const previousSinkId = route.sinkId;
      try {
        await route.audioContext.setSinkId(sinkId);
        configureStereoDestination(route.audioContext);
        if (route.audioContext.state === 'suspended') {
          await route.audioContext.resume();
        }
        if (route.audioContext.state !== 'running') {
          throw createError(
            ERROR_CODES.SINK_FAILED,
            'No se pudo reproducir en el dispositivo elegido.'
          );
        }
      } catch (err) {
        // Release the capture if the context cannot keep playing cleanly on the prior sink.
        if (
          route.audioContext.state !== 'running' ||
          route.audioContext.sinkId !== previousSinkId
        ) {
          await stopRouteUnlocked(tabId);
          droppedUnexpectedly = true;
        }
        throw err;
      }

      route.sinkId = sinkId;
      route.deviceLabel = (deviceLabel || '').trim() || route.deviceLabel;
      if (tabTitle) {
        route.tabTitle = tabTitle;
      }

      return {
        routes: serializeRoutes(),
      };
    });
  } finally {
    if (droppedUnexpectedly) {
      notifyBackgroundRouteEnded(tabId, 'sink_failed');
    }
  }
}

async function stopCapture({ tabId }) {
  return withTabLock(tabId, async () => {
    const released = await stopRouteUnlocked(tabId);
    return {
      released,
      routes: serializeRoutes(),
    };
  });
}

async function updateTabTitle({ tabId, tabTitle }) {
  return withTabLock(tabId, async () => {
    const route = routes.get(tabId);
    if (route && tabTitle) {
      route.tabTitle = tabTitle;
    }
    return {};
  });
}

async function reconcileDisconnectedDevices() {
  if (routes.size === 0) {
    return;
  }

  let availableIds;
  try {
    const allDevices = await navigator.mediaDevices.enumerateDevices();
    availableIds = new Set(
      allDevices
        .filter((device) => device.kind === 'audiooutput' && device.deviceId)
        .map((device) => device.deviceId)
    );
  } catch {
    return;
  }

  const snapshot = Array.from(routes.entries());
  const releasedTabIds = [];

  for (const [tabId, expectedRoute] of snapshot) {
    await withTabLock(tabId, async () => {
      const current = routes.get(tabId);
      if (!current || current !== expectedRoute || current.stopping) {
        return;
      }
      if (!availableIds.has(current.sinkId)) {
        const released = await stopRouteUnlocked(tabId);
        if (released) {
          releasedTabIds.push(tabId);
        }
      }
    });
  }

  for (const tabId of releasedTabIds) {
    notifyBackgroundRouteEnded(tabId, 'device_disconnected');
  }
}

navigator.mediaDevices.addEventListener('devicechange', () => {
  deviceChangeChain = deviceChangeChain
    .then(() => reconcileDisconnectedDevices())
    .catch(() => {});
});

async function handleMessage(message) {
  switch (message.type) {
    case MSG.GET_ROUTES:
      return { routes: serializeRoutes() };

    case MSG.GET_DEVICES_AND_ROUTES: {
      const deviceInfo = await listAudioOutputs();
      return {
        ...deviceInfo,
        routes: serializeRoutes(),
      };
    }

    case MSG.START_CAPTURE:
      return startCapture(message);

    case MSG.CHANGE_SINK:
      return changeSink(message);

    case MSG.STOP_CAPTURE:
      return stopCapture(message);

    case MSG.UPDATE_TAB_TITLE:
      return updateTabTitle(message);

    default:
      throw createError('UNKNOWN_MESSAGE', 'Mensaje no reconocido en offscreen.');
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.target !== TARGETS.OFFSCREEN) {
    return;
  }

  handleMessage(message)
    .then((data) => sendResponse({ ok: true, ...data }))
    .catch((err) =>
      sendResponse({
        ok: false,
        // DOMException.code is a legacy number; its name identifies the failure.
        code: (typeof err?.code === 'string' ? err.code : err?.name) || 'OFFSCREEN_ERROR',
        error: err?.message || String(err),
      })
    );

  return true;
});
