import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import devicesRouter from './routes/devices';
import batteryRouter from './routes/battery';
import { database } from './services/database';

const app = express();

// Initialize database on cold start
const initPromise = database.initialize();
if (initPromise && typeof initPromise.then === 'function') {
  initPromise.catch((err: Error) => {
    console.error('Database initialization failed:', err);
  });
}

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
app.get('/health', async (req, res) => {
  try {
    // Test database connection
    await database.getAllDevices();
    res.json({ status: 'ok', timestamp: Date.now(), database: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', timestamp: Date.now(), database: 'disconnected', error: String(err) });
  }
});

// API routes
app.use('/api/devices', devicesRouter);
app.use('/api/battery', batteryRouter);

// Error handler
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

export default app;