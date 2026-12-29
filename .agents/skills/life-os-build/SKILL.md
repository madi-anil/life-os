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

## Ask the owner, do not guess

If BUILD.md does not say something (a column type, a limit, a button's behaviour),
list the question and your suggested answer, then wait.
