# 2027 Life-OS

Private web app for a 10-member circle turning 2027 plans into daily action: Ick List, Vision Board, Tasks & Day Planner, Kanban Board, Money Tracker, Water/Mood/Focus Logs, Mountain Climb, Dark Mode, and PWA install support.

## Stack

- **Monorepo:** npm workspaces (`client`, `server`, `shared`), ES modules, Node 24 LTS
- **Frontend:** React 19, Vite, React Router, Tailwind CSS v4, shadcn/ui-style Radix/Vaul primitives, Motion, dnd-kit, Lucide, Sonner, TanStack Query, React Hook Form + Zod, Pure HTML5 Canvas 2D (wallpaper export), `vite-plugin-pwa`, `@fontsource` (Bricolage Grotesque & Figtree)
- **Backend:** Express 5, `pg` (parameterized SQL, no ORM), Zod v4, Argon2id + pepper, JWT HttpOnly cookie, Helmet CSP, `express-rate-limit`, `compression`, `pino`/`pino-http`, optional `ioredis`
- **Hosting:** One Render web service (Singapore) + Neon Free Postgres (AWS Singapore), optional Render Key Value (Redis), Cloudinary, Cloudflare Turnstile

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your local values (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
3. Run database migrations and seed the first admin + invite code:
   ```bash
   npm run migrate
   npm run seed:admin
   ```
4. Start Express (`:3000`) and Vite (`:5173`, proxying `/api` and `/health`):
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Run server and client together
- `npm run build` — Build `client/dist`
- `npm start` — Run Express serving `/api` and `client/dist` on one origin
- `npm run migrate` — Apply SQL migrations in `server/migrations/`
- `npm run seed:admin` — Create initial admin user and `group_settings` invite hash
- `npm run lint` — ESLint across all workspaces
- `npm run test:unit` — Vitest unit tests (`taskRules`, `planDay`, `commandParser`, `dates`, `expenseSummary`)
- `npm run test:integration` — Vitest + Supertest integration tests (requires `TEST_DATABASE_URL`)
- `npm run test:smoke` — Playwright smoke tests at 390 px (iPhone) and 1440 px (laptop)
- `npm run verify` — Runs lint, unit, integration, build, and Playwright smoke tests
- `npm run smoke:live` — Checks a deployed instance using `LIVE_URL`, `SMOKE_USERNAME`, `SMOKE_PASSCODE`

## Testing Safety

Integration and smoke tests **erase all rows** in the target database and strictly refuse to run unless `TEST_DATABASE_URL` is set. Point `TEST_DATABASE_URL` at a dedicated disposable test database only.

## Deploying to Render + Neon (Singapore)

1. Push this repo to GitHub and verify `.github/workflows/ci.yml` passes.
2. Create a **Neon Free Postgres** project in **AWS Singapore (`ap-southeast-1`)** and note both connection strings (`?sslmode=require`):
   - **Pooled** connection string (`ep-...-pooler.ap-southeast-1.aws.neon.tech`) -> `DATABASE_URL`
   - **Direct** (non-pooler) connection string (`ep-....ap-southeast-1.aws.neon.tech`) -> `DATABASE_URL_DIRECT`
3. In Render Dashboard, click **New + -> Blueprint**, connect your repository (`main` branch), and review `render.yaml` (`life-os-2027` web service in `singapore`, plan `free`).
4. Enter the prompted `sync: false` secrets on Render (`DATABASE_URL`, `DATABASE_URL_DIRECT`, `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`, `CLOUDINARY_*`, `ADMIN_USERNAME`, `ADMIN_PASSCODE`, `INITIAL_INVITE_CODE`; leave `REDIS_URL` blank unless adding Render Key Value). `db.js` automatically enforces verified TLS for `*.neon.tech` without disabling `rejectUnauthorized`.
5. Copy `DATABASE_URL_DIRECT` (Neon direct URL) and Render's generated `PASSCODE_PEPPER` from **Render -> `life-os-2027` -> Environment** into your local `.env` (or set both to the same 32+ character secret and redeploy) **before** seeding, because `seed:admin` hashes `ADMIN_PASSCODE` and `INITIAL_INVITE_CODE` with `PASSCODE_PEPPER`.
6. Run `npm run migrate` and `npm run seed:admin` once from your computer against `DATABASE_URL_DIRECT`.
7. Add your `onrender.com` hostname to Cloudflare Turnstile, then verify `GET /health` (does **not** query Postgres, keeping Neon free hours safe) and `GET /health/db` on the live URL.
8. Run `LIVE_URL=https://... SMOKE_USERNAME=... SMOKE_PASSCODE=... npm run smoke:live`.
9. Test cookies, Turnstile CAPTCHA, Cloudinary image upload, and iPhone Safari Canvas 2D wallpaper export on the live URL.

## Nightly Backups, Neon 6-Hour History & Restore Procedure

Neon's free PostgreSQL tier keeps only **6 hours of point-in-time recovery (PITR) history**. Because of this:

- Keep `.github/workflows/backup.yml` active: it runs nightly at 02:00 IST using `pg_dump` against Neon's direct URL (`DATABASE_URL_DIRECT`), compresses with `gzip`, encrypts with AES-256 `gpg`, and stores the artifact for 30 days.
- Remind members to periodically download their JSON copy in **Settings -> Export my data** (`/api/me/export`).
- Periodically verify a restore into a fresh Neon branch or local Postgres database.

Required GitHub Actions secrets:

- `DATABASE_URL_DIRECT` — **Neon Direct (non-pooler) Connection String** (append `?sslmode=require` if not present)
- `BACKUP_PASSPHRASE`

### Restore steps (test once before inviting members)

1. Download the `.sql.gz.gpg` artifact from the GitHub Actions run.
2. Decrypt and decompress to inspect:
   ```bash
   gpg --decrypt --batch --passphrase "$BACKUP_PASSPHRASE" life-os-backup-XXXX.sql.gz.gpg | gunzip > restore.sql
   ```
3. Restore into a **fresh/target** Postgres database (e.g., a new Neon branch or local disposable DB) using its direct URL (`?sslmode=require` for Neon):
   ```bash
   psql "$TARGET_DATABASE_URL_DIRECT" < restore.sql
   ```
4. Confirm row counts (`users`, `tasks`, `expenses`, `vision_boards`, `daily_logs`, `budgets`) and delete `restore.sql`.

## Load Testing (k6)

1. Seed 20 test users (`loaduser_1` … `loaduser_20`) and temporarily raise rate limits (`AUTH_RATE_LIMIT_MAX=1000`, `API_RATE_LIMIT_MAX=10000`) and `max_members`.
2. Send one warm-up request to `/health/db`.
3. Run locally (then once on Render, comparing without Redis vs with Redis):
   ```bash
   k6 run -e BASE_URL=http://127.0.0.1:3000 -e LOAD_PASSCODE=123456 load/k6-life-os.js
   ```
4. Pass criteria: 0 `5xx`, `< 1%` error rate, `p95 < 800 ms`, login `p95 < 3 s`, no restart.
5. Delete the 20 test users and restore production rate limits afterward.
