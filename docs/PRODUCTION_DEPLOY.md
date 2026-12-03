# Neuralix.ai — Production Deployment Guide (Live Domain + HTTPS + Official Meta API)

This guide explains how to deploy **Neuralix.ai** on a live production server (VPS / Cloud VM) with automatic HTTPS, PostgreSQL, Redis, and the official Meta WhatsApp Business Cloud API.

## 1. Server & DNS Prerequisites
1. Provision a Linux VPS (Ubuntu 22.04/24.04, 2+ vCPU, 2–4 GB RAM) with Docker and Docker Compose installed.
2. Point your domain (e.g., `app.yourdomain.com`) DNS `A` record to your server's public IPv4 address.
3. Ensure firewall ports `80` and `443` are open.

## 2. Production Environment Variables (`.env`)
Create `/opt/neuralix/.env` from `.env.example` with production values (no `localhost` URLs):

```env
NODE_ENV=production
PORT=4000
FRONTEND_URL=https://app.yourdomain.com
BACKEND_PUBLIC_URL=https://app.yourdomain.com

DATABASE_URL="postgresql://neuralix:STRONG_POSTGRES_PASSWORD@postgres:5432/neuralix_whatsapp?schema=public"
REDIS_URL="redis://redis:6379"

# Generate unique 64-hex secrets:
# node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
JWT_SECRET="YOUR_64_HEX_JWT_SECRET"
TOKEN_ENCRYPTION_KEY="YOUR_64_HEX_AES256_KEY"
COOKIE_NAME="neuralix_session"

ADMIN_INITIAL_PASSWORD="YOUR_STRONG_INITIAL_PASSWORD"
ADMIN_RECOVERY_EMAIL="your-email@yourdomain.com"
META_GRAPH_API_VERSION="v21.0"
```

Note: In `NODE_ENV=production`, `backend/src/config/env.ts` blocks startup if `FRONTEND_URL`, `BACKEND_PUBLIC_URL`, `DATABASE_URL`, or default secrets still point to `localhost` or dev defaults.

## 3. Start Stack with HTTPS Reverse Proxy
Add the `caddy` service (using the included `Caddyfile`) or place Nginx/Cloudflare SSL in front of `frontend:80` and `backend:4000`, then run:

```bash
docker compose up -d --build
docker compose exec backend npx prisma migrate deploy
docker compose exec backend npm run prisma:seed
```

## 4. Connect Official Meta WhatsApp Business Cloud API
1. Open `https://app.yourdomain.com` and sign in (`8306844214`). Change your initial password when prompted.
2. Go to **WhatsApp Integration**:
   - Enter your **Meta Business Account ID**, **WABA ID**, **Phone Number ID**, **Meta App ID**, **App Secret**, **Webhook Verify Token**, and **Permanent System User Access Token**.
   - Ensure **Sandbox Mode** is unchecked.
   - Click **Save Integration Settings**, then **Verify Meta Connection**.
3. In **Meta Developer Portal** -> **WhatsApp** -> **Configuration**:
   - Set Callback URL to: `https://app.yourdomain.com/api/webhooks/meta`
   - Set Verify Token to the exact token you saved in step 2.
   - Subscribe to the `messages` webhook field.
4. Click **Subscribe Webhooks** in Neuralix.ai, then go to **Templates** -> **Sync from Meta** to import your Meta-approved templates.

## 5. Default Pricing Configuration
- **Platform Charge**: ₹149.00 per campaign (`fixedCampaignFee: 149`, `platformMarkupPercentage: 0`)
- **Meta India List Rates** (seeded in `pricing_rates`, editable under **Pricing Settings**):
  - Marketing: ₹0.8631 / delivered message
  - Utility: ₹0.1150 / delivered message
  - Authentication: ₹0.1150 / delivered message
  - Service: ₹0.1150 / delivered message
- **GST**: 18%

## 6. Hosting Frontend on GitHub Pages (`github.io`) + Hosted Backend
GitHub Pages hosts **static frontend assets only** (`https://hemant-hey.github.io/Neuralix-whatsapp-bulk-messaging/`). It cannot run Node.js, PostgreSQL, Redis, or receive Meta Webhooks.

To use your `github.io` URL as your live production frontend:
1. **Deploy the Backend** (`backend/` + PostgreSQL + Redis) using [render.yaml](file:///e:/neuralixwatsapp/render.yaml) (Render Blueprint) or Docker on a VPS:
   - Set `FRONTEND_URL=https://hemant-hey.github.io`
   - Set `BACKEND_PUBLIC_URL=https://<your-backend-domain>`
   - Set `TOKEN_ENCRYPTION_KEY` (64 hex chars) and `ADMIN_INITIAL_PASSWORD`
   - Run `npx prisma migrate deploy` and `npm run prisma:seed` on the backend host.
2. **Set GitHub Repository Variables** in `Settings` -> `Secrets and variables` -> `Actions` -> `Variables`:
   - `VITE_API_URL` = `https://<your-backend-domain>/api`
   - `VITE_SOCKET_URL` = `https://<your-backend-domain>`
3. **Enable GitHub Pages** in `Settings` -> `Pages`:
   - Under **Build and deployment** -> **Source**, select **GitHub Actions**.
   - Re-run or push to `main` to trigger `.github/workflows/deploy-pages.yml`.
4. **Configure Meta Webhook URL** in Meta Developer Portal to `https://<your-backend-domain>/api/webhooks/meta`.


