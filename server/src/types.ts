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
  apiKey: string;
  createdAt: number;
  lastSeen: number;
  settings: DeviceSettings;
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

export interface BatteryHistoryQuery {
  deviceId: string;
  limit?: number;
  offset?: number;
  startTime?: number;
  endTime?: number;
}