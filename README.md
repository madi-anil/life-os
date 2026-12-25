# 2027 Life-OS

Private web app for a 10-member circle turning 2027 plans into daily action: Ick List, Vision Board, Tasks & Day Planner, Kanban Board, Money Tracker, Water/Mood/Focus Logs, Mountain Climb, Dark Mode, and PWA install support.

## Stack

- **Monorepo:** npm workspaces (`client`, `server`, `shared`), ES modules, Node 24 LTS
- **Frontend:** React 19, Vite, React Router, Tailwind CSS v4, shadcn/ui-style Radix/Vaul primitives, Motion, dnd-kit, Lucide, Sonner, TanStack Query, React Hook Form + Zod, `html-to-image`, `vite-plugin-pwa`, `@fontsource` (Bricolage Grotesque & Figtree)
- **Backend:** Express 5, `pg` (parameterized SQL, no ORM), Zod v4, Argon2id + pepper, JWT HttpOnly cookie, Helmet CSP, `express-rate-limit`, `compression`, `pino`/`pino-http`, optional `ioredis`
- **Hosting:** One Render web service + Neon Postgres (both in Singapore), optional Render Key Value (Redis), Cloudinary, Cloudflare Turnstile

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

## Deploying to Render & Neon (Singapore)

1. Push this repo to GitHub.
2. Create a Neon Postgres database in **Singapore** and copy both the pooled URL (`DATABASE_URL`) and direct URL (`DATABASE_URL_DIRECT`).
3. Create a Render Web Service in **Singapore** using `render.yaml` (build: `npm ci --include=dev && npm run build`, start: `npm start`, health check: `/health`, `autoDeployTrigger: checksPass`).
4. Set all `sync: false` environment variables in Render (`DATABASE_URL`, `DATABASE_URL_DIRECT`, optional `REDIS_URL`, `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`, `CLOUDINARY_*`, `ADMIN_USERNAME`, `ADMIN_PASSCODE`, `INITIAL_INVITE_CODE`).
5. Run `npm run migrate` and `npm run seed:admin` once against `DATABASE_URL_DIRECT`.
6. Verify `GET /health` (does **not** query Neon) and `GET /health/db` on the live URL.
7. Run `LIVE_URL=https://... SMOKE_USERNAME=... SMOKE_PASSCODE=... npm run smoke:live`.
8. Test cookies, Turnstile CAPTCHA, Cloudinary image upload, and iPhone Safari wallpaper export on the live URL.

## Nightly Backups & Restore Procedure

`.github/workflows/backup.yml` runs nightly at 02:00 IST using `pg_dump` against `DATABASE_URL_DIRECT`, compresses with `gzip`, encrypts with AES-256 `gpg`, and stores the artifact for 30 days.

Required GitHub Actions secrets:

- `DATABASE_URL_DIRECT`
- `BACKUP_PASSPHRASE`

### Restore steps (test once before inviting members)

1. Download the `.sql.gz.gpg` artifact from the GitHub Actions run.
2. Decrypt and decompress to inspect:
   ```bash
   gpg --decrypt --batch --passphrase "$BACKUP_PASSPHRASE" life-os-backup-XXXX.sql.gz.gpg | gunzip > restore.sql
   ```
3. Restore into a **fresh/target** Postgres database using its direct URL:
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
