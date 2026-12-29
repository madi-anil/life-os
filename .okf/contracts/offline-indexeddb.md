---
okf_version: "0.3"
type: contract
title: "Offline IndexedDB Contract"
description: "Browser storage contract for life_os_offline_v1 API cache and outbox plus life_os_wardrobe_media_v1 private photos."
status: active
tags:
  - contract
  - offline
  - indexeddb
  - outbox
  - wardrobe-media
resource: "/contracts/offline-indexeddb.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# Offline IndexedDB Contract

Source of truth: `shared/offlineContract.js` | Client helpers: `client/src/lib/offlineDb.js`, `client/src/lib/offlineSync.js`, `client/src/lib/wardrobeMediaDb.js`.

## Database 1: `life_os_offline_v1` (version `1`)

Four object stores:

| Store Constant | Store Name | Purpose |
| --- | --- | --- |
| `API_CACHE` | `api_cache` | Cached read payloads for instant offline rendering (separate from service worker precache). |
| `MUTATION_OUTBOX` | `mutation_outbox` | FIFO queue of pending `POST`, `PUT`, `PATCH`, and `DELETE` requests replayed with `Idempotency-Key`. |
| `SYNC_META` | `sync_meta` | Last sync timestamps, counters, and queue state indicators. |
| `OKF_CACHE` | `okf_cache` | Cached structured product guide entries for offline help lookups. |

## Database 2: `life_os_wardrobe_media_v1`

Dedicated local-only media store for [Private Wardrobe](/modules/wardrobe-private.md) images:
- Stores compressed square-cropped WebP/JPEG blobs (`<= 120 KB`) keyed by `local_image_id`.
- Kept strictly on device; never mirrored to public caches, circle shares, or moderator previews.

## Mutation Envelope & Retry Policy

`buildMutationEnvelope` normalizes `{ clientMutationId, method, path, body, createdAt, attempts: 0, status: 'pending' }`. Only relative paths starting with `/` and methods in `POST | PUT | PATCH | DELETE` are accepted.

`isRetryableOfflineError(status)` keeps an entry queued for:
- Missing/network status (`0`, `null`, `undefined`)
- Timeout / too-early (`408`, `425`)
- Rate limit (`429`)
- Server errors (`500..599`)

Client validation errors (`400`, `403`, `404`, `409`, `422`) are not blindly retried forever.

Return to [2027 Life-OS Knowledge Index](/index.md).
