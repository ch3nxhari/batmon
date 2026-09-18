import { BatteryReading, Device, ApiResponse, RegisterDeviceRequest } from '../types';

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

  async getDevice(id: string): Promise<ApiResponse<Device>> {
    return request<Device>(`/devices/${id}`);
  },

  async updateDeviceSettings(id: string, settings: Partial<Device['settings']>): Promise<ApiResponse<Device>> {
    return request<Device>(`/devices/${id}/settings`, {
      method: 'PATCH',
      body: JSON.stringify(settings)
    });
  },

  async deleteDevice(id: string): Promise<ApiResponse<void>> {
    return request<void>(`/devices/${id}`, {
      method: 'DELETE'
    });
  },

  // Battery
  async sendBatteryReading(reading: BatteryReading, apiKey: string): Promise<ApiResponse<void>> {
    return request<void>('/battery', {
      method: 'POST',
      headers: {
        'X-API-Key': apiKey
      },
      body: JSON.stringify(reading)
    });
  },

  async sendBatteryBatch(readings: BatteryReading[], apiKey: string): Promise<ApiResponse<void>> {
    return request<void>('/battery/batch', {
      method: 'POST',
      headers: {
        'X-API-Key': apiKey
      },
      body: JSON.stringify(readings)
    });
  },

  async getBatteryHistory(deviceId: string, params?: {
    limit?: number;
    offset?: number;
    startTime?: number;
    endTime?: number;
  }): Promise<ApiResponse<BatteryReading[]>> {
    const searchParams = new URLSearchParams();
    if (params?.limit) searchParams.set('limit', params.limit.toString());
    if (params?.offset) searchParams.set('offset', params.offset.toString());
    if (params?.startTime) searchParams.set('startTime', params.startTime.toString());
    if (params?.endTime) searchParams.set('endTime', params.endTime.toString());
    
    const query = searchParams.toString();
    return request<BatteryReading[]>(`/battery/${deviceId}${query ? `?${query}` : ''}`);
  }
};