const DEVICE_COLLATOR = new Intl.Collator('es', {
  sensitivity: 'base',
  numeric: true,
});

const PSEUDO_DEVICE_IDS = new Set(['default', 'communications']);

export function filterAndSortOutputDevices(mediaDevices) {
  const seen = new Set();
  const outputs = [];

  for (const device of mediaDevices) {
    if (device.kind !== 'audiooutput') {
      continue;
    }
    const id = device.deviceId;
    if (!id || PSEUDO_DEVICE_IDS.has(id) || seen.has(id)) {
      continue;
    }
    seen.add(id);
    outputs.push({
      deviceId: id,
      label: (device.label || '').trim() || 'Dispositivo de audio',
    });
  }

  outputs.sort((a, b) => {
    const byLabel = DEVICE_COLLATOR.compare(a.label, b.label);
    if (byLabel !== 0) {
      return byLabel;
    }
    return a.deviceId.localeCompare(b.deviceId);
  });

  return outputs;
}

export async function queryMicrophonePermission() {
  if (navigator.permissions && typeof navigator.permissions.query === 'function') {
    try {
      const status = await navigator.permissions.query({ name: 'microphone' });
      return status.state;
    } catch {
      // Fallback below
    }
  }
  return 'unknown';
}

export async function listAudioOutputs() {
  const [permissionState, allDevices] = await Promise.all([
    queryMicrophonePermission(),
    navigator.mediaDevices.enumerateDevices(),
  ]);

  const hasLabeledDevice = allDevices.some((device) => Boolean(device.label && device.label.trim()));
  const hasPermission =
    permissionState === 'granted' || (permissionState === 'unknown' && hasLabeledDevice);

  const devices = hasPermission ? filterAndSortOutputDevices(allDevices) : [];

  return {
    devices,
    hasPermission,
    permissionState,
  };
}
