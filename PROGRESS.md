# 2027 Life-OS Progress

**Spec file:** `BUILD.md`
**Architecture guide:** `docs/ARCHITECTURE.md`
**Test report:** `docs/TEST_REPORT.md`
**Project skill:** `.agents/skills/life-os-build/SKILL.md`
**Runtime detected:** Node `v24.22.3`, npm `11.19.1`

## Done

- **Phase 0 — Setup & Plan** (`d3e9c71`)
  - Copied Section 1 verbatim into `AGENTS.md`.
  - Audited spec, architecture guide, and skill; recorded 28 defaults and roadmap.
- **Phase 1 — Skeleton & Config (code complete; live deploy pending owner accounts)**
  - npm workspaces (`client`, `server`, `shared`), ESLint flat config, Prettier, `.gitignore`, `.env.example`, `render.yaml`, `.github/workflows/ci.yml`.
  - Express 5 single-origin server (`app.get('/{*splat}', ...)` fallback, JSON 404 for unknown `/api/*`, Helmet CSP for Turnstile & Cloudinary, compression, cache headers).
  - `pg` pool (`max: 5`, 5 s connect/query/statement timeouts, `pool.on('error')`, `DATE` OID 1082 raw string parser), `001_init.sql` migration + runner, startup DB check, `/health` (no DB) & `/health/db` (+ `/api` aliases), graceful `SIGTERM`.
- **Phase 2 — Accounts & Admin**
  - Argon2id (`19456`, `2`, `1`) + HMAC pepper, Turnstile server verification (5 s timeout), HttpOnly SameSite=Lax JWT cookie (7 d, Secure in production), `is_active` / `role` / `session_version` verified on every request.
  - 5-attempt / 15-minute lockout that also invalidates existing sessions; uniform error message for unknown user vs wrong passcode; configurable rate limits with `trust proxy = 1`.
  - `seed:admin` script, `Welcome`, `Auth` (login/join with Turnstile widget), `Settings` (passcode change), and `Admin` (members, lock/unlock, reset passcode, group settings, health card, sanitized metadata backup).
- **Phase 3 — Ick List & Vision Board**
  - `icks` CRUD + built-in editable counter-goal templates + member isolation (404 on other member IDs).
  - `vision` GET/PUT + manual SHA-1 Cloudinary upload signature (images only, 5 MB limit, no secret exposed, `f_auto,q_auto` + lazy load).
  - 3-category canvas, anchor quote, text & sticker tools, and `html-to-image` PNG wallpaper export (`1080×1920` and `1920×1080`).
- **Phase 4 — Tasks, Day Planner, Board & Command Bar**
  - Single transition map (`ALLOWED_TRANSITIONS`) in `shared/schemas.js` shared by server and board UI.
  - Board cards enforce `TODO → IN_PROGRESS → DONE → IN_PROGRESS` (422 otherwise) and WIP limit 3 inside a user-row-locked transaction (409 otherwise).
  - Quick to-dos toggle `TODO ↔ DONE` in one tap; UUID-idempotent task creation; `ick_id` ownership check driving mountain climb progress.
  - `planDay` pure energy-aware planner (preview, apply via `PUT /api/tasks/schedule`, overlap detection, undo snapshot).
  - Deterministic command bar (`move ... to ...`, `add ... at ...`, `done ...`) with multi-match disambiguation.
  - `Tasks` and `Board` screens with `dnd-kit`, optimistic updates + rollback, phone column swipe, and `ResponsiveSheet` (bottom drawer on phones, dialog on laptops).
- **Phase 5 — Money**
  - Pure SQL month summaries rounded to 2 decimals (never JS float math), omitting empty categories, spanning all pages.
  - Negative/zero/>2 decimal/future-date validation returning 400 field errors; UUID-idempotent creates; cursor paging (20/page, newest first); debounced 300 ms cancelled search.
  - Budgets upsert, en-IN `₹` formatting with 2 decimals, plain CSS category bars with rose over-budget highlight.
- **Phase 6 — Today, Habits, Polish, Dark Mode & PWA**
  - Time-of-day sky hero (`dawn`, `day`, `dusk`, `night` in `APP_TIMEZONE`) with crisp mountain SVG & climbing flag.
  - `Today` screen with greeting, anchor quote, "Plan my day", timeline, Doing now (max 3), water tap counter, mood pixel strip, 25-minute focus flower timer, and monthly spending snapshot.
  - Layout-matched skeletons, empty states with one next action, error states with Retry, `<200 ms` reduced-motion transitions, light/dark/system themes, and `vite-plugin-pwa` (app shell only, never `/api`, "Waking the server…" slow-request notice).
- **Phase 7 — Speed, Safety & Backups**
  - Optional `ioredis` 60 s cache (`REDIS_URL`, fail-open zero-wait fallback) for expense summary and vision board; invalidated on writes.
  - `pino` + `pino-http` request ID logs with redaction for cookies, passcodes, invite codes, and hashes.
  - 15-minute rolling metrics + Admin health card (`uptime`, RSS/heap memory, requests, 5xx errors, p95 latency) + sanitized `/api/admin/backup`.
  - `.github/workflows/backup.yml` nightly `pg_dump` (direct URL) + `gzip` + AES-256 `gpg` encryption, 30-day artifact retention.
- **Phase 8 — Verification, Load Script & Docs (local verification complete)**
  - `npm run verify` passes: ESLint (`0` errors), unit (`20/20`), integration (`11/11` on real Postgres 16), production build + PWA, Playwright smoke (`iphone-390` + `laptop-1440`, zero console errors & zero failed requests).
  - Visual screenshot audit verified across all screens at `390×844` and `1440×900` (light & dark), zero horizontal overflow (`overflow=false` on every screen).
  - `e2e/smoke-live.mjs`, `load/k6-life-os.js`, and complete `README.md` (setup, Render Blueprint & Render Postgres deploy, backup/restore & 30-day free-tier precautions, load test guide).

## Verification Notes

- Verified locally using a disposable PostgreSQL 16.16 instance (`127.0.0.1:5433/life_os_test`), stopped cleanly after runs.
- Fixes made during visual & Playwright verification:
  - Widened mountain SVG `viewBox` (`0 0 1200 210`) so peaks, snow cap, sun, and flag never clip on 1440 px desktop or leave excess blank space on 390 px phones.
  - Fixed logout cache bug (replaced `qc.clear()` inside mutation `onSuccess` with `cancelQueries` + `navigate('/')` + `removeQueries` and aligned `<Protected>` unauthenticated redirect to `/`).
  - Moved Sonner `<Toaster>` from `bottom-center` to `top-center` so success toasts never block the mobile bottom tab bar.
  - Fixed server-clock `is_locked` boolean in `GET /api/admin/members` to satisfy React purity lint.
  - Updated Playwright strict-mode locator specificity in newly authored `e2e/smoke.spec.js` and aligned its `/api/auth/me` 401 console filter with its existing `failedRequests` exemption.

- **Approved Addition — Automatic Seasonal Effects**
  - Recorded approved spec in `BUILD.md` Section 6 (and Settings table row).
  - Added `getSeason(date, timeZone)` in `shared/dates.js` (winter Dec–Feb, summer Mar–May, monsoon Jun–Sep, autumn Oct–Nov in `APP_TIMEZONE`).
  - Added lightweight GPU-only CSS/SVG overlays inside `Sky.jsx` (`pointer-events: none`, `z-[1]` behind hero text, water ripples in horizon SVG for monsoon, zero new libraries, paused under `prefers-reduced-motion`).
  - Added device-remembered `Seasonal effects` on/off switch in `Settings.jsx` (`localStorage`).
  - Added `server/tests/unit/seasons.test.js` covering all 12 months and every IST midnight boundary (including leap-year Feb 29). No existing test changed.
  - Verified all 4 seasons at `390×844` and `1440×900` in light and dark mode (plus night sky dark mode), reduced motion (`anim=none`), Settings persistence across reload, and full `npm run verify` (`23/23` unit, `13/13` integration, `2/2` smoke).

- **Database Hosting Migration — Neon Postgres -> Render Postgres (Singapore)**
  - Updated `render.yaml` to provision `life-os-db` (`plan: free`, `region: singapore`, `postgresMajorVersion: '16'`) and wire `DATABASE_URL` and `DATABASE_URL_DIRECT` via `fromDatabase` (`connectionString`, Render Internal URL).
  - Updated `server/src/db.js` (`resolvePoolConfig`) to handle TLS cleanly for Render Internal (`dpg-*`) and External (`*.render.com`, with or without `?sslmode=require`) URLs while keeping local/CI Postgres non-SSL and preserving `max: 5`, timeouts, `pool.on('error')`, and `DATE` OID 1082 parsing. Added unit tests in `server/tests/unit/db.test.js`.
  - Documented Render Internal vs External URLs, `PASSCODE_PEPPER` matching between `.env` and Render Environment prior to `npm run seed:admin`, and free-tier 30-day expiration / nightly backup + `/api/me/export` precautions across `.env.example`, `.github/workflows/backup.yml`, `README.md`, and `BUILD.md`.

- **QA Audit Blockers & Security/Client Hardening**
  - Scoped relaxed Postgres TLS in `server/src/db.js` strictly to Render hosts (`dpg-*`, `*.render.com`); moved `apiLimiter` after `requireAuth` in `server/src/app.js` so authenticated buckets key by `req.user.id`; added atomic login lockout + dummy Argon2id timing padding + `PATCH /api/auth/passcode` rate-limit & lockout (`server/src/routes/auth.js`, `server/src/services/crypto.js`); enforced `>= 16`-char prod secrets (`server/src/index.js`).
  - Hardened tasks, money, logs, and admin: rejected `start_time='23:59'` auto-end cleanly (`400`), added `FOR UPDATE` lock & target-scoped overlap checks on `PUT /api/tasks/schedule` and `command move`, updated `commandParser.js` for `to`/`at` task titles, rejected scientific/hex inputs in `amountSchema`/`monthlyLimitSchema`, merged `expenseSummary.js` into one `GROUPING SETS` query, escaped `ILIKE` wildcards (`tasks.js`, `expenses.js`), capped `daily_logs.extra_data` at 4 KB, and returned `is_locked` from `PATCH /api/admin/members/:id`.
  - Fixed client bugs: timestamp-based `FocusTimerWidget.jsx` (prevents React StrictMode double `+25 min` completion and tab drift), `VisionBoard.jsx` `dirty` guard + strict MIME check, `Today.jsx` full scheduled pagination + `summaryQuery.isError` display, `Admin.jsx` direct `Clear lockout` button, `client/src/api/client.js` (`/api/health`, 30 s upload timeout, deferred `revokeObjectURL`), `TurnstileWidget.jsx` listener cleanup, `client/vite.config.js` quoted `#` `.env` parsing, and IST date in `load/k6-life-os.js`.
  - Added regression tests (`server/tests/unit/qa-regressions.test.js`, `server/tests/integration/qa-security-tasks.test.js`); verified `npm run format:check` and `npm run verify` (`31/31` unit, `18/18` integration, `2/2` smoke) plus `390 px` & `1440 px` browser checks.

## Next (Owner Action Required — External Services & Live Checks)

1. Ensure GitHub Actions CI passes on `main`.
2. Obtain real Cloudflare Turnstile and Cloudinary credentials, then deploy via Render Blueprint (`render.yaml`, creating `life-os-2027` + `life-os-db` in Singapore).
3. Match `PASSCODE_PEPPER` between Render Environment and `.env`, put `life-os-db`'s External Database URL into `.env` as `DATABASE_URL_DIRECT`, and run `npm run migrate` and `npm run seed:admin`.
4. Add your `onrender.com` hostname to Turnstile, then verify live `/health`, `/health/db`, cookies, Turnstile CAPTCHA, Cloudinary image upload, and iPhone Safari wallpaper export.
5. Run `npm run smoke:live` with a test account (`LIVE_URL`, `SMOKE_USERNAME`, `SMOKE_PASSCODE`).
6. Configure GitHub Actions secrets (`DATABASE_URL_DIRECT` set to the External Database URL + `BACKUP_PASSPHRASE`), run `.github/workflows/backup.yml` once, and verify a restore drill before day 30.
7. Run `k6` load test (`load/k6-life-os.js`) locally and once on Render (without Redis, then with optional Render Key Value), deleting the 20 test users afterward.

## Skipped / Deferred

- **Not run in this environment (requires owner accounts/tools):** live Render web service + Render Postgres deploy, real Cloudflare Turnstile verification against prod keys, real Cloudinary upload against live credentials, Redis cache benchmark against live Redis, `k6` load test (`k6` CLI not installed), `gpg` backup restore drill (`gpg` not installed), WebKit/iPhone Safari real-device export test, `npm run smoke:live`.
- **Per Section 13 (do not build in v1):** load balancer / extra instances, job queue, circuit breaker library, OpenTelemetry, payments, microservices, AI features, Student/Athlete/Traveler modules, savings jar, chore wheel, Redis-backed rate limit counters.
