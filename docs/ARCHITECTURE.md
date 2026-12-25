# 2027 Life-OS: architecture guide

The build file (BUILD.md) decides what to build. This guide explains how the parts fit.
If the two disagree, BUILD.md wins: stop and tell the owner.

## Request path

Browser page -> client/src/api/client.js -> Express middleware (auth, rate limit)
-> route (Zod check) -> service (rules) -> Postgres -> JSON back.

## Who owns what

| Layer         | Does                                     | Never does                      |
| ------------- | ---------------------------------------- | ------------------------------- |
| pages         | Lay out a screen, call query hooks       | Call fetch directly             |
| components    | Show data, report taps                   | Hold server rules               |
| api/client.js | All requests, one error shape            | Store secrets                   |
| routes        | Read request, validate, pick status code | Trust a user id from the client |
| services      | Rules such as moves, planning, summaries | Read req or res                 |
| db.js         | Pool, transactions, type parsing         | Contain feature rules           |
| shared        | Zod schemas used by both sides           | Import server or browser code   |

SQL lives in the route or in an existing service. Do not add a new layer or ORM.

## Data ownership

The server is the source of truth. TanStack Query holds the browser copy.
React state holds only what is on screen (open drawer, typed text).

## Request safety

- The user id comes only from the verified session.
- Every read, update and delete of member data includes `user_id` in its WHERE.
- A linked id (such as `ick_id`) must also belong to that user.
