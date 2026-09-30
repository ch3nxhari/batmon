import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { database } from '../services/database';
import { generateApiKey, generateDeviceId, AuthenticatedRequest, authenticateDevice } from '../services/auth';
import { issuePairingCode } from '../services/pairing';
import { Device, ApiResponse } from '../types';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(1).max(100),
  model: z.string().min(1).max(100),
  androidVersion: z.string().min(1).max(50)
});

const settingsSchema = z.object({
  alertThreshold: z.number().min(1).max(100).optional(),
  criticalThreshold: z.number().min(1).max(100).optional(),
  sendInterval: z.number().min(30).max(86400).optional()
});

// Register new device
router.post('/register', async (req: Request, res: Response) => {
  const parseResult = registerSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ success: false, error: 'Invalid request body', details: parseResult.error.errors });
  }

  const { name, model, androidVersion } = parseResult.data;
  const deviceId = generateDeviceId();
  const apiKey = generateApiKey();
  const now = Date.now();

  const device: Device = {
    id: deviceId,
    name,
    model,
    androidVersion,
    apiKey,
    createdAt: now,
    lastSeen: now,
    settings: {
      alertThreshold: 20,
      criticalThreshold: 10,
      sendInterval: 300
    }
  };

  try {
    await database.createDevice(device);
    const { code, expiresAt } = await issuePairingCode(device.id);
    const response = {
      success: true,
      data: device,
      pairing: { code, expiresAt }
    };
    res.status(201).json(response);
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ success: false, error: 'Failed to register device' });
  }
});

// Get all devices (admin)
router.get('/', async (req: Request, res: Response) => {
  try {
    const devices = await database.getAllDevices();
    const safeDevices = devices.map(({ apiKey, ...device }) => device);
    res.json({ success: true, data: safeDevices });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch devices' });
  }
});

// Get device by ID (authenticated)
router.get('/:id', authenticateDevice, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.device) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  if (req.device.id !== req.params.id) {
    return res.status(403).json({ success: false, error: 'Forbidden' });
  }

  const { apiKey, ...device } = req.device;
  res.json({ success: true, data: device });
});

// Update device settings
router.patch('/:id/settings', authenticateDevice, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.device) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  if (req.device.id !== req.params.id) {
    return res.status(403).json({ success: false, error: 'Forbidden' });
  }

  const parseResult = settingsSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ success: false, error: 'Invalid settings', details: parseResult.error.errors });
  }

  const { alertThreshold, criticalThreshold, sendInterval } = parseResult.data;
  const device = req.device;

  if (alertThreshold !== undefined) device.settings.alertThreshold = alertThreshold;
  if (criticalThreshold !== undefined) device.settings.criticalThreshold = criticalThreshold;
  if (sendInterval !== undefined) device.settings.sendInterval = sendInterval;

  try {
    await database.updateDeviceSettings(device.id, device.settings);
    res.json({ success: true, data: device });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to update settings' });
  }
});

// Delete device
router.delete('/:id', authenticateDevice, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.device) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  if (req.device.id !== req.params.id) {
    return res.status(403).json({ success: false, error: 'Forbidden' });
  }

  try {
    await database.deleteDevice(req.device.id);
    res.json({ success: true, message: 'Device deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to delete device' });
  }
});

export default router;