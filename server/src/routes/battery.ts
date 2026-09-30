import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { database } from '../services/database';
import { AuthenticatedRequest, authenticateDevice } from '../services/auth';
import { BatteryReading, ApiResponse } from '../types';

const router = Router();

const readingSchema = z.object({
  deviceId: z.string().optional(),
  timestamp: z.number(),
  level: z.number().min(0).max(100),
  isCharging: z.boolean(),
  chargeType: z.enum(['wireless', 'wired', 'unknown']).optional(),
  temperature: z.number().optional(),
  health: z.enum(['good', 'overheat', 'dead', 'over_voltage', 'unknown']).optional(),
  voltage: z.number().optional(),
  technology: z.string().optional()
});

const batchSchema = z.array(readingSchema).min(1).max(100);

const historyQuerySchema = z.object({
  limit: z.coerce.number().min(1).max(1000).default(100),
  offset: z.coerce.number().min(0).default(0),
  startTime: z.coerce.number().optional(),
  endTime: z.coerce.number().optional()
});

// Single battery reading
router.post('/', authenticateDevice, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.device) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  const parseResult = readingSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ success: false, error: 'Invalid reading data', details: parseResult.error.errors });
  }

  const reading = { ...parseResult.data, deviceId: parseResult.data.deviceId ?? req.device.id };

  if (reading.deviceId !== req.device.id) {
    return res.status(403).json({ success: false, error: 'Device ID mismatch' });
  }

  try {
    const readingId = await database.insertReading(reading);
    
    req.app.get('ws')?.emitBatteryReading(req.device.id, reading);
    
    const response: ApiResponse<{ id: number }> = {
      success: true,
      data: { id: readingId }
    };
    res.status(201).json(response);
  } catch (error) {
    console.error('Battery reading error:', error);
    res.status(500).json({ success: false, error: 'Failed to save reading' });
  }
});

// Batch battery readings
router.post('/batch', authenticateDevice, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.device) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  const parseResult = batchSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ success: false, error: 'Invalid batch data', details: parseResult.error.errors });
  }

  const readings = parseResult.data.map((r) => ({
    ...r,
    deviceId: r.deviceId ?? req.device!.id
  }));

  const invalidReadings = readings.filter(r => r.deviceId !== req.device!.id);
  if (invalidReadings.length > 0) {
    return res.status(403).json({ success: false, error: 'Device ID mismatch in batch' });
  }

  try {
    const ids = await database.insertReadings(readings);
    
    const latest = readings[readings.length - 1];
    req.app.get('ws')?.emitBatteryReading(req.device.id, latest);
    
    const response: ApiResponse<{ count: number; ids: number[] }> = {
      success: true,
      data: { count: readings.length, ids }
    };
    res.status(201).json(response);
  } catch (error) {
    console.error('Batch battery reading error:', error);
    res.status(500).json({ success: false, error: 'Failed to save readings' });
  }
});

// Get battery history for device
router.get('/:deviceId', authenticateDevice, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.device) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  if (req.device.id !== req.params.deviceId) {
    return res.status(403).json({ success: false, error: 'Forbidden' });
  }

  const parseResult = historyQuerySchema.safeParse(req.query);
  if (!parseResult.success) {
    return res.status(400).json({ success: false, error: 'Invalid query parameters', details: parseResult.error.errors });
  }

  const { limit, offset, startTime, endTime } = parseResult.data;

  try {
    const readings = await database.getBatteryHistory(req.device.id, limit, offset, startTime, endTime);
    res.json({ success: true, data: readings });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch history' });
  }
});

// Get unsynced readings (for Android app to retry)
router.get('/:deviceId/unsynced', authenticateDevice, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.device) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  if (req.device.id !== req.params.deviceId) {
    return res.status(403).json({ success: false, error: 'Forbidden' });
  }

  const limit = Math.min(parseInt(req.query.limit as string) || 100, 500);

  try {
    const readings = await database.getUnsyncedReadings(req.device.id, limit);
    res.json({ success: true, data: readings });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch unsynced readings' });
  }
});

// Mark readings as synced
router.post('/:deviceId/synced', authenticateDevice, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.device) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  if (req.device.id !== req.params.deviceId) {
    return res.status(403).json({ success: false, error: 'Forbidden' });
  }

  const ids = req.body.ids as number[];
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, error: 'Invalid IDs array' });
  }

  try {
    await database.markAsSynced(ids);
    res.json({ success: true, message: 'Marked as synced' });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to mark as synced' });
  }
});

export default router;