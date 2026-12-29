---
okf_version: "0.3"
type: module
title: "Sync Vault and Feature Flags"
description: "Feature flag defaults (groupCircle false), encrypted Sync Vault architecture, Feedback triage, and Moderator privacy isolation."
status: active
tags:
  - feature-flags
  - sync-vault
  - feedback
  - moderator
  - privacy
  - security
resource: "/modules/sync-vault-flags.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# Sync Vault and Feature Flags

## Feature Flag Contract (`shared/features.js`)

Defaults are locked in `DEFAULT_FEATURES`:

```text
groupCircle: false
feedback: true
```

Resolution precedence:
1. Per-user override (`users.feature_flags`, migration `010`)
2. Environment override (`ENABLE_GROUP_CIRCLE`, `FEATURE_GROUP_CIRCLE`, etc.)
3. `DEFAULT_FEATURES`

In default production mode (`ENABLE_GROUP_CIRCLE=false`), navigation and `/circle` present **Sync Vault** cleanly without Friend Group controls. Group smoke tests explicitly opt in via the test server wrapper while solo smoke tests verify the default experience.

## Sync Vault (`/circle` & `/api/vault`)

- Uses `circle_settings`, `circle_members`, `circle_vaults`, `circle_sessions`, and `circle_audit_logs` (pruned to 500 rows).
- Private state is encrypted client-side (PBKDF2-SHA256 100k + AES-256-GCM envelope); `public_state` is double-stripped before persistence.
- PIN/passcode verification uses `scrypt` + `timingSafeEqual` with 5-attempt/60 s lockout; Bearer session tokens are stored SHA-256 hashed.

## Feedback & Moderator Portal (`/moderator`)

- Feedback accepts `bug`, `feature`, `group_request`, and `general` categories with `open`, `reviewed`, and `planned` statuses.
- `ADMIN_PORTAL_PATH` defaults to `/moderator`; `/admin` redirects to `/today` in the SPA.
- Read-only Moderator preview writes a mandatory `admin_audit_logs` row and strictly excludes diary entries, expenses, budgets, recurring bills, icks, wardrobe photos, and credential hashes.

Check [QA Release Gates](/runbooks/qa-release-gates.md) for solo vs. group smoke verification and return to [2027 Life-OS Knowledge Index](/index.md).
