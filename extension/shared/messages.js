export const TARGETS = Object.freeze({
  BACKGROUND: 'background',
  OFFSCREEN: 'offscreen',
  POPUP: 'popup',
});

export const MSG = Object.freeze({
  // Popup -> Background
  GET_STATE: 'GET_STATE',
  ROUTE_TAB: 'ROUTE_TAB',
  RELEASE_TAB: 'RELEASE_TAB',
  OPEN_PERMISSION_PAGE: 'OPEN_PERMISSION_PAGE',

  // Background -> Offscreen
  GET_ROUTES: 'GET_ROUTES',
  GET_DEVICES_AND_ROUTES: 'GET_DEVICES_AND_ROUTES',
  START_CAPTURE: 'START_CAPTURE',
  CHANGE_SINK: 'CHANGE_SINK',
  STOP_CAPTURE: 'STOP_CAPTURE',
  UPDATE_TAB_TITLE: 'UPDATE_TAB_TITLE',

  // Offscreen -> Background
  ROUTE_ENDED: 'ROUTE_ENDED',

  // Background -> Popup
  ROUTES_CHANGED: 'ROUTES_CHANGED',
});

export const ERROR_CODES = Object.freeze({
  USER_FACING: 'USER_FACING',
  ROUTE_NOT_FOUND: 'ROUTE_NOT_FOUND',
  UNCAPTURABLE: 'UNCAPTURABLE',
  SINK_FAILED: 'SINK_FAILED',
});

export function createError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

export function createTabLocker() {
  const locks = new Map();

  return function withTabLock(tabId, task) {
    const previous = locks.get(tabId) || Promise.resolve();
    const result = previous.then(task);
    const settled = result.then(
      () => {},
      () => {}
    );
    const tracked = settled.then(() => {
      if (locks.get(tabId) === tracked) {
        locks.delete(tabId);
      }
    });
    locks.set(tabId, tracked);
    return result;
  };
}

const RESTRICTED_PREFIXES = [
  'chrome://',
  'brave://',
  'edge://',
  'opera://',
  'vivaldi://',
  'extension://',
  'chrome-extension://',
  'chrome-search://',
  'devtools://',
  'about:',
  'view-source:',
];

const WEBSTORE_PREFIXES = [
  'https://chrome.google.com/webstore',
  'http://chrome.google.com/webstore',
  'https://chromewebstore.google.com',
  'http://chromewebstore.google.com',
  'https://microsoftedge.microsoft.com/addons',
  'https://addons.opera.com',
];

export function getUncapturableReason(url) {
  if (!url || typeof url !== 'string') {
    return null;
  }
  const lower = url.toLowerCase();
  if (WEBSTORE_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return 'No se puede capturar el audio en la tienda de extensiones.';
  }
  if (RESTRICTED_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return 'No se puede capturar el audio de páginas internas del navegador.';
  }
  return null;
}

export function formatError(err) {
  if (err && (err.code === ERROR_CODES.USER_FACING || err.code === ERROR_CODES.UNCAPTURABLE)) {
    return err.message;
  }

  const raw = String(err?.message || err || '');
  const lower = raw.toLowerCase();
  // Errors relayed from the offscreen document carry the DOMException name in `code`.
  const name = typeof err?.code === 'string' ? err.code : err?.name;

  if (
    lower.includes('chrome pages cannot be captured') ||
    lower.includes('extension has not been invoked') ||
    lower.includes('cannot capture') ||
    lower.includes('activetab') ||
    lower.includes('cannot be captured')
  ) {
    return 'No se puede capturar el audio de esta página (las páginas internas del navegador y las tiendas de extensiones no lo permiten).';
  }

  if (lower.includes('active stream') || lower.includes('already being captured')) {
    return 'Esta pestaña ya tiene una captura de audio activa.';
  }

  if (
    name === 'NotFoundError' ||
    lower.includes('notfounderror') ||
    lower.includes('requested device not found') ||
    lower.includes('sink') && lower.includes('not found')
  ) {
    return 'El dispositivo de salida elegido ya no está disponible.';
  }

  if (
    name === 'NotAllowedError' ||
    lower.includes('notallowederror') ||
    lower.includes('permission denied')
  ) {
    return 'Falta permiso para acceder al dispositivo de audio.';
  }

  if (
    name === 'AbortError' ||
    name === 'NotReadableError' ||
    lower.includes('aborterror') ||
    lower.includes('notreadableerror')
  ) {
    return 'No se pudo usar el dispositivo de salida elegido. Probá con otro.';
  }

  if (err && err.code === ERROR_CODES.SINK_FAILED && err.message) {
    return err.message;
  }

  return 'No se pudo cambiar la salida de audio.';
}
