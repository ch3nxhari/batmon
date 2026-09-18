# Deploy BatMon Server to Vercel

## Overview

Vercel deployment for BatMon server uses **REST API only** (no WebSockets). For real-time updates, use a separate WebSocket server (Railway, Render, Fly.io) or services like Pusher/Ably.

## Prerequisites

1. **GitHub account** with this repo pushed
2. **Vercel account** (free tier)
3. **PostgreSQL database** (free tier available at):
   - [Neon](https://neon.tech) - Recommended
   - [Turso](https://turso.tech) - libSQL/PostgreSQL compatible
   - [Supabase](https://supabase.com) - PostgreSQL + Auth
   - [PlanetScale](https://planetscale.com) - MySQL compatible

## Step 1: Prepare PostgreSQL Database

### Neon (Recommended)
1. Go to [neon.tech](https://neon.tech) → Create Project
2. Copy connection string: `postgresql://user:pass@ep-xxx.us-east-1.aws.neon.tech/dbname?sslmode=require`
3. Save for Step 3

### Supabase
1. Go to [supabase.com](https://supabase.com) → New Project
2. Settings → Database → Connection string → URI
3. Save for Step 3

## Step 2: Push to GitHub

```bash
git add .
git commit -m "Prepare for Vercel deployment"
git push origin main
```

## Step 3: Deploy to Vercel

### Option A: Vercel Dashboard (GUI)
1. Go to [vercel.com/new](https://vercel.com/new)
2. Import your GitHub repo `batmon`
3. **Root Directory**: `server`
4. **Framework Preset**: Other
5. Click **Deploy**

### Option B: Vercel CLI
```bash
npm i -g vercel
cd server
vercel
# Follow prompts, set root directory to server/
```

## Step 4: Configure Environment Variables

In Vercel Dashboard → Your Project → Settings → Environment Variables:

| Name | Value | Environment |
|------|-------|-------------|
| `DATABASE_URL` | `postgresql://user:pass@host:5432/db?sslmode=require` | Production, Preview, Development |
| `CORS_ORIGIN` | `https://your-client.vercel.app` | Production, Preview |
| `RATE_LIMIT_WINDOW_MS` | `60000` | All |
| `RATE_LIMIT_MAX` | `100` | All |
| `API_KEY_SECRET` | `openssl rand -hex 32` output | All |

> **Generate API_KEY_SECRET**: Run `openssl rand -hex 32` in terminal

## Step 5: Deploy & Test

1. Click **Deploy** in Vercel dashboard
2. Wait for build to complete
3. Test health endpoint: `https://your-project.vercel.app/health`
4. Test API: `https://your-project.vercel.app/api/devices`

## Architecture for Real-time (WebSocket)

Since Vercel doesn't support persistent WebSockets:

```
┌─────────────┐     HTTPS      ┌──────────────┐     ┌─────────────────┐
│  Android    │ ─────────────▶ │  Vercel API  │ ◀── │  Linux Client   │
│  (Sender)   │  REST + Poll   │  (REST Only) │     │  (PWA/Polling)  │
└─────────────┘                └──────────────┘     └─────────────────┘
                                      │
                                      │ Optional: Separate WS Server
                                      ▼
                              ┌─────────────────┐
                              │ Railway/Render  │
                              │ WebSocket Server│
                              └─────────────────┘
```

### Option 1: Polling (Simplest)
Client polls `/api/battery/:deviceId` every 30s

### Option 2: Server-Sent Events (SSE)
Add SSE endpoint in Vercel (30s timeout limit)

### Option 3: External WebSocket Service (Recommended)
- **Pusher**: `npm i pusher` + `pusher-js` client
- **Ably**: `npm i ably` + client SDK
- **Railway/Render**: Deploy `server/src/index.ts` (full server with Socket.io)

## Local Development with Vercel Config

```bash
cd server
cp .env.vercel.example .env.local
# Edit .env.local with local values

# Run locally (uses SQLite)
npm run dev

# Or with PostgreSQL locally
DATABASE_URL=postgresql://localhost/batmon npm run dev
```

## Database Migrations

Tables auto-create on first request. For production:

```bash
# Option 1: Run migration script
npx tsx scripts/init-db.ts

# Option 2: Use Prisma/Drizzle for migrations (future)
```

## Troubleshooting

### "DATABASE_URL not set"
- Add `DATABASE_URL` in Vercel Environment Variables
- Redeploy after adding

### CORS Errors
- Set `CORS_ORIGIN` to your client domain (e.g., `https://batmon-client.vercel.app`)
- Use `*` for development only

### Timeout Errors
- Vercel functions: max 30s (Pro: 60s)
- Optimize queries, add indexes
- Use connection pooling (PgBouncer for Neon)

### "Relation does not exist"
- Tables auto-create on first API call
- Check Neon/Supabase dashboard → Tables

## Production Checklist

- [ ] PostgreSQL database created (Neon/Supabase)
- [ ] `DATABASE_URL` in Vercel env vars
- [ ] `CORS_ORIGIN` set to client domain
- [ ] `API_KEY_SECRET` generated and added
- [ ] Custom domain configured (optional)
- [ ] Monitoring: Vercel Analytics + Sentry
- [ ] Rate limits tested
- [ ] Health check endpoint working

## Cost Estimate (Free Tiers)

| Service | Free Tier Limits |
|---------|-----------------|
| Vercel | 100GB bandwidth, 1000 serverless invocations/day |
| Neon | 512MB storage, 1 project |
| Supabase | 500MB DB, 2GB bandwidth |
| Turso | 9GB storage, 1 billion reads |

## Next Steps

1. Deploy client (PWA) to Vercel/Netlify
2. Set up separate WebSocket server for real-time
3. Add authentication (Clerk/Auth0) if needed
4. Set up monitoring (Sentry, LogRocket)
5. Configure custom domain