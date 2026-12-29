---
okf_version: "0.3"
type: module
title: "Private Wardrobe"
description: "Private closet module with on-device photos, Dice Shuffle, Duplicate Guard, Cost-per-Wear analytics, and Trip Packer."
status: active
tags:
  - wardrobe
  - closet
  - outfits
  - dice-shuffle
  - duplicate-guard
  - cpw
  - trip-packer
  - privacy
resource: "/modules/wardrobe-private.md"
generated:
  at: "2026-12-29T23:55:00+05:30"
  by: "life-os-architect"
stale_after: "2027-06-30T23:59:59+05:30"
---

# Private Wardrobe

Route: `/wardrobe` | API: `/api/wardrobe` | Tables: `wardrobe_items`, `wardrobe_outfits`, `wardrobe_plans`, `wardrobe_packing_lists` (see [Migrations Map](/contracts/migrations-map.md)).

Pure deterministic helpers live in `shared/wardrobe.js`.

## Privacy-First On-Device Photos

- Garment photos are square-cropped and compressed on device (`<= 120 KB` WebP/JPEG) and stored exclusively in IndexedDB `life_os_wardrobe_media_v1` — see [Offline IndexedDB Contract](/contracts/offline-indexeddb.md).
- Postgres stores metadata (`local_image_id`, category, colors, seasons, occasions, brand, price, wear count, last worn) scoped strictly to `req.user.id`. Photos are never exposed to other users or moderators.

## Taxonomy

- **9 Categories**: `tops`, `bottoms`, `dresses`, `ethnic`, `outerwear`, `footwear`, `watches`, `bags`, `accessories`.
- **4 Seasons**: `summer`, `monsoon`, `winter`, `all`.
- **7 Occasions**: `casual`, `work`, `formal`, `party`, `gym`, `travel`, `festive`.

## Core Engines

- **Dice Shuffle (`generateShuffleOutfit`)** — Seeded deterministic outfit builder preserving every ID in `lockedIds`, filtering active items by occasion/season, and avoiding dress/ethnic plus top/bottom collisions unless explicitly locked.
- **Duplicate Guard (`queryWardrobeInventory`)** — Plain-English inventory Q&A (`count`, `exists`, `list`) checking normalized colors (`gray`/`grey`, `off-white`/`ivory`), categories, subtypes, occasions, seasons, and keywords before buying duplicates.
- **Cost-per-Wear & Closet Ghosts (`computeWardrobeInsights`)** — Computes total closet value, total wears, average CPW, top-5 most worn, top-5 best value, category counts, and Closet Ghosts (0 wears or last worn more than 60 days ago).
- **Trip Packer (`generatePackingList`)** — Scales capsule item counts for `1..30` day trips by weather and occasion, plus weather-aware essentials checklist.
- **Offline 2-Look Stylist (`buildLocalStylistLooks`)** — Deterministic styling suggestions selecting strictly from owned active item IDs.
- **Safe Import / Export** — JSON/CSV import strips prototype keys; CSV export neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab, CR).

See also [Hybrid Knowledge Architecture](/hybrid-knowledge-architecture.md) and [2027 Life-OS Knowledge Index](/index.md).
