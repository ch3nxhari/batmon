import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import devicesRouter from './routes/devices';
import batteryRouter from './routes/battery';
import pairingRouter from './routes/pairing';
import { database } from './services/database';

const app = express();

// The database adapter initializes itself when the singleton is created
// (see services/database.ts). Calling initialize() again here would open a
// second connection on every cold start, which crashes on serverless.

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000'),
  max: parseInt(process.env.RATE_LIMIT_MAX || '100'),
  message: { success: false, error: 'Too many requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api/', limiter);

// Health check
app.get('/health', async (_req, res) => {
  try {
    await database.getAllDevices();
    res.json({ status: 'ok', timestamp: Date.now(), database: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'error', timestamp: Date.now(), database: 'disconnected', error: String(err) });
  }
});

// A pairing code is short, so guesses must be throttled far harder than the
// general API limit.
const pairingLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: parseInt(process.env.PAIRING_RATE_LIMIT_MAX || '10'),
  message: { success: false, error: 'Too many pairing attempts, please try again later' },
  standardHeaders: true,
  legacyHeaders: false
});

// API routes
app.use('/api/devices', devicesRouter);
app.use('/api/battery', batteryRouter);
app.use('/api/pair', pairingLimiter, pairingRouter);

// Error handler
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

export default app;