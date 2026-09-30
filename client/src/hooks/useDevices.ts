import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { Device, BatteryReading } from '../types';
import { api } from '../services/api';
import { getDeviceKey, removeDeviceKey } from '../services/deviceKeys';

interface DeviceState {
  devices: Device[];
  selectedDeviceId: string | null;
  isLoading: boolean;
  error: string | null;
  
  // Actions
  fetchDevices: () => Promise<void>;
  registerDevice: (device: { name: string; model: string; androidVersion: string }) => Promise<Device | null>;
  selectDevice: (deviceId: string | null) => void;
  updateDevice: (device: Device) => void;
  updateDeviceReading: (deviceId: string, reading: BatteryReading) => void;
  setDeviceOnline: (deviceId: string, isOnline: boolean) => void;
  deleteDevice: (deviceId: string) => Promise<void>;
  clearError: () => void;
}

export const useDeviceStore = create<DeviceState>()(
  devtools(
    (set) => ({
      devices: [],
      selectedDeviceId: null,
      isLoading: false,
      error: null,

      fetchDevices: async () => {
        set({ isLoading: true, error: null });
        try {
          const response = await api.getDevices();
          if (response.success && response.data) {
            set({ devices: response.data, isLoading: false });
          } else {
            set({ error: response.error || 'Failed to fetch devices', isLoading: false });
          }
        } catch (error) {
          set({ error: (error as Error).message, isLoading: false });
        }
      },

      registerDevice: async (device) => {
        set({ isLoading: true, error: null });
        try {
          const response = await api.registerDevice(device);
          if (response.success && response.data) {
            set(state => ({ 
              devices: [...state.devices, response.data!], 
              isLoading: false 
            }));
            return response.data;
          } else {
            set({ error: response.error || 'Registration failed', isLoading: false });
            return null;
          }
        } catch (error) {
          set({ error: (error as Error).message, isLoading: false });
          return null;
        }
      },

      selectDevice: (deviceId) => {
        set({ selectedDeviceId: deviceId });
      },

      updateDevice: (device) => {
        set(state => ({
          devices: state.devices.map(d => d.id === device.id ? device : d)
        }));
      },

      updateDeviceReading: (deviceId, reading) => {
        set(state => ({
          devices: state.devices.map(d => 
            d.id === deviceId ? { ...d, lastReading: reading, lastSeen: reading.timestamp } : d
          )
        }));
      },

      setDeviceOnline: (deviceId, isOnline) => {
        set(state => ({
          devices: state.devices.map(d => 
            d.id === deviceId ? { ...d, isOnline } : d
          )
        }));
      },

      deleteDevice: async (deviceId) => {
        const apiKey = getDeviceKey(deviceId);
        if (!apiKey) {
          set({ error: 'This device is not paired yet', isLoading: false });
          return;
        }

        set({ isLoading: true, error: null });
        try {
          const response = await api.deleteDevice(deviceId, apiKey);
          if (response.success) {
            removeDeviceKey(deviceId);
            set(state => ({
              devices: state.devices.filter(d => d.id !== deviceId),
              selectedDeviceId: state.selectedDeviceId === deviceId ? null : state.selectedDeviceId,
              isLoading: false
            }));
          } else {
            set({ error: response.error || 'Failed to delete device', isLoading: false });
          }
        } catch (error) {
          set({ error: (error as Error).message, isLoading: false });
        }
      },

      clearError: () => {
        set({ error: null });
      }
    }),
    { name: 'device-store' }
  )
);