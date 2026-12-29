---
okf_version: "0.3"
type: contract
title: "Migrations Map"
description: "Chronological map of append-only PostgreSQL migrations 001 through 017 and table ownership rules."
status: active
tags:
  - contract
  - migrations
  - postgres
  - database
  - schema
resource: "/contracts/migrations-map.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# Migrations Map

Migrations under `server/migrations/` are strictly **append-only**. Never modify a migration already deployed; always inspect the directory first and create the next numbered file.

| # | File / Slot | Key Tables & Columns Added |
| --- | --- | --- |
| `001` | `001_init.sql` | `users`, `group_settings`, `ick_items`, `vision_boards`, `tasks`, `daily_logs`, `expenses`, `budgets` |
| `002` | `002_goals_and_replan.sql` | `goals`, `tasks.goal_id`, `daily_logs.reflection_note`, `daily_logs.wrapped_up_at` |
| `003` | `003_habits_and_icks_upgrade.sql` | `habits`, `habit_logs`, `ick_items` savings columns, `ick_events` (daily pledge unique index) |
| `004` | `004_flex_money_and_circle.sql` | `budgets.bucket`, `recurring_bills`, `weekly_circle_shares` |
| `005` | `005_mood_and_preferences.sql` | 6-value mood check, `users.preferences` JSONB, `daily_logs.bath_done` |
| `006` | `006_diary.sql` | `diary_entries` (private, indexed by user/date) |
| `007` | `007_moderator_audit_and_circle.sql` | `admin_audit_logs` (mandatory read-only preview audit trail) |
| `008` | `008_circle_vaults_and_sessions.sql` | `circle_settings`, `circle_members`, `circle_vaults`, `circle_sessions`, `circle_audit_logs` |
| `009` | `009_feedback.sql` | `feedback` (member intake & status triage) |
| `010` | `010_user_feature_flags.sql` | `users.feature_flags` JSONB |
| `011` | `011_vision_boards_and_templates.sql` | `vision_templates`, `vision_multi_boards` |
| `012` | `012_vision_coach_profile_and_prompt.sql` | `vision_multi_boards` columns: `profile`, `north_star`, `style_line`, `master_image_prompt`, widened `wallpaper_mode` |
| `013` | `013_workspace_internal.sql` | `workspace_events`, `workspace_contacts`, `workspace_forms` |
| `014` | `014_year_tracker_2027.sql` | `year_tracker_entries`, `year_tracker_configs` |
| `015` | `015_wardrobe_private.sql` | `wardrobe_items`, `wardrobe_outfits`, `wardrobe_plans`, `wardrobe_packing_lists` |
| `016` | `016_important_days.sql` | `important_days` (user-scoped birthdays, anniversaries, festivals, exams, milestones, notes, custom nudges) |
| `017` | `017_hybrid_rag_index.sql` | `rag_documents` (user-scoped indexed personal records across diary, tasks, workspace, morning brief, wardrobe, expenses with GIN full-text index) |

## Invariants

- PostgreSQL `DATE` (OID `1082`) is returned as raw `YYYY-MM-DD` strings.
- Multi-row invariant checks (WIP limit 3, goal limit 5, habit freeze limit 1/week) lock the user row with `SELECT ... FOR UPDATE` inside a single transaction client.
- Every personal table enforces `user_id` ownership and returns `404` for cross-user IDs.

Related: [2027 Tracker](/modules/tracker-2027.md), [Private Wardrobe](/modules/wardrobe-private.md), [Internal Workspace](/modules/workspace-internal.md), and [2027 Life-OS Knowledge Index](/index.md).
