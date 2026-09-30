# Contribution Rules

- All activities MUST use English: code, identifiers, comments, commit messages, documentation, issues, and pull requests.
- The only exception is user-facing communication when the user addresses the project in another language.

---

# BatMon - Battery Notification System - Project Specification

## Overview
Sistem notifikasi baterai cross-platform yang terdiri dari:
1. **Android App** - Mengirim status baterai ke server web
2. **Web Dashboard** - Menerima dan menampilkan data baterai (installable sebagai PWA di Linux)

## Architecture

```
┌─────────────┐     HTTPS/WS      ┌──────────────┐     ┌─────────────────┐
│  Android    │ ───────────────▶  │  Web Server  │ ◀── │  Linux Client   │
│  (Sender)   │  Battery Data     │  (API + WS)  │     │  (PWA/Reader)   │
└─────────────┘                   └──────────────┘     └─────────────────┘
```

## Components

### 1. Android App (Kotlin + Jetpack Compose)
- **Package**: `com.batmon.sender`
- **Min SDK**: 24 (Android 7.0)
- **Target SDK**: 34
- **Permissions**: 
  - `BATTERY_STATS` (opsional, untuk detail)
  - `FOREGROUND_SERVICE` (untuk background monitoring)
  - `INTERNET`
- **Features**:
  - Foreground service monitoring battery level, charging status, temperature, health
  - Configurable send interval (default 5 menit, minimal 30 detik)
  - WebSocket connection untuk real-time update
  - Offline queue dengan Room database
  - Settings: server URL, interval, thresholds (low battery alert)

### 2. Web Server (Node.js + Express + Socket.io)
- **Runtime**: Node.js 20+
- **Framework**: Express + Socket.io
- **Database**: SQLite (better-sqlite3) untuk simplicity, migrasi ke PostgreSQL nanti
- **API Endpoints**:
  - `POST /api/devices/register` - Register device
  - `POST /api/battery` - Receive battery data
  - `GET /api/devices` - List registered devices
  - `GET /api/battery/:deviceId` - Get history
  - `WS /ws` - Real-time updates
- **Auth**: Simple API key per device (HMAC-SHA256)

### 3. Linux Client (PWA / Electron / Tauri)
- **Option A: PWA** (Recommended - installable di Linux via browser)
  - Service Worker untuk offline
  - Web Push API untuk notifikasi
  - Installable via Chrome/Edge/Firefox di Linux
- **Option B: Tauri** (Native Rust + WebView)
  - Lebih native, smaller bundle
  - System tray support
- **Features**:
  - Real-time dashboard (WebSocket)
  - Device list dengan status online/offline
  - Battery history charts (Chart.js / uPlot)
  - Alert notifications (low battery, charging complete, temperature warning)
  - Multi-device support

## Data Models

```typescript
// Battery Reading
interface BatteryReading {
  deviceId: string;
  timestamp: number;
  level: number;           // 0-100
  isCharging: boolean;
  chargeType?: 'wireless' | 'wired' | 'unknown';
  temperature?: number;    // Celsius * 10
  health?: 'good' | 'overheat' | 'dead' | 'over_voltage' | 'unknown';
  voltage?: number;        // mV
  technology?: string;     // Li-ion, Li-poly, etc.
}

// Device Info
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

## Project Structure

```
batmon/
├── AGENTS.md                 # This file
├── android/                  # Android App (Gradle + Kotlin)
│   ├── app/
│   │   ├── src/main/
│   │   │   ├── java/com/batmon/sender/
│   │   │   │   ├── MainActivity.kt
│   │   │   │   ├── service/BatteryMonitorService.kt
│   │   │   │   ├── network/ApiClient.kt
│   │   │   │   ├── database/BatteryDatabase.kt
│   │   │   │   └── model/
│   │   │   └── res/
│   │   └── build.gradle.kts
│   ├── settings.gradle.kts
│   └── build.gradle.kts
├── server/                   # Web Server (Node.js)
│   ├── package.json
│   ├── src/
│   │   ├── index.ts
│   │   ├── routes/
│   │   │   ├── devices.ts
│   │   │   └── battery.ts
│   │   ├── services/
│   │   │   ├── database.ts
│   │   │   ├── auth.ts
│   │   │   └── websocket.ts
│   │   └── types.ts
│   ├── tsconfig.json
│   └── database.sqlite
├── client/                   # Linux Client (PWA - Vite + React + TS)
│   ├── package.json
│   ├── index.html
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── components/
│   │   │   ├── DeviceList.tsx
│   │   │   ├── BatteryChart.tsx
│   │   │   └── Settings.tsx
│   │   ├── hooks/
│   │   │   ├── useWebSocket.ts
│   │   │   └── useDevices.ts
│   │   ├── services/api.ts
│   │   └── types.ts
│   ├── public/
│   │   ├── manifest.json
│   │   └── sw.js
│   ├── tsconfig.json
│   └── vite.config.ts
└── docker-compose.yml        # Optional: untuk deployment mudah
```

## Development Phases

### Phase 1: Core Android + Server (Week 1-2)
- [ ] Android: Foreground service + battery reading
- [ ] Android: HTTP POST to server
- [ ] Server: Express + SQLite + device registration
- [ ] Server: Battery data ingestion + basic API

### Phase 2: Real-time + Web Client (Week 2-3)
- [ ] Server: Socket.io WebSocket
- [ ] Android: WebSocket connection + reconnection logic
- [ ] Client: PWA setup (Vite + React + TS)
- [ ] Client: Real-time dashboard + charts

### Phase 3: Polish & Installability (Week 3-4)
- [ ] Android: Settings UI, offline queue, notifications
- [ ] Client: PWA manifest, service worker, install prompt
- [ ] Client: System notifications (Web Push / Notification API)
- [ ] Docker compose untuk deployment
- [ ] Documentation & README

## Tech Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Android Language | Kotlin | Modern, Google recommended |
| Android UI | Jetpack Compose | Declarative, less boilerplate |
| Background Work | Foreground Service | Reliable, user-visible, survives doze |
| Network | Retrofit + OkHttp + Socket.io client | Type-safe, interceptor support |
| Local DB | Room | SQLite abstraction, compile-time checks |
| Server Runtime | Node.js 20 | JS/TS shared types, Socket.io native |
| Server Framework | Express + Socket.io | Simple, well-known, good WS support |
| Server DB | SQLite (better-sqlite3) | Zero-config, file-based, sufficient for MVP |
| Client Framework | React + TypeScript + Vite | Fast HMR, PWA plugin, type safety |
| Client Charts | uPlot | Lightweight, fast, no deps |
| PWA | Vite PWA Plugin | Workbox-based, zero-config |
| Auth | API Key (HMAC) | Simple, no OAuth complexity for MVP |

## Configuration

### Android (local.properties atau buildConfig)
```properties
SERVER_URL=https://your-server.com
WS_URL=wss://your-server.com/ws
```

### Server (.env)
```env
PORT=3000
NODE_ENV=production
DB_PATH=./database.sqlite
CORS_ORIGIN=https://your-client-domain.com
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=100
```

### Client (.env)
```env
VITE_API_URL=https://your-server.com/api
VITE_WS_URL=wss://your-server.com/ws
```

## Security Considerations
- HTTPS/WSS only in production
- API key per device, rotated on re-registration
- Rate limiting on ingestion endpoint
- Input validation on all endpoints
- No sensitive data in battery readings
- CORS configured for client domain only

## Testing Strategy
- **Android**: Unit tests (JUnit + MockK), Instrumented tests (Espresso)
- **Server**: Vitest for unit, Supertest for API integration
- **Client**: Vitest + React Testing Library
- **E2E**: Playwright (optional, later)

## Deployment
- **Android**: Play Store / Direct APK / F-Droid
- **Server**: VPS (systemd + nginx reverse proxy) atau Docker
- **Client**: Static hosting (Netlify, Vercel, Cloudflare Pages) + PWA
- **Linux Install**: Browser "Install" button → creates .desktop entry

## Next Steps
1. Initialize git repo
2. Create Android project structure
3. Create Node.js server project
4. Create Vite React PWA client
5. Implement Phase 1 features