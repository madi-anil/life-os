---
okf_version: "0.3"
type: contract
title: "Blueprint v1 Contract"
description: "Schema specification for life-os-blueprint-v1 workspace setup imports, protected modules, security checks, and 1-click Undo."
status: active
tags:
  - contract
  - blueprint
  - schema
  - onboarding
  - undo
resource: "/contracts/blueprint-v1.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# Blueprint v1 Contract

Source of truth: `shared/blueprint.js` (`BLUEPRINT_SCHEMA_VERSION = 'life-os-blueprint-v1'`) | API: `/api/blueprint` (`GET /current`, `POST /apply`, `POST /undo`).

## Protected Modules

These navigation keys are permanently visible and **cannot** appear in `navigation.hiddenModules`:

- `/today` (`today`)
- `/settings` (`settings`)

Validation rejects any blueprint attempting to hide `today` or `settings`.

## Allowed Secondary Modules

`tasks`, `board`, `vision`, `morning-brief`, `wrapup`, `recap`, `tracker`, `ai`, `workspace`, `diary`, `money`, `icks`, `circle`, `wardrobe`.

## Schema Limits & Safety

- `schemaVersion`: exact literal `"life-os-blueprint-v1"`.
- `profileName`: plain text `1..80` chars.
- `theme`: optional `uiMode` (`default` | `xr`) and 6-digit hex `accentColor`.
- `vision`: optional `anchorQuote` (<= 200), `boardTitle` (<= 120), `1..5` areas (`name` 1..60, up to 10 notes <= 140 chars).
- `morningBrief.topics`: up to `12` topics (`1..60` chars each).
- `starterTasks`: up to `15` tasks (`title` 1..160, `priority` `low` | `medium` | `high`, optional `area` <= 40).
- `starterHabits`: up to `12` habits (`title` 1..120, `cadence` `daily` | `weekdays` | `weekly`).
- `extractBlueprintJson` extracts raw JSON or fenced JSON blocks and strips `__proto__`, `constructor`, and `prototype`.
- Script/HTML injection markers (`<script`, `javascript:`, `onerror=`, `onload=`) fail validation.

## 1-Click Undo

Before applying a blueprint, `POST /api/blueprint/apply` stores the previous configuration snapshot in `blueprintBackup` inside `users.preferences`. Calling `POST /api/blueprint/undo` restores that snapshot immediately while preserving unrelated user preference keys.

Related: [Vision Studio](/modules/vision-studio.md), [Offline IndexedDB Contract](/contracts/offline-indexeddb.md), and [2027 Life-OS Knowledge Index](/index.md).
