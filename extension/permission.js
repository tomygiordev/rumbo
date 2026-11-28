import { listAudioOutputs } from './shared/devices.js';

const statusBoxEl = document.getElementById('status-box');
const requestBtnEl = document.getElementById('request-btn');
const closeBtnEl = document.getElementById('close-btn');

let requesting = false;

function setStatus(kind, message) {
  statusBoxEl.className =
    kind === 'ok' ? 'status is-ok' : kind === 'error' ? 'status is-error' : 'status';
  statusBoxEl.textContent = message;
}

function formatGrantedMessage(count) {
  if (count === 0) {
    return 'Permiso otorgado. Ya podés cerrar esta pestaña y usar Salida de audio.';
  }
  const noun = count === 1 ? 'dispositivo de salida' : 'dispositivos de salida';
  return `Permiso otorgado. Se detectaron ${count} ${noun}. Ya podés cerrar esta pestaña.`;
}

async function showGrantedState() {
  const { devices } = await listAudioOutputs();
  setStatus('ok', formatGrantedMessage(devices.length));
  requestBtnEl.hidden = true;
  closeBtnEl.hidden = false;
  closeBtnEl.focus();
}

async function requestPermissionOnce() {
  if (requesting) {
    return;
  }
  requesting = true;
  requestBtnEl.disabled = true;

  // Already granted from the site settings (works even without a microphone).
  if ((await listAudioOutputs()).hasPermission) {
    requesting = false;
    await showGrantedState();
    return;
  }
  setStatus('info', 'Aceptá el aviso del navegador para habilitar la lista de salidas...');

  let stream = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    if (err?.name === 'NotFoundError') {
      setStatus(
        'error',
        'No se detectó ningún micrófono en Windows. Chromium exige una entrada de audio disponible para otorgar este permiso.'
      );
    } else if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
      setStatus(
        'error',
        'Permiso denegado o descartado. Si lo bloqueaste, habilitá el micrófono para esta extensión desde el ícono de configuración en la barra de direcciones y volvé a intentar.'
      );
    } else if (err?.name === 'NotReadableError' || err?.name === 'AbortError') {
      setStatus(
        'error',
        'No se pudo consultar el micrófono porque otra aplicación lo está usando. Intentá de nuevo.'
      );
    } else {
      setStatus('error', 'No se pudo obtener el permiso de audio. Intentá de nuevo.');
    }
    requestBtnEl.disabled = false;
    requestBtnEl.textContent = 'Volver a intentar';
    requestBtnEl.hidden = false;
    requesting = false;
    return;
  } finally {
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore stop errors.
        }
      }
    }
  }

  requesting = false;
  await showGrantedState();
}

async function init() {
  const { hasPermission, permissionState } = await listAudioOutputs();

  if (hasPermission) {
    await showGrantedState();
    return;
  }

  if (permissionState === 'denied') {
    setStatus(
      'error',
      'El permiso está bloqueado para esta extensión. Habilitalo desde el ícono de configuración en la barra de direcciones y presioná "Volver a intentar".'
    );
    requestBtnEl.textContent = 'Volver a intentar';
    requestBtnEl.disabled = false;
    requestBtnEl.hidden = false;
    return;
  }

  await requestPermissionOnce();
}

requestBtnEl.addEventListener('click', () => {
  requestPermissionOnce();
});

closeBtnEl.addEventListener('click', () => {
  window.close();
});

navigator.mediaDevices.addEventListener('devicechange', async () => {
  const { hasPermission } = await listAudioOutputs();
  if (hasPermission && !requesting) {
    await showGrantedState();
  }
});

init();
