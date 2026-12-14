# Aftersales OS

After-sales service system for Jashanmal (demo → product): booking and walk-in queue, check-in with RFID/NFC tags,
technician → line manager → brand escalation, quotes with partial approval and signature, payments, collection OTP,
and a WhatsApp update at every step. Built to become a white-label product (tenants, Arabic, official WhatsApp API, ERP).

## Stack

| Piece | Choice | Why |
|---|---|---|
| App | Next.js 16 (App Router) on **Cloudflare Workers** via OpenNext | One app for staff screens, client pages, API |
| Database | **Cloudflare D1** (SQLite) + Drizzle ORM | Zero extra accounts; Drizzle keeps a Postgres move cheap later |
| Files | **Cloudflare R2** | Photos, invoices, signatures, quote/receipt PDFs |
| Scheduler | Worker **Cron Trigger** (every minute) | SLA reminders/escalations, delayed messages |
| WhatsApp | Outbox table + **Beeper bridge** (`bridge/`) on the office computer | Swap for WhatsApp Business Cloud API later without touching the app |
| Staff Android app | **Capacitor** shell (`android/`) loading the deployed site + native NFC | Same screens in the browser and the APK |
| Live updates | `/api/live` change feed + `<LiveRefresh/>` | Can move to Durable Objects + WebSocket later |

## Layout

```
src/app/(client)/      client pages opened from WhatsApp links: /book /verify /q/[token] /t/[token] /quote/[token] /pay/[token] /feedback/[token]
src/app/staff/         /staff/login, and (app)/ role homes: advisor technician supervisor inbox manager brand jobs/[id] tap
src/app/(display)/     /display/queue (TV) and /kiosk
src/app/api/           health, live, files, cron/tick, bridge/{outbox,ack,inbound}
src/components/shell/  StaffShell ClientShell DisplayShell ScreenPlaceholder (UI work replaces visuals)
src/components/ui/     design-system components (from the UI/UX work)
src/styles/tokens.css  design tokens (placeholder until the UI/UX work lands)
src/lib/db/schema.ts   data model (25 tables, every record tenant-scoped)
src/lib/domain/        statuses (20 + side statuses, 7 client groups, message codes), roles
src/lib/auth/          staff PIN sessions, client phone + WhatsApp OTP sessions
src/lib/messaging/     M01–M24 templates, outbox (the only way to send WhatsApp)
src/lib/jobs/          transitionJob(): status change → timeline event → WhatsApp message
src/lib/sla/           cron tick: 75% reminder, 100% escalation
src/lib/device/        tag reader: phone NFC (APK) or USB-C reader (keyboard wedge)
scripts/seed.ts        demo seed: Jashanmal tenant, Al Qusais branch, 15 brands / 54 product types, staff per role, templates, SLA rules
```

## Local development

```bash
npm install
cp .dev.vars.example .dev.vars        # set AUTH_SECRET and BRIDGE_TOKEN
npm run db:migrate:local && npm run db:seed:local
npm run dev                           # http://localhost:3000 (D1/R2 emulated locally)
npm run preview                       # the real Workers runtime, http://localhost:8787
```

Demo staff log in at `/staff/login` with PIN `1234` (override with `DEMO_PIN` when seeding).
Client pages ask for a phone number and send a WhatsApp OTP; locally, read it from the `messages` table:
`npx wrangler d1 execute DB --local --command "select body from messages order by created_at desc limit 1"`.

Change the data model in `src/lib/db/schema.ts`, then `npm run db:generate` to create a migration.

## Deploying to Cloudflare

Pushes to `main` deploy automatically (`.github/workflows/deploy.yml`): it creates the D1 database and R2 bucket if
missing, applies migrations, seeds catalogue/staff/templates, builds, deploys, and pushes Worker secrets.

One-time setup in GitHub → Settings → Secrets and variables → Actions:

| Name | Type | Value |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | secret | API token with *Workers Scripts: Edit*, *D1: Edit*, *Workers R2 Storage: Edit*, *Account Settings: Read* |
| `CLOUDFLARE_ACCOUNT_ID` | secret | Cloudflare dashboard → Workers & Pages → Account ID |
| `AUTH_SECRET` | secret | long random string (`openssl rand -hex 32`) |
| `BRIDGE_TOKEN` | secret | another long random string; also goes in `bridge/.env` |
| `STAFF_APP_URL` | variable | deployed URL + `/staff/login`, for the APK build |

Run the workflow manually with **reset_demo** to clear all demo jobs before a rehearsal.

The app is served at `https://aftersales-os.<your-subdomain>.workers.dev`.

## Staff Android app (APK)

`android/` is a Capacitor shell that loads the deployed site, so screens ship with every web deploy and the APK only
changes for native features (NFC, camera). Build it from **Actions → Staff Android APK → Run workflow** and download the
`aftersales-staff-debug-apk` artifact, then install on the phones (allow "install unknown apps").
Locally: `cd android && npm ci && STAFF_APP_URL=... npm run apk:debug` (needs Node 24, JDK 21, Android SDK).

Tablets with the USB-C RFID reader can use the APK or plain Chrome: the reader types the tag UID like a keyboard.

## WhatsApp (Beeper bridge)

See `bridge/README.md`. Messages queue in the `messages` table; the bridge sends them through Beeper Desktop and
posts replies back into the shared inbox. Setting `MESSAGING_CHANNEL=waba` later routes the outbox to the official API.
