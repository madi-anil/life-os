---
okf_version: "0.3"
type: module
title: "Internal Workspace"
description: "Native Postgres Personal Workspace for Events, Quick Tasks, Contacts, and Forms without external OAuth dependencies."
status: active
tags:
  - workspace
  - events
  - contacts
  - forms
  - tasks
  - postgres
resource: "/modules/workspace-internal.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# Internal Workspace

Route: `/workspace` | API: `/api/workspace` | Tables: `workspace_events`, `workspace_contacts`, `workspace_forms` (see [Migrations Map](/contracts/migrations-map.md)).

## Native Zero-OAuth Design

Personal Workspace replaces external calendar, contact, and form dependencies with strictly user-scoped Postgres tables (`user_id UUID REFERENCES users(id) ON DELETE CASCADE`). Every query filters by `req.user.id` and returns `404` for another member's record ID.

## Four Workspace Sections

1. **Events** (`workspace_events`) — Title (1..200), `event_date` (`YYYY-MM-DD`), `all_day` flag, and notes (max 2000). Morning Brief calendar quick-adds write directly here.
2. **Quick Tasks** (`/api/tasks`) — Reuses the existing native task model with `on_board = false` so workspace tasks stay synced with [Money and Daily Flow](/modules/money-and-daily.md) and Today.
3. **Contacts** (`workspace_contacts`) — Name (1..120), phone, validated optional email, relation, and notes (max 1000).
4. **Forms & Structured Notes** (`workspace_forms`) — Title (1..160), category, up to `30` key/value fields (rejecting prototype keys), and notes (max 4000).

## Export & Isolation

- All three tables are included in personal JSON and Markdown exports (`/api/me/export`).
- Admin read-only previews and circle views do not expose private forms or contacts.
- Existing offline/queue behavior aligns with the [Offline IndexedDB Contract](/contracts/offline-indexeddb.md).
- Return to [2027 Life-OS Knowledge Index](/index.md).
