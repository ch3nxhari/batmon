import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { BatteryReading, Device } from '../types';

const WS_URL = import.meta.env.VITE_WS_URL || 'http://localhost:3000';

interface UseWebSocketOptions {
  apiKey?: string;
  onDeviceOnline?: (deviceId: string) => void;
  onDeviceOffline?: (deviceId: string) => void;
  onBatteryReading?: (reading: BatteryReading) => void;
}

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectedDevices, setConnectedDevices] = useState<string[]>([]);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();

  const connect = useCallback((apiKey: string) => {
    if (socketRef.current?.connected) {
      return;
    }

    const socket = io(WS_URL, {
      auth: { apiKey },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000
    });

    socket.on('connect', () => {
      console.log('WebSocket connected');
      setIsConnected(true);
    });

    socket.on('disconnect', (reason) => {
      console.log('WebSocket disconnected:', reason);
      setIsConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error.message);
      setIsConnected(false);
    });

    socket.on('device:online', ({ deviceId }: { deviceId: string }) => {
      setConnectedDevices(prev => [...new Set([...prev, deviceId])]);
      options.onDeviceOnline?.(deviceId);
    });

    socket.on('device:offline', ({ deviceId }: { deviceId: string }) => {
      setConnectedDevices(prev => prev.filter(id => id !== deviceId));
      options.onDeviceOffline?.(deviceId);
    });

    socket.on('battery:reading', (reading: BatteryReading) => {
      options.onBatteryReading?.(reading);
    });

    socketRef.current = socket;
  }, [options]);

  const disconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setIsConnected(false);
      setConnectedDevices([]);
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }
  }, []);

  const subscribeToDevice = useCallback((deviceId: string) => {
    socketRef.current?.emit('subscribe:device', { deviceId });
  }, []);

  const unsubscribeFromDevice = useCallback((deviceId: string) => {
    socketRef.current?.emit('unsubscribe:device', { deviceId });
  }, []);

  // Auto-connect if apiKey provided
  useEffect(() => {
    if (options.apiKey) {
      connect(options.apiKey);
    }
    return () => disconnect();
  }, [options.apiKey, connect, disconnect]);

  return {
    isConnected,
    connectedDevices,
    connect,
    disconnect,
    subscribeToDevice,
    unsubscribeFromDevice,
    socket: socketRef.current
  };
}