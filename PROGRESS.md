# 2027 Life-OS Progress

**Spec file (`BUILD.md`):** `2027 Life-OS Antigravity build prompt.md`
**Architecture guide:** `docs/ARCHITECTURE.md`
**Project skill:** `.agents/skills/life-os-build/SKILL.md`
**Runtime detected:** Node `v24.22.3`, npm `11.19.1`

## Done

- **Phase 0 — Setup & Plan**
  - Copied Section 1 verbatim into `AGENTS.md`.
  - Audited `2027 Life-OS Antigravity build prompt.md`, `docs/ARCHITECTURE.md`, and `.agents/skills/life-os-build/SKILL.md`.
  - Recorded agreed defaults for all 28 open questions below and mapped Phases 0–8.
  - Initialized git repository on `main` and committed Phase 0 docs (no application code written).

## Next

- **Phase 1 — Skeleton & Deploy**
  - Wait for owner approval to start Phase 1 and present the Phase 1 plan before writing code.
  - Scope: npm workspaces (`client`, `server`, `shared`), ESLint/Prettier, Vite React + Tailwind + React Router + `@fontsource` skeleton, Express 5 serving `/api` and built SPA (`app.get('/{*splat}', ...)`), Helmet CSP, `pg` pool (`max: 5`, 5 s timeouts, `pool.on('error')`, `DATE` OID 1082 raw string parser), `001_init.sql` + migration runner, startup DB check, `/health` (no DB) & `/health/db` (plus `/api` aliases), graceful `SIGTERM`, `.gitignore`, `.env.example`, `render.yaml`, GitHub Actions CI, deploy to Render.
  - External setup needed to mark Phase 1 done: GitHub repo remote, Neon Postgres (Singapore), Render Web Service (Singapore).

## Skipped / Deferred

- None yet.
- Per Section 13 (do not build in v1): load balancer / extra instances, job queue, circuit breaker library, OpenTelemetry, payments, microservices, AI features, Student/Athlete/Traveler modules, savings jar, chore wheel, Redis-backed rate limit counters.

## Resolved Phase 0 Defaults

### Repo & Specs
1. **Spec filename:** Keep `2027 Life-OS Antigravity build prompt.md` and treat it as `BUILD.md`.
2. **Git:** Initialize locally with `git init -b main`; add GitHub remote before Phase 1 CI/deploy.
3. **Health endpoints:** Mount `GET /health` (no DB) and `GET /health/db` at root, and alias `/api/health` and `/api/health/db` to the same handlers.
4. **Additional env vars:** `AUTH_RATE_LIMIT_MAX=10`, `AUTH_RATE_LIMIT_WINDOW_MS=900000`, `API_RATE_LIMIT_MAX=300`, `API_RATE_LIMIT_WINDOW_MS=60000`, `INITIAL_INVITE_CODE` (for `seed:admin`), `LIVE_URL`, `SMOKE_USERNAME`, `SMOKE_PASSCODE` (for `smoke:live`), and `BACKUP_PASSPHRASE` (GitHub Actions secret for nightly backup encryption).
5. **Implied tooling/peers:** `shadcn/ui` (JS mode) peers (`clsx`, `tailwind-merge`, `class-variance-authority`, Radix/Base primitives) and dev/test tools (`vitest`, `supertest`, `@playwright/test`, `eslint`, `prettier`, `@vitejs/plugin-react`, `@hookform/resolvers`). Use Node 24's built-in `--env-file` instead of adding `dotenv`.

### Database & Schema
6. **`users`:** Unique case-insensitive username via `UNIQUE INDEX` on `LOWER(username)` (no `citext`). Username: 3–30 chars matching `[a-zA-Z0-9_]`, trimmed/lowercased on lookup. `theme_mode`: `'light' | 'dark' | 'system'` (default `'system'`).
7. **`group_settings`:** Single row enforced with `id boolean PRIMARY KEY DEFAULT true CHECK (id)`. `invite_code_hash` hashed with Argon2id + `PASSCODE_PEPPER` (admin replaces/rotates, never reads back plaintext). `feature_flags` defaults to `'{}'::jsonb`.
8. **`max_members`:** Count only `role = 'member'` toward `max_members` (default 10). Temporarily adjust or seed/delete cleanly for `smoke:live` and Phase 8 load tests.
9. **`ick_items` deletion:** Hard delete with `tasks.ick_id ON DELETE SET NULL` (archive/deactivate uses `PATCH` with `is_active: false`).
10. **`tasks`:** `start_time` and `end_time` as `TIME` without timezone with `CHECK (start_time IS NULL OR end_time IS NULL OR end_time > start_time)`. `energy_level` defaults to `'medium'`. Add `created_at` for deterministic paging. Board loads all open cards + latest 20 `DONE` cards ordered by `updated_at DESC, id DESC` with total counts from the server.
11. **`daily_logs`:** `mood_pixel` uses 5 values (`great`, `good`, `okay`, `low`, `rough` or mapped palette tokens — finalized in Phase 6 schema). `water_count >= 0` (default daily UI target 8). `extra_data` defaults to `'{}'::jsonb`. Focus timer updates avoid clobbering across tabs via atomic increment support or careful upsert on `PUT /api/logs/:date`.
12. **`budgets`:** Composite PK `(user_id, category)`, `monthly_limit numeric(10,2) CHECK (monthly_limit >= 0)`, applies as the recurring monthly limit for every month.
13. **`vision_boards.categories`:** 3 editable-or-default categories (e.g., Health, Growth, Joy) holding canvas items `{ id, type: 'image' | 'text' | 'sticker', content, x, y, w, h, rotate, categoryIndex }`.

### API & Security
14. **Auth flows:** `POST /api/auth/register` auto-logs in (`201`, sets JWT cookie). `PATCH /api/auth/passcode` requires current passcode, bumps `session_version`, and re-issues the cookie for the current browser. `POST /api/admin/members/:id/passcode` accepts an admin-chosen 4–6 digit passcode, bumps `session_version`, and clears lockout. `PATCH /api/admin/members/:id` forbids admins from locking/deactivating themselves. Apply `PASSCODE_PEPPER` consistently to both passcode and invite code Argon2id hashing.
15. **Rate limiting:** In-memory `express-rate-limit` store for v1, keyed by normalized IP + username (auth) and `user.id` (API), with `app.set('trust proxy', 1)` verified on Render.
16. **Task rules:** Status changes go strictly through `PATCH /api/tasks/:id/status` (reject status changes on `PATCH /api/tasks/:id`). Quick to-dos (`on_board = false`) toggle `TODO <-> DONE` in one tap; board cards (`on_board = true`) enforce `TODO -> IN_PROGRESS -> DONE -> IN_PROGRESS` and WIP limit 3 inside a locked transaction. Removing an `IN_PROGRESS` card from the board resets it to `TODO` (or disallows direct board-flag toggle into `IN_PROGRESS`). `PUT /api/tasks/schedule` accepts `{ updates: [{ id, task_date, start_time, end_time }] }`, rejects overlaps on the same date, and supports client-side undo by re-submitting the prior snapshot.
17. **`GET /api/logs`:** Accept `?from=YYYY-MM-DD&to=YYYY-MM-DD`, defaulting to the current month in `APP_TIMEZONE`.
18. **`PUT /api/budgets`:** Upsert one or more categories (`[{ category, monthly_limit }]`), returning all budgets for the user.
19. **Export & backup:** `GET /api/me/export` downloads the member's full data as JSON (excluding `passcode_hash`). `GET /api/admin/backup` returns sanitized `users` (no `passcode_hash`), `group_settings` (no `invite_code_hash`), and aggregate metadata only — never `icks`, `expenses`, or passcode hashes.
20. **Expenses paging:** `ORDER BY spent_on DESC, created_at DESC, id DESC` with an opaque cursor encoding `(spent_on, created_at, id)`. Omit `month` to default to current `YYYY-MM` in `APP_TIMEZONE`.
21. **Cloudinary uploads:** Sign `{ timestamp, folder: 'life-os/<user_id>' }` restricted to images (`5 MB` limit, 5 s timeout, verify exact signed upload enforcement in Cloudinary docs during Phase 3). Deliver with `f_auto,q_auto`.

### Product & UX Rules
22. **Sky bands (`APP_TIMEZONE`):** Dawn `05:00–07:59`, Day `08:00–16:59`, Dusk `17:00–19:59`, Night `20:00–04:59`.
23. **Mountain progress:** With 0 linked tasks (`ick_id IS NOT NULL`), show `0%` with a link/prompt to "Add to board" from Ick List.
24. **Plan my day:** Window `09:00–21:00` (starting from `max(09:00, now rounded up to 15 min)` for today), high energy before `12:00`, medium midday, low afternoon/evening, zero overlaps with existing blocks, report any tasks that don't fit.
25. **Command bar:** Deterministic parser for `move <task> to <time>`, `add <task> at <time>`, and `done <task>` (case-insensitive substring match, 12h/24h times, default 30 min duration, disambiguate when 2+ match).
26. **Ick List templates:** Built-in editable starter list in client/shared code (no extra DB table).
27. **Vision Board stickers & export:** Built-in Lucide/SVG/text stickers (no extra library); render dedicated `1080×1920` and `1920×1080` export frames via `html-to-image` and verify on iPhone Safari.
28. **Nightly backup encryption:** `gpg --symmetric --cipher-algo AES256 --batch --passphrase "$BACKUP_PASSPHRASE"` (GitHub Actions artifact, 30-day retention).

## Phase Roadmap

| Phase | Goal | Exit Criteria |
| --- | --- | --- |
| 0 | `AGENTS.md`, `PROGRESS.md`, open questions, plan (no code) | Done |
| 1 | Skeleton, DB migrations, health checks, CI, `render.yaml`, Render deploy | Live page opens on phone & `/health/db` works |
| 2 | Accounts and admin | Security tests pass |
| 3 | Ick List and Vision Board | Export works on phone and laptop |
| 4 | Tasks, day planner, board, command bar, Add to board | Board tests pass |
| 5 | Money | Expense tests pass |
| 6 | Today page, habit widgets, mountain, states, transitions, dark mode, PWA | Checked at 390 px & 1440 px |
| 7 | Cache, compression, logs, health card, backups | Speed/safety verified + restore tested |
| 8 | `npm run verify`, `k6` load test, `smoke:live`, README | All pass before inviting members |
