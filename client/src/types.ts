export interface BatteryReading {
  deviceId: string;
  timestamp: number;
  level: number;
  isCharging: boolean;
  chargeType?: 'wireless' | 'wired' | 'unknown';
  temperature?: number;
  health?: 'good' | 'overheat' | 'dead' | 'over_voltage' | 'unknown';
  voltage?: number;
  technology?: string;
}

export interface Device {
  id: string;
  name: string;
  model: string;
  androidVersion: string;
  // The server strips this from the public device list; it is only present on
  // responses that authenticate with a key (e.g. pairing).
  apiKey?: string;
  createdAt: number;
  lastSeen: number;
  settings: DeviceSettings;
  isOnline?: boolean;
  lastReading?: BatteryReading;
}

export interface PairingInfo {
  code: string;
  expiresAt: number;
}

export interface DeviceSettings {
  alertThreshold: number;
  criticalThreshold: number;
  sendInterval: number;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface RegisterDeviceRequest {
  name: string;
  model: string;
  androidVersion: string;
}