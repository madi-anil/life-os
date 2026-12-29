---
okf_version: "0.3"
type: index
title: "2027 Life-OS Knowledge Index"
description: "Progressive-disclosure root index for modules, contracts, architecture, and runbooks in 2027 Life-OS."
status: active
tags:
  - index
  - navigation
  - life-os
  - 2027
resource: "/index.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# 2027 Life-OS Knowledge Index

Use this root index for progressive disclosure: start with the section that matches a question, then follow the exact bundle-relative link for rules, formulas, schemas, or operational policies.

## Architecture

- [Hybrid Knowledge Architecture](/hybrid-knowledge-architecture.md) — How static product rules, personal records, intent routing, and privacy sanitization fit together.

## Product Modules

- [2027 Tracker](/modules/tracker-2027.md) — Weighted Mind 20 / Body 20 / Career 50 / AI 10 scorecard, 8 exact grades, fixed 7-day blocks, and Daily Pulse streaks.
- [Vision Studio](/modules/vision-studio.md) — Multi-board studio, 4 visual themes, 5-step Vision Coach wizard, and 9:16 plus A2 wall-print exports.
- [Internal Workspace](/modules/workspace-internal.md) — Native Postgres Events, Quick Tasks, Contacts, and Forms with no external OAuth required.
- [Private Wardrobe](/modules/wardrobe-private.md) — On-device photo vault, Dice Shuffle, Duplicate Guard, Cost-per-Wear insights, and Trip Packer.
- [Money and Daily Flow](/modules/money-and-daily.md) — Money, Today, Tasks, Kanban Board (WIP 3), Diary, Evening Wrap-Up, Important Days, and Vibe Companion.
- [Sync Vault and Feature Flags](/modules/sync-vault-flags.md) — Default-solo feature flag contract, encrypted Sync Vault, Feedback intake, and Moderator boundaries.

## Technical Contracts

- [Blueprint v1 Contract](/contracts/blueprint-v1.md) — `life-os-blueprint-v1` schema, protected `/today` and `/settings` routes, safety filters, and 1-click Undo.
- [Offline IndexedDB Contract](/contracts/offline-indexeddb.md) — `life_os_offline_v1` and `life_os_wardrobe_media_v1` stores, idempotent outbox envelope, and retry rules.
- [Migrations Map](/contracts/migrations-map.md) — Append-only SQL migrations `001` through `017` mapped to domain tables and ownership rules.

## Runbooks

- [Production Copy Policy](/runbooks/production-copy-policy.md) — User-facing wording standards, prohibited internal tokens, and privacy-safe error messages.
- [QA Release Gates](/runbooks/qa-release-gates.md) — Verification sequence covering lint, unit/integration tests, builds, responsive themes, and release checks.
