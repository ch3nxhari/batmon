import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { database } from '../services/database';
import { normalizePairingCode } from '../services/pairing';
import { ApiResponse, Device } from '../types';

const router = Router();

const pairSchema = z.object({
  code: z.string().min(1).max(32)
});

const refreshSchema = z.object({
  apiKey: z.string().min(1)
});

/**
 * Redeems a pairing code for the device's credentials. The code is the only
 * secret involved, so the dashboard can obtain its API key without the key
 * ever being exposed on the public device list.
 */
router.post('/', async (req: Request, res: Response) => {
  const parseResult = pairSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ success: false, error: 'Invalid request body', details: parseResult.error.errors });
  }

  const code = normalizePairingCode(parseResult.data.code);
  if (code.length === 0) {
    return res.status(400).json({ success: false, error: 'Pairing code is required' });
  }

  try {
    const deviceId = await database.consumePairingCode(code);
    if (!deviceId) {
      return res.status(401).json({ success: false, error: 'Invalid or expired pairing code' });
    }

    const device = await database.getDeviceById(deviceId);
    if (!device) {
      return res.status(404).json({ success: false, error: 'Device no longer exists' });
    }

    const response: ApiResponse<Device> = { success: true, data: device };
    res.json(response);
  } catch (error) {
    console.error('Pairing error:', error);
    res.status(500).json({ success: false, error: 'Failed to pair device' });
  }
});

/**
 * Lets an already-paired dashboard refresh its device record (name, model,
 * settings) using the API key it stored. Returns no new key material.
 */
router.post('/refresh', async (req: Request, res: Response) => {
  const parseResult = refreshSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ success: false, error: 'Invalid request body' });
  }

  try {
    const device = await database.getDeviceByApiKey(parseResult.data.apiKey);
    if (!device) {
      return res.status(401).json({ success: false, error: 'Invalid API key' });
    }
    const response: ApiResponse<Device> = { success: true, data: device };
    res.json(response);
  } catch (error) {
    console.error('Refresh error:', error);
    res.status(500).json({ success: false, error: 'Failed to refresh device' });
  }
});

export default router;
