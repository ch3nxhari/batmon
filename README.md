# BatMon

Cross-platform battery monitoring system with Android sender, Node.js server, and PWA client.

## Architecture

```
┌─────────────┐     HTTPS/WS      ┌──────────────┐     ┌─────────────────┐
│  Android    │ ───────────────▶  │  Web Server  │ ◀── │  Linux Client   │
│  (Sender)   │  Battery Data     │  (API + WS)  │     │  (PWA/Reader)   │
└─────────────┘                   └──────────────┘     └─────────────────┘
```

## Components

### 1. Android App (`/android`)
- **Stack**: Kotlin, Jetpack Compose, Room, Retrofit, Socket.io
- **Features**: Foreground service, offline queue, configurable intervals
- **Min SDK**: 24 (Android 7.0)
- **Package**: `com.batmon.sender`

### 2. Web Server (`/server`)
- **Stack**: Node.js 20, Express, Socket.io, SQLite (better-sqlite3)
- **API**: REST + WebSocket for real-time updates
- **Auth**: API Key per device (HMAC-SHA256)
- **Docker**: `batmon-server`

### 3. Linux Client (`/client`)
- **Stack**: React 18, TypeScript, Vite, PWA (Workbox), uPlot charts
- **Features**: Real-time dashboard, installable PWA, offline support
- **Docker**: `batmon-client`

## Quick Start

### Prerequisites
- Node.js 20+
- Android Studio (for Android app)
- Docker (optional)

### Development

#### Server
```bash
cd server
npm install
npm run dev
```

#### Client
```bash
cd client
npm install
npm run dev
```

#### Android
Open `/android` in Android Studio and run.

### Docker Deployment
```bash
docker-compose up -d
```

Builds images: `batmon-server`, `batmon-client`, with volume `batmon-data`.

## Configuration

### Server (`.env`)
```env
PORT=3000
NODE_ENV=production
DB_PATH=./database.sqlite
CORS_ORIGIN=https://your-client-domain.com
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=100
```

### Client (`.env`)
```env
VITE_API_URL=https://your-server.com/api
VITE_WS_URL=wss://your-server.com/ws
```

### Android (`local.properties`)
```properties
SERVER_URL=https://your-server.com
WS_URL=wss://your-server.com/ws
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/devices/register` | Register new device |
| GET | `/api/devices` | List all devices |
| GET | `/api/devices/:id` | Get device info |
| PATCH | `/api/devices/:id/settings` | Update device settings |
| DELETE | `/api/devices/:id` | Delete device |
| POST | `/api/battery` | Send single reading |
| POST | `/api/battery/batch` | Send batch readings |
| GET | `/api/battery/:deviceId` | Get battery history |
| WS | `/ws` | Real-time updates |

## Data Models

### Battery Reading
```typescript
interface BatteryReading {
  deviceId: string;
  timestamp: number;
  level: number;           // 0-100
  isCharging: boolean;
  chargeType?: 'wireless' | 'wired' | 'unknown';
  temperature?: number;    // Celsius * 10
  health?: 'good' | 'overheat' | 'dead' | 'over_voltage' | 'unknown';
  voltage?: number;        // mV
  technology?: string;
}
```

### Device
```typescript
interface Device {
  id: string;
  name: string;
  model: string;
  androidVersion: string;
  apiKey: string;
  createdAt: number;
  lastSeen: number;
  settings: {
    alertThreshold: number;      // default 20%
    criticalThreshold: number;   // default 10%
    sendInterval: number;        // seconds
  };
}
```

## Development Phases

### Phase 1: Core (Week 1-2)
- [x] Android: Foreground service + battery reading
- [x] Android: HTTP POST to server
- [x] Server: Express + SQLite + device registration
- [x] Server: Battery data ingestion + basic API

### Phase 2: Real-time (Week 2-3)
- [x] Server: Socket.io WebSocket
- [x] Android: WebSocket connection + reconnection
- [x] Client: PWA setup (Vite + React + TS)
- [x] Client: Real-time dashboard + charts

### Phase 3: Polish (Week 3-4)
- [ ] Android: Settings UI, offline queue, notifications
- [ ] Client: PWA manifest, service worker, install prompt
- [ ] Client: System notifications (Web Push)
- [ ] Docker compose for deployment
- [ ] Documentation

## Security

- HTTPS/WSS only in production
- API key per device, rotated on re-registration
- Rate limiting on ingestion endpoints
- Input validation on all endpoints
- CORS configured for client domain only

## Testing

```bash
# Server tests
cd server && npm test

# Client tests
cd client && npm test

# Android tests
./gradlew test
```

## License

MIT