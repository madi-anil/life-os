---
okf_version: "0.3"
type: runbook
title: "Production Copy Policy"
description: "Standards for calm, user-facing Life-OS wording with zero internal identifiers, developer flags, or secret leaks."
status: active
tags:
  - runbook
  - copy
  - privacy
  - hygiene
  - ui
resource: "/runbooks/production-copy-policy.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# Production Copy Policy

All user-facing UI text, empty states, toasts, error messages, and new API responses must read like calm, plain product guidance rather than developer logs.

## Never Surface in UI or New API Responses

- Environment variable names or prefixes (`VITE_*`, `GEMINI_API_KEY`, `DATABASE_URL`, `ADMIN_PASSCODE`, `PASSCODE_PEPPER`)
- Configuration or dot-files (`.env`, `.okf`)
- Database or backend implementation terms (`tsvector`, `pin_hash`, `passcode_hash`, `encrypted_private`)
- Internal fallback identifiers (`local-fallback`)
- Unrelated vendor or tooling names (`Firebase`, `Antigravity`)

## Preferred User-Facing Alternatives

- Instead of mentioning missing keys or fallback mode names, say: `"Offline preview ready — saved on your device."` or `"Instant guide is available while live insights are paused."`
- Instead of exposing database/search internals, say: `"Searching your notes and tasks..."` or `"No matching records found yet."`
- Keep cold-start notices friendly (`"Warming up your circle..."` / `"Waking the server…"`) with an actionable Retry button on failure.
- Preserve distinct page `<h1>` headings from card `<h2>`/`<h3>` headings so screen readers and automated heading queries stay unambiguous.
- Keep Telugu (`te`) and Hindi (`hi`) marked locked/unavailable until officially enabled, and keep `?qa=1` controls hidden in normal sessions.

Related: [Hybrid Knowledge Architecture](/hybrid-knowledge-architecture.md), [QA Release Gates](/runbooks/qa-release-gates.md), and [2027 Life-OS Knowledge Index](/index.md).
