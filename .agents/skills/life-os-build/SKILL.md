---
name: life-os-build
description: How to write code for 2027 Life-OS. Use for any route, database query, migration, page, component or test in this project, including bug fixes.
---

# Life-OS working method

Read BUILD.md (the current phase and the section it touches) and docs/ARCHITECTURE.md.
AGENTS.md holds the working rules; follow them.

## Order for each feature

1. Schema in `shared/schemas.js`.
2. Migration, only if the database changes. Never edit a migration already deployed; add a new one.
3. Failing test for the success case and each error code.
4. Service rule, then route.
5. Client request, query hook, then screen.

## Patterns

**Transaction** (join limit, WIP limit): take one client from the pool, BEGIN,
lock with `SELECT ... FOR UPDATE`, check, write, COMMIT. ROLLBACK on error and
always release the client. Never use `pool.query` inside a transaction.

**Dates**: tell pg to return DATE (type id 1082) as the raw string.
Use one shared helper for "today" in APP_TIMEZONE.

**Cursor paging**: order by a sort column plus `id`, and put both in the cursor.

**Safe retry**: insert with the client's UUID and `ON CONFLICT (id) DO NOTHING`,
then read the row back filtered by `user_id`.

**Instant updates**: cancel the running query, keep the old data, update the cache,
restore it on error, then refetch.

**Cache**: build keys from user id (plus month). Delete after the database write succeeds.

## Before saying "done"

- `npm run lint` and the tests for this phase pass.
- Another member's id returns 404.
- Loading, empty and error states exist for any new screen.
- No new library, no changed test, no secret in the diff.
- Unit tests exercising first-run claim routes stub `ADMIN_PASSCODE` (`vi.stubEnv('ADMIN_PASSCODE', '')` + `vi.unstubAllEnvs()`) so CI secrets never break them.
- Keep new component headings distinct from existing page `<h1>` text so Playwright's default substring `getByRole('heading', { name })` never hits strict-mode collisions.
- PROGRESS.md is updated.

## Known Repo Locks & Gotchas

**Check actual migration prefix first**: Run `ls server/migrations` (or `Get-ChildItem server/migrations`) before naming any new SQL migration; never trust older roadmap numbers.

**Preserve exported test contracts**: Keep `WALLPAPER_MODES` (`['collage', 'dots', 'hybrid']`), `PRESET_VISION_TEMPLATES` (`editorial-clean`, `soft-scrapbook`, `minimalist-neutral`), `DEFAULT_FEATURES.groupCircle === false`, `GET /api/vision/boards` 6-param auto-seed insert, and `model: 'local-fallback'` on existing Vision Coach routes unchanged; add new exports (`VISION_STUDIO_MODES`, `ALL_VISION_TEMPLATES`) instead of mutating locked ones.

**Feature-flag smoke servers**: Default production stays `ENABLE_GROUP_CIRCLE=false`; guard `e2e/start-smoke-server.mjs` with `if (process.env.ENABLE_GROUP_CIRCLE === undefined) process.env.ENABLE_GROUP_CIRCLE = 'true';` so both `test:smoke` and `test:smoke:solo` pass without weakening specs.

**Vite 8 chunk splitting**: Use `build.rolldownOptions.output.codeSplitting.groups` (not legacy Rollup `manualChunks` examples) to keep all chunks `< 500 kB`.

**Dependency audits**: Run `npm audit --omit=dev` before flagging build-time dev advisories; never run `npm audit fix --force` (it downgrades `vite-plugin-pwa@2.0.0` to `1.1.0`).

**Production copy hygiene**: Never surface internal filenames, env var names, or fallback tokens (`VITE_*`, `.env`, `GEMINI_API_KEY`, `DATABASE_URL`, `local-fallback`, `tsvector`, `.okf`, `Firebase`) in production UI text.

**Windows PowerShell 5.1**: Chain commands with `;` (never `&&`/`||`). Note: ESLint covers `e2e/**/*.spec.js` browser globals.

## Ask the owner, do not guess

If BUILD.md does not say something (a column type, a limit, a button's behaviour),
list the question and your suggested answer, then wait.
