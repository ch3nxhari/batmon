import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { database } from './database';
import { BatteryReading, Device } from '../types';

interface ClientSocket extends Socket {
  deviceId?: string;
  isAuthenticated: boolean;
}

export class WebSocketService {
  private io: Server;
  private deviceSockets: Map<string, Set<ClientSocket>> = new Map();

  constructor(httpServer: HttpServer) {
    this.io = new Server(httpServer, {
      cors: {
        origin: process.env.CORS_ORIGIN || '*',
        methods: ['GET', 'POST'],
        credentials: true
      },
      transports: ['websocket', 'polling']
    });

    this.setupMiddleware();
    this.setupEventHandlers();
  }

  private setupMiddleware(): void {
    this.io.use(async (socket, next) => {
      const s = socket as unknown as ClientSocket;
      const apiKey = s.handshake.auth.apiKey || s.handshake.query.apiKey;
      
      if (!apiKey) {
        return next(new Error('API key required'));
      }

      const device = await Promise.resolve(database.getDeviceByApiKey(apiKey as string));
      if (!device) {
        return next(new Error('Invalid API key'));
      }

      s.deviceId = (device as Device).id;
      s.isAuthenticated = true;
      next();
    });
  }

  private setupEventHandlers(): void {
    this.io.on('connection', (rawSocket) => {
      const socket = rawSocket as unknown as ClientSocket;
      if (!socket.deviceId) return;

      console.log(`Device connected: ${socket.deviceId}`);

      // Join device room
      socket.join(`device:${socket.deviceId}`);
      
      // Track socket for this device
      if (!this.deviceSockets.has(socket.deviceId)) {
        this.deviceSockets.set(socket.deviceId, new Set());
      }
      this.deviceSockets.get(socket.deviceId)!.add(socket);

      // Notify device is online
      this.io.emit('device:online', { deviceId: socket.deviceId });

      socket.on('disconnect', () => {
        console.log(`Device disconnected: ${socket.deviceId}`);
        const sockets = this.deviceSockets.get(socket.deviceId!);
        if (sockets) {
          sockets.delete(socket);
          if (sockets.size === 0) {
            this.deviceSockets.delete(socket.deviceId!);
            this.io.emit('device:offline', { deviceId: socket.deviceId });
          }
        }
      });

      socket.on('subscribe:device', (data: { deviceId: string }) => {
        // The owning device and any connected dashboard (an authenticated
        // device client) may subscribe to a device room to receive readings.
        if (!data?.deviceId) return;
        if (data.deviceId === socket.deviceId || socket.isAuthenticated) {
          socket.join(`device:${data.deviceId}`);
        }
      });

      socket.on('unsubscribe:device', (data: { deviceId: string }) => {
        socket.leave(`device:${data.deviceId}`);
      });
    });
  }

  // Emit battery reading to all subscribers of a device
  emitBatteryReading(deviceId: string, reading: BatteryReading): void {
    this.io.to(`device:${deviceId}`).emit('battery:reading', reading);
  }

  // Emit device status change
  emitDeviceStatus(deviceId: string, status: 'online' | 'offline'): void {
    this.io.emit(`device:${status}`, { deviceId });
  }

  // Broadcast to all connected clients (admin/dashboard)
  broadcast(event: string, data: unknown): void {
    this.io.emit(event, data);
  }

  // Get connected device count
  getConnectedDevices(): string[] {
    return Array.from(this.deviceSockets.keys());
  }

  // Check if device is online
  isDeviceOnline(deviceId: string): boolean {
    return this.deviceSockets.has(deviceId);
  }

  // Get socket count for a device
  getDeviceSocketCount(deviceId: string): number {
    return this.deviceSockets.get(deviceId)?.size || 0;
  }
}