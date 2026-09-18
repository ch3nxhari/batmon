# Deploy BatMon Client (PWA) to Vercel

## Overview

The client is a **Vite + React + TypeScript + PWA** project. Deploys as static site to Vercel.

## Prerequisites

1. **Server deployed** (see `DEPLOY_VERCEL.md`) - get your server URL
2. **GitHub repo** pushed with client code
3. **Vercel account**

## Step 1: Configure Environment Variables

Create `client/.env.production`:

```env
VITE_API_URL=https://your-server.vercel.app/api
VITE_WS_URL=wss://your-ws-server.railway.app/ws
```

Or set in Vercel Dashboard after import.

## Step 2: Deploy to Vercel

### Option A: Vercel Dashboard (Recommended)

1. Go to [vercel.com/new](https://vercel.com/new)
2. Import `ch3nxhari/batmon` from GitHub
3. **Root Directory**: `client`
4. **Framework Preset**: Vite
5. **Build Command**: `npm run build` (auto-detected)
6. **Output Directory**: `dist` (auto-detected)
7. Add Environment Variables:
   - `VITE_API_URL` = `https://your-server.vercel.app/api`
   - `VITE_WS_URL` = `wss://your-ws-server.railway.app/ws` (optional, for WebSocket)
8. Click **Deploy**

### Option B: Vercel CLI

```bash
cd client
npx vercel login
npx vercel link
# Select existing project or create new
npx vercel --prod
```

## Step 3: Configure Custom Domain (Optional)

1. Vercel Dashboard → Project → Settings → Domains
2. Add `batmon.yourdomain.com`
3. Configure DNS (CNAME to `cname.vercel-dns.com`)
4. Update `CORS_ORIGIN` in server env vars to `https://batmon.yourdomain.com`

## PWA Features Enabled

| Feature | Status | Notes |
|---------|--------|-------|
| Installable | ✅ | `manifest.json` + Service Worker |
| Offline Support | ✅ | Workbox caches static assets + API |
| Auto Update | ✅ | `registerType: 'autoUpdate'` |
| Add to Home Screen | ✅ | Icons + manifest |
| Push Notifications | ⚠️ | Needs Web Push API setup |

## Service Worker (Workbox)

The PWA uses `vite-plugin-pwa` with Workbox:

```typescript
// vite.config.ts
workbox: {
  globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
  runtimeCaching: [{
    urlPattern: /^https:\/\/.*\/api\/.*/,
    handler: 'NetworkFirst',
    options: {
      cacheName: 'api-cache',
      expiration: { maxEntries: 100, maxAgeSeconds: 86400 }
    }
  }]
}
```

- **Static assets**: CacheFirst (cached indefinitely)
- **API calls**: NetworkFirst (24hr cache fallback)

## Real-time Updates

Since Vercel doesn't support WebSockets:

### Option 1: Polling (Default)
Client polls `/api/battery/:deviceId` every 30s

```typescript
// src/hooks/useDevices.ts
useEffect(() => {
  const interval = setInterval(fetchData, 30000);
  return () => clearInterval(interval);
}, []);
```

### Option 2: Server-Sent Events (SSE)
Add to server (`vercel.ts`):
```typescript
app.get('/api/events/:deviceId', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  // Send updates...
});
```
⚠️ Max 30s on Vercel free tier

### Option 3: External WebSocket (Recommended)
Deploy separate WS server on Railway/Render:
```bash
# Railway
railway login
railway init
railway up
```
Set `VITE_WS_URL=wss://your-ws.railway.app/ws`

## Build & Test Locally

```bash
cd client
npm install
cp .env.example .env.local  # Create with your URLs
npm run dev        # http://localhost:5173
npm run build      # Outputs to dist/
npm run preview    # Preview production build
```

## PWA Testing Checklist

- [ ] `npm run build` succeeds
- [ ] `dist/` contains `manifest.webmanifest`, `sw.js`, `workbox-*.js`
- [ ] Icons exist: `pwa-192x192.png`, `pwa-512x512.png`
- [ ] Install prompt shows in Chrome/Edge
- [ ] Works offline (cached assets)
- [ ] Auto-updates on new deployment
- [ ] Notifications work (if implemented)

## Vercel Config (vercel.json) - Optional

Create `client/vercel.json` for custom headers:

```json
{
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "X-Frame-Options", "value": "DENY" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" }
      ]
    },
    {
      "source": "/sw.js",
      "headers": [
        { "key": "Service-Worker-Allowed", "value": "/" },
        { "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" }
      ]
    },
    {
      "source": "/manifest.webmanifest",
      "headers": [
        { "key": "Content-Type", "value": "application/manifest+json" }
      ]
    }
  ],
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

## Environment Variables Reference

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_API_URL` | ✅ | Server REST API base URL |
| `VITE_WS_URL` | ❌ | WebSocket server URL (for real-time) |

## Troubleshooting

### "Manifest not found"
- Ensure `manifest.json` in `public/`
- Check `vite.config.ts` PWA config

### Service Worker not registering
- Must serve over HTTPS (Vercel provides)
- Check browser DevTools → Application → Service Workers

### Icons not showing
- Verify `pwa-192x192.png` and `pwa-512x512.png` in `public/`
- Check manifest.json paths match

### API calls failing
- Verify `VITE_API_URL` in Vercel env vars
- Check CORS on server (`CORS_ORIGIN` includes client domain)
- Network tab → check request URL

### Build fails
- `npm run build` locally first
- Check TypeScript errors: `npx tsc --noEmit`

## Production Checklist

- [ ] Server deployed and healthy
- [ ] `VITE_API_URL` set in Vercel
- [ ] `VITE_WS_URL` set (if using WebSocket)
- [ ] PWA icons in `public/`
- [ ] `npm run build` passes locally
- [ ] Vercel build succeeds
- [ ] Custom domain configured
- [ ] Server `CORS_ORIGIN` updated to client domain
- [ ] PWA installable on mobile/desktop
- [ ] Offline mode works
- [ ] Auto-update works

## Cost (Free Tier)

| Resource | Limit |
|----------|-------|
| Bandwidth | 100GB/month |
| Function Invocations | N/A (static) |
| Build Minutes | 6000/month |
| Projects | Unlimited |