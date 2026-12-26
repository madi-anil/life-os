# 2027 Life-OS: Antigravity build prompt

Prepared 25 December 2026 for a private 10-member group

## 1. Your role and working rules

You are a senior full-stack engineer. Build 2027 Life-OS from this file.

- Do only the phase I ask for (section 12), then stop.
- Plan first. Write no code until I approve the plan.
- A phase is done when its tests pass, you have checked the pages in the browser at 390 px and 1440 px, and you have committed.
- Never edit or delete a test to make it pass. If a test looks wrong, show me why first.
- If the same thing fails twice, stop and show me the error.
- Use current stable versions. Check official docs instead of guessing an API.
- Add no feature, service or library that is not listed here.
- Never print or commit secrets. Write `.env.example`; I will create `.env`.
- Keep `PROGRESS.md` updated: what is done, what is next, what was skipped.

## 2. Product

A private web app that turns 2027 plans into daily action: Ick List (what to drop), Vision Board (where to go), Tasks (what to do today), plus a Money tracker.

Version one: accounts and admin, Today, Ick List, Vision Board, to-dos and day planner, Kanban board, Money, water, mood and focus logs, mountain climb, dark mode. It is for 10 members and must stay healthy with 20 using it at once.

## 3. Stack

JavaScript (ES modules), current Node LTS, npm workspaces `client`, `server`, `shared`. ESLint and Prettier.

**Frontend**

- React, Vite, React Router
- Tailwind CSS and shadcn/ui: Button, Input, Select, Calendar, Dialog, Drawer, Sidebar, Tabs, Table, Switch, Skeleton
- Motion (transitions), dnd-kit (drag and drop), Lucide (icons), Sonner (toasts)
- TanStack Query (server data), React Hook Form with Zod (forms)
- Pure HTML5 Canvas 2D (wallpaper export; `html-to-image` removed), vite-plugin-pwa (install on phone), @fontsource (self-hosted fonts)

**Backend:** Express 5, `pg` with parameterized SQL (no ORM), zod, argon2, jsonwebtoken, cookie-parser, helmet, express-rate-limit, compression, pino, pino-http, ioredis.

**Services:** Neon Free Postgres (AWS Singapore), one Render web service, Render Key Value (Redis), Cloudinary (images), Cloudflare Turnstile (CAPTCHA). Put Render and Neon in the same region (Singapore).

**Environment variables:** `DATABASE_URL` (Neon pooled URL), `DATABASE_URL_DIRECT` (Neon direct URL for migrations, seed, and `pg_dump`), `TEST_DATABASE_URL`, `REDIS_URL` (optional), `JWT_SECRET`, `PASSCODE_PEPPER`, `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `APP_TIMEZONE=Asia/Kolkata`, `ADMIN_USERNAME`, `ADMIN_PASSCODE`, `PORT`. Secrets stay on the server; only `VITE_` values reach the browser.

## 4. Folder structure

```
client/src/
  pages/       Welcome, Auth, Today, Tasks, Board, VisionBoard,
               IckList, Money, Circle, Settings, Admin
  components/  Sky, Nav, CommandBar, widgets, states
  api/         client.js
server/
  migrations/  001_init.sql, 002_goals_and_replan.sql, 003_habits_and_icks_upgrade.sql,
               004_flex_money_and_circle.sql
  src/
    routes/      auth, admin, goals, habits, icks, vision, tasks, expenses, budgets,
                 recurringBills, circle, logs, me
    services/    taskRules, planDay, expenseSummary, habitStrength, cache
    middleware/  auth, rateLimit, errors
    db.js, app.js
shared/        schemas.js
e2e/  load/  .github/workflows/  render.yaml  .env.example
```

## 5. One origin, so no CORS errors

- Express serves both `/api` and the built React app. Do not install `cors`.
- Local development: Vite proxies `/api` to Express.
- Render build: `npm ci --include=dev && npm run build`. Start: `npm start`.
- React fallback route in Express 5: `app.get('/{*splat}', ...)`. A bare `*` crashes. Unknown `/api` paths return a JSON 404.
- helmet’s Content-Security-Policy must allow Turnstile (script and frame: `https://challenges.cloudflare.com`), Cloudinary (images: `res.cloudinary.com`; connections: `api.cloudinary.com` and `res.cloudinary.com`) and `data:` and `blob:` images.
- Test cookies, CAPTCHA and images on the deployed URL, not only on localhost.

## 6. Design

**Idea: one sky, one mountain.** The sky in the hero changes with the time of day, and a flag climbs the mountain as goal tasks are finished. This is the one bold element. Keep everything else calm and flat.

- Colours: ink `#14213D`, paper `#F7F9FC`, marigold `#F2A61D` (main action), leaf `#2F9E74` (done), rose `#D6455D` (over budget). Dark mode: background `#0E1730`, text `#E8EDF7`.
- Skies, top to bottom: dawn `#A9C4EB` to `#F7B8A0`, day `#7EB6F0` to `#DDEEFF`, dusk `#5B4B8A` to `#F28C6F`, night `#0F1B3D` to `#2A3A6B`.
- Type: Bricolage Grotesque for headings, Figtree for text.
- Avoid: grids of identical shadowed cards, gradients outside the sky, all-caps labels, decorative entrance animations.
- All text passes WCAG AA contrast in both themes and on all four skies.
- Automatic seasonal effects (approved addition): computed by date in `APP_TIMEZONE` — winter Dec–Feb (snow), summer Mar–May (sun glow), monsoon Jun–Sep (rain and water ripples), autumn Oct–Nov (leaves). CSS/SVG only, no new library, strictly inside the sky hero without blocking taps or covering text, paused under reduced motion, with an on/off toggle in Settings remembered on the device.
- Wave 1 pure-CSS UI refresh (approved addition, zero new JS libraries): subtle frosted-glass elevation (`.sky-glass-card`) on Today summary cards over the Seasonal Sky hero, pure-CSS checkbox/switch/button press micro-interactions in `client/src/index.css` strictly gated behind `@media (prefers-reduced-motion: no-preference)`, and `>= 44×44` CSS px interactive targets via padding.

### Navigation and screen sizes

- Use `viewport-fit=cover` in `client/index.html` with `env(safe-area-inset-*)` padding in `Sky.jsx` and `Nav.jsx`.
- Under 1024 px: bottom tab bar with Today, Tasks, Board, Vision, More (Money, Circle, Ick List, Settings, Admin).
- 1024 px and wider: left sidebar. Admin appears only for admins.
- Forms open in a bottom drawer on phones and a dialog on laptops.
- Touch targets at least 44 px, no sideways page scroll at 360 px. Board columns swipe on phones; desktop uses `MouseSensor` (`distance: 8`) and phone uses `TouchSensor` (`delay: 220`, `tolerance: 6`) with `CSS.Translate.toString`.

### Screens and sections

| Screen          | Sections                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Welcome         | Hero with sky, mountain, “Make 2027 yours”, Log in and Join buttons. Then three steps: drop the icks, picture the year, do today                                                                                                                                                                                                                                                                                               |
| Join and log in | Username, passcode. Join adds name, invite code, CAPTCHA                                                                                                                                                                                                                                                                                                                                                                       |
| Today           | Hero with greeting, anchor quote, mountain, “Plan my day”, compact 2027 Goal progress strip (Wave 1), Replan Yesterday card for overdue tasks (Wave 1), Wrap Up Day reflection sheet (Wave 1), 3-step Sunday Weekly Review drawer (Wave 3), frosted-glass summary cards (Wave 1). Then timeline, Doing now (max 3), compact Habits check-in card (Wave 2), water, mood and focus (Pomodoro + Stopwatch), this month’s spending |
| Tasks           | Inbox to-dos, day timeline, Goal color pills & optional Goal selector (Wave 1), search, command bar (`Ctrl+K` / `Cmd+K` quick focus outside form inputs)                                                                                                                                                                                                                                                                       |
| Board           | To Do, In Progress, Done, each with a count, Goal color pills (Wave 1)                                                                                                                                                                                                                                                                                                                                                         |
| Vision Board    | 3 categories, canvas, anchor quote, text and sticker tools, Pure HTML5 Canvas 2D Wallpaper Export (`1320×2868` middle 60% portrait safe zone `y: 574..2294` + `1920×1080` desktop; `html-to-image` removed) / 3-mode Studio (Wave 0 + Wave 2)                                                                                                                                                                                  |
| Ick List        | Icks, counter-goals, Add to board, Reason Why, cost/minutes saved, daily Pledge toggle, slip Trigger tags, “Saved in 2027” counter (Wave 2)                                                                                                                                                                                                                                                                                    |
| Money           | Add form, month picker, search, expense list, total, category bars, budgets, 3-Bucket Flex Money view (Fixed, Non-Monthly, Flexible SQL totals in `en-IN` + Safe to Spend gauge) and 3-day upcoming recurring bills with 1-tap Mark Paid (Wave 3)                                                                                                                                                                              |
| Circle (Wave 3) | Opt-in weekly accountability feed showing only opted-in members’ `display_name`, `task_completion_pct`, `habit_strength_pct`, and 140-char `win_note`, plus “Remove my share”                                                                                                                                                                                                                                                  |
| Settings        | Theme, seasonal effects toggle, reminders & alarms (chime, browser alerts, task lead time, evening check-in time), dismissible device-aware install tip card (hidden when standalone), change passcode, export my data                                                                                                                                                                                                         |
| Admin           | Members, group settings, server health                                                                                                                                                                                                                                                                                                                                                                                         |

Every screen needs a skeleton that matches its layout, an empty state with one next action, and an error state with Retry. Reserve space for images and widgets so nothing jumps. Page transitions take under 200 ms and respect reduced motion. Ticks, card moves and water taps update instantly and roll back with a toast if the server refuses.

## 7. Database

Write `001_init.sql` and a migration runner (plus append-only migrations for approved post-launch/wave additions: `002_goals_and_replan.sql` in Wave 1, `003_habits_and_icks_upgrade.sql` in Wave 2 where `003` depends on `002` for `habits.goal_id REFERENCES goals(id) ON DELETE SET NULL`, and `004_flex_money_and_circle.sql` in Wave 3). All ids are UUIDs.

| Table                           | Columns                                                                                                                                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| users                           | username (unique, ignoring case), name, passcode\_hash, role (admin, member), is\_active, failed\_attempts, locked\_until, session\_version, last\_login\_at, theme\_mode, created\_at                                                                                               |
| group\_settings (one row)       | invite\_code\_hash, max\_members (default 10), feature\_flags (jsonb)                                                                                                                                                                                                                |
| goals (Wave 1)                  | id, user\_id, title (1..120 chars), color\_token (`marigold`, `leaf`, `sky`, `dusk`, `rose`), created\_at                                                                                                                                                                            |
| ick\_items                      | user\_id, title, counter\_goal, is\_active, created\_at; Wave 2 adds optional `reason_why`, `cost_inr` numeric(10,2), `minutes_saved` int                                                                                                                                            |
| ick\_events (Wave 2)            | id, ick\_id, user\_id, event\_type (`PLEDGE`, `SLIP`), event\_date, trigger\_tag (optional), created\_at; unique partial index `ick_events_daily_pledge_uidx` on `(ick_id, event_date) WHERE event_type = 'PLEDGE'`                                                                  |
| habits (Wave 2)                 | id, user\_id, title, target\_per\_week (1..7), goal\_id (optional UUID FK referencing `goals(id)` ON DELETE SET NULL), is\_active, created\_at                                                                                                                                       |
| habit\_logs (Wave 2)            | habit\_id, user\_id, log\_date, status (`DONE`, `FROZEN`), created\_at; primary key (`habit_id`, `log_date`)                                                                                                                                                                         |
| vision\_boards                  | user\_id, year (default 2027), anchor\_quote, categories (jsonb), updated\_at; unique (user\_id, year)                                                                                                                                                                               |
| tasks                           | user\_id, ick\_id (optional), goal\_id (Wave 1, optional FK `goals(id)` ON DELETE SET NULL), title, on\_board, status (TODO, IN\_PROGRESS, DONE), task\_date (empty means inbox), start\_time, end\_time, duration\_min (default 30), energy\_level (high, medium, low), updated\_at |
| daily\_logs                     | user\_id, log\_date, water\_count, mood\_pixel, focus\_minutes, extra\_data (jsonb), reflection\_note (Wave 1, nullable <= 240 chars), wrapped\_up\_at (Wave 1, nullable timestamptz); unique (user\_id, log\_date)                                                                  |
| expenses                        | user\_id, title, amount numeric(10,2) above 0, category (Food, Travel, Bills, Shopping, Other), spent\_on, created\_at                                                                                                                                                               |
| budgets                         | user\_id, category, monthly\_limit, bucket (Wave 3: `fixed`, `non_monthly`, `flexible`, default `flexible`); primary key (user\_id, category)                                                                                                                                        |
| recurring\_bills (Wave 3)       | id, user\_id, title, amount numeric(10,2) > 0, category, due\_day (1..31), last\_paid\_on (nullable DATE), is\_active, created\_at                                                                                                                                                   |
| weekly\_circle\_shares (Wave 3) | id, user\_id, week\_start DATE, task\_completion\_pct (0..100), habit\_strength\_pct (0..100), win\_note (<= 140 chars), created\_at; unique (user\_id, week\_start)                                                                                                                 |

Add foreign keys, check constraints, and indexes on tasks (user\_id, task\_date), tasks (user\_id, status) and expenses (user\_id, spent\_on).

`pg` returns NUMERIC as a string and DATE as a JavaScript Date. Return dates as `YYYY-MM-DD` strings, and add up money in SQL, never in JavaScript.

## 8. API

Everything is under `/api`. Validate bodies and query strings with the Zod schemas in `shared`.

| Area                     | Routes                                                                                                                                                                                                                                                                  |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| auth                     | POST register, login, logout; GET me; PATCH passcode                                                                                                                                                                                                                    |
| goals (Wave 1)           | GET (with SQL task progress counts), POST (max 5 per user -> 409), PATCH /:id, DELETE /:id                                                                                                                                                                              |
| icks                     | GET, POST, PATCH /:id, DELETE /:id; Wave 2 adds `POST /:id/events` (idempotent daily `PLEDGE` + `SLIP` with optional `trigger_tag`), `DELETE /:id/events/pledge`, and SQL-aggregated `savings_2027`                                                                     |
| habits (Wave 2)          | GET, POST, PATCH /:id, DELETE /:id, PUT /:id/logs/:date (DONE / FROZEN / null; max 1 freeze per IST ISO week -> 409)                                                                                                                                                    |
| vision                   | GET, PUT; POST /uploads/signature                                                                                                                                                                                                                                       |
| tasks                    | GET (date, before, openOnly, q, cursor), GET /board, POST, PATCH /:id (validates goal\_id ownership -> 404), DELETE /:id, PATCH /:id/status, PUT /schedule (several at once)                                                                                            |
| expenses                 | GET (month, q, cursor; newest first), POST (201), DELETE /:id (204), GET /summary?month= (Wave 3 adds SQL `byBucket` and `safeToSpend`)                                                                                                                                 |
| budgets and logs         | GET and PUT budgets (Wave 3 preserves `budgets[]` shape and adds sibling `buckets` map + invalidates user budget cache version); GET logs, PUT /logs/:date (Wave 1 adds `reflection_note` & `wrapped_up`)                                                               |
| recurring-bills (Wave 3) | GET (all + 3-day upcoming in `Asia/Kolkata`), POST (201), PATCH /:id, DELETE /:id, POST /:id/pay (creates expense inside transaction, updates `last_paid_on`, invalidates summary cache)                                                                                |
| circle (Wave 3)          | GET (reads ONLY `weekly_circle_shares` + `users.name AS display_name`), GET /review-summary (own 3-step Sunday review snapshot), PUT /me (server-computed percentages + `win_note`), DELETE /me                                                                         |
| me                       | GET /me/export (Wave 1 adds `goals`, `tasks.goal_id`, `daily_logs.reflection_note`, `daily_logs.wrapped_up_at`; Wave 2 adds `habits`, `habit_logs`, `ick_events`, `ick_items` savings columns; Wave 3 adds `budgets.bucket`, `recurring_bills`, `weekly_circle_shares`) |
| admin                    | GET members, PATCH /members/:id (lock), POST /members/:id/passcode, GET and PUT settings, GET health, GET backup                                                                                                                                                        |
| checks                   | GET /health, GET /health/db                                                                                                                                                                                                                                             |

Errors are `{"error": "..."}`, or `{"errors": {"amount": "Must be greater than 0"}}` for fields. Codes: 400 invalid, 401 not logged in, 403 not admin, 404 missing or not yours, 409 conflict, 422 move not allowed, 429 too many requests.

## 9. Rules

### Accounts and security

- Join needs username, name, a 4 to 6 digit passcode, the invite code and a Turnstile token verified on the server. Enforce max\_members inside a transaction.
- Argon2id with memoryCost 19456, timeCost 2, parallelism 1, plus the pepper. Library defaults use too much memory for a 512 MB server.
- 5 wrong passcodes lock the account for 15 minutes. Use one message for unknown username and wrong passcode.
- JWT in an HttpOnly, SameSite=Lax cookie (Secure in production), 7 days. Check is\_active, role and session\_version on every request, so a lock or reset logs the person out at once.
- requireAdmin on every admin route. Every member query filters by the logged-in user’s id. Admin screens and backup never include members’ icks or expenses, or any passcode hash.
- Rate limit join and login to 10 tries per 15 minutes per IP and username, and other calls to 300 a minute per user. Limits come from environment variables. Set Express `trust proxy` so limits see the real visitor IP, and check it on Render.
- `npm run seed:admin` creates the first admin and an invite code.

### Tasks and board

- Board cards (on\_board) may move only TODO to IN\_PROGRESS, IN\_PROGRESS to DONE, and DONE to IN\_PROGRESS. Keep this map in one file.
- Other moves give 422 “Cannot move from TODO to DONE”. Unknown status gives 400, unknown id 404.
- At most 3 IN\_PROGRESS cards per member, else 409 “WIP limit of 3 reached”. Check inside a transaction that locks the user’s row.
- Cards show only allowed buttons. Drag and drop rolls back on refusal.
- Quick to-dos (not on the board) toggle done in one tap.
- Plan my day fills free time with unscheduled tasks using duration and energy (high energy in the morning), never overlaps, shows a preview and can be undone.
- The command bar handles “move lunch to 2 PM”, “add gym at 6 PM” and “done report”. No AI. If two tasks match, ask which.
- Wave 1 Goals, Replan & Daily Wrap-Up:
  - Up to 5 Goals per member (`POST /api/goals` enforces max 5 inside a transaction locking the user's `users` row, returning `409` when full); linking or updating a task's `goal_id` verifies ownership and returns `404` for another member's goal.
  - Replan Yesterday (`GET /api/tasks?before=<today>&openOnly=true` in `APP_TIMEZONE`) surfaces incomplete tasks with `task_date < today` for 1-tap Move to Today (clearing times), Move to Backlog (clearing date & times), or Drop.
  - Wrap Up Day (`PUT /api/logs/:date` with `reflection_note` max 240 chars and `wrapped_up: true/false`) records `wrapped_up_at` while keeping the 4096-byte `extra_data` cap untouched.

### Money

- Amount above 0 with at most 2 decimals. Date not in the future.
- Summary returns `{total, byCategory: [{category, total, count}]}`, highest first, rounded to 2 decimals, without empty categories, plus Wave 3 `byBucket` (`fixed`, `non_monthly`, `flexible` with `spent`, `budget`, `remaining`) and `safeToSpend` (`ROUND(flexible_budget - flexible_spent, 2)`) computed in SQL via `FULL OUTER JOIN` between monthly `expenses` and `budgets`. The total equals all rows of the chosen month, across all pages.
- Show ₹ with 2 decimals (en-IN). Category bars are plain CSS widths. Highlight categories over budget.
- Wave 3 Flex Money & Recurring Bills: `GET/PUT /api/budgets` preserves `budgets[]` item shape `{ category, monthly_limit }` and returns sibling `buckets: { [category]: bucket }`. `PUT /api/budgets` preserves existing `bucket` when omitted and bumps a user-scoped budget cache version so `GET /api/expenses/summary` never serves stale `byBucket` or `safeToSpend`. Recurring bills surface active unpaid bills due within 3 days (`Asia/Kolkata`) with 1-tap Mark Paid (`POST /api/recurring-bills/:id/pay` creating an expense inside a transaction, updating `last_paid_on`, and supporting safe retry via `expense_id`).

### Opt-In Weekly Review & Circle (Wave 3)

- 3-step Sunday Weekly Review drawer on Today (Completed Tasks %, Habit Strength %, Month Spending snapshot) includes an unchecked-by-default `"Share summary to Circle"` toggle and 140-char `"Win of the Week"` note.
- `GET /api/circle` queries ONLY `weekly_circle_shares` joined to `users` (`u.name AS display_name`), never reading `tasks`, `expenses`, `budgets`, `recurring_bills`, `ick_items`, `ick_events`, `vision_boards`, `daily_logs`, `habits`, `habit_logs`, `users.username`, or `users.passcode_hash`. Members can delete their own share (`DELETE /api/circle/me`).
- Explicit exclusions: NO Week/Month Calendar grid views, NO `.ics` calendar import, and NO Gamified Rarity Badges.

### Ick List, Vision Board and habits

- Suggest counter-goals from an editable template list. “Add to board” creates a task with that ick\_id. Mountain progress is finished linked tasks divided by all linked tasks.
- Wave 2 Ick List upgrade: optional “My Reason Why”, INR cost / minutes saved per occurrence, daily `PLEDGE` toggle (enforced unique per `(ick_id, event_date)` via `ick_events_daily_pledge_uidx`), 1-tap Trigger tag on slips (`Bored`, `Stressed`, `Late Night`, `Social`, `Tired`), and an `en-IN` “Saved in 2027” counter computed purely in SQL from clean pledge days (pledge dates `<= '2027-12-31'` without a `SLIP` on the same `(ick_id, event_date)`, never JS float addition).
- Anti-fragile habits (Wave 2): 0–100% Habit Strength using exponential smoothing (`FROZEN` preserves strength without penalty; max 1 `FROZEN` day per ISO week Mon–Sun in `Asia/Kolkata`, 2nd returns `409`), compact Today Habits check-in card suggesting 3 starter habits if empty.
- Upload images to Cloudinary with a server signature (images only, 5 MB limit). Deliver with `f_auto,q_auto` so they arrive as WebP or better, and lazy load them.
- Pure HTML5 Canvas 2D Wallpaper Export (Wave 0, replacing `html-to-image`): `1320×2868` px portrait (all content inside middle 60% vertical safe zone `y: 574..2294` clear of Dynamic Island/clock & flashlight/camera controls) and `1920×1080` px desktop, fetching cross-origin Cloudinary images via `fetch(url, { mode: 'cors' })` -> Blob -> ObjectURL (1 s revoke defer), resetting `canvas.width = 0; canvas.height = 0` right after export, using `navigator.share({ files })` when supported on direct tap with `<a download>` fallback on desktop. Wave 2 expands this into a 3-Mode Wallpaper Studio: Vision Collage, 365-Day 2027 Dot Grid over seasonal sky gradient, and Hybrid.
- A 25 minute Pomodoro + count-up Stopwatch focus timer (Wave 2, drift-free timestamps, logging whole minutes on Stop) grows a flower and adds focus minutes; finishing a Pomodoro plays an optional Web Audio chime and triggers a local reminder notification. Water is a tap counter. Mood is one pixel per day. `Ctrl+K` / `Cmd+K` focuses CommandBar outside form inputs.

“Today” means the date in `APP_TIMEZONE` everywhere, because servers run on UTC.

## 10. Speed, load and reliability

### Speed

- Search debounces 300 ms and cancels old requests.
- Cursor pagination, 20 per page. The board loads all open cards and the latest 20 done, with counts from the server.
- No N+1 queries. Lazy load routes. Brotli or gzip. Long cache for hashed files, no-cache for index.html.
- Cache the expense summary and vision board in Redis for 60 seconds and delete on writes. If Redis is unset or down, read the database at once and never wait on Redis.

### Staying up

- `pg` pool: max 5, 5 second connect and query timeouts, verified TLS (`sslmode=require` / `verify-full` without disabling `rejectUnauthorized`) for Neon Free Postgres (AWS Singapore, `*.neon.tech`), while keeping local/CI Postgres working. Add `pool.on('error')`: Neon drops idle connections when it sleeps, and without a handler Node crashes.
- 5 second timeouts on Turnstile and Cloudinary calls. Body limit 100 KB. On SIGTERM finish requests and close the pool. One central error handler.
- The client sends the UUID for each new task and expense, so a double tap or retry makes one row.
- No sessions in server memory, so a second instance can be added later.
- `/health` must not query the database. Render calls it every few seconds, which would keep Neon awake and use up its free hours. Instead, check the database once at startup (`verifyDbConnection`) and exit if it fails, so a broken deploy never goes live.
- In `render.yaml` set `healthCheckPath: /health` and `autoDeployTrigger: checksPass`.
- The PWA caches app files only, never `/api`. Show “Waking the server…” when the first request is slow.

### Watching and recovery

- pino logs with a request id. Redact cookies and passcodes.
- Admin health card: uptime, memory, requests, errors and p95 latency for the last 15 minutes.
- A nightly GitHub Action runs `pg_dump` (Neon direct URL in `DATABASE_URL_DIRECT`), encrypts the file and keeps it 30 days. Write restore steps in the README and test them once. Neon’s free plan keeps only 6 hours of history.

## 11. Testing

Tests erase data. They use only `TEST_DATABASE_URL` and refuse to run without it. In CI use a Postgres service container, Turnstile test keys and a stubbed Cloudinary.

- Unit (Vitest): move rules, summary, day planning, command parser, the date around midnight in India.
- Integration (Vitest and Supertest): every route and error code, plus:
  - Negative amount or future date gives 400 with a field error.
  - Summary total equals the rows, deleting the last Food expense removes Food, and no 1800.0000000002 appears.
  - TODO to DONE gives 422, a 4th In Progress gives 409 and the card stays, and column counts add up.
  - Member A cannot read or change member B’s data, and a member on an admin route gets 403.
  - 5 wrong passcodes lock the account, and a locked user’s session stops working.
- Smoke (Playwright), iPhone profile and 1440 px laptop: join, log in, add an ick, add it to the board, move the card, add an expense, check the summary, export a wallpaper, log out. Fail on any console error or failed request.
- `npm run verify` runs lint, unit, integration, build and smoke. GitHub Actions runs it on every push.
- `npm run smoke:live` checks the deployed URL by logging in with a test account (CAPTCHA blocks automated joins).

## 12. Phases, in order

0. Copy section 1 into `AGENTS.md`. List anything unclear and plan all phases. No code.
1. Skeleton: workspaces, Express serving React, database connection, migrations, health checks, CI, `render.yaml`. Deploy to Render now. Done when the live page opens on a phone and `/health/db` works.
2. Accounts and admin. Done when the security tests pass.
3. Ick List and Vision Board. Done when export works on phone and laptop.
4. To-dos, day planner, board, command bar, and Add to board from the Ick List. Done when the board tests pass.
5. Money. Done when the expense tests pass.
6. Today page, habit widgets, mountain, skeletons, empty states, transitions, dark mode, PWA.
7. Speed and safety from section 10: cache, compression, logs, health card, backups.
8. `npm run verify`, load test, live smoke test, README. Only then invite the members.

### Approved Additions — Wave 0, Wave 1, Wave 2 & Wave 3

- **Wave 0 (Pre-Launch Hardening):** Switch back to Neon Free Postgres (AWS Singapore) with verified TLS (`*.neon.tech`), remove Render DB block from `render.yaml`, remove `html-to-image` and replace with pure HTML5 Canvas 2D Wallpaper Export (`1320×2868` middle 60% portrait safe zone `y: 574..2294` + `1920×1080` desktop, CORS blob URLs, canvas memory reset, `navigator.share` + `<a download>`), add iOS `viewport-fit=cover` + `env(safe-area-inset-*)` in `Sky.jsx` and `Nav.jsx`, add dismissible device-aware install tip card (hidden when running in standalone mode, supporting iPhone/iPad Safari, Android Chrome/Edge + `beforeinstallprompt`, Mac Safari Dock, and Desktop Chrome/Edge) in `Settings.jsx`, and split Board drag sensors (`MouseSensor distance: 8`, `TouchSensor delay: 220, tolerance: 6`, `CSS.Translate.toString`).
- **Wave 1 (Daily Flow & UI Refresh):** Add append-only migration `002_goals_and_replan.sql` (`goals`, `tasks.goal_id`, `daily_logs.reflection_note`, `daily_logs.wrapped_up_at`), `/api/goals` (`GET`, `POST` max 5/user under `FOR UPDATE` -> `409`, `PATCH /:id`, `DELETE /:id`), task `goal_id` ownership validation (`404` on cross-user `goal_id`) + `before` & `openOnly` query filters, `PUT /api/logs/:date` `reflection_note` (<= 240 chars) & `wrapped_up`, `/api/me/export` including `goals` and new columns, `Today.jsx` 2027 Goal progress strip + Goal color pills + Replan Yesterday card + Wrap Up Day sheet, and pure-CSS UI refresh (frosted-glass Today summary cards over Sky, `prefers-reduced-motion: no-preference` micro-interactions, `>= 44×44` CSS px interactive targets).
- **Wave 2 (Retention Engine & 365-Dot Wallpaper Studio — Explicitly NO Gamified Rarity Badges):** Add `003_habits_and_icks_upgrade.sql` (depends on `002_goals_and_replan.sql` for `habits.goal_id REFERENCES goals(id) ON DELETE SET NULL`; adds `habits`, `habit_logs`, upgraded `ick_items`, `ick_events` with daily `PLEDGE` partial unique index `ick_events_daily_pledge_uidx`), anti-fragile `habitStrength.js` + `habits.js` (exponential smoothing + max 1 `FROZEN` / IST ISO week -> `409`) + Today Habits card, Ick List Reason Why / INR & minutes saved / daily Pledge & Trigger slips / SQL-aggregated `en-IN` 2027 savings counter, `/api/me/export` covering `habits`, `habit_logs`, `ick_events`, and upgraded `ick_items` columns, Pomodoro + Stopwatch focus timer + `Ctrl+K`/`Cmd+K` CommandBar shortcut, and 3-Mode Canvas 2D Wallpaper Studio (Vision Collage, 365-Day Dot Grid, Hybrid). Do **not** build Gamified Rarity Badges.
- **Wave 3 (Flex Money, Weekly Review & Opt-In Circle — Explicitly NO Week/Month Calendar views, NO `.ics` import, NO Gamified Rarity Badges):** Add append-only migration `004_flex_money_and_circle.sql` (`budgets.bucket`, `recurring_bills` with `last_paid_on`, `weekly_circle_shares`), `routes/recurringBills.js` & `routes/circle.js`, 3-Bucket Flex Money + Safe to Spend + 3-day upcoming bills with 1-tap Mark Paid on `Money.jsx`, 3-step Sunday Weekly Review drawer on `Today.jsx` + opt-in `/circle` feed (`GET /api/circle` reading ONLY `weekly_circle_shares` + `users.name AS display_name`, never private tables), and `/api/me/export` covering `budgets.bucket`, `recurring_bills`, and `weekly_circle_shares`.
- **Reminders & Alarms (Local Device Preferences + Web Audio Chime + Browser Notification API — Zero New Libraries, Zero DB Migration):** Global device-stored reminder preferences in `Settings.jsx` (per-device `localStorage`: sound chime toggle, Browser Notification permission & opt-in toggle + "Test chime & alert" button, category toggles for Scheduled Tasks, Focus Timer, Daily Check-in [Habits/Water/Wrap-Up], and Upcoming Recurring Bills, configurable task lead minutes `0`/`5`/`10`/`15`/`30`, and configurable evening check-in time in `APP_TIMEZONE`). Uses pure Web Audio API chime (`AudioContext`, no external audio files/libraries), optional browser `Notification` API, and an accessible dismissible in-app alert banner + toast in `AppShell.jsx` backed by pure IST evaluation helpers in `shared/reminders.js` with per-day deduplication (works while the app/PWA is open; closed-app OS background push is out of scope).
- **Major Upgrade Cycle & Scoped Moderator / Calendar Updates (Approved Plan — ₹0/month, Zero Paid Services, Zero Broken Existing Routes/Tests):**
  - **Phase 1 (Core UX, Navigation & Onboarding):** Already-shipped device-aware install banner (`b5ff382`), collapsible desktop/mobile navigation persisted in `localStorage` (`Nav.jsx` + `navPrefs.js`), dynamic clickable Today section headers with arrow links to their full pages (Timeline/Tasks -> `/tasks`, Doing now -> `/board`, 2027 Goals -> `/tasks`, Vision Board -> `/vision`, Spending -> `/money`, Ick List -> `/icks`, Mood/Water/Focus/Habits), and a lightweight non-blocking versioned onboarding & "What's New" spotlight tour (`tour.js` + `TourOverlay.jsx`, `seenTourVersion` starting at `"1.0"`, plus `"Replay Tour"` in Settings).
  - **Phase 2 (Mood Pixels, Settings Add-ons & Carry-Over Flashcard):** Append-only `005_mood_and_preferences.sql` expanding `mood_pixel` to 6 levels (`peak_great` `🤩 Peak Great`, `great` `😄 Great`, `good` `🙂 Good`, `okay` `😐 Okay`, `low` `😔 Low`, `rough` `😫 Rough`) plus `🗓️ Month` full-month grid toggle; per-user opt-in Settings Add-ons (default OFF: Water interval reminder + target/window + `+1 glass` nudge & Bath tracker toggle in `users.preferences` JSONB + `daily_logs.bath_done`); and a daily login Carry-Over Flashcard modal (`GET /api/me/carry-over`) with Move to Today, Mark Done, Snooze until evening, Dismiss, and 1-click Undo toast.
  - **Phase 3 (Private Daily Diary):** Append-only `006_diary.sql` (`diary_entries` with `id`, `user_id`, `entry_date`, `title`, `content`, `template_type`, `mood_emoji`, `tags`, optional 5 MB Cloudinary `image_url`, `theme_preset`, `font_preset`), `GET/POST/PUT/DELETE /api/diary` strictly scoped to `req.user.id`, `/diary` UI (`Blank`, `3 Good Things`, `Morning/Night`, `Custom`, paper/font presets, month/keyword search, local draft recovery), and clickable Diary preview card on `Today.jsx` (Diary entries never leave the owner's `/diary` + `/api/me/export`).
  - **Phase 4 (High-Leverage Polish):** Global Quick Capture bar (`t:`, `e:`, `ick:`, `d:` while keeping existing `/api/tasks/command` intact), `"Warming up your circle..."` cold-start friendly wake-up & retry UX, JSON + Markdown personal data export (`GET /api/me/export?format=json|md`), and additive opt-in aggregate Circle weekly recap (preserving `shares[]` item keys and never touching private diary text).
  - **Scoped Moderator & Compact Today Calendar Updates:** Append-only `007_moderator_audit_and_circle.sql`, configurable `ADMIN_PORTAL_PATH` (default `/moderator`, removing `/admin` UI links while keeping role-guarded `/api/admin/*` alias alongside `/api/moderator/*` for existing tests), logged read-only Moderator Member Dashboard Preview (`admin_audit_logs`, Tasks/Habits/Goals/Calendar/Mood summary only, excluding private diary/expenses/icks/secrets), and Compact Today Calendar card with date selection, task counts, quick date-scoped planning, and per-event `.ics` alarm download (no `.ics` import).

After each phase report what you built, the test results, screenshots at both widths and anything skipped.

### Load test (k6, phase 8)

- Seed 20 test users and raise the rate limits for this run.
- Each user logs in, opens Today, lists tasks, adds and moves a card, adds an expense and reads the summary.
- Ramp to 20 users over 1 minute, hold 5 minutes, then spike to 40 for 1 minute.
- Pass: no 5xx, under 1% errors, p95 under 800 ms (login under 3 s), no server restart.
- Run it locally, then once on Render before real members join, after a warm-up request. Delete the test users. If it fails, name the slow route, fix it and run again.

## 13. Do not build yet

Load balancer or extra instances, job queue, circuit breaker library, OpenTelemetry, payments, microservices, AI features, Student, Athlete and Traveler modules, savings jar, chore wheel, Gamified Rarity Badges. Before running a second instance, move rate limit counters to Redis.

## 14. Pro-Tip: how a senior engineer would optimize this

- Deploy the empty skeleton first. Early failures usually sit in build settings, environment variables, cookies and CSP.
- Measure before tuning. Load test without Redis, then with it, and keep it only if p95 improves.
- Review every diff before moving on, and look for changed tests and new libraries.
- A backup counts only after a restore has worked.
- After version one, require 6 digit passcodes and pay for Render Starter so the app stops sleeping.
