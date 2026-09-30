import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import devicesRouter from './routes/devices';
import batteryRouter from './routes/battery';
import pairingRouter from './routes/pairing';
import { WebSocketService } from './services/websocket';
import { database } from './services/database';

const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 3000;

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
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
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

// Initialize WebSocket
const wsService = new WebSocketService(httpServer);
app.set('ws', wsService);

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  httpServer.close(() => {
    database.close();
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  httpServer.close(() => {
    database.close();
    process.exit(0);
  });
});

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`WebSocket server ready`);
  console.log(`Health check: http://localhost:${PORT}/health`);
});

export { app, httpServer };