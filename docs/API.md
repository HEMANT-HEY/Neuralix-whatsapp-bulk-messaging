# Neuralix.ai — REST & WebSocket API Documentation

Base URL: `/api`

All authenticated endpoints require an HTTP-only JWT session cookie (`neuralix_session`) and CSRF header (`x-csrf-token` matching `neuralix_csrf` cookie) on state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`).

## Health
- `GET /api/health` — Returns service, PostgreSQL, and Redis connectivity status.

## Authentication (`/api/auth`)
- `GET /api/auth/csrf` — Issues/returns CSRF token.
- `POST /api/auth/login` — Rate-limited login (`{ username, password }`). Locks after 5 failed attempts.
- `POST /api/auth/logout` — Clears session cookie.
- `GET /api/auth/me` — Returns authenticated admin & business profile.
- `POST /api/auth/change-password` — Updates password and clears `mustChangePassword`.
- `POST /api/auth/forgot-password` — Initiates admin recovery token (`15m` expiry).
- `POST /api/auth/reset-password` — Resets password using recovery token.

## Dashboard (`/api/dashboard`)
- `GET /api/dashboard/overview?range=today|yesterday|7d|30d|custom&from=&to=` — Database-backed KPIs, WhatsApp account status, and time-series charts.

## WhatsApp Integration (`/api/whatsapp`)
- `GET /api/whatsapp/account` — Returns masked/safe WABA integration metadata (never plaintext tokens).
- `PUT /api/whatsapp/account` — Saves & AES-256-GCM encrypts Meta credentials.
- `POST /api/whatsapp/verify` — Verifies Phone Number ID & WABA against Meta Graph API.
- `POST /api/whatsapp/subscribe-webhooks` — Subscribes WABA to app webhooks.
- `POST /api/whatsapp/disconnect` — Clears encrypted access token and disconnects account.
- `GET /api/whatsapp/embedded-signup-config` — Returns Embedded Signup SaaS readiness metadata.
- `POST /api/whatsapp/embedded-signup/exchange` — Exchanges Meta Embedded Signup OAuth `code` for an encrypted client access token and verifies the client's WABA.

## Multi-Tenant Client Workspaces (`/api/clients` — `SUPER_ADMIN` only)
- `GET /api/clients` — Lists all client workspaces with isolated WhatsApp status, contacts, campaigns, and wallet balances.
- `POST /api/clients` — Creates a new client workspace with isolated settings (`₹149` platform fee, `18%` GST, and India Meta rate card).
- `POST /api/clients/:id/switch` — Switches the active `SUPER_ADMIN` session JWT to the selected client workspace.
- `GET /api/clients/:id/users` & `POST /api/clients/:id/users` — Lists or provisions client-scoped portal logins locked strictly to that client's `business_id`.

## Contacts (`/api/contacts`)
- `GET /api/contacts` — Search (`search`), tag (`tag`), consent (`optInStatus`), paginated.
- `GET /api/contacts/tags` — Lists contact tags with counts.
- `GET /api/contacts/sample-template` — Downloads sample CSV template.
- `GET /api/contacts/imports` — Returns bulk import audit history.
- `POST /api/contacts` — Adds single contact with E.164 normalization & consent audit record.
- `PATCH /api/contacts/:id` — Updates contact & logs consent changes.
- `DELETE /api/contacts/:id` — Deletes contact.
- `POST /api/contacts/import/preview` — Multipart `.csv` / `.xlsx` upload returning validated row preview.
- `POST /api/contacts/import/commit` — Transactional commit of valid preview rows.

## Templates (`/api/templates`)
- `GET /api/templates` — Lists synced & draft templates.
- `POST /api/templates/sync` — Syncs templates from Meta Graph API (`/{waba_id}/message_templates`).
- `POST /api/templates` — Saves local draft template (`PENDING`).
- `DELETE /api/templates/:id` — Deletes template.

## Campaigns (`/api/campaigns`)
- `GET /api/campaigns` — Lists campaigns with status/search filters.
- `POST /api/campaigns` — Creates Draft or Scheduled campaign, computes cost estimate, and snapshots recipients.
- `GET /api/campaigns/:id` — Detailed campaign breakdown + messages.
- `POST /api/campaigns/:id/launch` — Validates opt-in, approved template, live WABA connection, atomically debits wallet, and enqueues BullMQ jobs.
- `POST /api/campaigns/:id/pause` — Pauses active campaign.
- `POST /api/campaigns/:id/resume` — Resumes paused campaign.
- `POST /api/campaigns/:id/cancel` — Cancels campaign.
- `POST /api/campaigns/:id/retry-failed` — Re-queues failed messages.

## Cost Calculator (`/api/calculator`)
- `GET /api/calculator/rates` — Returns admin-configured rate table, provider charges, and GST/fee settings.
- `POST /api/calculator/estimate` — Computes itemized campaign cost breakdown.

## Reports & Analytics (`/api/reports`)
- `GET /api/reports/messages` — Live message tracking table (respects `maskPhoneNumbers`).
- `GET /api/reports/analytics` — Delivery rate, read rate, API expense, billing, and gross margin.
- `GET /api/reports/campaigns/export?format=csv|xlsx|pdf` — Exports campaign report.

## Billing & Wallet (`/api/billing`)
- `GET /api/billing/wallet` — Wallet balance & transaction ledger.
- `POST /api/billing/wallet/recharge` — Transactional wallet credit.
- `GET /api/billing/invoices` — Lists GST invoices.
- `POST /api/billing/invoices` — Creates invoice with GST breakdown.
- `PATCH /api/billing/invoices/:id/status` — Updates invoice status (`PAID`, `VOID`).
- `GET /api/billing/invoices/:id/pdf` — Generates downloadable GST PDF invoice.

## Settings (`/api/settings`)
- `GET /api/settings/pricing` & `PUT /api/settings/pricing/rates`
- `POST /api/settings/pricing/provider-charges` & `DELETE /api/settings/pricing/provider-charges/:id`
- `GET /api/settings/system` & `PUT /api/settings/system`
- `PUT /api/settings/business` & `PUT /api/settings/profile`
- `GET /api/settings/audit-logs`

## Meta Webhooks (`/api/webhooks`)
- `GET /api/webhooks/meta` — Meta webhook verification handshake.
- `POST /api/webhooks/meta` — HMAC-SHA256 verified event handler updating `SENT`, `DELIVERED`, `READ`, `FAILED`, billing flags, and inbound `STOP` opt-outs.

## Socket.IO Events
- Room: `business:<businessId>` and `campaign:<campaignId>`
- Events: `campaign:progress`, `message:status`, `contact:optout`

