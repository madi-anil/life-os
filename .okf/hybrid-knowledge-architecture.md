---
okf_version: "0.3"
type: architecture
title: "Hybrid Knowledge Architecture"
description: "Design of intent-routed retrieval combining structured Life-OS product guides with strictly scoped personal records."
status: active
tags:
  - architecture
  - hybrid-router
  - retrieval
  - privacy
resource: "/hybrid-knowledge-architecture.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# Hybrid Knowledge Architecture

2027 Life-OS separates **static product knowledge** (rules, formulas, schemas, navigation, and runbooks) from **private personal records** (diary entries, expenses, tasks, habits, wardrobe items, and milestones).

## Three Routing Intents

1. **`OKF_ONLY`** — Concept, rule, formula, grade, weight, schema, blueprint, navigation, or how-to questions. Served deterministically from the structured guide bundle with zero unnecessary scans of private user records.
2. **`RAG_ONLY`** — Personal history lookups such as diary entries, past spending, tasks due today, personal notes, closet counts, or saved milestones. Always scoped strictly to `req.user.id`.
3. **`HYBRID_BLEND`** — Questions combining product logic with personal state, for example asking why Career progress is behind alongside tasks to focus on today, or requesting a dinner outfit built from owned wardrobe pieces.

## Context Assembly & Privacy

- Guide excerpts appear **first** under a neutral `Guide` section.
- Personal record snippets appear **second** under a neutral `Your Records` section.
- Total merged context is capped cleanly at `maxChars` (default `4000` characters) while preserving balanced space when both sources return hits.
- Credential fields, encryption envelopes, environment keys, and internal search metadata are stripped before context assembly.

## Freshness & Zero-Dependency Runtime

- Every concept document declares `stale_after` so parsers report `fresh` or `stale` deterministically against the current timestamp.
- Root navigation starts at the [2027 Life-OS Knowledge Index](/index.md) and links directly to [2027 Tracker](/modules/tracker-2027.md), [Private Wardrobe](/modules/wardrobe-private.md), and [Money and Daily Flow](/modules/money-and-daily.md).
- User-facing copy follows the [Production Copy Policy](/runbooks/production-copy-policy.md).
