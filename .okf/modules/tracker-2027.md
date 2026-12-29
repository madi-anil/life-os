---
okf_version: "0.3"
type: module
title: "2027 Tracker"
description: "Weighted annual habit scorecard with Mind 20, Body 20, Career 50, AI 10 weights, 8 exact grades, and fixed 7-day calendar blocks."
status: active
tags:
  - tracker
  - scorecard
  - habits
  - weights
  - grades
  - 2027
resource: "/modules/tracker-2027.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# 2027 Tracker

Route: `/tracker` | API: `/api/tracker` | Tables: `year_tracker_entries`, `year_tracker_configs` (see [Migrations Map](/contracts/migrations-map.md)).

Pure deterministic scoring lives in `shared/yearTracker.js` with zero spreadsheet formulas or external dependencies.

## Area Weights & Default Habits

Weights always sum to `1.00` (100%):

| Area | Weight | Capped at 100% | Default Habits & Targets |
| --- | --- | --- | --- |
| **Mind** | 20% (`0.20`) | Yes (`capped: true`) | `walk` (20-min Walk, 7/wk), `attention` (Attention - Matiks, 7/wk), `reading` (Reading, 7/wk) |
| **Body** | 20% (`0.20`) | No (uncapped) | `fitness` (Fitness, 3/wk), `sleep` (Sleep, 5/wk), `food` (Food, 5/wk) |
| **Career** | 50% (`0.50`) | No (uncapped) | `depth` (Depth, 5/wk), `breadth` (Breadth, 2/wk) |
| **AI** | 10% (`0.10`) | Yes (`capped: true`) | `ai_tool` (New AI tool added to arsenal, 1/month) |

- Per-user customization clamps `weeklyTarget` to `1..7` and `monthlyTarget` to `1..10`, and accepts optional `https://` links only.
- Monthly targets for Mind, Body, and Career scale as `weeklyTarget * (daysInMonth / 7)`.
- Weekly scores normalize across Mind + Body + Career only (`0.90` combined weight).

## Fixed 7-Day Calendar Blocks

Every month uses deterministic fixed blocks:

1. **Week 1**: Days `1–7` (`scaleFactor = 1`)
2. **Week 2**: Days `8–14` (`scaleFactor = 1`)
3. **Week 3**: Days `15–21` (`scaleFactor = 1`)
4. **Week 4**: Days `22–28` (`scaleFactor = 1`)
5. **Week 5**: Days `29–daysInMonth` (`scaleFactor = dayCount / 7`; omitted in 28-day February)

## 8 Exact Grades

Percentages are rounded once via `Math.round(pct)` before tier evaluation:

1. `NOT STARTED` — Week scope before block start date (`neutral`).
2. `YOU MISSED THE WEEK` — Week scope after block end date with `0` ticks (`danger`).
3. `SUPERHUMAN` — `>= 150%` (`gold`).
4. `OVERACHIEVER` — `>= 101%` (`blue`).
5. `TARGET ACHIEVED` — `=== 100%` (`green`).
6. `STRONG` — `>= 75%` (`sky`).
7. `ON TRACK` — `> 0%` and `>= 50 * max(0.01, expectedRatio)` (`amber`).
8. `YOU NEED TO WORK HARD` (overall) / `YOU NEED TO WORK ON THIS` (single area) — Below pace (`danger`).

## Daily Pulse & Streaks

A calendar day counts as **green** when at least `5` Mind, Body, or Career habits are ticked on that date. Both longest monthly streak and current streak up to `todayInTz` (`Asia/Kolkata`) are computed deterministically.

Return to [2027 Life-OS Knowledge Index](/index.md) or pair with [Money and Daily Flow](/modules/money-and-daily.md) for daily planning.
