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
- html-to-image (wallpaper export), vite-plugin-pwa (install on phone), @fontsource (self-hosted fonts)

**Backend:** Express 5, `pg` with parameterized SQL (no ORM), zod, argon2, jsonwebtoken, cookie-parser, helmet, express-rate-limit, compression, pino, pino-http, ioredis.

**Services:** Render Postgres, one Render web service, Render Key Value (Redis), Cloudinary (images), Cloudflare Turnstile (CAPTCHA). Put the Render web service and Render Postgres in the same region (Singapore).

**Environment variables:** `DATABASE_URL` (Render Internal URL via `fromDatabase` in production), `DATABASE_URL_DIRECT` (Render Internal URL on Render; Render External URL for local migrations/seed and external backups), `TEST_DATABASE_URL`, `REDIS_URL` (optional), `JWT_SECRET`, `PASSCODE_PEPPER`, `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `APP_TIMEZONE=Asia/Kolkata`, `ADMIN_USERNAME`, `ADMIN_PASSCODE`, `PORT`. Secrets stay on the server; only `VITE_` values reach the browser.

## 4. Folder structure

```
client/src/
  pages/       Welcome, Auth, Today, Tasks, Board, VisionBoard,
               IckList, Money, Settings, Admin
  components/  Sky, Nav, CommandBar, widgets, states
  api/         client.js
server/
  migrations/  001_init.sql
  src/
    routes/      auth, admin, icks, vision, tasks, expenses, logs, me
    services/    taskRules, planDay, expenseSummary, cache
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

### Navigation and screen sizes

- Under 1024 px: bottom tab bar with Today, Tasks, Board, Vision, More (Money, Ick List, Settings, Admin).
- 1024 px and wider: left sidebar. Admin appears only for admins.
- Forms open in a bottom drawer on phones and a dialog on laptops.
- Touch targets at least 44 px, no sideways page scroll at 360 px. Board columns swipe on phones.

### Screens and sections

| Screen          | Sections                                                                                                                                  |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Welcome         | Hero with sky, mountain, “Make 2027 yours”, Log in and Join buttons. Then three steps: drop the icks, picture the year, do today          |
| Join and log in | Username, passcode. Join adds name, invite code, CAPTCHA                                                                                  |
| Today           | Hero with greeting, anchor quote, mountain, “Plan my day”. Then timeline, Doing now (max 3), water, mood and focus, this month’s spending |
| Tasks           | Inbox to-dos, day timeline, search, command bar                                                                                           |
| Board           | To Do, In Progress, Done, each with a count                                                                                               |
| Vision Board    | 3 categories, canvas, anchor quote, text and sticker tools, export                                                                        |
| Ick List        | Icks, counter-goals, Add to board                                                                                                         |
| Money           | Add form, month picker, search, expense list, total, category bars, budgets                                                               |
| Settings        | Theme, seasonal effects toggle, change passcode, export my data                                                                           |
| Admin           | Members, group settings, server health                                                                                                    |

Every screen needs a skeleton that matches its layout, an empty state with one next action, and an error state with Retry. Reserve space for images and widgets so nothing jumps. Page transitions take under 200 ms and respect reduced motion. Ticks, card moves and water taps update instantly and roll back with a toast if the server refuses.

## 7. Database

Write `001_init.sql` and a migration runner. All ids are UUIDs.

| Table                     | Columns                                                                                                                                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| users                     | username (unique, ignoring case), name, passcode\_hash, role (admin, member), is\_active, failed\_attempts, locked\_until, session\_version, last\_login\_at, theme\_mode, created\_at                                |
| group\_settings (one row) | invite\_code\_hash, max\_members (default 10), feature\_flags (jsonb)                                                                                                                                                 |
| ick\_items                | user\_id, title, counter\_goal, is\_active, created\_at                                                                                                                                                               |
| vision\_boards            | user\_id, year (default 2027), anchor\_quote, categories (jsonb), updated\_at; unique (user\_id, year)                                                                                                                |
| tasks                     | user\_id, ick\_id (optional), title, on\_board, status (TODO, IN\_PROGRESS, DONE), task\_date (empty means inbox), start\_time, end\_time, duration\_min (default 30), energy\_level (high, medium, low), updated\_at |
| daily\_logs               | user\_id, log\_date, water\_count, mood\_pixel, focus\_minutes, extra\_data (jsonb); unique (user\_id, log\_date)                                                                                                     |
| expenses                  | user\_id, title, amount numeric(10,2) above 0, category (Food, Travel, Bills, Shopping, Other), spent\_on, created\_at                                                                                                |
| budgets                   | user\_id, category, monthly\_limit; primary key (user\_id, category)                                                                                                                                                  |

Add foreign keys, check constraints, and indexes on tasks (user\_id, task\_date), tasks (user\_id, status) and expenses (user\_id, spent\_on).

`pg` returns NUMERIC as a string and DATE as a JavaScript Date. Return dates as `YYYY-MM-DD` strings, and add up money in SQL, never in JavaScript.

## 8. API

Everything is under `/api`. Validate bodies and query strings with the Zod schemas in `shared`.

| Area             | Routes                                                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- |
| auth             | POST register, login, logout; GET me; PATCH passcode                                                                 |
| icks             | GET, POST, PATCH /:id, DELETE /:id                                                                                   |
| vision           | GET, PUT; POST /uploads/signature                                                                                    |
| tasks            | GET (date, q, cursor), GET /board, POST, PATCH /:id, DELETE /:id, PATCH /:id/status, PUT /schedule (several at once) |
| expenses         | GET (month, q, cursor; newest first), POST (201), DELETE /:id (204), GET /summary?month=                             |
| budgets and logs | GET and PUT budgets; GET logs, PUT /logs/:date                                                                       |
| me               | GET /me/export                                                                                                       |
| admin            | GET members, PATCH /members/:id (lock), POST /members/:id/passcode, GET and PUT settings, GET health, GET backup     |
| checks           | GET /health, GET /health/db                                                                                          |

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

### Money

- Amount above 0 with at most 2 decimals. Date not in the future.
- Summary returns `{total, byCategory: [{category, total, count}]}`, highest first, rounded to 2 decimals, without empty categories. The total equals all rows of the chosen month, across all pages.
- Show ₹ with 2 decimals (en-IN). Category bars are plain CSS widths. Highlight categories over budget.

### Ick List, Vision Board and habits

- Suggest counter-goals from an editable template list. “Add to board” creates a task with that ick\_id. Mountain progress is finished linked tasks divided by all linked tasks.
- Upload images to Cloudinary with a server signature (images only, 5 MB limit). Deliver with `f_auto,q_auto` so they arrive as WebP or better, and lazy load them.
- Export PNG at 1080×1920 and 1920×1080. Check it on iPhone Safari.
- A 25 minute focus timer grows a flower and adds focus minutes. Water is a tap counter. Mood is one pixel per day.

“Today” means the date in `APP_TIMEZONE` everywhere, because servers run on UTC.

## 10. Speed, load and reliability

### Speed

- Search debounces 300 ms and cancels old requests.
- Cursor pagination, 20 per page. The board loads all open cards and the latest 20 done, with counts from the server.
- No N+1 queries. Lazy load routes. Brotli or gzip. Long cache for hashed files, no-cache for index.html.
- Cache the expense summary and vision board in Redis for 60 seconds and delete on writes. If Redis is unset or down, read the database at once and never wait on Redis.

### Staying up

- `pg` pool: max 5, 5 second connect and query timeouts, automatic SSL support for Render Internal and External URLs (with plain connections for local/CI Postgres). Add `pool.on('error')`: managed Postgres drops idle connections on restarts or maintenance, and without a handler Node crashes.
- 5 second timeouts on Turnstile and Cloudinary calls. Body limit 100 KB. On SIGTERM finish requests and close the pool. One central error handler.
- The client sends the UUID for each new task and expense, so a double tap or retry makes one row.
- No sessions in server memory, so a second instance can be added later.
- `/health` must not query the database. Render calls it every few seconds, so keeping `/health` process-only ensures probes stay instant and resilient; check the database once at startup (`verifyDbConnection`) and exit if it fails, so a broken deploy never goes live.
- In `render.yaml` set `healthCheckPath: /health` and `autoDeployTrigger: checksPass`.
- The PWA caches app files only, never `/api`. Show “Waking the server…” when the first request is slow.

### Watching and recovery

- pino logs with a request id. Redact cookies and passcodes.
- Admin health card: uptime, memory, requests, errors and p95 latency for the last 15 minutes.
- A nightly GitHub Action runs `pg_dump` (Render External URL in `DATABASE_URL_DIRECT`), encrypts the file and keeps it 30 days. Write restore steps in the README and test them once. Render’s free Postgres plan has no built-in automated backups and expires 30 days after creation (with a 14-day grace period to upgrade), so combine nightly encrypted backups with member `/api/me/export` JSON exports.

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

After each phase report what you built, the test results, screenshots at both widths and anything skipped.

### Load test (k6, phase 8)

- Seed 20 test users and raise the rate limits for this run.
- Each user logs in, opens Today, lists tasks, adds and moves a card, adds an expense and reads the summary.
- Ramp to 20 users over 1 minute, hold 5 minutes, then spike to 40 for 1 minute.
- Pass: no 5xx, under 1% errors, p95 under 800 ms (login under 3 s), no server restart.
- Run it locally, then once on Render before real members join, after a warm-up request. Delete the test users. If it fails, name the slow route, fix it and run again.

## 13. Do not build yet

Load balancer or extra instances, job queue, circuit breaker library, OpenTelemetry, payments, microservices, AI features, Student, Athlete and Traveler modules, savings jar, chore wheel. Before running a second instance, move rate limit counters to Redis.

## 14. Pro-Tip: how a senior engineer would optimize this

- Deploy the empty skeleton first. Early failures usually sit in build settings, environment variables, cookies and CSP.
- Measure before tuning. Load test without Redis, then with it, and keep it only if p95 improves.
- Review every diff before moving on, and look for changed tests and new libraries.
- A backup counts only after a restore has worked.
- After version one, require 6 digit passcodes and pay for Render Starter so the app stops sleeping.
