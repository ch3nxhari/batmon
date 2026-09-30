import { Device } from '../types';

/**
 * The server never exposes apiKey on the public device list, so the dashboard
 * obtains a device's key once through pairing and keeps it locally. The key is
 * the credential for history reads and the real-time socket.
 */
const STORAGE_KEY = 'batmon.deviceKeys';

type DeviceKeyMap = Record<string, string>;

function readAll(): DeviceKeyMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as DeviceKeyMap) : {};
  } catch {
    return {};
  }
}

function writeAll(map: DeviceKeyMap): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
}

export function getDeviceKey(deviceId: string): string | null {
  return readAll()[deviceId] ?? null;
}

export function setDeviceKey(deviceId: string, apiKey: string): void {
  const map = readAll();
  map[deviceId] = apiKey;
  writeAll(map);
}

export function removeDeviceKey(deviceId: string): void {
  const map = readAll();
  delete map[deviceId];
  writeAll(map);
}

export function hasDeviceKey(deviceId: string): boolean {
  return getDeviceKey(deviceId) !== null;
}

export function storeKeysFromPairedDevice(device: Device): void {
  if (!device.apiKey) return;
  setDeviceKey(device.id, device.apiKey);
}

/** Pairing code the user typed, normalized the same way the server does. */
export function normalizePairingCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[\s-]/g, '');
}
