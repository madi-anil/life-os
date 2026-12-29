---
okf_version: "0.3"
type: module
title: "Money and Daily Flow"
description: "Overview of Money, Today, Tasks, Board WIP 3 limit, private Diary, Evening Wrap-Up, Important Days, and Vibe Companion."
status: active
tags:
  - money
  - today
  - tasks
  - board
  - wip-3
  - diary
  - wrapup
  - important-days
  - vibe-companion
resource: "/modules/money-and-daily.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# Money and Daily Flow

Core daily experience built around `Asia/Kolkata` (`todayInTz`), `>= 44×44 px` touch targets, and both `default` and `xr` visual themes.

## Money (`/money`)

- SQL `GROUPING SETS` monthly summaries rounded to 2 decimals with `en-IN` `₹` formatting.
- Budget buckets: `fixed`, `non_monthly`, and `flexible`, paired with a `safeToSpend` gauge.
- Recurring bills track `last_paid_on`, cross-month cycle windows, and 1-tap Mark Paid.
- Expense list uses cursor paging (20 per page) and UUID-idempotent creation.

## Today (`/today`) & Daily Rituals

- Time-of-day sky hero (`dawn`, `day`, `dusk`, `night`) with toggleable seasonal effects and mountain flag progress.
- 2027 Goals strip (max 5 goals per user), Replan Yesterday prompt, Login Carry-Over Flashcard, Habits check-in (max 1 `FROZEN` day per IST ISO week), water counter, optional bath toggle, 6-level Mood Pixels (`peak_great`..`rough`) with month pixel grid, Focus Timer (Pomodoro + Stopwatch + offline soundscapes), Spending snapshot, Diary preview, and compact Today Calendar with `.ics` export.
- 3-step Sunday Weekly Review drawer summarizes progress without cluttering daily load.

## Tasks (`/tasks`) & Kanban Board (`/board`, WIP 3)

- Quick to-dos (`on_board = false`) toggle directly `TODO <-> DONE`.
- Energy-aware Day Planner previews, applies via `PUT /api/tasks/schedule`, detects overlaps, and supports undo.
- Kanban cards enforce `TODO -> IN_PROGRESS -> DONE -> IN_PROGRESS` (`422` otherwise).
- **WIP Limit = 3**: moving a card into `IN_PROGRESS` runs inside a user-row-locked transaction (`409` when 3 cards are already active).
- Global Command Bar (`Ctrl+K` / `Cmd+K`) and Quick Capture shorthand (`t:`, `e:`, `ick:`, `d:`) speed up entry.

## Diary (`/diary`) & Evening Wrap-Up (`/wrapup`)

- Private `diary_entries` support templates (`blank`, `three_good_things`, `morning_night`, `custom`), 3 paper themes (`dark_minimal`, `warm_paper`, `lined_notebook`), 3 fonts (`sans`, `serif`, `mono`), tags, 5 MB image uploads, and local draft recovery. Never shared with moderators or circles.
- Evening Wrap-Up aggregates daily stats, reflection note (max 240 chars), pre-filled wins, tracker quick-ticks, and optional auto-add to tomorrow (`shiftDays(todayISO, 1)`).

## Important Days & Vibe Companion

- **Important Days** — Personal milestones validated by `importantDayCreateSchema` / `importantDayUpdateSchema`: `title` (1..120), `day_date` (`YYYY-MM-DD`), `recurring_yearly` (default `true`), `category` (`birthday`, `anniversary`, `festival`, `exam`, `milestone`, `personal`), `note` (max 500), and `custom_nudge` (max 280).
- **Vibe Companion** — Lightweight supportive companion layer connecting daily planning pacing, mood tone, and guided nudges in `Asia/Kolkata` time without inventing personal data.

See also [2027 Tracker](/modules/tracker-2027.md), [Sync Vault and Feature Flags](/modules/sync-vault-flags.md), and [2027 Life-OS Knowledge Index](/index.md).
