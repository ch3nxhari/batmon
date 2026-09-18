import { Request, Response, NextFunction } from 'express';
import { database } from './database';
import { Device } from '../types';

export interface AuthenticatedRequest extends Request {
  device?: Device;
}

export function authenticateDevice(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const apiKey = req.headers['x-api-key'] as string;

  if (!apiKey) {
    res.status(401).json({ success: false, error: 'API key required' });
    return;
  }

  Promise.resolve(database.getDeviceByApiKey(apiKey)).then((device) => {
    if (!device) {
      res.status(401).json({ success: false, error: 'Invalid API key' });
      return;
    }

    req.device = device;
    database.updateDeviceLastSeen(device.id);
    next();
  }).catch(() => {
    res.status(500).json({ success: false, error: 'Auth error' });
  });
}

export function generateApiKey(): string {
  return 'bn_' + Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateDeviceId(): string {
  return 'dev_' + Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}