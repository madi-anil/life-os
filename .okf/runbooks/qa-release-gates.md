---
okf_version: "0.3"
type: runbook
title: "QA Release Gates"
description: "Mandatory verification checks before merging or shipping 2027 Life-OS changes."
status: active
tags:
  - runbook
  - qa
  - testing
  - release
  - checklist
resource: "/runbooks/qa-release-gates.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# QA Release Gates

Run these checks before declaring a phase complete or shipping a release. Never edit or delete an existing test simply to make a check pass.

## Automated Gates

1. **Syntax & Links** — `node --check` on touched JS modules and verify every `/bundle-relative` link in the guide bundle resolves to an existing document.
2. **Lint & Formatting** — `npm run lint` (`0` errors) and `npm run format:check`.
3. **Unit Tests** — Run `npm run test:unit` (stub `ADMIN_PASSCODE` cleanly inside first-run claim tests so CI secrets never break them).
4. **Integration Tests** — Run `npm run test:integration` against disposable PostgreSQL 16 verifying migrations `001` through latest (`017` once merged), cross-user `404` isolation, WIP limit `409`, and idempotent retries.
5. **Production Build & Secret Scan** — `npm run build` with all chunks under `500 kB` (via `build.rolldownOptions.output.codeSplitting.groups`), PWA manifest icons present (`/pwa-192x192.png`), and `0` secret hits in `client/dist/`.
6. **Smoke Suites** — Both `test:smoke` (group flag enabled only inside the smoke server wrapper) and `test:smoke:solo` (default `ENABLE_GROUP_CIRCLE=false` verifying Sync Vault + Feedback).

## Browser & Visual Checks

- Check affected screens at **`390×844`** and **`1440×900`**.
- Verify **Light** and **Dark** modes across both **`data-ui="default"`** and **`data-ui="xr"`**.
- Confirm zero horizontal overflow, `>= 44×44 px` (`min-h-11`) touch targets, distinct `<h1>` vs. card `<h2>`/`<h3>` headings, zero console errors, and zero leaked terms from the [Production Copy Policy](/runbooks/production-copy-policy.md).

## Dependency & Contract Locks

- Run `npm audit --omit=dev` (never run `npm audit fix --force`).
- Keep `WALLPAPER_MODES`, `PRESET_VISION_TEMPLATES`, `DEFAULT_FEATURES.groupCircle === false`, `Money.jsx`, and `workspaceClient.js` intact.

Return to [2027 Life-OS Knowledge Index](/index.md).
