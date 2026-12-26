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
- **Wave 0 — Pre-Launch Hardening**
  - Recorded Wave 0–3 specs in `BUILD.md` (and updated `.env.example`, `.github/workflows/backup.yml`, `README.md`, `render.yaml`).
  - Switched database configuration back to Neon Free Postgres (AWS Singapore, `*.neon.tech` verified TLS without disabling `rejectUnauthorized`) in `server/src/db.js`, removing the Render DB block from `render.yaml`.
  - Removed `html-to-image` from `client/package.json` / `package-lock.json` and replaced wallpaper export in `client/src/components/widgets/WallpaperExport.jsx` with pure HTML5 Canvas 2D (`1320×2868` portrait with middle 60% safe zone `y: 574..2294` + `1920×1080` desktop, CORS `fetch` -> Blob -> ObjectURL with 1 s deferred revoke, immediate canvas memory reset `width = 0; height = 0`, `navigator.share({ files })` + `<a download>` fallback).
  - Added iOS `viewport-fit=cover` + `env(safe-area-inset-*)` padding in `Sky.jsx` and `Nav.jsx`, a dismissible `Add to Home Screen on iPhone` tip card in `Settings.jsx`, and split Board drag sensors (`MouseSensor distance: 8`, `TouchSensor delay: 220, tolerance: 6`, `CSS.Translate.toString`) in `Board.jsx`.
- **Wave 1 — Daily Flow & UI Refresh**
  - Added append-only migration `server/migrations/002_goals_and_replan.sql` (`goals`, `tasks.goal_id`, `daily_logs.reflection_note`, `daily_logs.wrapped_up_at`), `/api/goals` (`GET`, `POST` max 5/user under `FOR UPDATE` -> `409`, `PATCH /:id`, `DELETE /:id`), task `goal_id` ownership validation (`404` on cross-user ID) + `before` & `openOnly` filters, `PUT /api/logs/:date` `reflection_note` (<= 240 chars) & `wrapped_up`, and updated `/api/me/export`.
  - Added 2027 Goal progress strip, Goal color pills across `Today`/`Tasks`/`Board`, Replan Yesterday card, and Wrap Up Day reflection sheet in `Today.jsx`, plus pure-CSS frosted-glass Today summary cards (`.sky-glass-card`), reduced-motion-gated micro-interactions in `client/src/index.css`, and `>= 44×44` px interactive targets.
- **Wave 2 — Retention Engine & 365-Dot Wallpaper Studio**
  - Added append-only migration `server/migrations/003_habits_and_icks_upgrade.sql` (depends on `002_goals_and_replan.sql` for `habits.goal_id`; adds `habits`, `habit_logs`, `ick_items` `reason_why`/`cost_inr`/`minutes_saved`, and `ick_events` with `ick_events_daily_pledge_uidx`).
  - Added `server/src/services/habitStrength.js`, `server/src/routes/habits.js` (exponential smoothing + max 1 `FROZEN` day per IST ISO week -> `409`), `Today.jsx` Habits check-in card with 3 starter suggestions when empty, upgraded `IckList.jsx` & `server/src/routes/icks.js` (Reason Why, INR/minutes saved, daily Pledge toggle, 1-tap slip trigger tags, SQL-aggregated `en-IN` "Saved in 2027" counter), and `/api/me/export` coverage.
  - Added Pomodoro + drift-free Stopwatch mode in `FocusTimerWidget.jsx`, `Ctrl+K` / `Cmd+K` focus shortcut in `CommandBar.jsx`, and 3-mode Canvas 2D Wallpaper Studio (Vision Collage, 365-Day 2027 Dot Grid, Hybrid) in `WallpaperExport.jsx`. Explicit exclusion respected: NO Gamified Rarity Badges.
- **Wave 3 — Flex Money, Weekly Review & Opt-In Circle**
  - Added append-only migration `server/migrations/004_flex_money_and_circle.sql` (`budgets.bucket`, `recurring_bills` with `last_paid_on`, `weekly_circle_shares`), `server/src/routes/recurringBills.js`, and `server/src/routes/circle.js`.
  - Updated `server/src/services/expenseSummary.js`, `budgets.js`, `expenses.js`, and `Money.jsx` with SQL `byBucket` (`fixed`, `non_monthly`, `flexible`), `safeToSpend` gauge, budget cache versioning, and 3-day upcoming recurring bills with 1-tap Mark Paid (`POST /api/recurring-bills/:id/pay`).
  - Added 3-step Sunday Weekly Review drawer on `Today.jsx`, opt-in `/circle` feed (`client/src/pages/Circle.jsx`; `GET /api/circle` queries ONLY `weekly_circle_shares` + `users.name AS display_name`), and updated `/api/me/export`. Explicit exclusions respected: NO Week/Month Calendar views, NO `.ics` import, NO Gamified Rarity Badges.
- **Visual Audit & Responsive / Contrast Fixes (`390×844` & `1440×900`, Light & Dark)**
  - Audited 48 views (`12` screens/states × `390×844` & `1440×900` × light & dark, including 365-Dot Grid & Hybrid wallpaper previews) with `0` console errors, `0` `pageerror`s, `0` `>= 500` responses, and `0` controls `< 44×44` px.
  - Fixed `/today` mobile (`390×844`) `body.scrollWidth = 417` overflow in `client/src/pages/Today.jsx` by adding `grid-cols-1` and `min-w-0` on the Timeline / Doing now grid `<section>` items and `min-w-0` on Timeline `<li>` items.
  - Fixed `/money` dark-mode low contrast on `Fixed` bucket dot (`client/src/pages/Money.jsx`) and `Bills` category bar (`client/src/lib/constants.js`) by replacing `#14213D` with `'var(--text)'`.
  - Re-verified all 18 targeted post-fix views (`390/390` `docScrollW`/`bodyScrollW` on mobile, `1440/1440` on desktop, `0` clipped sections, high-contrast dark-mode Money accents).
- **Local Ops Drills & Gate 1 Verification (Backup-Restore, `k6` Load Test, `npm run verify`)**
  - **Local encrypted backup-restore drill:** Ran `pg_dump` + `gzip -9` + `gpg` AES-256 inside `life-os-db` Docker (`postgres:16`) from disposable `life_os_backup_src` (`001`–`004` migrations + representative data across all 14 domain tables) and restored via `psql -v ON_ERROR_STOP=1` into `life_os_restore_test`, confirming `15/15` tables and `100%` row count parity (`6,072` B `.sql.gz.gpg` -> `34,750` B `restore.sql`), then dropped both disposable DBs and cleaned temp files.
  - **Local `k6` load test (`load/k6-life-os.js`):** Ran via Docker `grafana/k6:latest` against local Express server (`http://host.docker.internal:3098`) and disposable `life_os_k6_test` (`1m` ramp to 20 VUs, `5m` hold, `1m` spike to 40 VUs): `7,316` iterations, `80,476` requests, `0.00%` failed, `0` 5xx, `65,844/65,844` checks passed, `http_req_duration p(95)=56.01ms` (`< 800 ms`), `login_duration p(95)=80.02ms` (`< 3000 ms`). Deleted `loaduser_1..20` and dropped `life_os_k6_test` afterward.
  - **Gate 1 verification (`2026-12-26T04:22Z`):** `npm run format:check` (`0`), `node --check` (`40/40` files), and `npm run verify` (`54 s`, exit `0` against disposable `life_os_test`) all passed: ESLint (`0` errors, `0` warnings), unit (`11/11` files, `45/45` tests), integration (`11/11` files, `29/29` tests), Vite + PWA build (`3217` modules, `74` precache entries), and Playwright smoke (`2/2`: `iphone-390`, `laptop-1440`).
- **Reminders & Alarms + Post-Audit Fixes (`BUILD.md` approved addition)**
  - Recorded the local Reminders & Alarms specification in `BUILD.md` (`Section 6`, `Section 9`, `Section 12`) with zero new npm dependencies and zero DB migrations.
  - Added pure `Asia/Kolkata` evaluation & preference normalization helpers in `shared/reminders.js` (re-exported via `shared/index.js` & `shared/package.json`) and unit coverage in `server/tests/unit/reminders.test.js`.
  - Implemented `client/src/lib/reminders.js` (`localStorage` device prefs + daily key deduplication, native Web Audio API two-tone `playAlarmChime()`, and opt-in `Notification` API helpers), `client/src/components/ReminderManager.jsx` in `AppShell.jsx` (in-app dismissible alert banner for scheduled tasks, daily Habits/Water/Wrap-Up check-in, and unpaid 3-day recurring bills), Pomodoro completion chime/notification in `FocusTimerWidget.jsx`, and the `Reminders & alarms` section (`Test chime & alert`, permission state, triggers, lead time, evening check-in time) in `Settings.jsx` plus `Select` `disabled` support in `primitives.jsx`.
  - Fixed cross-month `paid_this_cycle` recurring bill window logic via `isRecurringBillPaidForCycle` (`shared/dates.js`, `server/src/routes/recurringBills.js`) with regression tests in `server/tests/unit/wave3.test.js` and `server/tests/integration/money-circle.test.js`, and gated `useWeeklyReviewSummary({ enabled: reviewSheetOpen })` (`client/src/hooks/useQueries.js`, `client/src/pages/Today.jsx`) so opening `/today` skips unnecessary weekly-review SQL fetches until opened.
  - Extended `e2e/smoke.spec.js` with `Settings -> Reminders & alarms` test-alert and dismiss checks; re-ran `npm run format:check`, `npm run verify` (`12/12` unit `50/50`, `11/11` integration `30/30`, `2/2` smoke), and `390×844` / `1440×900` (light & dark) Playwright checks (confirming zero banner-toast overlap after removing redundant live `toast.info` calls).
- **Device-aware install banner & standalone auto-hide (`client/src/lib/installBanner.js`, `client/src/main.jsx`, `client/src/pages/Settings.jsx`, `BUILD.md`):**
  - Replaced the iPhone-only Settings tip with `resolveInstallBanner` and `isStandaloneMode` so iPhone/iPad Safari, Android Chrome/Edge (with an inline `Install` button when `beforeinstallprompt` is captured via `initInstallPromptCapture()` at startup), Desktop Chrome/Edge, and Mac Safari each see tailored instructions, while already-installed standalone sessions (`(display-mode: standalone)` or `navigator.standalone === true`) hide the banner automatically.
  - Kept the existing `flat-panel` card styling, `Smartphone` / `Laptop` icon badge, and `localStorage`-persisted dismiss (`×`) button; added `server/tests/unit/installBanner.test.js` and verified all variants, dismissal, standalone hiding, and `390×844` / `1440×900` light & dark layouts in Playwright.
- **Upgrade Cycle Plan & Phase 1 — Core UX, Navigation & Onboarding (`BUILD.md`, `Nav.jsx`, `Today.jsx`, `TourOverlay.jsx`, `Settings.jsx`):**
  - Inspected the existing codebase, flagged migration/route/test conflicts, and recorded the approved upgrade cycle plan (Phases 1–4 + Custom Moderator Portal Path, Moderator Read-Only Dashboard View, and Compact Today Calendar) in `BUILD.md`.
  - **1.1 Device-aware install banner:** Already shipped at `b5ff382` and kept intact.
  - **1.2 Collapsible navigation menu:** Added a desktop expand/collapse rail toggle (`lg:w-60` <-> `lg:w-20` icon-only with tooltips/labels) in `client/src/components/Nav.jsx` backed by `client/src/lib/navPrefs.js` (`localStorage` key `life-os-nav-collapsed`), keeping the mobile drawer closed by default and closing on navigation.
  - **1.3 Dynamic Today dashboard cards:** Updated `client/src/pages/Today.jsx`, `WaterWidget.jsx`, `MoodWidget.jsx`, `FocusTimerWidget.jsx`, and `SpendingWidget.jsx` so every section card header has a clickable arrow link (`2027 Goals` -> `/tasks`, `Timeline` -> `/tasks`, `Doing now` -> `/board`, `Vision Board` card & hero anchor -> `/vision`, `Ick List` card -> `/icks`, `Spending` -> `/money`, `Water` -> `/settings`, `Focus` -> `/tasks`, `Habits` -> `/circle`, `Mood pixel` -> expandable month strip), with Diary card deferred to Phase 3 when `/diary` is added.
  - **1.4 Versioned onboarding & "What's New" tour:** Created `client/src/lib/tour.js` (`CURRENT_TOUR_VERSION = '1.0'`, `SEEN_TOUR_VERSION_KEY = 'life-os-seen-tour-version'`, `resolveTourPlan`) and `client/src/components/TourOverlay.jsx` (non-blocking spotlight card with `Next` / `Back` / `Skip` and `[data-tour-active="true"]` outline), mounted in `AppShell.jsx`, wired `"Replay Tour"` in `Settings.jsx`, added unit tests in `server/tests/unit/phase1Ux.test.js`, and verified across `1440×900` and `390×844` (light & dark) in Playwright with zero console errors or horizontal overflow.
- **Phase 2 — Mood Pixels, Settings Extra Add-ons & Login Carry-Over Flashcard (`005_mood_and_preferences.sql`):**
  - **Chronological Migration `005_mood_and_preferences.sql`:** Expanded `daily_logs_mood_pixel_check` (`'peak_great'`, `'great'`, `'good'`, `'okay'`, `'low'`, `'rough'`), added `users.preferences JSONB NOT NULL DEFAULT '{}'::jsonb`, and added `daily_logs.bath_done BOOLEAN NOT NULL DEFAULT false` without modifying `001`–`004`.
  - **Shared Schemas & Reminders (`shared/schemas.js`, `shared/reminders.js`):** Expanded `MOOD_PIXELS` with `'peak_great'`, added `DEFAULT_USER_PREFERENCES`, `normalizeUserPreferences`, `userPreferencesUpdateSchema`, optional `bath_done` on `dailyLogPutSchema`, and opt-in `addon-water` / `addon-bath` in-app reminder evaluation in `collectDueReminders`.
  - **Backend API (`middleware/auth.js`, `routes/auth.js`, `routes/me.js`, `routes/logs.js`, `routes/habits.js`, `routes/icks.js`):** Returned normalized `preferences` on `GET /api/auth/me`, added `PATCH /api/me/preferences` (locked merge + `endTime > startTime` validation), added `GET /api/me/carry-over` (yesterday in `APP_TIMEZONE`, excluding DONE tasks, today-created items, logged habits, and pledged icks while preserving `GET /api/tasks?before=...&openOnly=true`), and wired `bath_done` / `preferences` into logs and `/api/me/export`.
  - **Frontend (`MoodWidget.jsx`, `constants.js`, `Settings.jsx`, `ReminderManager.jsx`, `WaterWidget.jsx`, `Today.jsx`, `CarryOverFlashcard.jsx`, `flashcard.js`, `AppShell.jsx`):** Rendered the 6 labeled emoji mood buttons (`🤩 Peak Great` through `😫 Rough`) plus interactive `🗓️ Month` full-month pixel grid toggle; added opt-in (default OFF) **Extra add-ons** in `Settings.jsx` syncing Water target/window/interval nudges (`+1 glass` action) and Bath tracker toggle on `Today.jsx`; added daily Login Carry-Over Flashcard (`lifeos_flashcard_date`, `lifeos_flashcard_snooze_until`, Move to Today, Mark Done, Snooze until evening, Dismiss, and 1-click Undo toast). Added unit/integration coverage in `server/tests/unit/phase2.test.js` and `server/tests/integration/phase2-mood-prefs-carryover.test.js` and verified `1440×900` dark and `390×844` light layouts in Playwright with zero console errors or overflow.
- **Phase 3 — Customizable Private Daily Diary (`006_diary.sql`):**
  - **Chronological Migration `006_diary.sql`:** Added `diary_entries` (`id`, `user_id` FK CASCADE, `entry_date`, `title`, `content`, `template_type`, `mood_emoji`, `tags TEXT[]`, `image_url`, `theme_preset`, `font_preset`, `created_at`, `updated_at`) and index `diary_entries_user_date_idx (user_id, entry_date DESC, created_at DESC)`.
  - **Shared Upload Helper & Backend API (`server/src/services/imageUpload.js`, `server/src/routes/vision.js`, `server/src/routes/diary.js`, `server/src/app.js`, `server/src/routes/me.js`):** Extracted Cloudinary signature/5 MB verification helper reused by both `/api/vision` and `/api/diary`. Mounted `/api/diary` behind `requireAuth` + `apiLimiter` with strict `req.user.id` scoping (`404` on other users' entries), `date`/`month`/`q`/cursor pagination (`monthDateBounds`), UUID-idempotent `POST`, `PUT`, `DELETE` (`204`), and image-only `<= 5 MB` upload endpoints. Added optional `diary` theme/font preset merging in `PATCH /api/me/preferences` (preserving `DEFAULT_USER_PREFERENCES` contract) and included `diary_entries` in `GET /api/me/export` while keeping admin backups and `/api/circle` strictly free of diary data.
  - **Frontend (`Diary.jsx`, `diaryDrafts.js`, `index.css`, `useQueries.js`, `App.jsx`, `Nav.jsx`, `Today.jsx`):** Added `/diary` with template selector (`Blank`, `3 Good Things`, `Morning/Night`, `Custom`), 6-emoji Mood Pixel picker, tag editor, 5 MB photo upload, persisted paper theme (`Dark Minimal`, `Warm Paper`, `Lined Notebook`) and font (`Sans`, `Serif`, `Mono`) switchers, month/date filter, 300 ms debounced search, cursor `Load more`, and auto-saved local draft recovery; added `Diary` to navigation and a clickable **Diary** preview card on `Today.jsx`. Fixed outline button contrast on Warm Paper / Lined Notebook / Dark Minimal papers after inspecting screenshots.
  - **Verification:** `npm run format:check` (`0`), `npm run verify` (`16/16` unit `68/68`, `13/13` integration `36/36`, Vite + PWA build `75` precache entries, Playwright smoke `2/2`), and `390×844` light / `1440×900` dark Playwright visual check (`0` overflow, `0` failed requests).
- **Phase 4 — High-Leverage Polish:**
  - **Global Quick Capture Bar (`client/src/lib/quickCapture.js`, `client/src/components/QuickCaptureBar.jsx`, `client/src/components/AppShell.jsx`):** Added compact global shorthand bar (`t:` task, `e:` expense with smart category detection, `ick:` anti-habit, `d:` diary note) with 1-tap `View` toast action, keeping existing `CommandBar.jsx` (`Ctrl+K`) untouched.
  - **Cold-Start Friendly UX (`client/src/api/client.js`, `client/src/components/AppShell.jsx`):** Updated wake-up banner to `"Warming up your circle..."` with bounded automatic retries for `GET` requests hitting `502`/`503` or transient network errors (honoring `AbortSignal`, never retrying `401` or `/api/health`).
  - **Personal Data Export — JSON & Markdown (`server/src/services/exportMarkdown.js`, `server/src/routes/me.js`, `client/src/pages/Settings.jsx`):** Extended `GET /api/me/export` to support `?format=md` alongside default `?format=json` (rejecting invalid formats with `400`), and added **Download Markdown** beside **Download JSON** in `Settings.jsx`.
  - **Opt-In Weekly Circle Recap (`server/src/routes/circle.js`, `client/src/hooks/useQueries.js`, `client/src/pages/Circle.jsx`):** Added aggregate-only `GET /api/circle/recap` strictly reading `weekly_circle_shares` (opted-in count, avg task %, avg habit %, group streak weeks, and popular shared `#tags` from `win_note`, zero `diary_entries` or unshared user leakage) while preserving the exact 8 keys in `/api/circle` `shares[]`.

## Next (Awaiting Owner Review of Phase 4 Before Starting Scoped Updates)

1. Review Phase 4 (Quick Capture Bar, Cold-Start UX, JSON/Markdown export, and Weekly Circle Recap), then confirm starting the **3 Scoped Updates** (`007_moderator_audit_and_circle.sql`: Custom `/moderator` portal path, Moderator read-only user dashboard view, and Compact Today Calendar).
2. Push `main` when ready and ensure GitHub Actions CI passes.
3. Create a Neon Free Postgres project in AWS Singapore (`ap-southeast-1`) and obtain real Cloudflare Turnstile and Cloudinary credentials, then deploy via Render Blueprint (`render.yaml`, creating `life-os-2027`).
4. Set `DATABASE_URL` (Neon pooled URL) and `DATABASE_URL_DIRECT` (Neon direct URL) in Render Environment, match `PASSCODE_PEPPER` between Render Environment and `.env`, and run `npm run migrate` and `npm run seed:admin`.
5. Add your `onrender.com` hostname to Turnstile, then verify live `/health`, `/health/db`, cookies, Turnstile CAPTCHA, Cloudinary image upload, and real iPhone Safari (WebKit) wallpaper export.
6. Run `npm run smoke:live` with a test account (`LIVE_URL`, `SMOKE_USERNAME`, `SMOKE_PASSCODE`).
7. Configure GitHub Actions secrets (`DATABASE_URL_DIRECT` set to Neon direct URL + `BACKUP_PASSPHRASE`), run `.github/workflows/backup.yml` once, and verify a restore drill against a fresh Neon branch/DB (Neon free tier keeps 6 hours of PITR history).
8. Run `load/k6-life-os.js` once against the live Render deployment (without Redis, then with optional Render Key Value) after a warm-up request, deleting the 20 test users afterward.

## Skipped / Deferred

- **Not run in this environment (requires owner accounts/devices/live deployment):** live Render web service + Neon Postgres deploy, real Cloudflare Turnstile verification against prod keys, real Cloudinary upload against live credentials, live Redis cache benchmark against Render Key Value, real iPhone Safari (WebKit) wallpaper export test, `npm run smoke:live`, and live `k6` load run against Render.
- **Explicit Waves 2–3 exclusions (do not build):** NO Gamified Rarity Badges, NO Week/Month Calendar views, NO `.ics` calendar import.
- **Per Section 13 (do not build in v1):** load balancer / extra instances, job queue, circuit breaker library, OpenTelemetry, payments, microservices, AI features, Student/Athlete/Traveler modules, savings jar, chore wheel, Redis-backed rate limit counters.
