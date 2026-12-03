# Neuralix.ai — WhatsApp Bulk Messaging & Campaign Management Platform

**Developed by Neuralix Apps Solutions**

Neuralix.ai is a production-ready WhatsApp Bulk Messaging, Cost Calculation, and Campaign Analytics platform powered by the official Meta WhatsApp Business Cloud API.

## Architecture Overview

- **Frontend (`frontend/`)**: React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, Lucide Icons, Socket.IO Client.
- **Backend (`backend/`)**: Node.js, Express.js, TypeScript, Prisma ORM, PostgreSQL, Redis + BullMQ, Socket.IO, Argon2id, AES-256-GCM encryption.
- **Database**: 18 normalized PostgreSQL tables scoped by `business_id` for multi-tenant SaaS readiness.

## Prerequisites

- Node.js 20+
- PostgreSQL 15+
- Redis 7+
- (Optional) Docker & Docker Compose

## Quick Start (Local Development)

### 1. Environment Configuration

Copy `.env.example` to `.env` in the repository root (and/or `backend/.env`):

```bash
cp .env.example .env
```

Update the required secrets in `.env`:
- `DATABASE_URL`: PostgreSQL connection string
- `REDIS_URL`: Redis connection string
- `JWT_SECRET`: Strong random 32+ char secret
- `TOKEN_ENCRYPTION_KEY`: 64-hex-character AES-256 key (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
- `ADMIN_INITIAL_PASSWORD`: Strong initial password for the seeded super-admin (`8306844214`)

### 2. Backend Setup, Migration & Seed

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run dev
```

The backend runs on `http://localhost:4000`.

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173`.

## Quick Start (Docker Compose)

```bash
cp .env.example .env
# Edit .env with strong secrets and ADMIN_INITIAL_PASSWORD
docker compose up -d --build
docker compose exec backend npm run prisma:seed
```

## Initial Super Admin Access

- **Username / Mobile**: `8306844214`
- **Password**: Value provided in `ADMIN_INITIAL_PASSWORD` when running `npm run prisma:seed`
- **First Login Policy**: You will be prompted to change the initial password before accessing dashboard routes.
- **Out-of-Band Password Recovery**: If SMTP is not configured, run on the backend host:
  ```bash
  cd backend
  npm run admin:recovery 8306844214
  ```

## Official Meta WhatsApp Cloud API Setup

1. Navigate to **WhatsApp Integration** in the sidebar.
2. Enter your Meta Business Account ID, WABA ID, Phone Number ID, App ID, App Secret, Webhook Verification Token, and Permanent System User Access Token.
3. All tokens and secrets are encrypted at rest with AES-256-GCM and never returned to the browser.
4. Keep **Sandbox Mode** enabled for dry-run cost estimation & template previewing; disable Sandbox Mode and click **Verify Meta Connection** to enable live campaign dispatch.
5. Configure your Meta App Webhook URL to `<BACKEND_PUBLIC_URL>/api/webhooks/meta`.

## Testing & Verification

```bash
cd backend
npm test
npm run build

cd ../frontend
npm run build
```

---
Developed by Neuralix Apps Solutions
