import { BatteryReading, Device, ApiResponse, RegisterDeviceRequest, PairingInfo } from '../types';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  const response = await fetch(`${API_URL}${endpoint}`, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers
    },
    ...options
  });

  const data = await response.json();
  return data;
}

function authHeaders(apiKey: string): Record<string, string> {
  return { 'X-API-Key': apiKey };
}

export interface PairResponse extends ApiResponse<Device> {
  pairing?: PairingInfo;
}

export const api = {
  // Devices
  async registerDevice(device: RegisterDeviceRequest): Promise<ApiResponse<Device>> {
    return request<Device>('/devices/register', {
      method: 'POST',
      body: JSON.stringify(device)
    });
  },

  async getDevices(): Promise<ApiResponse<Device[]>> {
    return request<Device[]>('/devices');
  },

  async getDevice(id: string, apiKey: string): Promise<ApiResponse<Device>> {
    return request<Device>(`/devices/${id}`, { headers: authHeaders(apiKey) });
  },

  async updateDeviceSettings(
    id: string,
    settings: Partial<Device['settings']>,
    apiKey: string
  ): Promise<ApiResponse<Device>> {
    return request<Device>(`/devices/${id}/settings`, {
      method: 'PATCH',
      headers: authHeaders(apiKey),
      body: JSON.stringify(settings)
    });
  },

  async deleteDevice(id: string, apiKey: string): Promise<ApiResponse<void>> {
    return request<void>(`/devices/${id}`, {
      method: 'DELETE',
      headers: authHeaders(apiKey)
    });
  },

  // Pairing
  async pairDevice(code: string): Promise<ApiResponse<Device>> {
    return request<Device>('/pair', {
      method: 'POST',
      body: JSON.stringify({ code })
    });
  },

  async refreshPairedDevice(apiKey: string): Promise<ApiResponse<Device>> {
    return request<Device>('/pair/refresh', {
      method: 'POST',
      body: JSON.stringify({ apiKey })
    });
  },

  // Battery
  async sendBatteryReading(reading: BatteryReading, apiKey: string): Promise<ApiResponse<void>> {
    return request<void>('/battery', {
      method: 'POST',
      headers: authHeaders(apiKey),
      body: JSON.stringify(reading)
    });
  },

  async sendBatteryBatch(readings: BatteryReading[], apiKey: string): Promise<ApiResponse<void>> {
    return request<void>('/battery/batch', {
      method: 'POST',
      headers: authHeaders(apiKey),
      body: JSON.stringify(readings)
    });
  },

  async getBatteryHistory(
    deviceId: string,
    apiKey: string,
    params?: {
      limit?: number;
      offset?: number;
      startTime?: number;
      endTime?: number;
    }
  ): Promise<ApiResponse<BatteryReading[]>> {
    const searchParams = new URLSearchParams();
    if (params?.limit) searchParams.set('limit', params.limit.toString());
    if (params?.offset) searchParams.set('offset', params.offset.toString());
    if (params?.startTime) searchParams.set('startTime', params.startTime.toString());
    if (params?.endTime) searchParams.set('endTime', params.endTime.toString());

    const query = searchParams.toString();
    return request<BatteryReading[]>(
      `/battery/${deviceId}${query ? `?${query}` : ''}`,
      { headers: authHeaders(apiKey) }
    );
  }
};
